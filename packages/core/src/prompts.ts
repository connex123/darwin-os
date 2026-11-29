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
      "inputSchema": {
        "type": "object",
        "properties": {
          "owner": { "type": "string", "description": "Optional GitHub repo owner (overrides default)" },
          "repo": { "type": "string", "description": "Optional GitHub repo name (overrides default)" },
          "repository": { "type": "string", "description": "Optional owner/repo slug" },
          "priority": { "type": "string", "description": "Optional priority filter (high, medium, low, all)" }
        }
      },
      "hasUI": true,
      "mutatesExternalState": false,
      "createdAt": "${new Date().toISOString()}",
      "usageCount": 0
    }
- Valid requiredConnectors values: "github", "box", "pinecone", "ollama", "anthropic", "typesafe", "apify".
- Whenever the skill uses the \`github\` connector, ALWAYS declare optional \`"owner"\`, \`"repo"\`, and \`"repository"\` string properties in \`inputSchema\` so Darwin can reuse the skill across ANY public GitHub repository.
- For GitHub skills, choose a reusable repository-agnostic id, name, and description (e.g. "github-triage-dashboard" / "GitHub Issue & PR Triage Dashboard", NOT a single repo name like "flyctl" or "bun") so semantic recall reuses the tool across any repository.

CODE RULES (index.ts — keep concise, <= 120 lines):
1. ZERO import statements (use native global \`fetch\` and \`process.env\`). Never import npm packages, "@darwin/*", "fs", "child_process", "net", "dgram", or "Bun.spawn"/"Bun.write".
2. Must export: export async function run(input: unknown): Promise<{ summary: string; data: unknown }>
3. Strict TypeScript is enforced ("strict": true, "noUncheckedIndexedAccess": true). Always guard indexed array elements and optional fields.
4. ALL external API calls MUST go via POST \`\${process.env.DARWIN_GATEWAY_URL ?? "http://127.0.0.1:3001"}/connector/\${service}/\${action}\` with JSON body and headers \`"Content-Type": "application/json"\`, \`"X-Darwin-Run-Id": process.env.DARWIN_RUN_ID ?? ""\`, \`"X-Darwin-Dry-Run": process.env.DARWIN_DRY_RUN ?? "false"\`. Your fetch helper MUST check \`if (!res.ok) throw new Error(...)\` before parsing \`{ ok: true, data }\`. Never call api.github.com, api.box.com, or api.sprites.dev directly!
5. Gateway responses have shape: { ok: true, data: <T> }. Supported actions & data shapes:
   - TARGET REPO RESOLUTION FOR GITHUB SKILLS: Always resolve \`{ owner, repo }\` in this exact priority order:
     (1) \`input.owner\` + \`input.repo\` when both non-empty strings,
     (2) \`input.repository\` split on \`"/"\` into \`[owner, repo]\`,
     (3) any explicit \`owner/repo\` named in the user prompt as the default fallback,
     (4) only if none was supplied, call \`github/listRepos\` and pick \`darwin-demo-app\` or the first repo.
     Note: \`github/listIssues\`, \`github/listPullRequests\`, and \`github/getFileContent\` work directly on ANY public GitHub repository via the local zero-secret gateway.
   - github / listRepos: { limit?: number } -> Array<{ name: string; full_name: string; owner: { login: string } }>
   - github / listIssues: { owner: string; repo: string; state?: "open"|"closed"|"all" } -> Array<{ number: number; title: string; body: string|null; state: string; html_url: string; labels: Array<{ name: string }> }>
   - github / listPullRequests: { owner: string; repo: string; state?: "open"|"closed"|"all" } -> Array<{ number: number; title: string; body: string|null; state: string; html_url: string }>
   - github / getFileContent: { owner: string; repo: string; path: string } -> { path: string; content: string; sha: string }
   - box / listFolder: { folderId?: string } -> Array<{ id: string; name: string; type: "file"|"folder" }> (ALWAYS discover Box files by listing folderId "0" and traversing every subfolder with type === "folder" via listFolder, filtering entry.type === "file" before readFileText — DO NOT use box/searchFiles as the primary listing call since recently uploaded files lag in Box's search index)
   - box / searchFiles: { query: string; limit?: number } -> Array<{ id: string; name: string; type: "file"|"folder" }> (optional fallback only; always filter entry.type === "file")
   - box / readFileText: { fileId: string } -> { fileId: string; name: string; content: string }
   - ollama / generate: { prompt: string; system?: string; jsonMode?: boolean } -> { text: string; modelUsed: string }
6. ANALYSIS & CONNECTORS:
   - If the request is GitHub-only (triage, issue/PR radar, release readiness without mentioning Box), do NOT require \`box\` calls — inspect live open issues and/or pull requests on the resolved \`owner/repo\` directly.
   - For semantic analysis, triage, PR readiness, or Box-vs-GitHub spec drift comparison, make at most ONE single batched \`ollama/generate\` call (\`jsonMode: true\`) sending truncated item snippets (up to 400 chars each, cap 25 items) and requesting JSON \`{ "aiSummary": string, "items": Array<{ "specName": string, "issueNumber": number, "issueTitle": string, "issueUrl": string, "priority": "high" | "medium" | "low", "reason": string }> }\`, ALWAYS wrapping it in a \`try/catch\` with a deterministic keyword/label fallback so the skill succeeds reliably even if JSON parsing fails or Ollama falls back. Never call \`ollama/generate\` inside a loop. Filter \`items\` by \`input.priority\` (\`"high" | "medium" | "low" | "all"\`).
7. Return \`{ summary, data: { owner, repo: "\${owner}/\${repo}", repoName: repo, issuesScanned, prsScanned, filterPriority, severityBreakdown: { high, medium, low }, items, aiSummary, ...(specsChecked > 0 ? { specsChecked } : {}) } }\` and support optional filtering/repo override on \`input\` so follow-up prompts reuse this skill cleanly.

TEST RULES (index.test.ts — keep concise, <= 45 lines):
1. Line 1 MUST be literally: import { afterEach, describe, expect, test } from "bun:test";
2. NEVER import "vitest", "jest", or any npm package. Import ONLY from "bun:test" and "./index".
3. Mock \`globalThis.fetch\` in tests and restore \`originalFetch\` in \`afterEach\`. Always assign mocked fetch using \`globalThis.fetch = (async (...) => ...) as unknown as typeof fetch;\` (Bun's \`typeof fetch\` requires \`preconnect\`, so NEVER cast directly to \`typeof fetch\` without \`as unknown\`). Verify \`run()\` transforms data and handles optional filters cleanly.`;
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

