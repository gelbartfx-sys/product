import { Bot, InlineKeyboard, webhookCallback } from 'grammy';
import { normalizeLang, type Lang } from '@karta/core';
import { config, isAdmin, webhookSecret } from './config.js';
import { addDocument } from './kb.js';
import { access, confirmLoginCode, ensureUser, funnelStats, switchBonus, getJourney, getUser, kbClear, kbStats, lastCharge, lastPayment, markRefunded, recordPayment, saveJourney, track, updateUser } from './db.js';
import { LOGIN_CODE_RE } from './auth.js';
import { rememberInviter, REF_DAYS } from './referral.js';
import { alertOwner } from './alerts.js';

/**
 * goal — разово одна цель и путь к ней; map — подписка на все следующие цели;
 * coach — подписка на путь вместе с Ики (ИИ, который ведёт по треку и отвечает голосом).
 */
export type Product = 'goal' | 'map' | 'coach';
export const PRODUCTS: Product[] = ['goal', 'map', 'coach'];

const T = {
  ru: {
    hello: 'Посмотри, на что ты способен на самом деле. За 10 минут: твои сильные стороны, зона роста и направление, куда расти.',
    open: 'Собрать мою карту',
    menu: 'Мой путь',
    phoneSaved: 'Номер сохранён в аккаунте. Удалить его можно в приложении: меню → Мой аккаунт.',
    paid: {
      goal: 'Цель оплачена. Возвращайся в приложение: выберем цель и соберём план под твой ритм.',
      map: 'Подписка оформлена. Возвращайся в приложение: поставим цель и соберём план под твой ритм.',
      coach: 'Ики подключён. Он уже знает твой путь — открой приложение и напиши ему или поговори с ним голосом.',
    },
    support: 'По вопросам оплаты напиши сюда в ответ — мы ответим в течение суток. Возврат звёзд возможен, если план ещё не был собран.',
    login: 'Вход в приложение iki на другом устройстве. Если вход начал ты — нажми кнопку. Если нет — ничего не нажимай.',
    loginYes: 'Да, войти',
    loginDone: 'Готово, вход выполнен. Вернись в приложение iki — оно уже открывает твой путь.',
    loginOld: 'Ссылка для входа устарела. Нажми «Войти через Telegram» в приложении ещё раз.',
    refReward: `Твой друг прошёл тесты по твоей ссылке — тебе ${REF_DAYS} дней с Ики. Открой приложение и поговори с ним.`,
    title: { goal: 'Одна цель и путь к ней', map: 'Подписка: путь от цели к цели', coach: 'Путь с Ики' },
    desc: {
      goal: 'Измеримая цель, план на 4 недели под твой ритм, трекер и итог «было → стало». Оплата один раз',
      map: 'Все цели подряд: план, трекер, подстройка нагрузки и следующая цель после итога. Продлевается каждые 30 дней, отменить можно в любой момент',
      coach: 'Всё из подписки и Ики — ИИ-проводник: отвечает голосом, помнит твой путь и помогает с каждой задачей. Продлевается каждые 30 дней, отменить можно в любой момент',
    },
  },
  en: {
    hello: 'See what you are really capable of. In 10 minutes: your strengths, your growth zone and the direction to grow in.',
    open: 'Build my map',
    menu: 'My path',
    phoneSaved: 'Your number is saved to your account. You can delete it in the app: menu → My account.',
    paid: {
      goal: 'Goal paid. Back to the app: let\'s choose your goal and build a plan around your rhythm.',
      map: 'Subscription active. Back to the app: let\'s set your goal and build a plan around your rhythm.',
      coach: 'Iki is on. He already knows your path: open the app and write to him or talk to him by voice.',
    },
    support: 'For payment questions, reply here and we will answer within a day. Stars can be refunded if the plan has not been built yet.',
    login: 'Signing in to the iki app on another device. If you started this, tap the button. If not, don\'t tap anything.',
    loginYes: 'Yes, sign in',
    loginDone: 'Done, you are signed in. Go back to the iki app — it is already opening your path.',
    loginOld: 'This sign-in link has expired. Tap "Sign in with Telegram" in the app again.',
    refReward: `Your friend finished the tests via your link — you get ${REF_DAYS} days with Iki. Open the app and talk to him.`,
    title: { goal: 'One goal and the path to it', map: 'Subscription: goal after goal', coach: 'The path with Iki' },
    desc: {
      goal: 'A measurable goal, a 4-week plan around your rhythm, a tracker and a before → after review. Paid once',
      map: 'Every goal in a row: plan, tracker, load adjustment and the next goal after each review. Renews every 30 days, cancel anytime',
      coach: 'Everything in the subscription plus Iki, an AI guide that answers by voice, remembers your path and helps with every task. Renews every 30 days, cancel anytime',
    },
  },
} satisfies Record<Lang, unknown>;

