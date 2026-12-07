# Выкладка: Cloudflare Workers + D1 (бесплатно)

Одно приложение на Cloudflare: мини-приложение (статикой), API, вебхук бота и напоминания по расписанию.
Код запуска — `apps/server/src/worker.ts`, настройки — `wrangler.toml`, схема базы — `apps/server/migrations/`.

## Первый раз и каждое обновление — одна команда

```
git clone https://github.com/gelbartfx-sys/product ~/iki && cd ~/iki && bash scripts/deploy.sh
```

Скрипт `scripts/deploy.sh` (дальше — просто `bash scripts/deploy.sh` в папке проекта):
1. ставит зависимости и при необходимости открывает вход в Cloudflare (`wrangler login`, один раз);
2. создаёт базу D1 `iki` (регион — Восточная Европа) и вписывает её id в `wrangler.toml`, накатывает схему;
3. собирает приложение и выкладывает, вписывает адрес `https://iki.<аккаунт>.workers.dev` в `WEBAPP_URL`;
4. один раз спрашивает токен бота из @BotFather (ввод не отображается, хранится только секретом в Cloudflare);
5. привязывает бота к адресу через `GET /bot/setup`: вебхук с секретом (выводится из токена), кнопка «Мой путь», команды.

Бот — `@iki_path_bot` (создан 06.12.2026). Вход на сайте через Telegram: в @BotFather `/setdomain` → домен `iki.<аккаунт>.workers.dev`.

## Голос Ики (по желанию)

Без ключа Ики говорит встроенным голосом телефона.
Нейтральный синтезированный голос Azure бесплатен до 0,5 млн символов в месяц (уровень F0, деньги не списываются: после лимита — снова голос телефона).

1. В портале Azure создать ресурс Speech с ценовым уровнем Free F0.
2. `npx wrangler secret put AZURE_SPEECH_KEY --config ../../wrangler.toml` (ключ вводится вручную).
3. Регион ресурса указать в `AZURE_SPEECH_REGION` (`wrangler.toml`).

## Бесплатные лимиты и как мы в них укладываемся

| Что | Лимит бесплатного уровня | Чем занято |
|---|---|---|
| Workers | 100 000 запросов в день | API и вебхук. Статику Cloudflare отдаёт сам, её запросы в лимит воркера не входят |
| D1 | 5 ГБ, 5 млн чтений и 100 000 записей в день | Пользователи, путь, переписка с Ики |
| Workers AI | 10 000 нейронов в день на аккаунт | Ответ Ики (Qwen3-30B-A3B) ≈ 25 нейронов, распознавание 10 с речи ≈ 8 нейронов |
| Azure Speech F0 | 0,5 млн символов в месяц | Озвучка ответов (≈ 300 символов на ответ) |

Цены Workers AI по моделям: https://developers.cloudflare.com/workers-ai/platform/pricing/ (проверено 06.12.2026).
Дневной лимит сообщений Ики на человека — `COACH_DAILY_LIMIT` (по умолчанию 30).
Если бесплатных нейронов станет мало: Workers Paid даёт те же 10 000 бесплатно и дальше $0,011 за 1000 нейронов,
либо модель Ики меняется одной строкой `COACH_MODEL` (например, Claude: `claude-haiku-5-5` и секрет `ANTHROPIC_API_KEY`).

## Обновление

`bash scripts/deploy.sh` — то же самое, лишние шаги пропускаются. Новая схема — новый файл `apps/server/migrations/000N_*.sql`, скрипт накатит его сам.

## Локально

- Node: `DEV_AUTH=1 npm run dev:server` + `npm run dev:web`, пользователь из `?dev=<id>`.
- Как в Cloudflare: `npx wrangler dev` в `apps/server` (база D1 — локальная копия; Workers AI требует входа в Cloudflare).
- Для локального бота нужен отдельный тестовый бот: опрос Telegram снимает вебхук у того бота, чей токен указан.


## Значок на экран и пуш-уведомления

- Ключ пуш-уведомлений `VAPID_KEY` (JWK P-256) `scripts/deploy.sh` создаёт сам при первой выкладке и кладёт секретом в Cloudflare. Не перевыпускать: подписки устройств привязаны к нему.
- iPhone: уведомления работают с iOS 16.4 и только в приложении со значка (Safari → «Поделиться» → «На экран „Домой“»). У такого приложения своё хранилище, поэтому вход там — через бота.
- Android, Chrome и Edge на компьютере: установка из меню браузера или кнопкой в приложении; уведомления и в браузере, и в установленном приложении.
- В Telegram напоминания приходят сообщениями бота; значок Telegram — `addToHomeScreen` (Bot API 8.0).
- Проверка: меню → «Уведомления» → включить → «Прислать пробное».


## Выкладка без Терминала (GitHub Actions)

Один раз:
1. Cloudflare → My Profile → API Tokens → Create Token → шаблон «Edit Cloudflare Workers»; в Permissions добавить Account → D1 → Edit. Создать, скопировать токен.
2. GitHub → репозиторий → Settings → Secrets and variables → Actions → New repository secret:
   `CLOUDFLARE_API_TOKEN` — токен из шага 1; `CLOUDFLARE_ACCOUNT_ID` — Account ID (Cloudflare → Workers & Pages, справа).
Дальше каждый push в `main` проходит тесты и выкатывается сам (вкладка Actions).

## Ключи моделей и голоса — без Терминала

Cloudflare → Workers & Pages → iki → Settings → Variables and Secrets → Add → тип Secret:
- `ANTHROPIC_API_KEY` — Ики отвечает через Claude Haiku (console.anthropic.com → API Keys);
- `AZURE_SPEECH_KEY` — живой голос Ики (Azure → Speech service, ценовой уровень F0, регион West Europe).

## База знаний Ики

Владелец (`ADMIN_IDS` в wrangler.toml) присылает боту файл .txt или .md — бот режет его на куски и добавляет в базу; тот же файл ещё раз — заменяет. `/kb` — сколько в базе, `/kb_clear` — очистить.
