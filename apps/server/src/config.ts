import { createHash } from 'node:crypto';

/**
 * Настройки сервера из переменных окружения. Одинаково работает в Node (process.env)
 * и в Cloudflare Workers (переменные и секреты приходят в env каждого запроса — applyEnv).
 * Пути к файлам — только в Node, они в paths.ts.
 */
type EnvLike = Record<string, unknown>;

const str = (e: EnvLike, k: string, def = '') => (typeof e[k] === 'string' && e[k] ? (e[k] as string) : def);
const num = (e: EnvLike, k: string, def: number) => {
  const v = Number(str(e, k));
  return Number.isFinite(v) && str(e, k) ? v : def;
};

function read(e: EnvLike) {
  return {
    port: num(e, 'PORT', 8787),
    botToken: str(e, 'BOT_TOKEN'),
    botUsername: str(e, 'BOT_USERNAME'),        // без @ — для входа на сайте через Telegram
    webAppUrl: str(e, 'WEBAPP_URL'),
    webhookSecret: str(e, 'WEBHOOK_SECRET'),    // сверяется с заголовком Telegram на /bot; пусто — выводится из токена

    anthropicKey: str(e, 'ANTHROPIC_API_KEY'),
    model: str(e, 'ANTHROPIC_MODEL', 'claude-sonnet-5-5'),
    coachModel: str(e, 'COACH_MODEL'), // пусто — Claude Haiku при ключе Anthropic, иначе бесплатная модель (ai.ts)
    coachDailyLimit: num(e, 'COACH_DAILY_LIMIT', 30),       // сообщений Ики в день на человека

    // озвучка нейтральным синтезированным голосом (Azure Speech, бесплатный уровень F0)
    ttsKey: str(e, 'AZURE_SPEECH_KEY'),
    ttsRegion: str(e, 'AZURE_SPEECH_REGION'),

    // пуш-уведомления (Web Push): ключ VAPID в формате JWK, его создаёт scripts/deploy.sh при первой выкладке
    vapidKey: str(e, 'VAPID_KEY'),

    // Цены в звёздах Telegram — гипотезы для теста, меняются без релиза
    priceGoal: num(e, 'PRICE_GOAL_STARS', 150),          // разово: одна цель и путь к ней (цикл 4 недели)
    priceMapMonth: num(e, 'PRICE_MAP_MONTH_STARS', 300),  // подписка: все следующие цели, каждые 30 дней
    priceCoachMonth: num(e, 'PRICE_COACH_MONTH_STARS', 450), // подписка с Ики: путь + ИИ, каждые 30 дней
    // карта по ответам (rank.ts): '1' — включить после сверки таблицы SIGNALS с партнёром
    mapByAnswers: str(e, 'MAP_BY_ANSWERS') === '1',
    switchBonusDays: num(e, 'SWITCH_BONUS_DAYS', 14), // подарок к подписке тем, кто уже покупал разовую цель (решение Кая 07.12)

    // Локальная разработка в обычном браузере без Telegram: заголовок "tma dev:<id>"
    devAuth: str(e, 'DEV_AUTH') === '1',
    // Telegram ID или @имя через запятую: полный доступ без оплаты — для проверки (владелец, тестировщики). Свой ID — команда /id у бота
    freeAccessIds: str(e, 'FREE_ACCESS_IDS'),
    // владельцы: пополняют базу знаний Ики документами в бота (Telegram ID или @имя через запятую)
    adminIds: str(e, 'ADMIN_IDS'),
  };
}

export const config = read(typeof process !== 'undefined' ? process.env : {});

/** Workers: переменные и секреты приходят в env, а не в process.env. */
export function applyEnv(env: EnvLike) {
  Object.assign(config, read(env));
}

/** Полный доступ без оплаты — для владельца и тестировщиков (FREE_ACCESS_IDS: Telegram ID или @имя через запятую). */
const inList = (list: string, u: { id: number; tg_username?: string | null }) => {
  const name = u.tg_username?.toLowerCase();
  return list.split(/[\s,]+/).filter(Boolean).some((x) => x === String(u.id) || (!!name && x.replace(/^@/, '').toLowerCase() === name));
};
export const freeAccess = (u: { id: number; tg_username?: string | null }) => inList(config.freeAccessIds, u);
export const isAdmin = (u: { id: number; tg_username?: string | null }) => inList(config.adminIds, u);

/**
 * Секрет вебхука: Telegram присылает его в заголовке, по нему отличаем настоящие обновления от поддельных.
 * Если отдельно не задан — выводится из токена бота: второй секрет хранить не нужно, а без токена его не узнать.
 */
export function webhookSecret() {
  if (config.webhookSecret) return config.webhookSecret;
  if (!config.botToken) return '';
  return createHash('sha256').update(`iki-webhook:${config.botToken}`).digest('hex');
}

/**
 * Ключ подписи входа в установленном приложении (auth.ts → signSession). Тоже выводится из токена бота:
 * перевыпустили токен — все такие входы сбрасываются, люди входят заново через бота.
 */
export function sessionSecret() {
  if (!config.botToken) return null;
  return createHash('sha256').update(`iki-session:${config.botToken}`).digest();
}
