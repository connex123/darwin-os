import {
  ANTHROPIC_VERSION,
  DARWIN_FRONTIER_MODEL,
  DARWIN_OLLAMA_FALLBACK_MODEL,
  DARWIN_OLLAMA_MODEL,
  isMockMode,
} from "./config";
import { gatewayFetch } from "./sprite-gateway";

export interface OllamaCallOptions {
  prompt: string;
  system?: string;
  jsonMode?: boolean;
  model?: string;
}

export interface FrontierCallOptions {
  prompt: string;
  system?: string;
  maxTokens?: number;
  model?: string;
}

export interface LlmResult {
  text: string;
  modelUsed: string;
  latencyMs: number;
}

function buildMockOllamaResponse(options: OllamaCallOptions): string {
  const lower = options.prompt.toLowerCase();

  if (lower.includes("extract") && lower.includes("inputschema")) {
    const priority = lower.includes("high") ? "high" : "all";
    return JSON.stringify({ priority });
  }

  if (lower.includes("choices") && lower.includes("probabilities")) {
    // Attempt to parse choices from prompt JSON
    const match = options.prompt.match(/"choices":\s*(\[[^\]]+\])/);
    let choices: string[] = ["REUSE_SKILL", "SYNTHESIZE_NEW"];
    if (match?.[1]) {
      try {
        const parsed = JSON.parse(match[1]) as unknown;
        if (Array.isArray(parsed) && parsed.length >= 2) {
          choices = parsed.map((c) => String(c));
        }
      } catch {
        // Keep default mock choices
      }
    }
    const reuseChoice = choices.find((c) => c.startsWith("REUSE_SKILL:"));
    const needsApproval = choices.includes("NEEDS_APPROVAL");
    const chosen = reuseChoice ?? (needsApproval ? "NEEDS_APPROVAL" : choices[0] ?? "SYNTHESIZE_NEW");
    const probabilities: Record<string, number> = {};
    const remainder = choices.length > 1 ? 0.08 / (choices.length - 1) : 0;
    for (const c of choices) {
      probabilities[c] = c === chosen ? 0.92 : Number(remainder.toFixed(4));
    }
    return JSON.stringify({
      selectedChoice: chosen,
      confidence: 0.92,
      probabilities,
    });
  }

  if (lower.includes("drift") || lower.includes("night shift") || lower.includes("triage")) {
    return JSON.stringify({
      hasDrift: true,
      title: "Update GitHub issue #1 to deprecate legacy session cookies",
      rationale:
        "Box auth-spec.md deprecates legacy session cookies in favor of OIDC bearer tokens, contradicting open GitHub issue #1.",
      targetOwner: "connex123",
      targetRepo: "darwin-demo-app",
      issueTitle: "[Spec Drift] Deprecate legacy session cookies per auth-spec.md",
      issueBody:
        "Box architecture doc `auth-spec.md` requires short-lived OIDC JWT bearer tokens and deprecates legacy session cookies (contradicts open issue #1).",
      labels: ["spec-drift", "high-priority"],
    });
  }

  return options.jsonMode
    ? JSON.stringify({ ok: true, summary: "Mock Ollama JSON response" })
    : "Mock Ollama summary response.";
}

