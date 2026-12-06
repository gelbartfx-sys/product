# Выкладка: Cloudflare Workers + D1 (бесплатно)

Одно приложение на Cloudflare: мини-приложение (статикой), API, вебхук бота и напоминания по расписанию.
Код запуска — `apps/server/src/worker.ts`, настройки — `wrangler.toml`, схема базы — `apps/server/migrations/`.

## Первый раз

Команды wrangler выполняются из папки `apps/server` (там он установлен), сборка и выкладка — из корня проекта.

1. Вход в Cloudflare: `npx wrangler login`.
2. Создать базу: `npx wrangler d1 create iki`. Полученный `database_id` вписать в `wrangler.toml`.
3. Накатить схему: `npx wrangler d1 migrations apply iki --remote --config ../../wrangler.toml`.
4. Собрать и выложить (из корня): `npm run build && npm run deploy -w @karta/server`. Wrangler напечатает адрес вида `https://iki.<аккаунт>.workers.dev`.
5. Вписать этот адрес в `WEBAPP_URL`, а имя бота без @ — в `BOT_USERNAME` (`wrangler.toml`, раздел `[vars]`). Выложить ещё раз: `npm run deploy -w @karta/server`.
6. Подключить бота: из корня проекта запустить `bash scripts/telegram-setup.sh https://iki.<аккаунт>.workers.dev`.
   Скрипт спросит токен из @BotFather, сохранит его секретом в Cloudflare, создаст секрет вебхука, привяжет вебхук и кнопку «Мой путь».
7. Вход на сайте через Telegram: в @BotFather выполнить `/setdomain` и указать домен `iki.<аккаунт>.workers.dev`.

## Голос Проводника (по желанию)

Без ключа Проводник говорит встроенным голосом телефона.
Нейтральный синтезированный голос Azure бесплатен до 0,5 млн символов в месяц (уровень F0, деньги не списываются: после лимита — снова голос телефона).

1. В портале Azure создать ресурс Speech с ценовым уровнем Free F0.
2. `npx wrangler secret put AZURE_SPEECH_KEY --config ../../wrangler.toml` (ключ вводится вручную).
3. Регион ресурса указать в `AZURE_SPEECH_REGION` (`wrangler.toml`).

## Бесплатные лимиты и как мы в них укладываемся

| Что | Лимит бесплатного уровня | Чем занято |
|---|---|---|
| Workers | 100 000 запросов в день | API и вебхук. Статику Cloudflare отдаёт сам, её запросы в лимит воркера не входят |
| D1 | 5 ГБ, 5 млн чтений и 100 000 записей в день | Пользователи, путь, переписка с Проводником |
| Workers AI | 10 000 нейронов в день на аккаунт | Ответ Проводника (Qwen3-30B-A3B) ≈ 25 нейронов, распознавание 10 с речи ≈ 8 нейронов |
| Azure Speech F0 | 0,5 млн символов в месяц | Озвучка ответов (≈ 300 символов на ответ) |

Цены Workers AI по моделям: https://developers.cloudflare.com/workers-ai/platform/pricing/ (проверено 06.12.2026).
Дневной лимит сообщений Проводнику на человека — `COACH_DAILY_LIMIT` (по умолчанию 30).
Если бесплатных нейронов станет мало: Workers Paid даёт те же 10 000 бесплатно и дальше $0,011 за 1000 нейронов,
либо модель Проводника меняется одной строкой `COACH_MODEL` (например, Claude: `claude-haiku-5-5` и секрет `ANTHROPIC_API_KEY`).

## Обновление

Из корня: `npm run build && npm run deploy -w @karta/server`. Новая схема — новый файл `apps/server/migrations/000N_*.sql` и `npx wrangler d1 migrations apply iki --remote`.

## Локально

- Node: `DEV_AUTH=1 npm run dev:server` + `npm run dev:web`, пользователь из `?dev=<id>`.
- Как в Cloudflare: `npx wrangler dev` в `apps/server` (база D1 — локальная копия; Workers AI требует входа в Cloudflare).
- Для локального бота нужен отдельный тестовый бот: опрос Telegram снимает вебхук у того бота, чей токен указан.
