# DARWIN 2.0 — Self-Evolving Spatial Personal OS on Fly Sprites

**Built for Fly.io Hacksgiving 2026** | **Live Sprite:** https://darwin-os-b6yee.sprites.app

> **Hacksgiving Submission Pitch:**  
> Darwin 2.0 is a Hark-inspired obsidian Spatial OS running inside a persistent Fly Sprite that writes, type-checks (`tsc --noEmit` + `bun test`), self-evolves, and permanently installs its own TypeScript tools and sandboxed web micro-apps onto `ext4` storage whenever it encounters a new mission. Every external integration runs through zero-credential Fly Sprites Connectors with Pinecone procedural recall, native `sprite-env` Time Machine checkpoints, and a bidirectional `DARWIN_PROPOSE_ACTION` safety bridge—leaving `0` API keys or OAuth tokens inside the VM.

---

## Darwin 2.0 Capabilities

- **Hark-Inspired Obsidian Spatial OS (`apps/web/`):** Frosted obsidian glass 64px rail + dedicated spaces (`Spatial Home`, `Micro-App Studio`, `Agent & Memory Graph`, `Night Shift`), floating bottom-center `HandoffHUD` live pipeline stepper, `⌘K / Ctrl+K` `CommandPalette`, and `Escape`-accessible security & Time Machine drawers.
- **Autonomous Skill Self-Evolution (`POST /api/skills/:id/evolve`):** Upgrade any installed skill and its HTML micro-app in place from Home or Studio's inline Evolution Composer while automatically capturing a pre-evolution Fly Sprite checkpoint beforehand (with automatic snapshot rollback if verification fails).
- **Zero-Token Live Refresh & Uninstall (`POST /api/skills/:id/run`, `DELETE /api/skills/:id`):** Re-run cached verified TypeScript tools directly against live Box/GitHub connectors at zero frontier token cost from Home Bento cards or Studio.
- **Fly Sprite Time Machine (`GET/POST /api/checkpoints`, `POST /api/checkpoints/:id/restore`):** Interactive checkpoint drawer managing native copy-on-write NVMe snapshots (`/.sprite/bin/sprite-env checkpoints`, with local workspace fallback outside Sprites) for 1-click VM rollback.
- **Bidirectional Micro-App Action Bridge (`DARWIN_PROPOSE_ACTION`):** Sandboxed `ui.html` micro-apps (`sandbox="allow-scripts"` only) propose remediations such as `[Spec Drift]` GitHub issues over `window.parent.postMessage`, strictly validated by `ProposeApprovalRequestSchema` -> queued through Night Shift dry-run policy checks (`POST /api/approvals/propose`) for explicit 1-click human approval.

---

## Architecture

```mermaid
flowchart LR
  UI["Darwin 2.0 Spatial OS (Home · Studio · Graph · Shift · ⌘K)"] -->|"REST + WS (:8080)"| CORE["Darwin Core (Bun + SQLite on ext4)"]
  CORE -->|"Semantic Recall + Episodes"| PC["Pinecone Connector (Hosted Embed + Index)"]
  CORE -->|"Skill Genesis + Self-Evolution"| ANT["Anthropic Connector (Claude Sonnet 4.6)"]
  CORE -->|"Fast Arg Extraction + Triage"| OLL["Ollama Cloud Connector (w/ Haiku Fallback)"]
  CORE -->|"Calibrated Decision Routing"| TS["TypeSafe AI Connector (Auto-Detected / Calibrated)"]
  CORE -->|"NVMe CoW Snapshots"| TM["Fly Sprite Time Machine (sprite-env checkpoints)"]
  CORE -->|"sandbox='allow-scripts' + DARWIN_DATA"| IFRAME["Generated Skill Micro-App (ui.html)"]
  IFRAME -.->|"postMessage DARWIN_PROPOSE_ACTION (Zod Validated)"| UI
  CORE -->|"Stripped-env Subprocess"| SKILL["Self-Written Skill (index.ts)"]
  SKILL -->|"POST 127.0.0.1:3001/connector/*"| PROXY["Policy, Zod & Dry-Run Proxy (:3001)"]
  PROXY -->|"Fly Control-Plane Gateway (0 VM Secrets)"| GW["https://api.sprites.dev/v1/gateway"]
  GW --> GH["GitHub Connector"]
  GW --> BOX["Box Connector"]
```

