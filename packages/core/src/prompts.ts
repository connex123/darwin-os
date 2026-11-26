import type { SkillManifest } from "@darwin/shared";

export function parseXmlFiles(rawText: string): Record<string, string> {
  const files: Record<string, string> = {};
  const regex = /<file\s+path=["']([^"']+)["']\s*>([\s\S]*?)<\/file>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawText)) !== null) {
    const filePath = match[1]?.trim();
    let content = match[2] ?? "";
    if (!filePath) continue;
    // Strip accidental outer markdown code fences inside XML block
    content = content
      .replace(/^\s*```[a-zA-Z0-9_-]*\r?\n/, "")
      .replace(/\r?\n```\s*$/, "")
      .trim();
    files[filePath] = `${content}\n`;
  }
  return files;
}

export function buildCoreSkillPrompt(
  userPrompt: string,
  availableConnectors: string[],
): string {
  return `You are Darwin's Genesis Code Synthesizer. Generate a concise, self-contained, strictly typed TypeScript skill and unit test suite for the user's request.

USER REQUEST:
"${userPrompt}"

ACTIVE CONNECTORS AVAILABLE THROUGH LOCAL GATEWAY:
${availableConnectors.join(", ")}

OUTPUT FORMAT (CRITICAL):
Return ONLY XML file blocks with NO surrounding markdown fences:
<file path="manifest.json">...</file>
<file path="index.ts">...</file>
<file path="index.test.ts">...</file>

MANIFEST RULES (manifest.json):
- Valid JSON matching:
  {
    "id": "kebab-case-id",
    "name": "Human Readable Name",
    "description": "10-500 chars clear semantic summary for vector recall",
    "version": "1.0.0",
    "requiredConnectors": ["github", "box"],
    "inputSchema": { "type": "object", "properties": { "priority": { "type": "string" } } },
    "hasUI": true,
    "mutatesExternalState": false,
    "createdAt": "${new Date().toISOString()}",
    "usageCount": 0
  }
- Valid requiredConnectors values: "github", "box", "pinecone", "ollama", "anthropic", "typesafe", "apify".

CODE RULES (index.ts — keep concise, <= 110 lines):
1. ZERO import statements (use native global \`fetch\` and \`process.env\`). Never import npm packages, "@darwin/*", "fs", "child_process", "net", "dgram", or "Bun.spawn"/"Bun.write".
2. Must export: export async function run(input: unknown): Promise<{ summary: string; data: unknown }>
3. Strict TypeScript is enforced ("strict": true, "noUncheckedIndexedAccess": true). Always guard indexed array elements and optional fields.
4. ALL external API calls MUST go via POST \`\${process.env.DARWIN_GATEWAY_URL ?? "http://127.0.0.1:3001"}/connector/\${service}/\${action}\` with JSON body and headers \`"Content-Type": "application/json"\`, \`"X-Darwin-Run-Id": process.env.DARWIN_RUN_ID ?? ""\`, \`"X-Darwin-Dry-Run": process.env.DARWIN_DRY_RUN ?? "false"\`. Your fetch helper MUST check \`if (!res.ok) throw new Error(...)\` before parsing \`{ ok: true, data }\`. Never call api.github.com, api.box.com, or api.sprites.dev directly!
5. Gateway responses have shape: { ok: true, data: <T> }. Supported actions & data shapes:
   - github / listRepos: { limit?: number } -> Array<{ name: string; full_name: string; owner: { login: string } }> (prefer repo named "darwin-demo-app" or first repo)
   - github / listIssues: { owner: string; repo: string; state?: "open"|"closed"|"all" } -> Array<{ number: number; title: string; body: string|null; state: string; html_url: string; labels: Array<{ name: string }> }>
   - github / listPullRequests: { owner: string; repo: string; state?: "open"|"closed"|"all" } -> Array<{ number: number; title: string; body: string|null; state: string; html_url: string }>
   - github / getFileContent: { owner: string; repo: string; path: string } -> { path: string; content: string; sha: string }
   - box / listFolder: { folderId?: string } -> Array<{ id: string; name: string; type: "file"|"folder" }> (ALWAYS discover Box files by listing folderId "0" and traversing every subfolder with type === "folder" via listFolder, filtering entry.type === "file" before readFileText — DO NOT use box/searchFiles as the primary listing call since recently uploaded files lag in Box's search index)
   - box / searchFiles: { query: string; limit?: number } -> Array<{ id: string; name: string; type: "file"|"folder" }> (optional fallback only; always filter entry.type === "file")
   - box / readFileText: { fileId: string } -> { fileId: string; name: string; content: string }
   - ollama / generate: { prompt: string; system?: string; jsonMode?: boolean } -> { text: string; modelUsed: string }
6. For semantic comparison, contradiction, or drift detection across Box specs and GitHub issues, make ONE single batched \`ollama/generate\` call (\`jsonMode: true\`) sending all collected spec snippets (up to 500 chars each) + open issues (number, title, body, labels) and requesting JSON \`{ "items": Array<{ "specName": string, "issueNumber": number, "issueTitle": string, "issueUrl": string, "priority": "high" | "medium" | "low", "reason": string }> }\` detecting contradictions/deprecations (with a deterministic keyword fallback if JSON parsing fails — NEVER call \`ollama/generate\` inside a loop and NEVER rely solely on raw word-overlap percentage). Then filter \`items\` by \`input.priority\` (\`"high" | "medium" | "low" | "all"\`).
7. Return \`{ summary, data: { repo, specsChecked, issuesScanned, filterPriority, items, aiSummary } }\` and support optional filtering on \`input\` so follow-up prompts reuse this skill cleanly.

TEST RULES (index.test.ts — keep concise, <= 45 lines):
1. Line 1 MUST be literally: import { afterEach, describe, expect, test } from "bun:test";
2. NEVER import "vitest", "jest", or any npm package. Import ONLY from "bun:test" and "./index".
3. Mock \`globalThis.fetch\` in tests and restore \`originalFetch\` in \`afterEach\`. Verify \`run()\` transforms data and handles optional filters cleanly.`;
}

