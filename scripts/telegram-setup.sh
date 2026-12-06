#!/usr/bin/env bash
# Подключает бота к выложенному приложению. Запускать из папки проекта после `npm run deploy`:
#   bash scripts/telegram-setup.sh https://iki.<аккаунт>.workers.dev
# Токен бота вводится вручную (не отображается и никуда не сохраняется, кроме секрета в Cloudflare).
set -euo pipefail
URL="${1:?Укажи адрес приложения: bash scripts/telegram-setup.sh https://iki.<аккаунт>.workers.dev}"
URL="${URL%/}"
cd "$(dirname "$0")/../apps/server"
W="npx wrangler --config ../../wrangler.toml"

read -r -s -p "Вставь токен бота из @BotFather и нажми Enter: " TOKEN; echo
[[ "$TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || { echo "Это не похоже на токен бота"; exit 1; }
SECRET="$(openssl rand -hex 32)"

printf '%s' "$TOKEN" | $W secret put BOT_TOKEN
printf '%s' "$SECRET" | $W secret put WEBHOOK_SECRET

api() { curl -fsS "https://api.telegram.org/bot${TOKEN}/$1" -H 'content-type: application/json' -d "$2"; echo; }
api setWebhook "{\"url\":\"${URL}/bot\",\"secret_token\":\"${SECRET}\",\"allowed_updates\":[\"message\",\"pre_checkout_query\"],\"drop_pending_updates\":true}"
api setChatMenuButton "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Мой путь\",\"web_app\":{\"url\":\"${URL}\"}}}"
api setMyCommands '{"commands":[{"command":"start","description":"Открыть мой путь"},{"command":"paysupport","description":"Вопросы по оплате"}]}'
echo "Готово: бот принимает обновления на ${URL}/bot, кнопка «Мой путь» открывает приложение."
