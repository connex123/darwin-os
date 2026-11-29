# DARWIN OS — Self-Evolving Personal OS on Fly.io Sprites

**Live Sprite:** https://darwin-os-b6yee.sprites.app | **Architecture Plan:** [docs/ARCHITECTURE_PLAN.md](docs/ARCHITECTURE_PLAN.md) | **Self-Hosting Guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

> **Software shouldn't be trapped in stateless chat tabs.**  
> **Darwin OS** is a living, light frosted-glass personal operating system running inside a persistent **Fly.io Sprite**. When it meets a task it has never solved, Darwin **writes, type-checks (`tsc --noEmit`), tests (`bun test`), and permanently installs** new TypeScript CLI skills and sandboxed interactive web micro-apps onto `ext4` storage—backed by **Pinecone** procedural recall, **Fly Sprites Connectors** (`0` credentials inside the VM), **NVMe Time Machine checkpoints**, and **Night Shift** dry-run approvals.

---

## Light Frosted-Glass Mission Control

| Home · Approval Queue & Quick Blueprints | Panels · Generated `ui.html` Studio (`Spec Drift Tracker v1.3.0`) |
| :---: | :---: |
| ![Darwin Home](docs/screenshots/home.png) | ![Darwin Panels Studio](docs/screenshots/panels-studio.png) |
| **Topology · Zero-Secret Connector & Memory Graph** | **Briefing · Night Shift Dry-Run Policy Preview** |
| ![Darwin Topology](docs/screenshots/topology.png) | ![Darwin Night Shift](docs/screenshots/night-shift.png) |

### Key Capabilities

- **Works Live on Any Public GitHub Repo (`owner/repo`):** Open the live app, enter any public repository (`superfly/flyctl`, `oven-sh/bun`, or your own repo) in the **Target Repo** bar, and click a Quick Blueprint—Darwin either recalls an existing parameterized skill or synthesizes a bespoke TypeScript tool + light frosted-glass micro-app wired directly to that repository via the zero-secret Fly Sprites GitHub Connector.
- **Daylight Frosted-Glass Spatial OS (`apps/web/`):** Clean light-mode dock navigation across **Home**, **Panels** Studio, **Topology** Graph, and **Briefing** (Night Shift), plus a `⌘K / Ctrl+K` **Command Palette**, bottom **Handoff** telemetry HUD, **0 Secrets** live VM audit drawer, and **Snapshots** Time Machine drawer.
- **Autonomous Skill Genesis & Self-Evolution (`packages/core/`):** On a Pinecone cache miss, Darwin generates a typed TypeScript tool (`index.ts`), unit test suite (`index.test.ts`), and bespoke frosted-glass micro-app (`ui.html`), verifies strict types and tests in a stripped-env sandbox, stores them in SQLite + `/workspace/skills/`, and upgrades existing skills in place via `/api/skills/:id/evolve` with pre-evolution checkpoints.
- **Zero-Credential Policy Proxy (`127.0.0.1:3001`):** Sandbox skills have zero network credentials and cannot read upstream keys. All external calls route through Darwin's local Zod-validating proxy to the Fly control-plane gateway (`https://api.sprites.dev/v1/gateway`), honoring `X-Darwin-Dry-Run: true` before any mutating write executes.
- **Bidirectional Micro-App Safety Bridge (`DARWIN_PROPOSE_ACTION`):** Sandboxed `ui.html` iframes (`sandbox="allow-scripts"`) propose follow-up GitHub remediations over `window.parent.postMessage`, strictly validated by `ProposeApprovalRequestSchema` and held in the Night Shift queue until explicit 1-click user approval.
- **Native NVMe Time Machine (`sprite-env checkpoints`):** Instant copy-on-write VM snapshots captured automatically around risky evolutions or triggered on demand from the **Snapshots** drawer.

---

## Architecture

```mermaid
flowchart LR
  UI["Darwin OS Web UI (Home · Panels · Topology · Briefing · ⌘K)"] -->|"REST + WS (:8080)"| CORE["Darwin Core (Bun + SQLite on ext4)"]
  CORE -->|"Semantic Recall + Episodes"| PC["Pinecone Connector (Hosted Embed + Index)"]
  CORE -->|"Skill Genesis + Self-Evolution"| ANT["Anthropic Connector (Claude Sonnet 4.6)"]
  CORE -->|"Fast Triage + Arg Extraction"| OLL["Ollama Connector"]
  CORE -->|"Calibrated Routing"| TS["TypeSafe AI Connector"]
  CORE -->|"NVMe CoW Snapshots"| TM["Fly Sprite Time Machine (sprite-env checkpoints)"]
  CORE -->|"sandbox='allow-scripts' + DARWIN_DATA"| IFRAME["Generated Micro-App (ui.html)"]
  IFRAME -.->|"postMessage DARWIN_PROPOSE_ACTION (Zod Validated)"| UI
  CORE -->|"Stripped-Env Subprocess"| SKILL["Self-Written Skill (index.ts)"]
  SKILL -->|"POST 127.0.0.1:3001/connector/*"| PROXY["Policy, Zod & Dry-Run Proxy (:3001)"]
  PROXY -->|"Fly Control-Plane Gateway (0 VM Secrets)"| GW["https://api.sprites.dev/v1/gateway"]
  GW --> GH["GitHub Connector"]
  GW --> BOX["Box Connector"]
```

---

## Why Fly.io Sprites & Partner Stack