function buildMockCoreSkillXml(version = "1.0.0"): string {
  const manifest = {
    id: "box-github-drift",
    name: "Box vs GitHub Drift Tracker",
    description:
      "Cross-references Box specs against GitHub issues, detects spec drift, and filters by priority.",
    version,
    requiredConnectors: ["box", "github"],
    inputSchema: {
      type: "object",
      properties: {
        owner: {
          type: "string",
          description: "Optional GitHub repository owner",
        },
        repo: {
          type: "string",
          description: "Optional GitHub repository name",
        },
        repository: {
          type: "string",
          description: "Optional owner/repo slug",
        },
        priority: {
          type: "string",
          description: "Filter drift items by priority (high, medium, low, all)",
        },
      },
    },
    hasUI: true,
    mutatesExternalState: false,
    createdAt: "2026-11-26T04:30:00.000Z",
    usageCount: 0,
  };

  const indexTs = `interface GatewayBoxEntry {
  id: string;
  name: string;
  type: "file" | "folder";
}

interface GatewayGitHubIssue {
  number: number;
  title: string;
  body: string | null;
  labels: Array<{ name: string }>;
}

interface DriftItem {
  issueNumber: number;
  issueTitle: string;
  specName: string;
  priority: "high" | "medium";
  reason: string;
}

async function callConnector<T>(service: string, action: string, payload: unknown): Promise<T> {
  const baseUrl = process.env.DARWIN_GATEWAY_URL ?? "http://127.0.0.1:3001";
  const res = await fetch(\`\${baseUrl}/connector/\${service}/\${action}\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Darwin-Run-Id": process.env.DARWIN_RUN_ID ?? "run-skill",
      "X-Darwin-Dry-Run": process.env.DARWIN_DRY_RUN ?? "false",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(\`Connector \${service}/\${action} failed with \${res.status}\`);
  }
  const json = (await res.json()) as { data: T };
  return json.data;
}

export async function run(input: unknown): Promise<{ summary: string; data: unknown }> {
  const parsedInput =
    typeof input === "object" && input !== null
      ? (input as { owner?: string; repo?: string; repository?: string; priority?: string })
      : {};
  const filterPriority = (parsedInput.priority ?? "all").toLowerCase();

  let explicitOwner = typeof parsedInput.owner === "string" ? parsedInput.owner.trim() : "";
  let explicitRepo = typeof parsedInput.repo === "string" ? parsedInput.repo.trim() : "";
  if ((!explicitOwner || !explicitRepo) && typeof parsedInput.repository === "string") {
    const [o, r] = parsedInput.repository.split("/");
    if (o && r) {
      explicitOwner = o.trim();
      explicitRepo = r.trim();
    }
  }

  const rootItems = await callConnector<GatewayBoxEntry[]>("box", "listFolder", { folderId: "0" });
  const specsFolder = rootItems.find((e) => e.type === "folder");
  const specEntries = specsFolder
    ? await callConnector<GatewayBoxEntry[]>("box", "listFolder", { folderId: specsFolder.id })
    : rootItems.filter((e) => e.type === "file");

  const specs: Array<{ name: string; content: string }> = [];
  for (const entry of specEntries.slice(0, 5)) {
    if (entry.type !== "file") continue;
    const doc = await callConnector<{ name: string; content: string }>("box", "readFileText", {
      fileId: entry.id,
    });
    specs.push({ name: doc.name, content: doc.content });
  }

  let targetOwner = explicitOwner;
  let targetRepoName = explicitRepo;
  if (!targetOwner || !targetRepoName) {
    const repos = await callConnector<Array<{ name: string; owner: { login: string } }>>(
      "github",
      "listRepos",
      { limit: 5 },
    );
    const chosen = repos.find((r) => r.name === "darwin-demo-app") ?? repos[0];
    if (!chosen) {
      return { summary: "No GitHub repositories found.", data: { items: [], total: 0 } };
    }
    targetOwner = chosen.owner.login;
    targetRepoName = chosen.name;
  }

  const issues = await callConnector<GatewayGitHubIssue[]>("github", "listIssues", {
    owner: targetOwner,
    repo: targetRepoName,
    state: "open",
  });

  const allItems: DriftItem[] = [];
  for (const issue of issues) {
    const text = \`\${issue.title} \${issue.body ?? ""}\`.toLowerCase();
    const isHigh = issue.labels.some((l) => l.name.toLowerCase().includes("high")) || text.includes("cookie") || text.includes("$49");
    const matchedSpec = specs.find((s) =>
      (text.includes("cookie") && s.content.toLowerCase().includes("deprecated")) ||
      (text.includes("$49") && s.content.toLowerCase().includes("usage metering")),
    );
    if (matchedSpec) {
      allItems.push({
        issueNumber: issue.number,
        issueTitle: issue.title,
        specName: matchedSpec.name,
        priority: isHigh ? "high" : "medium",
        reason: \`Contradicts \${matchedSpec.name}\`,
      });
    }
  }

  const filtered =
    filterPriority === "high"
      ? allItems.filter((item) => item.priority === "high")
      : allItems;

  return {
    summary: \`Found \${filtered.length} spec drift item(s) for \${targetOwner}/\${targetRepoName} (filter=\${filterPriority}).\`,
    data: {
      filterPriority,
      owner: targetOwner,
      repo: \`\${targetOwner}/\${targetRepoName}\`,
      repoName: targetRepoName,
      specsChecked: specs.length,
      issuesScanned: issues.length,
      items: filtered,
    },
  };
}
`;

  const indexTestTs = `import { afterEach, describe, expect, test } from "bun:test";
import { run } from "./index";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("box-github-drift skill", () => {
  test("detects drift and filters by high priority", async () => {
    globalThis.fetch = (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith("/connector/box/listFolder")) {
        return Response.json({
          ok: true,
          data: [{ id: "f1", name: "auth-spec.md", type: "file" }],
        });
      }
      if (target.endsWith("/connector/box/readFileText")) {
        return Response.json({
          ok: true,
          data: { name: "auth-spec.md", content: "Session cookies are DEPRECATED." },
        });
      }
      if (target.endsWith("/connector/github/listRepos")) {
        return Response.json({
          ok: true,
          data: [{ name: "darwin-demo-app", owner: { login: "connex123" } }],
        });
      }
      if (target.endsWith("/connector/github/listIssues")) {
        return Response.json({
          ok: true,
          data: [
            {
              number: 1,
              title: "Keep legacy session cookies",
              body: "Use session cookies",
              labels: [{ name: "high-priority" }],
            },
          ],
        });
      }
      return Response.json({ ok: true, data: [] });
    }) as typeof fetch;

    const result = await run({ priority: "high" });
    const data = result.data as { items: Array<{ issueNumber: number }> };
    expect(data.items).toHaveLength(1);
    expect(data.items[0]?.issueNumber).toBe(1);
  });
});
`;

  return [
    `<file path="manifest.json">\n${JSON.stringify(manifest, null, 2)}\n</file>`,
    `<file path="index.ts">\n${indexTs}\n</file>`,
    `<file path="index.test.ts">\n${indexTestTs}\n</file>`,
  ].join("\n\n");
}

