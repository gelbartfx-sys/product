#!/usr/bin/env bash
# Выкладка в Cloudflare (Workers + D1, бесплатно) одной командой — и в первый раз, и при каждом обновлении:
#   bash scripts/deploy.sh
# Что делает: вход в Cloudflare (если нужно) → база D1 → сборка и выкладка → токен бота (спросит один раз,
# ввод не отображается, хранится только секретом в Cloudflare) и ключ пуш-уведомлений (создаст сам) → привязка бота.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONF="$ROOT/wrangler.toml"
W() { (cd "$ROOT/apps/server" && npx wrangler --config "$CONF" "$@"); }
# токен спрашиваем скрыто и сразу кладём секретом в Cloudflare; в файлах и истории его нет
ask_token() {
  read -r -s -p "Вставь токен бота из ПОСЛЕДНЕГО сообщения @BotFather с токеном и нажми Enter: " TOKEN; echo
  TOKEN="$(printf '%s' "$TOKEN" | tr -d '[:space:]')"
  case "$TOKEN" in *:*) ;; *) echo "Это не похоже на токен бота"; exit 1 ;; esac
  printf '%s' "$TOKEN" | W secret put BOT_TOKEN >/dev/null
  unset TOKEN
  sleep 8
}
cd "$ROOT"

echo "1/6 Зависимости"
npm install --no-audit --no-fund >/dev/null

echo "2/6 Вход в Cloudflare"
W whoami >/dev/null 2>&1 || W login

echo "3/6 База данных"
if grep -q '00000000-0000-0000-0000-000000000000' "$CONF"; then
  ID="$(W d1 list --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const x=JSON.parse(s).find(d=>d.name==="iki");process.stdout.write(x?x.uuid:"")}catch{}})')"
  if [ -z "$ID" ]; then
    OUT="$(W d1 create iki --location eeur 2>&1)" || { echo "$OUT"; exit 1; }
    ID="$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"
  fi
  [ -n "$ID" ] || { echo "Не удалось получить id базы iki"; exit 1; }
  perl -pi -e "s/00000000-0000-0000-0000-000000000000/$ID/" "$CONF"
fi
W d1 migrations apply iki --remote -y

echo "4/6 Сборка и выкладка"
npm run build >/dev/null
OUT="$(W deploy 2>&1)" || { echo "$OUT"; exit 1; }
URL="$(printf '%s' "$OUT" | grep -oE 'https://[a-z0-9.-]+\.workers\.dev' | head -1 || true)"
[ -n "$URL" ] || { echo "$OUT"; echo "Не нашёл адрес приложения в выводе wrangler"; exit 1; }
if ! grep -q "^WEBAPP_URL = \"$URL\"" "$CONF"; then
  perl -pi -e "s|^WEBAPP_URL = \"[^\"]*\"|WEBAPP_URL = \"$URL\"|" "$CONF"
  W deploy >/dev/null
fi

echo "5/6 Токен бота и ключ уведомлений"
# список секретов не получен — ничего не перезаписываем (иначе новый ключ отписал бы все устройства)
SECRETS="$(W secret list 2>/dev/null)" || { echo "Не получил список секретов Cloudflare — запусти скрипт ещё раз"; exit 1; }
printf '%s' "$SECRETS" | grep -q '"BOT_TOKEN"' || ask_token
# ключ пуш-уведомлений (VAPID) создаётся один раз здесь же и сразу уходит секретом в Cloudflare;
# менять его нельзя — все подписанные устройства перестанут получать уведомления
if ! printf '%s' "$SECRETS" | grep -q '"VAPID_KEY"'; then
  node -e 'crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign"]).then(k=>crypto.subtle.exportKey("jwk",k.privateKey)).then(j=>process.stdout.write(JSON.stringify({kty:j.kty,crv:j.crv,x:j.x,y:j.y,d:j.d})))' \
    | W secret put VAPID_KEY >/dev/null
  echo "Ключ уведомлений создан"
fi

echo "6/6 Привязка бота к приложению"
# Telegram не принял токен (перевыпущен или вставлен не тот) — спросим заново
for TRY in 1 2 3; do
  RES="$(curl -sS "$URL/bot/setup" || true)"
  case "$RES" in
    *'"ok":true'*) echo "$RES"; break ;;
    *404*|*401*|*bot_token_missing*) echo "Telegram не принял токен."; ask_token ;;
    *) echo "$RES"; sleep 5 ;;
  esac
  [ "$TRY" = 3 ] && { echo "Бот не подключился — пришли эти строки в чат"; exit 1; }
done
echo "$URL" > "$ROOT/.deploy-url"
# id базы и адрес приложения — в общий репозиторий, чтобы следующая выкладка с любого компьютера шла туда же
if ! git diff --quiet -- wrangler.toml 2>/dev/null; then
  git add wrangler.toml && git commit -q -m "Выкладка: база D1 и адрес приложения" && git push -q \
    || echo "(изменения wrangler.toml не отправлены в git — отправь их вручную)"
fi
echo ""
echo "Готово: $URL"
echo "Пришли эту строку в чат — дальше всё сделает Claude."
