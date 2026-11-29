# DARWIN: Self-Evolving Personal OS on Fly Sprites
**Master Technical Architecture, Implementation Spec & Agent Swarm Playbook**  
**Event:** Fly.io Hacksgiving 2026 (Nov 23–29, 2026)  
**Submission Deadline:** Sunday, November 29, 2026 at 11:59 PM PST *(Monday, November 30, 2026 at 8:59 AM WAT)*  
**Target:** Grand Prize ($2,500)

---

## 1. Executive Thesis & Judging Strategy

Most Hacksgiving submissions will be thin chatbots or static Slack/GitHub wrappers with hardcoded tools. **Darwin** wins because it is **architecturally impossible without Fly Sprites** and directly showcases the real core product of every judging partner.

### Core Concept
**Darwin** is a persistent digital organism running inside a single Fly Sprite. Rather than relying on a fixed toolset, Darwin **writes, type-checks, tests, registers, and permanently installs its own CLI tools and interactive web micro-apps** directly onto its persistent Linux (`ext4`) filesystem.

When faced with a task it has never solved:
1. It queries **Pinecone** (using Pinecone's hosted inference/embeddings) to retrieve top candidate skills (`skills` namespace) and relevant historical runs (`episodes` namespace).
2. It passes the prompt, retrieved candidates, and active UI skill context to **TypeSafe AI (Jev)** — a "System One" decision model invoked via its Sprites Connector — which outputs a calibrated, probability-weighted routing decision (`REUSE_SKILL | SYNTHESIZE_NEW | CLARIFY`).
3. On `SYNTHESIZE_NEW` (cache miss), it invokes a frontier LLM (via Fly's **OpenRouter Connector**) to synthesize a self-contained TypeScript tool and test suite using resilient XML `<file>` delimiters, then runs strict **`tsc --noEmit` + Zod schema validation** and executes the tests inside an isolated subprocess (saving a local rollback snapshot in `workspace/snapshots/` or triggering a scoped Sprites Checkpoint beforehand). Once the skill runs live and produces `last-output.json`, Darwin synthesizes a compact, self-contained interactive micro-app (`ui.html`) matched to the actual output schema.
4. Once verified, it commits the skill to its persistent SQLite registry and upserts the skill signature into **Pinecone**, making follow-up invocations instant (`< 1.2s`) via **TypeSafe AI** skill selection + **Ollama Cloud** argument extraction.
5. While idle, the Sprite scales to zero. On a scheduled wake trigger (**Night Shift**), Darwin scans recent **Box** specs and **GitHub** activity through zero-credential **Sprites Connectors**, uses **Ollama Cloud** to summarize diffs and **TypeSafe AI** to classify risk (`AUTO_SAFE | NEEDS_APPROVAL | IGNORE`), drafts remediation tools in dry-run mode, and queues them for 1-click user approval.

### Judge Alignment Matrix

| Judging Partner | Core Value Prop Highlighted by Darwin | Proof Point in Live Demo |
| :--- | :--- | :--- |
| **Fly.io** *(Scott Johnston)* | Persistent Linux state (`ext4` NVMe), zero-credential **Sprites Connectors**, scale-to-zero + wake-on-HTTP Services (`sprite-env services`), and rollback snapshots (`workspace/snapshots/` or optional scoped Sprites API Connector checkpoints). | Live **Zero-Credentials Audit Panel** showing `0` API keys in `process.env` while Darwin executes self-written code against real GitHub, Box, Pinecone, Ollama, TypeSafe AI, and OpenRouter APIs. |
| **Pinecone** *(Asaf Ashirov)* | Procedural & episodic long-term memory (`skills` and `episodes` namespaces) + hosted inference/embeddings and reranking via the first-party Pinecone Connector. | Visual cache-miss (triggers tool synthesis) followed immediately by a semantic + context-aware cache-hit (`REUSE_SKILL`) executing in `< 1.2s`. |
| **Box** *(Carter Rabasa)* | Real personal document & knowledge ingestion (architecture specs, `.md`/`.txt` notes, and Box `extracted_text` representations) without exposing OAuth tokens to the VM. | Darwin reads live project specs from a Box folder and cross-references them against GitHub issues. |
| **Ollama** *(Michael Chiang)* | Fast, low-cost hosted open-weight inference via Fly's first-party **Ollama Cloud Connector** (zero VM RAM overhead, zero local daemon OOM risk) for argument extraction, log summarization, and Night Shift digest generation. | Hybrid Router indicator showing Ollama Cloud handling fast argument extraction & triage while reserving frontier models solely for complex code/UI synthesis. |
| **TypeSafe AI** *(Daniel Gafni)* | Calibrated "System One" decision model (**Jev**) invoked via Fly's first-party **TypeSafe AI Connector** for probability-weighted routing (`REUSE_SKILL \| SYNTHESIZE_NEW \| CLARIFY`) and Night Shift risk triage (`AUTO_SAFE \| NEEDS_APPROVAL \| IGNORE`). | Live Router & Night Shift badges showing exact TypeSafe AI decision probabilities (`e.g. REUSE_SKILL · p=0.94`) gating execution alongside `tsc --noEmit` + Zod verification. |
| **Apify** *(Robert-George Crupa — Optional Stretch)* | First-party **Apify Connector** to run Actors / fetch live web docs or release changelogs to cross-check against Box specs. | *(Optional)* Enriches Box-vs-GitHub spec drift checks with live external dependency release notes. |

---

## 2. Fly Sprites Native Infrastructure & Security Model

Before writing application code, configure and verify the Fly Sprite environment so every swarm builds against real platform primitives captured directly from your Sprite.

### 2.1 Zero-Credential Connector Architecture
Fly Sprites Connectors store OAuth tokens and API keys in Fly.io's control plane — **never inside the Sprite VM**.
* Every Sprite base image ships with the built-in `sprite-api-gateway` skill located at:
  * `~/.claude/skills/sprite-api-gateway/`
  * `~/.cursor/skills/sprite-api-gateway/`
  * `~/.codex/skills/sprite-api-gateway/`
  * `~/.gemini/skills/sprite-api-gateway/`
* **MANDATORY PRE-SWARM GATE (Hours 0–3):** Because local coding agents on your workstation cannot read files inside your remote Sprite, you MUST first log into your Sprite, inspect `~/.claude/skills/sprite-api-gateway/` and `sprite-env services --help`, run a 20-line throwaway smoke test confirming live responses from every Connector with zero secrets in `env`, and save the exact gateway URLs, request header conventions, and `sprite-env` CLI syntax into **`docs/SPRITE_PLATFORM.md`** before launching Swarms 1–4.
* Configure the following Connectors in the Fly.io Dashboard (`Organization -> Connectors`) and attach a deny-by-default access policy scoping them to your Sprite name prefix (e.g., `darwin-`):
  1. **GitHub** (Built-in OAuth Connector — scopes: `repo`, `read:org`)
  2. **Box** (Built-in OAuth Connector)
  3. **Pinecone** (First-party Connector — vector index host + hosted inference/embeddings)
  4. **Ollama** (First-party **Ollama Cloud Connector** — do NOT run local `ollama serve` inside the Sprite, which risks CPU latency spikes and OOM alongside `tsc` + Fastify)
  5. **OpenRouter** (First-party Connector for frontier synthesis models like Claude Sonnet 4 / Claude 3.5 Sonnet)
  6. **TypeSafe AI** (First-party Connector for **Jev** calibrated decision calls)
  7. *(Optional Stretch)* **Apify** (First-party Connector) and **Sprites API** (scoped exclusively to checkpoint creation if you choose VM-level checkpoints over local `workspace/snapshots/`).

### 2.2 Security Boundary Model (Be Exact)
Be precise in architecture and judging explanations about what enforces security at each layer:
* **True Zero-Credential Boundary (Fly Sprite microVM + Connector Gateway):** Even if generated skill code is buggy or untrusted, no raw OAuth tokens or API keys exist anywhere in `process.env` or on disk to exfiltrate.
* **Application Policy, Validation & Audit Layer (`127.0.0.1:3001`):** Darwin's localhost proxy validates every outbound action against strict Zod schemas (`ConnectorActions`), enforces `X-Darwin-Dry-Run` write blocking during Night Shift previews, emits live WebSocket `CONNECTOR_CALL` telemetry, and logs to SQLite `connector_audit`.
* **Skill Isolation Layer (`sandbox.ts` + Static AST/Import Check):** Before executing any generated `index.ts`, Darwin scans the AST/imports to reject forbidden primitives (`fs`, `child_process`, `net`, `dgram`, `eval`, `new Function`, and arbitrary external URLs outside `DARWIN_GATEWAY_URL`) and executes the skill in a stripped-env subprocess with a hard 25s timeout.
* **UI Isolation Layer (`sandbox="allow-scripts"` ONLY):** Generated micro-apps render inside an iframe **without** `allow-same-origin`, preventing generated HTML/JS from touching `window.parent` or calling `/api/approvals/:id/approve`.

### 2.3 Persistent Storage, Services & Snapshots
* **Filesystem:** Store all durable runtime artifacts under `/app/workspace/` (SQLite DB, generated skills, snapshots, execution logs). Sprites automatically persist `ext4` disk state across idle/sleep cycles.
* **Public URL & Single-Process Service:** Every Sprite exposes a public HTTPS endpoint (`https://<sprite-name>.sprites.app`). Register a **single** Node/Bun process (`packages/core/src/server.ts`) via `scripts/setup-sprite-service.sh` using `sprite-env services create darwin-os ... --http-port 8080`. That single process serves both the public `:8080` Mission Control HTTP/WS server and instantiates the internal `127.0.0.1:3001` connector proxy, ensuring `sprite-env` only has to manage one PID across scale-to-zero wakeups.
* **Snapshots / Checkpoints:** Before overwriting or running newly synthesized skills, `genesis.ts` writes a pre-execution filesystem snapshot to `workspace/snapshots/<skill-id>/<timestamp>/` (plus optional Sprites API Connector checkpoint if configured — never store a Fly API token inside the VM).

---

## 3. Monorepo Layout & Swarm Ownership Boundaries

To allow **4 parallel coding agent swarms** to work without merge conflicts or circular dependencies, directory ownership is strictly partitioned. **Zero circular imports:** `packages/connectors` depends ONLY on `packages/shared`; `packages/core` instantiates `packages/connectors` via callbacks.

```text
darwin/
├── package.json                      # Bun/pnpm workspace root
├── tsconfig.base.json                # Strict TS config (strict: true, noUncheckedIndexedAccess: true)
├── DARWIN_MASTER_PLAN.md             # This specification
├── docs/
│   └── SPRITE_PLATFORM.md            # [HOUR 0-3 CAPTURE] Exact gateway URL, headers & sprite-env output
├── packages/
│   ├── shared/                       # [SWARM 0 - LOCKED IN HOUR 1] Shared types, API & Zod contracts
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── skill.ts              # SkillManifest, SkillExecutionResult schemas
│   │       ├── connectors.ts         # Typed Connector action inputs/outputs (incl. typesafe & box)
│   │       ├── events.ts             # WebSocket telemetry event union types
│   │       ├── nightshift.ts         # NightShiftProposal & Approval schemas
│   │       └── api.ts                # REST API request/response contracts (bootstrap, prompt, source, ui)
│   │
│   ├── connectors/                   # [SWARM 1 OWNERSHIP] Pure Zero-Credential Connector Gateway lib
│   │   ├── package.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── config.ts             # Connector IDs & gateway base URL (ZERO API keys!)
│   │       ├── sprite-gateway.ts     # Low-level HTTP client to Fly Sprites Connector proxy
│   │       ├── policy.ts             # Zod validation + allowlist/dry-run guard + audit callback
│   │       ├── github.ts             # Typed GitHub actions (listIssues, listPRs, getFileContent, createIssue)
│   │       ├── box.ts                # Typed Box actions (listFolder, searchFiles, readFileText / extracted_text)
│   │       ├── pinecone.ts           # Typed Pinecone vectors + hosted inference/embeddings + rerank
│   │       ├── typesafe.ts           # TypeSafe AI (Jev) calibrated decision wrapper
│   │       ├── llm.ts                # Unified LLM interface: OpenRouter (Frontier) + Ollama Cloud (Fast)
│   │       ├── apify.ts              # Optional stretch Apify Actor runner
│   │       └── proxy-server.ts       # Pure factory: createProxyServer({ port, onAudit, onEvent }) -> 127.0.0.1:3001
│   │
│   └── core/                         # [SWARM 2 OWNERSHIP] Brain, Genesis Engine, Sandbox & Night Shift
│       ├── package.json
│       └── src/
│           ├── server.ts             # Main Fastify HTTP (:8080) + WS + static UI + starts :3001 proxy
│           ├── bus.ts                # Typed EventEmitter -> WebSocket broadcaster
│           ├── db.ts                 # SQLite persistence (skills, runs, approvals, connector_audit)
│           ├── router.ts             # Two-stage Router (Pinecone candidates + activeSkillId -> TypeSafe AI Jev -> Ollama/Genesis)
│           ├── genesis.ts            # Split XML-delimited Genesis (Core+Tests -> Heal -> Live Run -> Schema-matched UI)
│           ├── prompts.ts            # Deterministic XML-delimited code-gen & Tailwind UI system prompts
│           ├── sandbox.ts            # AST import check + stripped-env subprocess + DARWIN_RESULT_PATH + tsc gate
│           ├── skill-runner.ts       # Harness reading stdin input -> importing skill -> writing DARWIN_RESULT_PATH
│           ├── security-audit.ts     # Runtime env-var scanner proving 0 credentials inside VM
│           └── nightshift.ts         # Autonomous Box/GitHub triage + TypeSafe AI risk check + dry-run queue
│
├── apps/
│   └── web/                          # [SWARM 3 OWNERSHIP] Mission Control Dashboard
│       ├── package.json
│       ├── vite.config.ts
│       ├── tailwind.config.ts
│       └── src/
│           ├── main.tsx
│           ├── App.tsx               # 3-Pane Sci-Fi Mission Control layout
│           ├── hooks/
│           │   └── useDarwin.ts      # GET /api/bootstrap hydration + WS stream manager + API actions
│           └── components/
│               ├── HeaderBar.tsx         # Live Sprite status, Zero-Cred badge, Night Shift trigger
│               ├── CommandBar.tsx        # Prompt input (sends activeSkillId) + quick demo presets
│               ├── SkillGraph.tsx        # React Flow live topology (Core -> Connectors incl. TypeSafe -> Skills)
│               ├── GenesisFeed.tsx       # Live streaming pipeline (Pinecone -> TypeSafe/Ollama Router -> XML Code -> Test)
│               ├── DynamicCanvas.tsx     # Strictly sandbox="allow-scripts" iframe mounting /api/skills/:id/ui + code tabs
│               ├── NightShiftTab.tsx     # Morning Briefing cards with TypeSafe risk badge + 1-click Approve / Reject
│               └── SecurityDrawer.tsx    # Live env inspection & Connector audit log table
│
├── scripts/                          # [SWARM 4 OWNERSHIP] Sprite service setup, demo seeding & verification
│   ├── setup-sprite-service.sh       # Registers single-PID Fastify server via `sprite-env services create`
│   ├── seed-demo.ts                  # Populates Box (.md/.txt specs) + GitHub demo issues/PRs & verifies Connectors
│   ├── stress-test.ts                # Runs 15 automated E2E prompts (incl. short follow-up cache-hit & self-heal)
│   └── verify-zero-creds.ts          # CI assertion verifying zero secret env vars exist in Sprite
│
└── workspace/                        # Runtime persistent state (gitignored except tsconfig.skill.json & .gitkeep)
    ├── tsconfig.skill.json           # [SWARM 0] Shared fast strict TS config for generated skills (skipLibCheck: true)
    ├── darwin.db                     # SQLite database
    ├── snapshots/                    # Local rollback snapshots per skill
    └── skills/                       # Self-written, verified skills installed by Darwin
        └── <skill-id>/
            ├── manifest.json         # Validated SkillManifest
            ├── index.ts              # Executable TypeScript tool (calls 127.0.0.1:3001 gateway)
            ├── index.test.ts         # Auto-generated verification tests
            ├── ui.html               # Optional self-contained micro-app reading window.DARWIN_DATA
            └── last-output.json      # Cached latest output injected inline by GET /api/skills/:id/ui
```

---

## 4. Canonical Contracts (`packages/shared`) — LOCK FIRST

Swarm 0 must implement and build `packages/shared` (alongside `workspace/tsconfig.skill.json`) in Hour 1 before Swarms 1–3 begin. No swarm may break these interfaces without updating `packages/shared` and running workspace typechecks.

### 4.1 Skill Manifest & Execution Contract (`packages/shared/src/skill.ts`)
```typescript
import { z } from "zod";

export const ConnectorServiceSchema = z.enum([
  "github",
  "box",
  "pinecone",
  "ollama",
  "openrouter",
  "typesafe",
  "apify",
]);

export type ConnectorService = z.infer<typeof ConnectorServiceSchema>;

export const SkillManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(3).max(80),
  description: z.string().min(10).max(500), // Embedded in Pinecone for semantic recall
  version: z.string().default("1.0.0"),
  requiredConnectors: z.array(ConnectorServiceSchema),
  inputSchema: z.record(z.string(), z.unknown()), // JSON Schema for skill arguments
  hasUI: z.boolean(), // True if workspace/skills/<id>/ui.html exists
  mutatesExternalState: z.boolean().default(false), // If true, requires approval in Night Shift
  createdAt: z.string().datetime(),
  usageCount: z.number().int().nonnegative().default(0),
});

export type SkillManifest = z.infer<typeof SkillManifestSchema>;

export const SkillExecutionResultSchema = z.object({
  skillId: z.string(),
  runId: z.string(),
  success: z.boolean(),
  durationMs: z.number(),
  cacheHit: z.boolean(),
  modelUsed: z.enum(["typesafe", "ollama", "frontier", "none"]),
  summary: z.string(),
  data: z.unknown(),
  uiUrl: z.string().nullable(), // e.g. /api/skills/<id>/ui
  error: z.string().nullable(),
});

export type SkillExecutionResult = z.infer<typeof SkillExecutionResultSchema>;
```

### 4.2 Typed Connector Gateway Contract (`packages/shared/src/connectors.ts`)
Every self-generated skill talks **exclusively** to `http://127.0.0.1:3001/connector/:service/:action` with a typed JSON body.

```typescript
import { z } from "zod";

export const ConnectorActions = {
  github: {
    listRepos: z.object({ limit: z.number().int().min(1).max(50).default(10) }),
    listIssues: z.object({
      owner: z.string(),
      repo: z.string(),
      state: z.enum(["open", "closed", "all"]).default("open"),
    }),
    listPullRequests: z.object({
      owner: z.string(),
      repo: z.string(),
      state: z.enum(["open", "closed", "all"]).default("open"),
    }),
    getFileContent: z.object({
      owner: z.string(),
      repo: z.string(),
      path: z.string(),
    }),
    createIssue: z.object({
      owner: z.string(),
      repo: z.string(),
      title: z.string(),
      body: z.string(),
      labels: z.array(z.string()).optional(),
    }),
  },
  box: {
    listFolder: z.object({ folderId: z.string().default("0") }),
    searchFiles: z.object({ query: z.string().min(1), limit: z.number().default(10) }),
    // Reads UTF-8 text directly for .md/.txt/.json, or Box `extracted_text` representation for PDFs/docs
    readFileText: z.object({ fileId: z.string() }),
    uploadTextFile: z.object({
      folderId: z.string().default("0"),
      fileName: z.string(),
      content: z.string(),
    }),
  },
  ollama: {
    generate: z.object({
      prompt: z.string(),
      system: z.string().optional(),
      jsonMode: z.boolean().default(false),
    }),
  },
  typesafe: {
    decide: z.object({
      task: z.string(),
      context: z.record(z.string(), z.unknown()),
      choices: z.array(z.string()).min(2),
    }),
  },
  apify: {
    runActorSync: z.object({
      actorId: z.string(),
      input: z.record(z.string(), z.unknown()),
      maxItems: z.number().int().min(1).max(25).default(5),
    }),
  },
} as const;
```

### 4.3 Real-Time WebSocket Telemetry Contract (`packages/shared/src/events.ts`)
Every step inside Darwin emits structured events over `ws://<host>/ws` so Mission Control updates live with zero polling.

```typescript
import { z } from "zod";
import { ConnectorServiceSchema } from "./skill";

export const TelemetryEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("RUN_STARTED"),
    runId: z.string(),
    prompt: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("MEMORY_QUERY"),
    runId: z.string(),
    query: z.string(),
    topScore: z.number(),
    matchedSkillId: z.string().nullable(),
    candidateIds: z.array(z.string()).optional(),
    cacheHit: z.boolean(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("ROUTER_DECISION"),
    runId: z.string(),
    engine: z.enum(["typesafe", "ollama", "frontier"]),
    modelName: z.string(),
    decision: z.string().optional(),
    confidence: z.number().min(0).max(1).optional(),
    reason: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("GENESIS_STAGE"),
    runId: z.string(),
    skillId: z.string(),
    stage: z.enum(["PLAN", "CODE", "TYPECHECK", "TEST", "HEAL", "UI", "REGISTER", "FAILED"]),
    attempt: z.number().int().min(1).max(3),
    message: z.string(),
    codePreview: z.string().optional(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("CONNECTOR_CALL"),
    runId: z.string().nullable(),
    service: ConnectorServiceSchema,
    action: z.string(),
    status: z.enum(["PENDING", "OK", "BLOCKED", "ERROR"]),
    latencyMs: z.number().optional(),
    credentialsInVm: z.literal(0),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("SKILL_REGISTERED"),
    skillId: z.string(),
    name: z.string(),
    hasUI: z.boolean(),
    requiredConnectors: z.array(ConnectorServiceSchema),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("UI_MOUNT"),
    runId: z.string(),
    skillId: z.string(),
    url: z.string(), // e.g. /api/skills/:id/ui?runId=<runId>
    title: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("NIGHTSHIFT_PROPOSAL"),
    proposalId: z.string(),
    title: z.string(),
    rationale: z.string(),
    skillId: z.string(),
    riskClass: z.enum(["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"]).optional(),
    confidence: z.number().min(0).max(1).optional(),
    status: z.enum(["PENDING_APPROVAL", "APPROVED", "REJECTED", "EXECUTED"]),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("RUN_COMPLETED"),
    runId: z.string(),
    success: z.boolean(),
    durationMs: z.number(),
    summary: z.string(),
    timestamp: z.string(),
  }),
]);

export type TelemetryEvent = z.infer<typeof TelemetryEventSchema>;
```

### 4.4 HTTP REST API Contract (`packages/shared/src/api.ts`)
Locking the REST contracts in Swarm 0 guarantees Swarms 2, 3, and 4 integrate cleanly on Day 2:

```typescript
import { z } from "zod";
import { ConnectorServiceSchema, SkillExecutionResultSchema, SkillManifestSchema } from "./skill";

export const PromptRequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  activeSkillId: z.string().regex(/^[a-z0-9-]+$/).optional(),
  forceGenesis: z.boolean().optional(),
});

export type PromptRequest = z.infer<typeof PromptRequestSchema>;

export const ApprovalRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  rationale: z.string(),
  skillId: z.string(),
  dryRunPreview: z.string(),
  riskClass: z.enum(["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"]).default("NEEDS_APPROVAL"),
  confidence: z.number().min(0).max(1).nullable(),
  status: z.enum(["PENDING_APPROVAL", "APPROVED", "REJECTED", "EXECUTED"]),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});

export type ApprovalRecord = z.infer<typeof ApprovalRecordSchema>;

export const BootstrapResponseSchema = z.object({
  spriteHost: z.string(),
  activeConnectors: z.array(ConnectorServiceSchema),
  skills: z.array(SkillManifestSchema),
  recentRuns: z.array(SkillExecutionResultSchema),
  approvals: z.array(ApprovalRecordSchema),
  stats: z.object({
    skillsInstalled: z.number().int().nonnegative(),
    pineconeVectors: z.number().int().nonnegative(),
    ollamaCalls: z.number().int().nonnegative(),
    typesafeCalls: z.number().int().nonnegative(),
    frontierCalls: z.number().int().nonnegative(),
  }),
});

export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>;

export const SkillSourceResponseSchema = z.object({
  manifest: SkillManifestSchema,
  indexTs: z.string(),
  testTs: z.string(),
  uiHtml: z.string().nullable(),
  lastOutput: z.unknown(),
});

export type SkillSourceResponse = z.infer<typeof SkillSourceResponseSchema>;
```

**Canonical HTTP Endpoints (`packages/core/src/server.ts` on `:8080`):**
* `GET /api/bootstrap` -> `BootstrapResponse` (hydrates Mission Control on page load or cold-wake)
* `POST /api/prompt` -> `PromptRequest` -> `SkillExecutionResult`
* `GET /api/skills/:id/source` -> `SkillSourceResponse` (powers code/test inspection tabs)
* `GET /api/skills/:id/ui` -> `text/html` serving `ui.html` with `<script>window.DARWIN_DATA = ...;</script>` injected inline so the iframe works strictly with `sandbox="allow-scripts"`
* `GET /api/security-audit` -> sanitized env var keys (`0` credentials) + recent `connector_audit` rows
* `POST /api/nightshift/trigger` -> triggers Night Shift triage & returns newly queued proposals
* `GET /api/approvals`, `POST /api/approvals/:id/approve`, `POST /api/approvals/:id/reject`
* `WS /ws` -> streams `TelemetryEvent`

### 4.5 SQLite Schema (`workspace/darwin.db`)
```sql
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  has_ui INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  prompt TEXT NOT NULL,
  skill_id TEXT,
  cache_hit INTEGER NOT NULL DEFAULT 0,
  model_used TEXT NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER,
  result_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  planned_action_json TEXT NOT NULL,
  dry_run_preview TEXT NOT NULL,
  risk_class TEXT NOT NULL DEFAULT 'NEEDS_APPROVAL',
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS connector_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT,
  service TEXT NOT NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  latency_ms INTEGER,
  payload_summary TEXT,
  created_at TEXT NOT NULL
);
```

---

## 5. Deep-Dive Subsystem Specifications

### 5.1 Swarm 1 — Zero-Credential Connector Gateway (`packages/connectors`)
* **Primary Rule:** Raw third-party API tokens MUST NEVER exist in `.env`, code, or `process.env`. All external API calls route through the Fly Sprites Connector Gateway URL documented in `docs/SPRITE_PLATFORM.md`.
* **No Core Dependency:** `packages/connectors` MUST NOT import from `packages/core` or manage SQLite directly. Instead, `proxy-server.ts` exports `createProxyServer({ port, onAudit, onEvent })`, and `packages/core/src/server.ts` passes callbacks that write to SQLite and broadcast WebSocket events.
* **Local Proxy (`proxy-server.ts`):** Binds strictly to `127.0.0.1:3001`. Exposes `POST /connector/:service/:action`.
  1. Validates `:service` and `:action` against `ConnectorActions` in `@darwin/shared`.
  2. Rejects any invalid payload with HTTP `400` and invokes `onEvent` with `CONNECTOR_CALL { status: "BLOCKED" }`.
  3. Checks write-guard: if `X-Darwin-Dry-Run: true` is present and the action mutates state (`createIssue`, `uploadTextFile`), intercepts the call, logs a simulated preview, and returns `{ dryRun: true, preview }`.
  4. Forwards the validated call through `sprite-gateway.ts` to the Fly Sprites Connector endpoint.
  5. Records latency and invokes `onAudit` + `onEvent`.
* **Pinecone Wrapper (`pinecone.ts`):**
  * Uses Pinecone's hosted inference/embedding endpoint via the Pinecone Connector (eliminating any separate embedding API key or local model).
  * Namespace `skills`: stores `{ id: skillId, values: embedding, metadata: { name, description, hasUI, requiredConnectors } }`.
  * Namespace `episodes`: stores compressed summaries of past user runs and Night Shift observations so Darwin builds contextual personal memory over time.
* **TypeSafe AI Wrapper (`typesafe.ts`):**
  * Calls Fly's **TypeSafe AI Connector** (`Jev` model) with `{ task, context, choices }` and returns `{ selectedChoice, probabilities, latencyMs }` for calibrated routing and Night Shift risk classification.
* **Box Wrapper (`box.ts`):**
  * Explicitly handles UTF-8 text reads for `.md`/`.txt`/`.json` files and uses Box's `extracted_text` representation when reading PDF/rich documents (with clean error handling if an extraction isn't ready yet).
* **Hybrid LLM Wrapper (`llm.ts`):**
  * `callOllama(prompt, options)`: calls Fly's **Ollama Cloud Connector** for fast triage, structured JSON argument extraction for cache-hit skills, and Night Shift digest generation.
  * `callFrontier(prompt, options)`: calls Fly's **OpenRouter Connector** (`anthropic/claude-sonnet-4` or `anthropic/claude-3.5-sonnet`) strictly for Tool Genesis code/UI synthesis and self-healing retries.

### 5.2 Swarm 2 — Cognitive Core, Genesis Engine & Sandbox (`packages/core`)

#### Two-Stage Hybrid Routing Logic (`router.ts`)
Why two stages? Raw cosine similarity on short follow-up prompts (e.g., *"filter by high-priority drift"* right after generating a Box-vs-GitHub drift tracker) often drops to `0.55–0.70`, causing unwanted cache misses if gated by a rigid `0.82` cosine cutoff.
1. Receive `POST /api/prompt` with `{ prompt, activeSkillId?, forceGenesis? }`.
2. Query **Pinecone** (`namespace: "skills"`, `topK: 3`, calibrated candidate floor e.g. `>= 0.58`, plus always include `activeSkillId`'s manifest if present in SQLite). Emit `MEMORY_QUERY`.
3. **Stage 1 Decision (`TypeSafe AI Jev`, with Ollama JSON fallback):**
   * If `!forceGenesis` and at least one candidate (or `activeSkillId`) exists, ask **TypeSafe AI (`decide`)** to choose among `["REUSE_SKILL:<id>", ..., "SYNTHESIZE_NEW"]` given `{ prompt, activeSkillId, candidates }`.
   * Emit `ROUTER_DECISION { engine: "typesafe", decision, confidence }`.
4. **Branch A — Instant Recall (`REUSE_SKILL`):**
   * Emit `ROUTER_DECISION { engine: "ollama", reason: "Extracting typed arguments for cached skill" }`.
   * Ask **Ollama Cloud** (JSON mode) to map `{ prompt, activeSkillId }` onto `manifest.inputSchema`.
   * Execute `workspace/skills/<id>/index.ts` inside `sandbox.ts`.
   * Increment `usage_count` in SQLite. Target wall-clock latency: **< 1.2 seconds**.
5. **Branch B — Tool Genesis (`SYNTHESIZE_NEW` or `forceGenesis`):**
   * Emit `ROUTER_DECISION { engine: "frontier", reason: "No matching skill selected; synthesizing new verified tool" }`.
   * Invoke `genesis.ts`.

#### Resilient Split Genesis Loop (`genesis.ts` & `prompts.ts`)
Do **not** ask the LLM to stuff `index.ts`, `index.test.ts`, and `ui.html` inside a single JSON string (JSON escaping breaks frequently on TypeScript/HTML, and 4k+ output tokens blow past a 20s latency budget). Instead, use **XML `<file path="...">...</file>` blocks**:
1. **Call 1 — Core Plan, Tool & Tests (`~8–12s`):**
   * Frontier LLM outputs:
     * `<file path="manifest.json">...</file>` (validated with `SkillManifestSchema`)
     * `<file path="index.ts">...</file>` (exports `run(input: unknown): Promise<{ summary: string; data: unknown }>` calling ONLY `${DARWIN_GATEWAY_URL}/connector/:service/:action`)
     * `<file path="index.test.ts">...</file>` (tests schema parsing & data transformations with mocked gateway responses)
   * Emit `GENESIS_STAGE` (`PLAN` -> `CODE`) with streaming `codePreview` snippets.
2. **Snapshot, Typecheck & Test Gate (`TYPECHECK` -> `TEST` -> `HEAL` up to 3x):**
   * Write files to `workspace/skills/<skill-id>/` (after saving any prior version to `workspace/snapshots/`).
   * Run `tsc --noEmit -p workspace/tsconfig.skill.json` (plus skill file inclusion) so compiler checks run fast with explicit runtime types (`skipLibCheck: true`).
   * Run `index.test.ts` inside `sandbox.ts`.
   * On failure, capture exact `stdout`/`stderr`, emit `GENESIS_STAGE { stage: "HEAL" }`, and feed compiler/test output back to Frontier LLM to patch the failing `<file>` blocks.
3. **Register & Live Execute (`REGISTER`):**
   * Save manifest to SQLite `skills` table and upsert skill embedding into **Pinecone**.
   * Emit `SKILL_REGISTERED`.
   * Execute `index.ts` live against real Sprites Connectors and persist `workspace/skills/<skill-id>/last-output.json`.
4. **Call 2 — Schema-Matched Micro-App UI (`UI`, if `hasUI === true`):**
   * Pass the skill name + the **actual `last-output.json` schema/sample** to the Frontier LLM (or fast template call) to output `<file path="ui.html">...</file>`.
   * Because the UI prompt sees the real keys returned by `index.ts`, `ui.html` never breaks on mismatched property names!
   * `ui.html` MUST be dark-mode, self-contained HTML + Tailwind CDN, reading data solely from `window.DARWIN_DATA` (injected inline by `GET /api/skills/:id/ui`).
   * Emit `UI_MOUNT { url: "/api/skills/<id>/ui?runId=..." }`.

#### Isolated Subprocess Sandbox & Runner (`sandbox.ts` + `skill-runner.ts`)
* **Static AST/Import Pre-Flight Check:** Before spawning, scan `index.ts` and disallow imports/references to `fs`, `node:fs`, `child_process`, `node:child_process`, `net`, `dgram`, `http.createServer`, `eval`, `new Function`, and external `fetch(...)` URLs that do not start with `DARWIN_GATEWAY_URL`.
* **Runner Harness (`skill-runner.ts`):** `index.ts` exports `run(input: unknown)`, so `sandbox.ts` spawns `skill-runner.ts` with:
  ```typescript
  env: {
    PATH: process.env.PATH,
    DARWIN_GATEWAY_URL: "http://127.0.0.1:3001",
    DARWIN_RUN_ID: runId,
    DARWIN_DRY_RUN: isDryRun ? "true" : "false",
    DARWIN_RESULT_PATH: resultTempFilePath,
  }
  ```
  * Input arguments are written to `stdin` (avoiding OS `argv` length limits).
  * `skill-runner.ts` writes the returned JSON strictly to `DARWIN_RESULT_PATH` — **never `stdout`**, so `console.log()` calls inside LLM-generated skills can never corrupt JSON parsing!
  * Hard execution timeout of `25_000ms`.

#### The Night Shift Daemon (`nightshift.ts`)
* Triggered via `POST /api/nightshift/trigger` (invoked by an external cron ping waking the scaled-to-zero Sprite overnight, OR clicked manually in Mission Control during the demo).
* **Workflow:**
  1. Calls **Box** (`listFolder` + `readFileText`) and **GitHub** (`listIssues`, `listPullRequests`) through the Connector Gateway.
  2. Feeds the lightweight diff summary to **Ollama Cloud** to spot concrete friction (e.g., *"Box `auth-spec.md` deprecates legacy session cookies, contradicting 2 open GitHub issues"*).
  3. Calls **TypeSafe AI (`decide`)** with `choices: ["AUTO_SAFE", "NEEDS_APPROVAL", "IGNORE"]` to get calibrated risk classification + confidence.
  4. If actionable (`AUTO_SAFE` or `NEEDS_APPROVAL`), runs **Tool Genesis** in `dryRun: true` mode (`X-Darwin-Dry-Run: true`) to synthesize/run a remediation tool and capture a safe dry-run preview without mutating GitHub or Box.
  5. Persists a `PENDING_APPROVAL` card in SQLite `approvals` and emits `NIGHTSHIFT_PROPOSAL`.
  6. Clicking **Approve** (`POST /api/approvals/:id/approve`) re-executes the action with `dryRun: false` and marks it `EXECUTED`.

### 5.3 Swarm 3 — Mission Control Dashboard (`apps/web`)
Design aesthetic: **High-craft obsidian dark mode** (`#09090B` background, `#18181B` panels, `#27272A` borders, emerald `#10B981` for verified/zero-cred states, cyan `#06B6D4` for Pinecone/Ollama/TypeSafe fast paths, violet `#8B5CF6` for Frontier Genesis). Must be razor-sharp at `1440x900` and `1920x1080` for a 60-second screen-capture demo.

**Hydration & State (`useDarwin.ts`):**
* Calls `GET /api/bootstrap` immediately on mount so refreshing or cold-waking the Sprite restores all installed skills, counters, recent runs, and pending Night Shift approvals before subscribing to `WS /ws`.

**Layout (3-Zone Command Deck):**
1. **Top Header Bar (`HeaderBar.tsx`):**
   * Left: **DARWIN OS** logo + Sprite hostname pill (`darwin-os.sprites.app`).
   * Center: Live counters — `Skills Installed`, `Pinecone Vectors`, `TypeSafe / Ollama Calls`, `Frontier Calls`.
   * Right: Bright emerald shield badge **`0 CREDENTIALS IN VM`** (clickable -> opens `SecurityDrawer.tsx` showing live `process.env` keys & Connector audit log) + **`Simulate Night Shift`** button.
2. **Left Pane (40% width) — Brain & Live Feed:**
   * **Top half (`SkillGraph.tsx`):** Interactive React Flow graph showing:
     * Center Node: **Darwin Core**
     * Left Ring: Connected **Sprites Connectors** (GitHub, Box, Pinecone, Ollama, TypeSafe AI, OpenRouter) — edges animate brightly in real time whenever `CONNECTOR_CALL` fires!
     * Right Ring: Dynamically spawning **Installed Skill Nodes** — new nodes pop in with a glow animation on `SKILL_REGISTERED`.
   * **Bottom half (`GenesisFeed.tsx`):** Real-time stepper log showing `MEMORY_QUERY` (top Pinecone score + candidates), `ROUTER_DECISION` (TypeSafe AI probability pill + Ollama/Frontier badge), streaming XML code previews during `GENESIS_STAGE`, and green `tsc + tests passed` badges.
3. **Right Pane (60% width) — Dynamic Canvas & Night Shift:**
   * Tab 1: **Live Micro-App Canvas (`DynamicCanvas.tsx`):**
     * **CRITICAL SECURITY RULE:** Mount `/api/skills/:id/ui?runId=...` inside an iframe with **`sandbox="allow-scripts"` ONLY** — **NEVER** include `allow-same-origin`.
     * Toolbar displays execution latency (`e.g. 640ms · Pinecone + TypeSafe Hit`), plus tabs fetching `GET /api/skills/:id/source` to inspect `index.ts` and `index.test.ts`.
   * Tab 2: **Night Shift Briefing (`NightShiftTab.tsx`):** Shows autonomous overnight discoveries with TypeSafe AI risk/confidence badges, dry-run diff previews, and **1-Click Approve & Execute** / **Dismiss** buttons.
4. **Bottom Dock (`CommandBar.tsx`):**
   * Natural language prompt input (automatically attaches `activeSkillId` when a skill is active in the canvas) + 3 quick-trigger demo preset chips.

---

## 6. Copy-Paste System Prompts for Your 4 Parallel Agent Swarms

First complete the **Hours 0–3 Sprite Gate** (`docs/SPRITE_PLATFORM.md`), run **Swarm 0** (~20 minutes) to scaffold the repo and lock `packages/shared`, then launch **Swarms 1, 2, 3, and 4 simultaneously**.

### Swarm 0 Prompt — Repo Bootstrap & Shared Contracts
> **Role:** Principal Systems Architect.  
> **Task:** Initialize the `darwin` TypeScript monorepo using Bun (or Node 22 + pnpm workspaces) according to `DARWIN_MASTER_PLAN.md`.  
> **Deliverables:**
> 1. Create root `package.json`, `tsconfig.base.json` (strict mode, `noUncheckedIndexedAccess: true`), `workspace/tsconfig.skill.json` (`skipLibCheck: true` + explicit Node/Bun global types for fast skill compilation), and directories `docs`, `packages/shared`, `packages/connectors`, `packages/core`, `apps/web`, `scripts`, `workspace/skills`, `workspace/snapshots`.
> 2. Implement ALL Zod schemas and exported types in `packages/shared/src/{skill,connectors,events,nightshift,api,index}.ts` exactly as specified in Section 4 of `DARWIN_MASTER_PLAN.md`.
> 3. Verify `packages/shared` builds cleanly with zero TypeScript errors.
> 4. Commit to `main` so Swarms 1–4 can branch immediately.

### Swarm 1 Prompt — Zero-Credential Connector Gateway (`packages/connectors`)
> **Role:** Infrastructure & Security Engineer. You own ONLY `packages/connectors/`. Do NOT edit other directories and do NOT import from `packages/core`.  
> **Context:** Read `docs/SPRITE_PLATFORM.md` and `DARWIN_MASTER_PLAN.md` Sections 2, 4, and 5.1.  
> **Deliverables:**
> 1. Implement `sprite-gateway.ts` using the exact gateway URL and headers documented in `docs/SPRITE_PLATFORM.md`, ensuring ZERO raw API keys exist in code or `process.env`.
> 2. Implement typed wrappers for `github.ts`, `box.ts` (supporting UTF-8 `.md`/`.txt` reads and Box `extracted_text` representation), `pinecone.ts` (vectors + Pinecone hosted inference/embeddings), `typesafe.ts` (TypeSafe AI `Jev` `decide` endpoint), and `llm.ts` (OpenRouter Connector for Frontier models + Ollama Cloud Connector for fast inference). Optionally add `apify.ts`.
> 3. Implement `policy.ts` validating every action against `ConnectorActions` from `@darwin/shared` and enforcing `X-Darwin-Dry-Run` write blocking on `createIssue` and `uploadTextFile`.
> 4. Implement `proxy-server.ts` exporting `createProxyServer({ port, onAudit, onEvent })` listening on `127.0.0.1:3001/connector/:service/:action` with callback hooks (no direct SQLite or core imports).
> 5. Add a `CONNECTOR_TEST_MODE=mock` fallback strictly for local unit tests, defaulting to live Sprites Connectors in production.
> 6. Write integration tests verifying all Connector calls succeed and `Object.keys(process.env)` contains zero secret tokens.

### Swarm 2 Prompt — Cognitive Core, Genesis Engine & Night Shift (`packages/core`)
> **Role:** AI Systems & Runtime Engineer. You own ONLY `packages/core/`. Consume `@darwin/shared` and `@darwin/connectors`.  
> **Context:** Read `DARWIN_MASTER_PLAN.md` Sections 4 and 5.2.  
> **Deliverables:**
> 1. Implement `db.ts` (SQLite tables: `skills`, `runs`, `approvals`, `connector_audit`).
> 2. Implement `bus.ts` broadcasting `TelemetryEvent` over Fastify WebSockets (`/ws`).
> 3. Implement `router.ts`: query Pinecone (`topK: 3`, calibrated floor e.g. `>= 0.58`) + include `activeSkillId`, then invoke TypeSafe AI (`decide`) to pick `REUSE_SKILL:<id>` vs `SYNTHESIZE_NEW`, followed by Ollama Cloud argument extraction on cache hits (`< 1.2s`).
> 4. Implement `genesis.ts` and `prompts.ts` using XML `<file path="...">` delimiters: Call 1 generates `manifest.json`, `index.ts`, and `index.test.ts`; run `tsc --noEmit -p workspace/tsconfig.skill.json` + test suite + up to 3 self-healing retries + snapshot backup to `workspace/snapshots/`; execute live against Connectors to produce `last-output.json`; Call 2 generates compact dark-mode `ui.html` matched to `last-output.json` reading `window.DARWIN_DATA`.
> 5. Implement `sandbox.ts` + `skill-runner.ts`: static AST/import check blocking `fs`/`child_process`/`net`/`eval`/non-gateway URLs, stripped `env` (`PATH`, `DARWIN_GATEWAY_URL`, `DARWIN_RUN_ID`, `DARWIN_DRY_RUN`, `DARWIN_RESULT_PATH`), `stdin` input passing, `DARWIN_RESULT_PATH` output reading (immune to `console.log` noise), and 25s timeout.
> 6. Implement `security-audit.ts`, `nightshift.ts` (using Ollama diff summaries + TypeSafe AI `AUTO_SAFE | NEEDS_APPROVAL | IGNORE` triage + dry-run synthesis), and `server.ts` on `:8080` instantiating `createProxyServer` on `:3001`, serving all REST routes in `packages/shared/src/api.ts` (including inline `window.DARWIN_DATA` injection in `GET /api/skills/:id/ui`), `/ws`, and `apps/web/dist`.

### Swarm 3 Prompt — Mission Control Dashboard (`apps/web`)
> **Role:** Staff Frontend & Design Engineer. You own ONLY `apps/web/`. Consume `@darwin/shared`.  
> **Context:** Read `DARWIN_MASTER_PLAN.md` Sections 4.3, 4.4, and 5.3. Build an obsidian dark-mode sci-fi Mission Control dashboard using React, Vite, Tailwind CSS, React Flow (`@xyflow/react`), and Lucide icons.  
> **Deliverables:**
> 1. Build `useDarwin.ts` hydrating from `GET /api/bootstrap` on mount and connecting to `/ws` with auto-reconnect, live event buffer, active skill tracking (`activeSkillId`), and approval queue state.
> 2. Build `SkillGraph.tsx` using React Flow: central Darwin node connected to the Sprites Connector nodes on the left (GitHub, Box, Pinecone, Ollama, TypeSafe AI, OpenRouter) and dynamically spawned Skill nodes on the right. Animate edges when `CONNECTOR_CALL` fires.
> 3. Build `GenesisFeed.tsx` showing Pinecone candidate scores, TypeSafe AI decision + probability badges, Ollama/Frontier router pills, streaming XML code previews, and green `tsc + tests passed` badges.
> 4. Build `DynamicCanvas.tsx` mounting `/api/skills/:id/ui?runId=...` in an iframe strictly using **`sandbox="allow-scripts"`** (NEVER add `allow-same-origin`), plus a toolbar with latency/cache-hit badge and `index.ts` / `index.test.ts` inspection tabs backed by `GET /api/skills/:id/source`.
> 5. Build `NightShiftTab.tsx`, `SecurityDrawer.tsx` (`0 CREDENTIALS IN VM`), and `CommandBar.tsx` (passing `activeSkillId` on follow-up prompts).
> 6. Ensure layout is crisp and clutter-free at `1440x900` and `1920x1080`.

### Swarm 4 Prompt — Demo Workspace, Service Setup & Verification (`scripts/`)
> **Role:** QA, Reliability & Demo Engineer. You own ONLY `scripts/`.  
> **Context:** Read `docs/SPRITE_PLATFORM.md` and `DARWIN_MASTER_PLAN.md` Sections 2, 5.2, and 7.  
> **Deliverables:**
> 1. Create `scripts/setup-sprite-service.sh` registering Darwin's single-PID `server.ts` on HTTP port `8080` via `sprite-env services create` for automatic scale-to-zero cold-wake.
> 2. Create `scripts/seed-demo.ts` populating:
>    * A GitHub repo (`darwin-demo-app`) with 6 realistic open issues (some contradicting Box specs) and 2 open PRs.
>    * A Box folder (`Darwin Specs`) with 3 clean `.md`/`.txt` architecture specs (`auth-spec.md`, `billing-v2.md`, `q4-roadmap.md`) + 2 messy notes that intentionally drift from the GitHub issues.
> 3. Create `scripts/stress-test.ts` running 15 diverse prompts against `/api/prompt` verifying: (a) Tool Genesis with `ui.html`, (b) follow-up prompt like *"filter by high-priority drift"* hitting the cached skill via Pinecone + TypeSafe AI + Ollama in `< 1.5s`, (c) intentional compile-error self-healing, (d) blocked invalid Connector call / AST violation, and (e) Night Shift dry-run -> 1-click approve flow. Also empirically verify Pinecone candidate floor calibration.
> 4. Create `scripts/verify-zero-creds.ts` asserting no known secret patterns (`ghp_`, `sk-`, `pcsk_`, `Bearer`, `FLY_API_TOKEN`) exist in `process.env` or `workspace/skills/`.

---

## 7. Hour-by-Hour Execution Schedule & Cut-List (Thu Nov 26 – Sun Nov 29 PST)

Current clock: **Thursday, Nov 26 (morning WAT)** -> Deadline: **Sunday, Nov 29, 11:59 PM PST (Monday, Nov 30, 8:59 AM WAT)** (~100 hours remaining).

### Day 1 — Thursday, Nov 26: Platform Gate, Contracts & Connectors
* **Hours 0–3 (MANDATORY GO/NO-GO GATE):**
  * Create Fly.io Sprite (`darwin-os`).
  * Inspect `~/.claude/skills/sprite-api-gateway/` and `sprite-env services --help`.
  * Configure GitHub, Box, Pinecone, Ollama Cloud, OpenRouter, and TypeSafe AI Connectors in Fly Dashboard with a strict `darwin-` access policy.
  * Run a 20-line throwaway smoke test proving live calls to all 6 Connectors with `0` env secrets, and verify a hello-world HTTP server wakes cleanly on `https://<sprite>.sprites.app`.
  * Save all exact endpoints, headers, and CLI flags to `docs/SPRITE_PLATFORM.md`. **Do not launch Swarms 1–4 until this gate passes.**
* **Hours 3–5:** Run **Swarm 0** to scaffold monorepo, `workspace/tsconfig.skill.json`, and lock `packages/shared` (including `api.ts`).
* **Hours 5–16:** Launch **Swarms 1, 2, 3, and 4 in parallel**.
* **Milestone Check (End of Day 1):** Swarm 1 passes live Connector tests against GitHub, Box, Pinecone, Ollama Cloud, TypeSafe AI, and OpenRouter with `0` secrets in VM.

### Day 2 — Friday, Nov 27: Vertical Slice (End-to-End Tool Genesis)
* **Hours 16–28:** Swarm 2 completes `router.ts`, `genesis.ts`, `sandbox.ts`, `skill-runner.ts`, and `server.ts`. Swarm 3 completes Mission Control dashboard against live `/api/bootstrap` + `/ws`.
* **Hours 28–36:** **First Full Integration Merge.** Type a prompt in Mission Control -> Watch Pinecone miss + TypeSafe AI `SYNTHESIZE_NEW` -> Watch Frontier write XML-delimited code -> Watch `tsc` & tests pass -> Watch live run + schema-matched `ui.html` mount in `sandbox="allow-scripts"` iframe -> Send follow-up *"filter by high-priority drift"* -> Watch TypeSafe AI `REUSE_SKILL` + Ollama execute in `< 1.2s`.
* **Milestone Check (End of Day 2):** Core evolution + follow-up recall loop works end-to-end on the live `*.sprites.app` URL.

### Day 3 — Saturday, Nov 28: Night Shift, Hardening & Scope Check
* **Hours 36–48:** Complete **Night Shift** (`nightshift.ts` + `NightShiftTab.tsx`), `SecurityDrawer.tsx`, and `scripts/setup-sprite-service.sh`.
* **Hours 48–60:** Run **Swarm 4** (`seed-demo.ts`, `stress-test.ts`, `verify-zero-creds.ts`). Calibrate Pinecone candidate floor and harden `prompts.ts` against malformed `ui.html` or mismatched output keys.
* **Saturday Evening Scope Cut-List (if behind schedule):**
  * **Cuttable without hurting demo impact:** Apify stretch connector, fancy React Flow edge particle animations, and LLM-authored custom unit-test mocks (can replace with a deterministic standard test harness + Zod output schema validation if self-healing spends too many retries on test mocks).
  * **NEVER CUT:** Live Genesis -> working micro-app, fast follow-up cache hit (`< 1.5s`), Night Shift dry-run -> 1-click approve, and the `0 CREDENTIALS IN VM` audit drawer.
* **Milestone Check (End of Day 3):** 15/15 stress tests passing. Zero crashes. Feature freeze begins.

### Day 4 — Sunday, Nov 29: Cold-Wake Test, 60-Second Demo & Early Submission
* **Hours 60–72:** UI visual polish and typography check at 1080p. Let the Sprite go idle/scale-to-zero, hit `https://<sprite>.sprites.app`, and verify `sprite-env` auto-starts `server.ts` cleanly with SQLite and installed skills intact.
* **Hours 72–84:** Record the **60-Second Winning Demo Video** (1080p, crisp voiceover, zero dead air):
  * **0:00–0:10 (Hook):** *"Every AI agent has fixed tools. Darwin lives on a Fly Sprite and writes its own OS."* Flash Mission Control + **`0 CREDENTIALS IN VM`** audit drawer.
  * **0:10–0:32 (Live Genesis):** Type: *"Cross-reference my specs in Box against open GitHub issues, detect spec drift, and build an interactive drift tracker."* Show Pinecone miss -> TypeSafe AI `SYNTHESIZE_NEW` -> Frontier coding live -> `tsc + tests` green check -> **Interactive Drift Tracker micro-app pops onto screen live.**
  * **0:32–0:46 (Instant Evolution):** Type follow-up: *"Filter to high-priority drift only."* Show **Pinecone candidate match + TypeSafe AI `REUSE_SKILL` (`p=0.94`) -> Ollama fast arg extraction -> executes in 0.6s with zero code generation.**
  * **0:46–0:60 (Night Shift & Close):** Click **Night Shift Briefing** -> Show overnight Box/GitHub discovery triaged by TypeSafe AI (`NEEDS_APPROVAL`) and drafted while scaled to zero -> Click **Approve** -> Connector safely executes write action on GitHub. Close with repo link + live Sprite URL.
* **Hours 84–90 (Buffer before Midnight PST):**
  1. Push clean GitHub repo with crisp `README.md` (architecture diagram, live demo GIF, setup instructions, explicit list of Fly Sprites Connectors used).
  2. Post demo video on X and/or LinkedIn tagging `@flydotio`.
  3. Submit code link, demo link, and tight 2-sentence pitch on `https://fly.io/hacksgiving/` at least **6 hours before deadline**.

---

## 8. Critical Anti-Failure Guardrails (Read Before Launching Swarms)

1. **Enforce Gateway-Only Calls + AST Import Allowlist.** Generated `index.ts` files must ONLY call `${DARWIN_GATEWAY_URL}/connector/:service/:action`. Reject `fs`, `child_process`, `net`, `dgram`, `eval`, `new Function`, and arbitrary URLs in `sandbox.ts` before execution.
2. **Never Pair `allow-same-origin` with `allow-scripts` in the UI Iframe.** Always mount `/api/skills/:id/ui` using `sandbox="allow-scripts"` ONLY, with `window.DARWIN_DATA` injected inline by the server (`GET /api/skills/:id/ui`). This prevents generated micro-app scripts from touching `window.parent` or invoking `/api/approvals/:id/approve`.
3. **Never JSON-Encode Entire Code/HTML Files or Blind-Generate UI.** Use XML `<file path="...">...</file>` blocks in `prompts.ts` (prevents escaping bugs and enables live code streaming), and generate `ui.html` using Tailwind CDN + `window.DARWIN_DATA` *after* `index.ts` passes tests and produces `last-output.json` so UI property access always matches real data.
4. **Isolate Skill I/O via `stdin` + `DARWIN_RESULT_PATH`.** Never pass large inputs via CLI `argv` and never parse `stdout` as JSON (any `console.log()` in generated code breaks `JSON.parse(stdout)`). Always read input via `stdin` and write the skill output JSON strictly to `process.env.DARWIN_RESULT_PATH`.
5. **Calibrate Follow-Up Recall (`Pinecone + activeSkillId + TypeSafe AI`).** Never rely on a high raw cosine cutoff (`0.82`) alone for short follow-ups. Retrieve top `k=3` Pinecone candidates above a calibrated floor (`~0.58`), include `activeSkillId`, and let TypeSafe AI (`Jev`) make the final `REUSE_SKILL` vs `SYNTHESIZE_NEW` decision.
6. **Verify Sprite Scale-to-Zero Cold-Wake Before Recording.** Register one unified Node/Bun service via `sprite-env services create` (`scripts/setup-sprite-service.sh`), let the Sprite idle until hibernation, then wake it via its public `.sprites.app` URL and confirm SQLite, installed skills, and `/api/bootstrap` recover cleanly.
