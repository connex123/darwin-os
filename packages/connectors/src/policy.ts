import {
  ConnectorActions,
  MUTATING_CONNECTOR_ACTIONS,
  type ConnectorService,
} from "@darwin/shared";
import { runActorSync } from "./apify";
import * as box from "./box";
import * as github from "./github";
import { callOllama } from "./llm";
import * as typesafe from "./typesafe";

export class PolicyValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "PolicyValidationError";
  }
}

export interface PolicyDispatchInput {
  service: string;
  action: string;
  payload: unknown;
  dryRun: boolean;
  runId: string | null;
}

export interface PolicyDispatchResult {
  service: ConnectorService;
  action: string;
  status: "OK" | "DRY_RUN";
  dryRun: boolean;
  data: unknown;
  payloadSummary: string;
  latencyMs: number;
}

function summarizePayload(payload: unknown): string {
  try {
    const raw = JSON.stringify(payload ?? {});
    return raw.length > 160 ? `${raw.slice(0, 157)}...` : raw;
  } catch {
    return "[unserializable]";
  }
}

export async function executeConnectorAction(
  input: PolicyDispatchInput,
): Promise<PolicyDispatchResult> {
  const started = Date.now();
  const serviceKey = input.service as keyof typeof ConnectorActions;
  const serviceActions = ConnectorActions[serviceKey];

  if (!serviceActions) {
    throw new PolicyValidationError(
      `Unsupported connector service "${input.service}".`,
    );
  }

  const actionSchema = (serviceActions as Record<string, { parse: (v: unknown) => unknown }>)[
    input.action
  ];
  if (!actionSchema) {
    throw new PolicyValidationError(
      `Unsupported action "${input.action}" for service "${input.service}".`,
    );
  }

  let validated: unknown;
  try {
    validated = actionSchema.parse(input.payload ?? {});
  } catch (err) {
    throw new PolicyValidationError(
      `Schema validation failed for ${input.service}:${input.action}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const actionId = `${input.service}:${input.action}`;
  const payloadSummary = summarizePayload(validated);

  if (input.dryRun && MUTATING_CONNECTOR_ACTIONS.has(actionId)) {
    return {
      service: input.service as ConnectorService,
      action: input.action,
      status: "DRY_RUN",
      dryRun: true,
      payloadSummary,
      latencyMs: Date.now() - started,
      data: {
        dryRun: true,
        interceptedAction: actionId,
        preview: `Dry-run blocked external mutation ${actionId} with ${payloadSummary}`,
        payload: validated,
      },
    };
  }

  let data: unknown;
  switch (actionId) {
    case "github:listRepos":
      data = await github.listRepos(validated as Parameters<typeof github.listRepos>[0]);
      break;
    case "github:listIssues":
      data = await github.listIssues(validated as Parameters<typeof github.listIssues>[0]);
      break;
    case "github:listPullRequests":
      data = await github.listPullRequests(
        validated as Parameters<typeof github.listPullRequests>[0],
      );
      break;
    case "github:getFileContent":
      data = await github.getFileContent(
        validated as Parameters<typeof github.getFileContent>[0],
      );
      break;
    case "github:createIssue":
      data = await github.createIssue(validated as Parameters<typeof github.createIssue>[0]);
      break;
    case "box:listFolder":
      data = await box.listFolder(validated as Parameters<typeof box.listFolder>[0]);
      break;
    case "box:searchFiles":
      data = await box.searchFiles(validated as Parameters<typeof box.searchFiles>[0]);
      break;
    case "box:readFileText":
      data = await box.readFileText(validated as Parameters<typeof box.readFileText>[0]);
      break;
    case "box:uploadTextFile":
      data = await box.uploadTextFile(
        validated as Parameters<typeof box.uploadTextFile>[0],
      );
      break;
    case "ollama:generate":
      data = await callOllama(validated as Parameters<typeof callOllama>[0]);
      break;
    case "typesafe:decide":
      data = await typesafe.decide(validated as Parameters<typeof typesafe.decide>[0]);
      break;
    case "apify:runActorSync":
      data = await runActorSync(validated as Parameters<typeof runActorSync>[0]);
      break;
    default:
      throw new PolicyValidationError(`Unimplemented connector action "${actionId}".`);
  }

  return {
    service: input.service as ConnectorService,
    action: input.action,
    status: "OK",
    dryRun: false,
    data,
    payloadSummary,
    latencyMs: Date.now() - started,
  };
}
