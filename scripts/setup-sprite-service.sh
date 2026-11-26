#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${DARWIN_DIR:-/home/sprite/darwin}"
SPRITE_ENV="/.sprite/bin/sprite-env"
BUN_BIN="/.sprite/bin/bun"

cd "$APP_DIR"

echo "[darwin] Registering persistent Sprite Service on HTTP port 8080..."
"$SPRITE_ENV" services delete darwin-os >/dev/null 2>&1 || true
sleep 1

"$SPRITE_ENV" services create darwin-os \
  --cmd "$BUN_BIN" \
  --args "run,packages/core/src/server.ts" \
  --dir "$APP_DIR" \
  --http-port 8080 \
  --no-stream

echo "[darwin] Waiting for http://127.0.0.1:8080/api/health..."
for i in $(seq 1 20); do
  if curl -sf http://127.0.0.1:8080/api/health >/dev/null 2>&1; then
    echo "[darwin] Service is healthy!"
    curl -sS http://127.0.0.1:8080/api/health
    echo ""
    "$SPRITE_ENV" services list
    exit 0
  fi
  sleep 1
done

echo "[darwin] ERROR: darwin-os failed to become healthy on port 8080" >&2
"$SPRITE_ENV" services list || true
exit 1
