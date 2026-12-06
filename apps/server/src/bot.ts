import { Bot, InlineKeyboard } from 'grammy';
import { normalizeLang, type Lang } from '@karta/core';
import { config } from './config.js';
import { access, ensureUser, getJourney, getUser, recordPayment, saveJourney, track, updateUser } from './db.js';

export const bot = new Bot(config.botToken || 'disabled');

/** goal — разово одна цель и путь к ней; map — подписка на все следующие цели. */
export type Product = 'goal' | 'map';

const T = {
  ru: {
    hello: 'Посмотри, на что ты способен на самом деле. За 10 минут: твои сильные стороны, зона роста и направление, куда расти.',
    open: 'Собрать мою карту',
    menu: 'Мой путь',
    phoneSaved: 'Номер сохранён в аккаунте. Удалить его можно в приложении: меню → Мой аккаунт.',
    paid: {
      goal: 'Цель оплачена. Возвращайся в приложение: выберем цель и соберём план под твой ритм.',
      map: 'Подписка оформлена. Возвращайся в приложение: поставим цель и соберём план под твой ритм.',
    },
    support: 'По вопросам оплаты напиши сюда в ответ — мы ответим в течение суток. Возврат звёзд возможен, если план ещё не был собран.',
    title: { goal: 'Одна цель и путь к ней', map: 'Подписка: путь от цели к цели' },
    desc: {
      goal: 'Измеримая цель, план на 4 недели под твой ритм, трекер и итог «было → стало». Оплата один раз',
      map: 'Все цели подряд: план, трекер, подстройка нагрузки и следующая цель после итога. Продлевается каждые 30 дней, отменить можно в любой момент',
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
    },
    support: 'For payment questions, reply here and we will answer within a day. Stars can be refunded if the plan has not been built yet.',
    title: { goal: 'One goal and the path to it', map: 'Subscription: goal after goal' },
    desc: {
      goal: 'A measurable goal, a 4-week plan around your rhythm, a tracker and a before → after review. Paid once',
      map: 'Every goal in a row: plan, tracker, load adjustment and the next goal after each review. Renews every 30 days, cancel anytime',
    },
  },
} satisfies Record<Lang, unknown>;

function webAppUrl(startParam?: string) {
  if (!startParam) return config.webAppUrl;
  const u = new URL(config.webAppUrl);
  u.searchParams.set('src', startParam);
  return u.toString();
}

bot.command('start', async (ctx) => {
  const lang = normalizeLang(ctx.from?.language_code);
  // t.me/<bot>?start=src_ep1_ru — метка ролика и языка для теста гипотез
  const payload = ctx.match?.trim() || undefined;
  ensureUser(ctx.from!.id, lang, payload);
  track(ctx.from!.id, 'bot_start', { payload, lang });
  await ctx.reply(T[lang].hello, {
    reply_markup: new InlineKeyboard().webApp(T[lang].open, webAppUrl(payload)),
  });
});

bot.command('paysupport', (ctx) => ctx.reply(T[normalizeLang(ctx.from?.language_code)].support));

// номер, которым человек поделился кнопкой из приложения: принимаем только свой собственный контакт
bot.on('message:contact', async (ctx) => {
  const ct = ctx.message.contact;
  if (ct.user_id !== ctx.from.id || !getUser(ctx.from.id)) return;
  updateUser(ctx.from.id, { phone: ct.phone_number.replace(/[^\d+]/g, '').slice(0, 20), contacts_consent_at: new Date().toISOString() });
  track(ctx.from.id, 'phone_shared');
  await ctx.reply(T[getUser(ctx.from.id)!.lang].phoneSaved);
});

export async function createInvoice(userId: number, lang: Lang, product: Product): Promise<string> {
  const amount = product === 'goal' ? config.priceGoal : config.priceMapMonth;
  const payload = JSON.stringify({ u: userId, p: product });
  return bot.api.createInvoiceLink(
    T[lang].title[product],
    T[lang].desc[product],
    payload,
    '', // для звёзд provider_token пустой
    'XTR',
    [{ label: T[lang].title[product], amount }],
    product === 'map' ? { subscription_period: 30 * 24 * 3600 } : undefined,
  );
}

bot.on('pre_checkout_query', async (ctx) => {
  try {
    const { u, p } = JSON.parse(ctx.preCheckoutQuery.invoice_payload) as { u: number; p: Product };
    const ok = u === ctx.from.id && (p === 'goal' || p === 'map') && !!getUser(u);
    await ctx.answerPreCheckoutQuery(ok, ok ? undefined : { error_message: 'Invoice is not valid' });
  } catch {
    await ctx.answerPreCheckoutQuery(false, { error_message: 'Invoice is not valid' });
  }
});

bot.on('message:successful_payment', async (ctx) => {
  const sp = ctx.message.successful_payment;
  const { u, p } = JSON.parse(sp.invoice_payload) as { u: number; p: Product };
  recordPayment(sp.telegram_payment_charge_id, u, p, sp.total_amount);
  if (p === 'goal') {
    // путь на паузе посреди цикла — разовая оплата продолжает именно его; иначе — новая цель про запас
    const row = getUser(u);
    const d = row ? getJourney(row) : null;
    if (row && d?.plan && !d.plan.pass && !access(row).mapActive) saveJourney(u, { ...d, plan: { ...d.plan, pass: true } });
    else updateUser(u, { goal_passes: (row?.goal_passes ?? 0) + 1 });
  }
  if (p === 'map') {
    const until = sp.subscription_expiration_date
      ? new Date(sp.subscription_expiration_date * 1000)
      : new Date(Date.now() + 30 * 24 * 3600 * 1000);
    updateUser(u, { sub_until: until.toISOString() });
  }
  track(u, 'paid', { product: p, stars: sp.total_amount });
  const lang = getUser(u)?.lang ?? 'en';
  await ctx.reply(T[lang].paid[p], { reply_markup: new InlineKeyboard().webApp(T[lang].open, config.webAppUrl) });
});

export async function setupBot() {
  if (!config.botToken || !config.webAppUrl) {
    console.warn('BOT_TOKEN или WEBAPP_URL не заданы — бот не запускается, работает только API');
    return;
  }
  await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: T.ru.menu, web_app: { url: config.webAppUrl } } });
  bot.catch((e) => console.error('bot error', e.error));
  bot.start({ allowed_updates: ['message', 'pre_checkout_query'] });
  console.log('bot started');
}
