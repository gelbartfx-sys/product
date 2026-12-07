#!/usr/bin/env bash
# Выкладка в Cloudflare Workers Builds (после npm run build): миграции базы → воркер → привязка бота.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/server"
npx wrangler d1 migrations apply iki --remote --config "$ROOT/wrangler.toml"
npx wrangler deploy --config "$ROOT/wrangler.toml"
URL="$(sed -n 's/^WEBAPP_URL = "\([^"]*\)".*/\1/p' "$ROOT/wrangler.toml")"
curl -fsS "$URL/bot/setup"
