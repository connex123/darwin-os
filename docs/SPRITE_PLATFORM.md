# Fly Sprites Platform Capture (`darwin-os`)

Captured directly from live Sprite inspection during Phase 1 (Hours 0–3).

---

## 1. Sprite Identity & URL

* **Organization:** `victor-okolie-659`
* **Sprite Name:** `darwin-os`
* **Sprite ID:** `sprite-3e38a6bb-5d64-4c38-a553-3c246e97d0e5`
* **Public URL:** `https://darwin-os-b6yee.sprites.app`
* **URL Auth Mode (current):** `sprite` (org members/tokens; update to `public` with `sprite url update --auth public -o victor-okolie-659 -s darwin-os` before demo/judging if public browser access is desired)
* **Sprite Env Version:** `0.0.5`
* **Labels:** `app=darwin`

---

## 2. Preinstalled Runtimes & System Specs (`darwin-os`)

* **OS / Kernel:** `Linux darwin-os 6.12.119-fly #1 SMP PREEMPT_DYNAMIC Wed Nov 25 20:10:41 UTC 2026 x86_64 GNU/Linux`
* **RAM:** `15Gi` total (`~7.2Gi` available)
* **Root Filesystem:** `99G` (`overlay`, `2.2M` used initially)
* **Binaries:**
  * `bun`: `/.sprite/bin/bun` (`1.4.4`)
  * `node`: `/.sprite/bin/node` (`v24.22.1`)
  * `npm`: `/.sprite/bin/npm`
  * `git`: `/usr/bin/git`
  * `sqlite3`: `/usr/bin/sqlite3`
  * `sprite-env`: `/.sprite/bin/sprite-env`
  * `pnpm`: `NOT_FOUND` (use **Bun** workspaces!)
  * `tsc`: `NOT_FOUND` globally (install `typescript` via `bun install` in project `node_modules/.bin/tsc` and invoke via `bunx tsc`)

---

## 3. Baseline Environment Variable Names (Zero-Credential Baseline)

Fresh `darwin-os` environment variables (`env | cut -d= -f1 | sort`):
* `_`
* `BROWSER`
* `DEBIAN_FRONTEND`
* `HOME`
* `LANG`
* `PATH`
* `PWD`
* `SHLVL`
* `SPRITE_STORAGE_DRIVER`

Total secret keys/tokens in VM: **0**.

---

## 4. Sprites API Gateway (`sprite-api-gateway`)

Captured from `/home/sprite/.claude/skills/sprite-api-gateway/SKILL.md`:

### Discovery Endpoint
```bash
curl -s https://api.sprites.dev/v1/gateway/list
```
Returns JSON:
* `connections`: array of active, authenticated integrations with:
  * `provider` (e.g., `github`, `box`, `pinecone`, `ollama`, `typesafe`, `anthropic`, `openai`, `gemini`, `apify`)
  * `display_name`
  * `description`
  * `gateway_base_url` — exact base URL to use for outbound requests (e.g., `https://api.sprites.dev/v1/gateway/github`)
  * `scopes` — list of granted scopes
  * `usage_snippet` — example request command
  * `request_scopes_url` — link to grant additional scopes if needed
* `available`: array of providers not yet configured (each with `provider`, `display_name`, `description`, `default_scopes`, and `setup_url` when queried or in dashboard).

### Invocation Rules
1. Always discover connections via `GET https://api.sprites.dev/v1/gateway/list` and use the returned `gateway_base_url` + API path (fallback convention: `https://api.sprites.dev/v1/gateway/<provider>/<path>`).
2. **Do NOT add `Authorization` headers, API keys, or bearer tokens** — the Sprites Gateway injects credentials automatically at the Fly control-plane layer.
3. All external API calls from a Sprite MUST route through this gateway.