function buildMockUiXml(): string {
  const html = `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Box vs GitHub Drift Tracker</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-zinc-950 text-zinc-100 p-5 font-sans">
  <div class="max-w-4xl mx-auto space-y-4">
    <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
      <div>
        <h1 class="text-lg font-semibold text-emerald-400">Box vs GitHub Spec Drift Tracker</h1>
        <p id="meta" class="text-xs text-zinc-400"></p>
      </div>
      <input id="search" type="text" placeholder="Filter issues or specs..." class="bg-zinc-900 border border-zinc-700 rounded px-3 py-1.5 text-sm text-zinc-100" />
    </div>
    <div id="items" class="space-y-3"></div>
  </div>
  <script>
    const data = window.DARWIN_DATA || { items: [] };
    const items = Array.isArray(data.items) ? data.items : [];
    const meta = document.getElementById("meta");
    if (meta) {
      meta.textContent = "Filter: " + (data.filterPriority || "all") + " | Specs checked: " + (data.specsChecked || 0);
    }
    const container = document.getElementById("items");
    function render(query) {
      if (!container) return;
      const q = (query || "").toLowerCase();
      const visible = items.filter((item) => JSON.stringify(item).toLowerCase().includes(q));
      container.innerHTML = visible.length === 0
        ? '<div class="p-4 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 text-sm">No matching drift items.</div>'
        : visible.map((item) =>
            '<div class="p-4 rounded-lg bg-zinc-900 border border-zinc-800 flex items-start justify-between gap-4">' +
              '<div>' +
                '<div class="text-sm font-medium text-zinc-100">#' + item.issueNumber + ' · ' + item.issueTitle + '</div>' +
                '<div class="text-xs text-zinc-400 mt-1">' + item.reason + ' (' + item.specName + ')</div>' +
              '</div>' +
              '<span class="px-2 py-0.5 text-xs rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase">' + item.priority + '</span>' +
            '</div>'
          ).join("");
    }
    render("");
    document.getElementById("search")?.addEventListener("input", (e) => render(e.target.value));
  </script>
</body>
</html>`;
  return `<file path="ui.html">\n${html}\n</file>`;
}

