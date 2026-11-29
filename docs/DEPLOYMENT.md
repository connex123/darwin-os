# Self-Hosting Darwin OS on Fly.io Sprites

This guide walks through deploying **Darwin OS** inside a persistent **Fly.io Sprite** with zero-credential **Sprites Connectors**, wake-on-HTTP service routing, and native NVMe Time Machine checkpoints.

---

## Prerequisites

- [Fly CLI / `sprite` CLI](https://fly.io/docs/) authenticated to your Fly organization
- A GitHub account, Box account, Pinecone index (`1024`-dim `llama-text-embed-v2`), and model Connectors (**Anthropic**, **Ollama**, and optionally **TypeSafe AI**)

---

## 1. Provision & Enter a Fly Sprite

```bash
# Create or connect to a Sprite (Linux VM with persistent ext4 storage)
sprite create darwin-os
sprite console -s darwin-os
```

Clone Darwin OS into `/home/sprite/darwin`:

```bash
git clone https://github.com/connex123/darwin-os.git /home/sprite/darwin
cd /home/sprite/darwin
bun install
```

> **Note:** Never create a `.env` file with API keys or OAuth tokens on the Sprite. Authentication happens outside the VM through Fly Sprites Connectors.

---

## 2. Configure Zero-Credential Sprites Connectors

Open the **Fly.io / Sprites Dashboard → Organization → Connectors**, authorize each integration below, and attach access policies scoped to your Sprite (e.g., `darwin-os`):

| Connector | Required Scopes / Setup | Role in Darwin OS |
| :--- | :--- | :--- |
| **GitHub** | `repo`, `read:org` | Inspects issues/PRs and files approved remediation issues |
| **Box** | `root_readwrite` | Reads product/security specs (`Darwin Specs`) for drift analysis |
| **Pinecone** | Index `darwin-skills` (`1024`-dim, `llama-text-embed-v2`) | Stores and recalls verified skill signatures & episodes |
| **Anthropic** | Messages API | Synthesizes new TypeScript skills, tests, and frosted-glass UI micro-apps |
| **Ollama** | Cloud or gateway model (`glm-5.3-flash` / `gpt-oss:20b`) | Fast argument extraction, cache-hit routing, and Night Shift triage |
| **TypeSafe AI** *(optional)* | Calibrated decision endpoint | Structured routing calibration (falls back cleanly when omitted) |

Verify from inside the Sprite console that the gateway sees your connections:

```bash
curl -s https://api.sprites.dev/v1/gateway/list
```

---

## 3. Build, Audit Zero Credentials & Seed Demo Data

```bash
cd /home/sprite/darwin

# Build Mission Control UI (apps/web/dist)
bun run build

# Prove zero secret keys/tokens exist in process.env or workspace skills
bun run audit

# Seed demo GitHub issues, Box specs, and Pinecone index (optional for fresh workspaces)
bun run seed
```

---

## 4. Register Wake-on-HTTP Service (`:8080`)

Run the service registration helper, which configures `/.sprite/bin/sprite-env` to route HTTPS traffic cleanly to Darwin Core on port `8080` and automatically wake the Sprite from scale-to-zero:

```bash
bash scripts/setup-sprite-service.sh
```

Verify the public URL (`https://<sprite-name>.sprites.app`):

```bash
sprite url update --auth public -s darwin-os
curl -sS http://127.0.0.1:8080/api/health
```

---

## 5. Run End-to-End Verification

Exercise the full live pipeline (health check, `0` credentials audit, proxy schema rejection + dry-run guard, live TypeScript skill genesis + inline UI, Pinecone cache-hit recall, and Night Shift):

```bash
bun run stress
```

---

## 6. Native NVMe Time Machine Checkpoints

Before self-evolving a skill or running experimental changes, Darwin captures lightweight copy-on-write VM snapshots via `/.sprite/bin/sprite-env checkpoints`:

```bash
/.sprite/bin/sprite-env checkpoints list
/.sprite/bin/sprite-env checkpoints create --comment "Before custom evolution"
/.sprite/bin/sprite-env checkpoints restore <checkpoint-id>
```

You can also create and restore snapshots directly from Mission Control using the **Snapshots** drawer (`⌘K` → Time Machine).