### Relevant First-Party Providers Observed in `available`
* `github` — *GitHub* (Repos, issues, pull requests; default scopes: `["repo", "read:org"]`)
* `box` — *Box* (Read, download and upload files in Box; default scope: `["root_readwrite"]`)
* `pinecone` — *Pinecone* (Search and manage vectors, generate embeddings, and rerank results)
* `ollama` — *Ollama* (Cloud-hosted open models via Ollama)
* `typesafe` — *TypeSafeAI* (Typed decisions from Jev, TypeSafeAI's System One model)
* `anthropic` / `openai` / `gemini` / `custom_api` — Frontier model providers (note: `openrouter` is not a built-in provider entry in `available` and would use `custom_api` if OpenRouter is chosen instead of `anthropic`/`openai`/`gemini`)
* `apify` — *Apify* (Run Apify Actors and tasks and retrieve their datasets)

*(As of initial capture, `connections` is `[]` until connectors are authenticated in the Sprites/Fly Dashboard.)*

---

## 5. Sprite Services & Checkpoints (`/.sprite/bin/sprite-env`)

### Services CLI (`sprite-env services`)
* Subcommands: `list`, `get <name>`, `create <name> [opts]`, `delete <name>`, `start <name>`, `stop <name>`, `restart <name>`, `signal <name> <signal>`
* `create` flags:
  * `--cmd <command>` (required)
  * `--args <arg1,arg2,...>`
  * `--env <KEY=val,...>`
  * `--dir <path>`
  * `--needs <svc1,svc2>`
  * `--http-port <port>` — Routes incoming Sprite HTTP requests to this port instead of default `8080`, **auto-starts the service if not running on HTTP wake**, and only **one** service can claim `--http-port`.
  * `--duration <time>` / `--no-stream`
* Example registration for Darwin single-process server:
  ```bash
  sprite-env services create darwin-os \
    --cmd /.sprite/bin/bun \
    --args run,packages/core/src/server.ts \
    --dir /home/sprite/darwin \
    --http-port 8080 \
    --no-stream
  ```

### Native VM Checkpoints (`sprite-env checkpoints`)
* Available right inside the Sprite without needing any Fly API token in the VM:
  * `sprite-env checkpoints list`
  * `sprite-env checkpoints get <id>` (`v0`, `v1`, `v2`, ...)
  * `sprite-env checkpoints create [--comment <msg>]`
  * `sprite-env checkpoints restore <id>` (async restore restarting the environment)

---

## 6. Live Active Connections (Verified on `darwin-os`)

Discovered via `GET https://api.sprites.dev/v1/gateway/list` after dashboard authorization:

1. **Anthropic (`anthropic`)**
   * **Connection ID:** `TDeHMyQjuP2x2MN9HrzAmA`
   * **Gateway Base URL:** `https://api.sprites.dev/v1/gateway/anthropic/TDeHMyQjuP2x2MN9HrzAmA`
   * **Required Header:** `anthropic-version: 2023-06-01`
   * **Endpoints:** `/v1/messages`, `/v1/models`
   * **Default Frontier Model:** `claude-sonnet-5-5` (also available: `claude-opus-5-5`, `claude-haiku-5-5`, `claude-sonnet-4-6`, `claude-fable-5-2`)
2. **Box (`box`)**
   * **Connection ID:** `9LG0eNMmwbuHch-SqPbNuQ`
   * **Gateway Base URL:** `https://api.sprites.dev/v1/gateway/box/9LG0eNMmwbuHch-SqPbNuQ`
   * **Account:** `Box (Amezon)` (`scopes: root_readwrite`)
   * **Endpoints:** `/2.0/folders/0/items`, `/2.0/search`, `/2.0/files/:id/content`, multipart `/upload/files/content` (`attributes` field MUST precede `file` field)
3. **GitHub (`github`)**
   * **Connection ID:** `DvfPg9Y1UgpTyOe2gZvFPg`
   * **Gateway Base URL:** `https://api.sprites.dev/v1/gateway/github/DvfPg9Y1UgpTyOe2gZvFPg`
   * **Account:** `connex123` (`scopes: read:org,repo`)
   * **Endpoints:** `/user`, `/user/repos`, `/repos/:owner/:repo/...`
4. **Ollama (`ollama`)**
   * **Connection ID:** `bG0N1np7L0fMYVxYgChWKw`
   * **Gateway Base URL:** `https://api.sprites.dev/v1/gateway/ollama/bG0N1np7L0fMYVxYgChWKw`
   * **Endpoints:** `/api/chat` (`stream: false`), `/v1/chat/completions`, `/api/tags`
   * **Default Fast Model:** `glm-5.3-flash` (fallback `gpt-oss:20b`; also available: `gpt-oss:120b`, `gemma4:31b`, `deepseek-v4.1-flash`, `kimi-k2.7-code`)
5. **Pinecone (`pinecone`)**
   * **Connection ID:** `MRyyHJRWW8mPokcO0-rmzQ`
   * **Gateway Base URL:** `https://api.sprites.dev/v1/gateway/pinecone/MRyyHJRWW8mPokcO0-rmzQ`
   * **Endpoints:** `/indexes`, `/embed` (tested `model: "llama-text-embed-v2"`, 1024-dim, header `X-Pinecone-API-Version: 2025-10`), `/indexes/<name>/vectors/upsert`, `/indexes/<name>/query`, `/indexes/<name>/describe_index_stats`
6. **TypeSafeAI (`typesafe`)**
   * Not connected yet; `packages/connectors/src/typesafe.ts` auto-detects `typesafe` from `/v1/gateway/list` when added and falls back cleanly to calibrated Ollama Cloud JSON decisions (`fallbackUsed: true`) otherwise.
