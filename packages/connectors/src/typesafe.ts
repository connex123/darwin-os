import {
  TypeSafeDecisionResponseSchema,
  type TypeSafeDecisionResponse,
} from "@darwin/shared";
import { isMockMode } from "./config";
import { callOllama } from "./llm";
import { gatewayFetch, getConnection } from "./sprite-gateway";

export interface DecideInput {
  task: string;
  context: Record<string, unknown>;
  choices: string[];
}

function normalizeProbabilities(
  choices: string[],
  rawProbs: Record<string, number>,
  selected: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  let sum = 0;
  for (const choice of choices) {
    const val = rawProbs[choice];
    const clamped = typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : 0;
    out[choice] = clamped;
    sum += clamped;
  }

  if (sum <= 0) {
    const fallbackRest = choices.length > 1 ? 0.15 / (choices.length - 1) : 0;
    for (const choice of choices) {
      out[choice] = choice === selected ? 0.85 : Number(fallbackRest.toFixed(4));
    }
    return out;
  }

  for (const choice of choices) {
    out[choice] = Number(((out[choice] ?? 0) / sum).toFixed(4));
  }
  return out;
}

function extractFirstJsonObject(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("Could not extract JSON object from decision response.");
    }
    return JSON.parse(match[0]) as Record<string, unknown>;
  }
}

export async function decide(input: DecideInput): Promise<TypeSafeDecisionResponse> {
  const started = Date.now();
  if (input.choices.length < 2) {
    throw new Error("TypeSafe decide requires at least 2 choices.");
  }

  const conn = isMockMode() ? null : await getConnection("typesafe");
  if (conn) {
    try {
      const res = await gatewayFetch("typesafe", "/v1/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: input.task,
          context: input.context,
          choices: input.choices,
        }),
      });
      const raw = (await res.json()) as {
        choice?: string;
        selectedChoice?: string;
        confidence?: number;
        probabilities?: Record<string, number>;
      };
      const chosen =
        raw.selectedChoice ?? raw.choice ?? input.choices[0] ?? "SYNTHESIZE_NEW";
      const validChoice = input.choices.includes(chosen)
        ? chosen
        : (input.choices[0] ?? chosen);
      const probabilities = normalizeProbabilities(
        input.choices,
        raw.probabilities ?? {},
        validChoice,
      );
      const confidence =
        typeof raw.confidence === "number"
          ? Math.min(1, Math.max(0, raw.confidence))
          : (probabilities[validChoice] ?? 0.85);

      return TypeSafeDecisionResponseSchema.parse({
        selectedChoice: validChoice,
        confidence,
        probabilities,
        latencyMs: Date.now() - started,
        fallbackUsed: false,
      });
    } catch {
      // Fall through cleanly to Ollama JSON decision fallback
    }
  }

  const prompt = [
    `Pick the single best choice from "choices" for the task and context below.`,
    `Return ONLY valid JSON with keys: "selectedChoice" (exact string from choices), "confidence" (number 0..1), and "probabilities" (object mapping every choice to a probability summing to 1).`,
    JSON.stringify({
      task: input.task,
      context: input.context,
      choices: input.choices,
    }),
  ].join("\n");

  const llm = await callOllama({
    prompt,
    system: "You are a calibrated System-One classification router. Output strict JSON only.",
    jsonMode: true,
  });

  const parsed = extractFirstJsonObject(llm.text);
  const rawChoice = typeof parsed.selectedChoice === "string" ? parsed.selectedChoice : "";
  const validChoice = input.choices.includes(rawChoice)
    ? rawChoice
    : (input.choices[0] ?? "SYNTHESIZE_NEW");
  const rawProbs =
    typeof parsed.probabilities === "object" && parsed.probabilities !== null
      ? (parsed.probabilities as Record<string, number>)
      : {};
  const probabilities = normalizeProbabilities(input.choices, rawProbs, validChoice);
  const confidence =
    typeof parsed.confidence === "number" && Number.isFinite(parsed.confidence)
      ? Math.min(1, Math.max(0, parsed.confidence))
      : (probabilities[validChoice] ?? 0.8);

  return TypeSafeDecisionResponseSchema.parse({
    selectedChoice: validChoice,
    confidence,
    probabilities,
    latencyMs: Date.now() - started,
    fallbackUsed: true,
  });
}