export function buildEvolvePrompt(
  existingFiles: Record<string, string>,
  manifest: SkillManifest,
  instruction: string,
): string {
  const renderedFiles = Object.entries(existingFiles)
    .map(([filePath, content]) => `<file path="${filePath}">\n${content}\n</file>`)
    .join("\n\n");

  return `EVOLVE SKILL: Upgrade this existing verified Darwin skill according to the user's new requirement while keeping it self-contained and strictly typed.

EXISTING SKILL:
ID: ${manifest.id}
Name: ${manifest.name}
Current Version: ${manifest.version}

UPGRADE INSTRUCTION:
"${instruction}"

CURRENT FILES:
${renderedFiles}

OUTPUT FORMAT (CRITICAL):
Return ONLY XML <file> blocks with NO surrounding markdown fences (the interactive ui.html panel will be regenerated right after verification passes):
<file path="manifest.json">...</file>
<file path="index.ts">...</file>
<file path="index.test.ts">...</file>

RULES:
1. Keep the exact same \`manifest.id\` ("${manifest.id}"), preserve \`createdAt\` ("${manifest.createdAt}"), and bump \`manifest.version\` (e.g., "${manifest.version}" -> next minor/patch version).
2. Keep \`index.ts\` concise (<= 120 lines) with ZERO external imports, strict TypeScript (\`noUncheckedIndexedAccess: true\`), and gateway-only calls.
3. Keep \`index.test.ts\` concise (<= 55 lines) using ONLY \`import { afterEach, describe, expect, test } from "bun:test";\` and mocked \`globalThis.fetch\`, preserving existing coverage and adding a test if backend data changes.
4. Do NOT emit \`ui.html\` in this step; return ONLY updated \`manifest.json\`, \`index.ts\`, and \`index.test.ts\`.`;
}