| Component | How Darwin Uses It | Verification |
| :--- | :--- | :--- |
| **Fly.io Sprites** | Persistent `ext4` disk (`workspace/darwin.db` + `skills/`), wake-on-HTTP (`:8080`), zero-secret Gateway, NVMe `sprite-env checkpoints` | `GET /api/security-audit`, `bun run audit` |
| **Pinecone** | Procedural & episodic memory (`llama-text-embed-v2`, `score >= 0.82` recalls existing skills cleanly) | Live cache-miss → cache-hit flow in `core.test.ts` |
| **Box** | Reads personal specs & notes (`Darwin Specs`) cleanly without VM OAuth tokens | `packages/connectors/src/box.ts` |
| **Ollama** | Low-latency argument extraction, cache-hit formatting, and Night Shift triage | `packages/connectors/src/llm.ts` |
| **Anthropic** | Synthesizes TypeScript handlers, tests, and interactive daylight UI micro-apps | `packages/core/src/genesis.ts` |
| **TypeSafe AI** | Schema-enforced routing & calibrated decision confidence (auto-detected via gateway) | `packages/connectors/src/typesafe.ts` |

---

## Security & Isolation Boundaries

| Boundary | Enforcement |
| :--- | :--- |
| **Zero Secrets in VM** | Gateway injects credentials outside the Sprite control plane; verified at runtime by `/api/security-audit` and `bun run audit` |
| **Local Policy Proxy** | All connector actions validated against `ConnectorActions` Zod schemas; invalid calls return `400 BLOCKED`; writes preview safely under `X-Darwin-Dry-Run: true` |
| **AST + Subprocess Sandbox** | Blocks `fs`, `child_process`, `net`, `eval`, and raw external URLs before execution inside a clean env passing JSON via `DARWIN_RESULT_PATH` |
| **Strict Iframe Sandboxing** | Generated `ui.html` micro-apps execute under `sandbox="allow-scripts"` (no `allow-same-origin`) with server-injected `window.DARWIN_DATA` |

---

## Quickstart (Local Mock Mode in 30 Seconds)

Run the complete Darwin OS stack locally without Fly.io Sprites or third-party API keys using the built-in mock gateway:

```bash
git clone https://github.com/connex123/darwin-os.git
cd darwin-os
bun install

# Builds Mission Control UI if needed and starts Core (:8080) + Proxy (:3001) in mock mode
bun run dev:mock
```

Open `http://127.0.0.1:8080` in your browser. Try running a preset blueprint, switching across **Topology** and **Briefing**, or inspecting the **0 Secrets** audit drawer.

> **Optional configuration:** Copy `.env.example` to `.env` only if you want to customize ports, model names, or demo repo/Box folder names. Never store API keys or tokens in `.env`.

### Self-Hosting on Fly.io Sprites

To run against live GitHub, Box, Pinecone, Ollama, and Anthropic connectors inside your own Fly Sprite, follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Workspace Layout

```text
darwin/
├── apps/
│   └── web/                  # Light frosted-glass Mission Control UI (React 19, Vite, Tailwind v4, React Flow)
├── packages/
│   ├── shared/               # Canonical Zod contracts, REST API routes & WebSocket event unions
│   ├── connectors/           # Fly Sprites Gateway client, wrappers (GitHub/Box/Pinecone/LLM/TypeSafe) & :3001 policy proxy
│   └── core/                 # Cognitive router, Genesis & Evolution engine, sandbox, Night Shift, Time Machine & :8080 server
├── scripts/
│   ├── dev-mock.ts           # One-command cross-platform local quickstart (auto-builds web UI + launches mock runtime)
│   ├── run-tests.ts          # Cross-platform test runner (CONNECTOR_TEST_MODE=mock)
│   ├── seed-demo.ts          # Seeds sample GitHub issues, Box specs & Pinecone index
│   ├── setup-sprite-service.sh # Registers wake-on-HTTP service on Fly Sprite (:8080)
│   ├── stress-test.ts        # Live E2E verification against deployed or local Darwin runtime
│   └── verify-zero-creds.ts  # Audits process.env and workspace/skills/ for secret leaks
├── docs/
│   ├── ARCHITECTURE_PLAN.md  # Full technical spec & swarm design
│   ├── DEPLOYMENT.md         # Step-by-step Fly Sprite & Sprites Connectors setup guide
│   ├── SPRITE_PLATFORM.md    # Live Sprite environment & gateway discovery notes
│   └── screenshots/          # Daylight Mission Control captures
├── workspace/                # Persistent ext4 SQLite DB, NVMe snapshot links & self-written skills (gitignored runtime data)
├── .env.example              # Non-secret runtime configuration template
├── LICENSE                   # MIT License
└── package.json              # Bun workspace root scripts
```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev:mock` | Start full Mission Control UI + Core + Proxy locally in mock sandbox mode |
| `bun run dev` | Start Core (`:8080`) + Proxy (`:3001`) against Fly Sprites Gateway |
| `bun run dev:web` | Start Vite UI dev server (`:5173`) proxying `/api` and `/ws` to `:8080` |
| `bun run build` | Build `@darwin/web` production bundle into `apps/web/dist` |
| `bun run check` | Run workspace `typecheck`, full mock `test` suite, and production `build` |
| `bun run test` | Run all unit & E2E tests (`packages/shared`, `packages/connectors`, `packages/core`) |
| `bun run audit` | Verify `0` API keys/tokens across environment & workspace skill files |
| `bun run seed` | Seed sample specs and drift issues in Box, GitHub, and Pinecone |
| `bun run stress` | Run end-to-end live verification against `DARWIN_URL` (`http://127.0.0.1:8080` default) |