---

## Why Darwin Requires Fly Sprites

1. **Persistent `ext4` Organism (`workspace/darwin.db` + `workspace/skills/`):** Skills that Darwin synthesizes, type-checks, tests, and self-evolves permanently become part of its local filesystem and SQLite registry across restarts and scale-to-zero hibernation.
2. **Zero-Credential Fly Sprites Connectors (`https://api.sprites.dev/v1/gateway`):** No GitHub, Box, Pinecone, Ollama, Anthropic, or TypeSafe AI keys ever touch `.env` or `process.env`. Verified live via `/api/security-audit` and `scripts/verify-zero-creds.ts` (`0` secrets across VM env vars and generated skill files).
3. **Wake-on-HTTP Services & Native NVMe Time Machine (`/.sprite/bin/sprite-env`):** Registered on HTTP port `8080` via `sprite-env services create` so Mission Control wakes cleanly on traffic, backed by native `sprite-env checkpoints create/list/restore` before skill evolution and via the Time Machine drawer.

---

## Sprites Connectors & Security Boundaries

| Layer | Responsibility | Verification |
| :--- | :--- | :--- |
| **Fly Sprites API Gateway** | Injects OAuth/API tokens outside the Sprite VM for **GitHub**, **Box**, **Pinecone**, **Ollama**, **Anthropic**, and **TypeSafe AI** (auto-detected via `/v1/gateway/list` with calibrated Ollama fallback when disconnected) | `GET /api/security-audit` & `scripts/verify-zero-creds.ts` |
| **Local Policy Proxy (`127.0.0.1:3001`)** | Validates every outbound action against Zod schemas (`ConnectorActions`), blocks invalid calls (`400 BLOCKED`), logs to SQLite `connector_audit`, and intercepts mutations when `X-Darwin-Dry-Run: true` | `packages/connectors/src/connectors.test.ts` |
| **Skill Sandbox & Runner** | Static AST/import allowlist blocking `fs`, `child_process`, `net`, `eval`, and direct external URLs; stripped-env subprocess communicating via `stdin` and `DARWIN_RESULT_PATH` | `packages/core/src/core.test.ts` |
| **UI Iframe Isolation & Action Bridge** | Generated micro-apps render strictly under `sandbox="allow-scripts"` (never `allow-same-origin`) with `window.DARWIN_DATA` injected server-side and `DARWIN_PROPOSE_ACTION` messages validated via `ProposeApprovalRequestSchema` | `apps/web/src/components/WorkspaceView.tsx` & `apps/web/src/hooks/useDarwin.ts` |

---

## Monorepo Layout

```text
darwin/
├── packages/
│   ├── shared/       # Canonical Zod schemas, REST API & WebSocket Telemetry contracts
│   ├── connectors/   # Zero-credential Sprites Gateway client, wrappers & :3001 policy proxy
│   └── core/         # Cognitive router, Genesis & Evolution engine, checkpoints, sandbox & :8080 server
├── apps/web/         # Darwin 2.0 Hark-inspired Spatial OS UI (React, Vite, Tailwind v4, React Flow)
├── scripts/          # Demo workspace seeder, Sprite service setup, stress test & zero-cred audit
├── docs/             # Captured live Sprite platform specs (docs/SPRITE_PLATFORM.md)
└── workspace/        # Persistent SQLite DB, snapshots & self-written skills
```

---

## Local Development & Verification

```bash
# Install dependencies (Bun >= 1.3)
bun install

# Strict TypeScript checks across all 4 packages
bun run typecheck

# Run full unit + E2E mock suite
CONNECTOR_TEST_MODE=mock bun test packages/shared packages/connectors packages/core

# Build Mission Control UI
bun run build

# Start Darwin Core (:8080) + Connector Proxy (:3001)
bun run dev
```

## Fly Sprite Deployment & Seeding

```bash
# Inside the Fly Sprite (/home/sprite/darwin):
bun install
bun run --cwd apps/web build
bun run scripts/verify-zero-creds.ts
bun run scripts/seed-demo.ts
bash scripts/setup-sprite-service.sh

# Run live E2E verification against real Sprites Connectors:
bun run scripts/stress-test.ts
```