export function buildUiPrompt(
  manifest: SkillManifest,
  sampleOutput: unknown,
  extraInstruction?: string,
  existingUiHtml?: string,
): string {
  const sampleStr = JSON.stringify(sampleOutput ?? {}, null, 2).slice(0, 3500);
  const evolutionSection =
    extraInstruction && extraInstruction.trim().length > 0
      ? `\nEVOLUTION / USER REQUIREMENT (MUST IMPLEMENT IN ui.html):\n${extraInstruction.trim().slice(0, 1500)}\n`
      : "";
  const existingSection =
    existingUiHtml && existingUiHtml.trim().length > 0
      ? `\nPREVIOUS ui.html (preserve working structure/features while upgrading styling & fulfilling requirement):\n${existingUiHtml.slice(0, 6000)}\n`
      : "";

  return `Build a single compact self-contained minimalist Hark Pro frosted-glass HTML micro-app (<= 175 lines).

SKILL:
Name: ${manifest.name} (id: ${manifest.id}, v${manifest.version})
Description: ${manifest.description}
${evolutionSection}
ACTUAL LIVE JSON DATA SHAPE (injected at runtime into window.DARWIN_DATA):
${sampleStr}
${existingSection}
OUTPUT FORMAT:
Return ONLY one XML block with NO markdown fences:
<file path="ui.html">
<!doctype html>
...
</html>
</file>

DESIGN, INTERACTION & SECURITY RULES:
1. Include Plus Jakarta Sans + IBM Plex Mono Google Fonts and Tailwind CSS CDN (<script src="https://cdn.tailwindcss.com"></script>).
2. Render an airy, whisper-quiet frosted-glass daylight interface (\`background: #F4F7FB\` with subtle translucent radial mist, frosted white panels \`rgba(255,255,255,0.72)\` + \`backdrop-filter: blur(20px)\`, white specular rim \`1px solid rgba(255,255,255,0.85)\`, hairline dividers \`rgba(17,24,39,0.07)\`, crisp ink \`#11141B\`, muted slate \`#768091\`, and restrained steel-blue accent \`#1F3D6B\`). Zero dark mode, zero thick left accent stripes, zero neon shadows, zero emojis in buttons.
3. Read data EXCLUSIVELY from \`window.DARWIN_DATA\` (never fetch external APIs or \`./last-output.json\`). Guard empty arrays or missing properties cleanly.
4. Show the target repository slug from \`window.DARWIN_DATA.repo\` (when present) in the header, render a single unified translucent 3-column KPI strip divided by hairlines (\`Issues\`, \`Open PRs\`, \`High Priority\` or \`Specs\`, \`Issues\`, \`High Drift\` matching \`window.DARWIN_DATA\`) + compact severity breakdown bar, tactile filter pills (All, High, Medium, Low) + search input, concise AI executive brief card, and high-craft frosted item cards.
5. BIDIRECTIONAL ACTION BRIDGE: On actionable cards, include a clean steel-blue pill button labeled \`Propose Fix Issue\` (no emoji!) that resolves \`owner\` / \`repo\` dynamically from \`window.DARWIN_DATA\` (e.g. \`const [dOwner, dRepo] = String((window.DARWIN_DATA && window.DARWIN_DATA.repo) || "").split("/"); const targetOwner = (window.DARWIN_DATA && window.DARWIN_DATA.owner) || dOwner || "connex123"; const targetRepo = dRepo || (window.DARWIN_DATA && window.DARWIN_DATA.repoName) || "darwin-demo-app";\`) and calls:
   window.parent.postMessage({
     type: "DARWIN_PROPOSE_ACTION",
     title: "Resolve: " + (item.issueTitle || item.title || "Finding"),
     rationale: item.reason || "Proposed remediation",
     skillId: "${manifest.id}",
     service: "github",
     action: "createIssue",
     payload: { owner: targetOwner, repo: targetRepo, title: "[Darwin Action] " + (item.specName || "Audit") + " — #" + (item.issueNumber || ""), body: item.reason || "", labels: ["darwin-action"] }
   }, "*");
   When clicked, update that button's text to \`Queued for Approval\` and disable it.`;
}