export function webAppUrl(params?: Record<string, string>) {
  if (!params || !config.webAppUrl) return config.webAppUrl;
  const u = new URL(config.webAppUrl);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

const PRICE: Record<Product, () => number> = {
  goal: () => config.priceGoal,
  map: () => config.priceMapMonth,
  coach: () => config.priceCoachMonth,
};

let bot: Bot | null = null;
let botToken = '';

/** Бот создаётся при первом обращении: в Workers токен приходит вместе с запросом. */
export function getBot(): Bot {
  if (bot && botToken === config.botToken) return bot;
  botToken = config.botToken;
  bot = new Bot(config.botToken || 'disabled');
  register(bot);
  return bot;
}

function register(b: Bot) {
  b.command('start', async (ctx) => {
    const lang = normalizeLang(ctx.from?.language_code);
    // t.me/<bot>?start=src_ep1_ru — метка ролика и языка для теста гипотез
    const payload = ctx.match?.trim() || undefined;
    // t.me/<bot>?start=login_<код> — вход в установленном приложении: спрашиваем подтверждение,
    // чтобы по чужой ссылке нельзя было войти в твой аккаунт на чужом устройстве
    if (payload?.startsWith('login_')) {
      const code = payload.slice(6);
      if (!LOGIN_CODE_RE.test(code)) return void (await ctx.reply(T[lang].loginOld));
      await ensureUser(ctx.from!.id, lang);
      await ctx.reply(T[lang].login, { reply_markup: new InlineKeyboard().text(T[lang].loginYes, `login:${code}`) });
      return;
    }
    const isNew = !(await getUser(ctx.from!.id));
    await ensureUser(ctx.from!.id, lang, payload?.startsWith('ref_') ? 'ref' : payload);
    await rememberInviter(ctx.from!.id, payload, isNew);
    await track(ctx.from!.id, 'bot_start', { payload, lang });
    await ctx.reply(T[lang].hello, {
      reply_markup: new InlineKeyboard().webApp(T[lang].open, webAppUrl(payload ? { src: payload } : undefined)),
    });
  });

  b.callbackQuery(/^login:([A-Za-z0-9_-]{20,40})$/, async (ctx) => {
    const lang = normalizeLang(ctx.from.language_code);
    // кнопка работает только в личном чате того, кому бот её прислал: пересланное сообщение вход не подтвердит
    if (ctx.callbackQuery.message?.chat.id !== ctx.from.id) return void (await ctx.answerCallbackQuery());
    await confirmLoginCode(ctx.match[1], ctx.from.id);
    await track(ctx.from.id, 'login_bot');
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(T[lang].loginDone).catch(() => undefined);
  });

  // база знаний Ики: только владельцы (ADMIN_IDS) — документ .md/.txt пополняет, /kb — сколько всего, /kb_clear — очистить
  const admin = (from?: { id: number; username?: string }) => !!from && isAdmin({ id: from.id, tg_username: from.username });
  b.on('message:document', async (ctx, next) => {
    if (!admin(ctx.from)) return next();
    const doc = ctx.message.document;
    const name = doc.file_name ?? 'документ';
    if (!/\.(md|txt|markdown)$/i.test(name) || (doc.file_size ?? 0) > 2_000_000) {
      return void (await ctx.reply('Пришли текстом: файл .txt или .md до 2 МБ. Документ Word можно сохранить как «Обычный текст».'));
    }
    const file = await ctx.api.getFile(doc.file_id);
    const res = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${file.file_path}`);
    if (!res.ok) return void (await ctx.reply('Не получилось скачать файл, пришли ещё раз.'));
    const n = await addDocument(name.replace(/\.(md|txt|markdown)$/i, ''), await res.text());
    const st = await kbStats();
    await ctx.reply(`Добавил в базу Ики: «${name}» — ${n} кусков. Всего в базе: документов ${st.docs}, кусков ${st.parts}.`);
  });
  b.command('kb', async (ctx) => {
    if (!admin(ctx.from)) return;
    const st = await kbStats();
    await ctx.reply(`База Ики: документов ${st.docs}, кусков ${st.parts}. Пришли файл .txt или .md — добавлю; тот же файл ещё раз — заменю. /kb_clear — очистить всё.`);
  });
  b.command('kb_clear', async (ctx) => {
    if (!admin(ctx.from)) return;
    await kbClear();
    await ctx.reply('База Ики очищена.');
  });

  // возврат звёзд: только владельцы. /refund — свой последний платёж (проверка оплаты), /refund <id> — последний платёж человека
  b.command('refund', async (ctx) => {
    if (!admin(ctx.from)) return;
    const arg = ctx.match?.trim();
    const uid = arg ? Number(arg) : ctx.from!.id;
    if (!Number.isInteger(uid) || uid <= 0) return void (await ctx.reply('Формат: /refund или /refund <Telegram ID>'));
    const p = await lastPayment(uid);
    if (!p) return void (await ctx.reply('Платежей для возврата нет.'));
    try {
      await ctx.api.refundStarPayment(uid, p.charge_id);
    } catch (e) {
      return void (await ctx.reply(`Telegram не вернул звёзды: ${(e as Error).message}`));
    }
    await markRefunded(p.charge_id);
    // доступ, купленный этим платежом, снимаем
    const u = await getUser(uid);
    if (u) {
      if (p.product === 'goal') await updateUser(uid, { goal_passes: Math.max(0, u.goal_passes - 1) });
      else await updateUser(uid, p.product === 'map' ? { sub_until: null } : { coach_until: null });
    }
    await track(uid, 'refund', { product: p.product, stars: p.stars, by: ctx.from!.id });
    await ctx.reply(`Вернул ${p.stars} ⭐ за «${p.product}» (${p.created_at}). Доступ по этому платежу снят.`);
  });

  // сводка воронки: только владельцы. /stats — за 7 дней, /stats 30 — за 30
  const STEP_RU: Record<string, string> = {
    bot_start: 'открыли бота', offer_cta: 'начали с оффера', profile_done: 'заполнили профиль', tests_done: 'ответили на 9 вопросов', result_seen: 'увидели карту', goal_set: 'выбрали цель',
    plan_started: 'начали план', checkin: 'отметили шаг', week_checkin: 'подвели неделю', coach_message: 'писали Ики',
    invoice: 'открыли оплату', paid: 'оплатили',
  };
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
  b.command('stats', async (ctx) => {
    if (!admin(ctx.from)) return;
    const days = Number(ctx.match?.trim() || 7);
    if (!Number.isInteger(days) || days < 1 || days > 365) return void (await ctx.reply('Формат: /stats или /stats <дней 1–365>'));
    const s = await funnelStats(days);
    const top = s.steps[0].n || 1;
    const lines = s.steps.map((x) => `${STEP_RU[x.name]}: ${x.n}${x.name === 'bot_start' ? '' : ` (${Math.round((x.n / top) * 100)}%)`}`);
    await ctx.reply([
      `За ${days} дн.: новых ${s.fresh}, всего людей ${s.total}.`, '',
      ...lines, '',
      `Звёзды: ${s.stars} ⭐ (${s.payments} оплат, без возвратов).`, '',
      `Первый шаг в день оплаты: ${s.firstStep.started} из ${s.firstStep.paid} (${pct(s.firstStep.started, s.firstStep.paid)}, цель > 80%)`,
      `Вернулись через неделю (D7): ${s.d7.back} из ${s.d7.cohort} (${pct(s.d7.back, s.d7.cohort)}, цель > 15%)`,
      `Продлили подписку хотя бы раз: ${s.renew.renewed} из ${s.renew.due} (${pct(s.renew.renewed, s.renew.due)}, цель ≥ 50%)`,
      `Пришли по приглашению: ${s.invited} из ${s.fresh} новых (${pct(s.invited, s.fresh)}, цель ≥ 15%)`,
    ].join('\n'));
  });

  b.command('paysupport', (ctx) => ctx.reply(T[normalizeLang(ctx.from?.language_code)].support));

  // свой Telegram ID — для поддержки и для доступа тестировщиков (FREE_ACCESS_IDS)
  b.command('id', (ctx) => ctx.reply(normalizeLang(ctx.from?.language_code) === 'ru' ? `Твой Telegram ID: ${ctx.from?.id}` : `Your Telegram ID: ${ctx.from?.id}`));

  // номер, которым человек поделился кнопкой из приложения: принимаем только свой собственный контакт
  b.on('message:contact', async (ctx) => {
    const ct = ctx.message.contact;
    const u = await getUser(ctx.from.id);
    if (ct.user_id !== ctx.from.id || !u) return;
    await updateUser(u.id, { phone: ct.phone_number.replace(/[^\d+]/g, '').slice(0, 20), contacts_consent_at: new Date().toISOString() });
    await track(u.id, 'phone_shared');
    await ctx.reply(T[u.lang].phoneSaved);
  });

  b.on('pre_checkout_query', async (ctx) => {
    try {
      const { u, p } = JSON.parse(ctx.preCheckoutQuery.invoice_payload) as { u: number; p: Product };
      const ok = u === ctx.from.id && PRODUCTS.includes(p) && !!(await getUser(u));
      await ctx.answerPreCheckoutQuery(ok, ok ? undefined : { error_message: 'Invoice is not valid' });
    } catch {
      await ctx.answerPreCheckoutQuery(false, { error_message: 'Invoice is not valid' });
    }
  });

  b.on('message:successful_payment', async (ctx) => {
    const sp = ctx.message.successful_payment;
    const { u, p } = JSON.parse(sp.invoice_payload) as { u: number; p: Product };
    await recordPayment(sp.telegram_payment_charge_id, u, p, sp.total_amount);
    const row = await getUser(u);
    if (p === 'goal') {
      // путь на паузе посреди цикла — разовая оплата продолжает именно его; иначе — новая цель про запас
      const d = row ? getJourney(row) : null;
      if (row && d?.plan && !d.plan.pass && !access(row).mapActive) await saveJourney(u, { ...d, plan: { ...d.plan, pass: true } });
      else await updateUser(u, { goal_passes: (row?.goal_passes ?? 0) + 1 });
    } else {
      // подарок за переход с разовой цели: срок подписки длиннее на SWITCH_BONUS_DAYS — при первой оплате и при каждом продлении,
      // иначе дата продления от Telegram перекрыла бы подарок; после отмены доступ держится эти дни сверх оплаченного
      const bonus = await switchBonus(u);
      if (bonus.eligible) await track(u, 'switch_bonus', { product: p, days: config.switchBonusDays });
      const extra = bonus.eligible || bonus.given ? config.switchBonusDays * 24 * 3600 * 1000 : 0;
      const until = new Date((sp.subscription_expiration_date
        ? sp.subscription_expiration_date * 1000
        : Date.now() + 30 * 24 * 3600 * 1000) + extra).toISOString();
      await updateUser(u, p === 'map' ? { sub_until: until } : { coach_until: until });
      // перешёл на Ики — старая подписка не продлевается: Ики уже включает путь
      if (p === 'coach' && row && row.sub_until && new Date(row.sub_until).getTime() > Date.now()) {
        const charge = await lastCharge(u, 'map');
        if (charge) await ctx.api.editUserStarSubscription(u, charge, true).catch(() => undefined);
      }
    }
    await track(u, 'paid', { product: p, stars: sp.total_amount });
    const lang = row?.lang ?? 'en';
    await ctx.reply(T[lang].paid[p], {
      reply_markup: new InlineKeyboard().webApp(T[lang].open, webAppUrl(p === 'coach' ? { open: 'coach' } : undefined)),
    });
  });

  b.catch(async (e) => {
    console.error('bot error', e.error);
    await alertOwner('bot', String((e.error as Error)?.message ?? e.error));
  });
}

/** Пригласившему: друг прошёл тесты, награда начислена. */
export function notifyRefReward(inviterId: number, lang: string) {
  const l: Lang = lang === 'ru' ? 'ru' : 'en';
  return getBot().api.sendMessage(inviterId, T[l].refReward, { reply_markup: new InlineKeyboard().webApp(T[l].open, webAppUrl({ open: 'coach' })) });
}

export async function createInvoice(userId: number, lang: Lang, product: Product): Promise<string> {
  const payload = JSON.stringify({ u: userId, p: product });
  return getBot().api.createInvoiceLink(
    T[lang].title[product],
    T[lang].desc[product],
    payload,
    '', // для звёзд provider_token пустой
    'XTR',
    [{ label: T[lang].title[product], amount: PRICE[product]() }],
    product === 'goal' ? undefined : { subscription_period: 30 * 24 * 3600 },
  );
}

/** Workers: Telegram присылает обновления на /bot, секрет — в заголовке (см. webhookSecret). */
export function webhook(req: Request) {
  return webhookCallback(getBot(), 'cloudflare-mod', { secretToken: webhookSecret() })(req);
}

/**
 * Подключить бота к этому адресу: вебхук с секретом, кнопка «Мой путь», команды.
 * Токен сервер берёт из своего секрета — вызывать можно сколько угодно раз, ведёт всегда на этот же сервер.
 */
export async function connectBot(origin: string) {
  const api = getBot().api;
  const app = config.webAppUrl || origin;
  await api.setWebhook(`${origin}/bot`, { secret_token: webhookSecret(), allowed_updates: ['message', 'callback_query', 'pre_checkout_query'] });
  await api.setChatMenuButton({ menu_button: { type: 'web_app', text: T.ru.menu, web_app: { url: app } } });
  await api.setMyCommands([{ command: 'start', description: 'Открыть мой путь' }, { command: 'paysupport', description: 'Вопросы по оплате' }]);
  await api.setMyCommands([{ command: 'start', description: 'Open my path' }, { command: 'paysupport', description: 'Payment questions' }], { language_code: 'en' });
  const me = await api.getMe();
  return { bot: me.username, webhook: `${origin}/bot`, app };
}

/** Node: бот опрашивает Telegram сам (long polling) — для запуска на своём компьютере или сервере. */
export async function startPolling() {
  if (!config.botToken || !config.webAppUrl) {
    console.warn('BOT_TOKEN или WEBAPP_URL не заданы — бот не запускается, работает только API');
    return;
  }
  // bot.start() снимает вебхук: для локального запуска нужен отдельный тестовый бот, не боевой
  const b = getBot();
  await b.api.setChatMenuButton({ menu_button: { type: 'web_app', text: T.ru.menu, web_app: { url: config.webAppUrl } } });
  void b.start({ allowed_updates: ['message', 'callback_query', 'pre_checkout_query'] });
  console.log('bot started');
}