function cleanJsonResponse(raw: string): string {
  const stripped = raw
    .replace(/^\s*```(?:json)?\r?\n?/i, "")
    .replace(/\r?\n?```\s*$/i, "")
    .trim();
  try {
    JSON.parse(stripped);
    return stripped;
  } catch {
    const objMatch = stripped.match(/\{[\s\S]*\}/);
    if (objMatch) return objMatch[0];
    const arrMatch = stripped.match(/\[[\s\S]*\]/);
    if (arrMatch) return arrMatch[0];
    return stripped;
  }
}

export async function callOllama(options: OllamaCallOptions): Promise<LlmResult> {
  const started = Date.now();
  const primaryModel = options.model ?? DARWIN_OLLAMA_MODEL;

  if (isMockMode()) {
    return {
      text: buildMockOllamaResponse(options),
      modelUsed: primaryModel,
      latencyMs: Date.now() - started,
    };
  }

  const messages: Array<{ role: string; content: string }> = [];
  if (options.system) {
    messages.push({ role: "system", content: options.system });
  }
  messages.push({ role: "user", content: options.prompt });

  const tryModel = async (modelName: string): Promise<string> => {
    const res = await gatewayFetch("ollama", "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelName,
        messages,
        stream: false,
        ...(options.jsonMode ? { format: "json" } : {}),
      }),
    });
    const parsed = (await res.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const text = parsed.message?.content ?? parsed.response;
    if (!text) {
      throw new Error(`Ollama returned empty response for model "${modelName}".`);
    }
    return options.jsonMode ? cleanJsonResponse(text) : text;
  };

  try {
    const text = await tryModel(primaryModel);
    return {
      text,
      modelUsed: primaryModel,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isQuotaOrPayment = errMsg.includes("HTTP 402");
    if (!isQuotaOrPayment && !options.model && primaryModel !== DARWIN_OLLAMA_FALLBACK_MODEL) {
      try {
        const text = await tryModel(DARWIN_OLLAMA_FALLBACK_MODEL);
        return {
          text,
          modelUsed: DARWIN_OLLAMA_FALLBACK_MODEL,
          latencyMs: Date.now() - started,
        };
      } catch {
        // Fall through to fast Haiku fallback below
      }
    }

    // Transparent fast Haiku fallback when Ollama Cloud returns HTTP 402 / unavailable
    const systemPrompt = options.jsonMode
      ? `${options.system ?? "You are a concise assistant."} Return ONLY raw valid JSON with no markdown fences or commentary.`
      : options.system;
    const fallback = await callFrontier({
      model: "claude-haiku-4-5-20251001",
      maxTokens: 2048,
      system: systemPrompt,
      prompt: options.prompt,
    });
    return {
      text: options.jsonMode ? cleanJsonResponse(fallback.text) : fallback.text,
      modelUsed: "ollama-fallback:claude-haiku-4-5-20251001",
      latencyMs: Date.now() - started,
    };
  }
}

export async function callFrontier(options: FrontierCallOptions): Promise<LlmResult> {
  const started = Date.now();
  const model = options.model ?? DARWIN_FRONTIER_MODEL;

  if (isMockMode()) {
    const version = options.prompt.includes("EVOLVE SKILL") ? "1.1.0" : "1.0.0";
    const text = options.prompt.includes('<file path="ui.html">')
      ? buildMockUiXml()
      : buildMockCoreSkillXml(version);
    return {
      text,
      modelUsed: model,
      latencyMs: Date.now() - started,
    };
  }

  const res = await gatewayFetch("anthropic", "/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: options.maxTokens ?? 8192,
      ...(options.system ? { system: options.system } : {}),
      messages: [{ role: "user", content: options.prompt }],
    }),
  });

  const parsed = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = (parsed.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text ?? "")
    .join("\n");

  if (!text) {
    throw new Error(`Anthropic returned empty content for model "${model}".`);
  }

  return {
    text,
    modelUsed: model,
    latencyMs: Date.now() - started,
  };
}