export function buildHealPrompt(
  originalPrompt: string,
  previousFiles: Record<string, string>,
  errorOutput: string,
): string {
  const renderedFiles = Object.entries(previousFiles)
    .map(([filePath, content]) => `<file path="${filePath}">\n${content}\n</file>`)
    .join("\n\n");

  return `Your generated Darwin skill failed verification for this user request:
"${originalPrompt}"

Fix ONLY what is broken and return concise, valid XML <file> blocks (no "vitest", ONLY "bun:test"; zero imports in index.ts).

ERROR OUTPUT:
${errorOutput.slice(0, 3500)}

PREVIOUS FILES:
${renderedFiles || "(none parsed — regenerate manifest.json, index.ts, and index.test.ts from scratch for the user request above)"}

Return updated <file path="manifest.json">, <file path="index.ts">, and <file path="index.test.ts"> blocks only.`;
}

export function buildUiPrompt(
  manifest: SkillManifest,
  sampleOutput: unknown,
): string {
  const sampleStr = JSON.stringify(sampleOutput ?? {}, null, 2).slice(0, 3500);
  return `Build a single compact self-contained dark-mode HTML micro-app (<= 120 lines) for this verified Darwin skill.

SKILL:
Name: ${manifest.name}
Description: ${manifest.description}

ACTUAL LIVE JSON DATA SHAPE (injected at runtime into window.DARWIN_DATA):
${sampleStr}

OUTPUT FORMAT:
Return ONLY one XML block:
<file path="ui.html">
<!doctype html>
...
</html>
</file>

DESIGN & SECURITY RULES:
1. Use Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>) with obsidian dark styling (bg-zinc-950, bg-zinc-900, border-zinc-800, emerald/cyan/violet accents).
2. Read data EXCLUSIVELY from \`window.DARWIN_DATA\` (already defined before your script runs). NEVER call \`fetch("./last-output.json")\` or external APIs.
3. Match the exact property names present in ACTUAL LIVE JSON DATA SHAPE above, with defensive checks for empty arrays or missing fields.
4. Include compact KPI stat cards (specs checked, issues scanned, drift items found), interactive priority filter pills (All, High, Medium, Low) + search input, and high-contrast obsidian cards rendering every drift item and any summary text cleanly.`;
}
