import { Bot, InlineKeyboard } from 'grammy';
import { normalizeLang, type Lang } from '@karta/core';
import { config } from './config.js';
import { ensureUser, getUser, recordPayment, track, updateUser } from './db.js';

export const bot = new Bot(config.botToken || 'disabled');

export type Product = 'ikigai' | 'map';

const T = {
  ru: {
    hello: 'Посмотри, на что ты способен на самом деле. За 10 минут: твои сильные стороны, зона роста и направление, куда расти.',
    open: 'Собрать мою карту',
    menu: 'Мой путь',
    paid: { ikigai: 'Оплата прошла. Открывай приложение.', map: 'Сопровождение открыто. Возвращайся в приложение: поставим цель и соберём план под твой ритм.' },
    support: 'По вопросам оплаты напиши сюда в ответ — мы ответим в течение суток. Возврат звёзд возможен, если план ещё не был собран.',
    title: { ikigai: 'Твоё дело: 9 вопросов и карта', map: 'Сопровождение к цели' },
    desc: {
      ikigai: 'Полный разбор, 9 вопросов и личная карта из 10 разделов с тремя экспериментами на 30 дней',
      map: 'Рекомендации по сильным сторонам, разбор зоны роста, измеримая цель, план на 4 недели под твой ритм и ежедневный трекер',
    },
  },
  en: {
    hello: 'See what you are really capable of. In 10 minutes: your strengths, your growth zone and the direction to grow in.',
    open: 'Build my map',
    menu: 'My path',
    paid: { ikigai: 'Payment received. Open the app.', map: 'Guidance unlocked. Back to the app: let\'s set your goal and build a plan around your rhythm.' },
    support: 'For payment questions, reply here and we will answer within a day. Stars can be refunded if the plan has not been built yet.',
    title: { ikigai: 'Your path: 9 questions and a map', map: 'Guidance to your goal' },
    desc: {
      ikigai: 'Full reading, 9 questions and a personal 10-section map with three 30-day experiments',
      map: 'Advice on your strengths, a growth-zone breakdown, a measurable goal, a 4-week plan around your rhythm and a daily tracker',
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

export async function createInvoice(userId: number, lang: Lang, product: Product): Promise<string> {
  const amount = product === 'ikigai' ? config.priceIkigai : config.priceMapMonth;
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
    const ok = u === ctx.from.id && (p === 'ikigai' || p === 'map') && !!getUser(u);
    await ctx.answerPreCheckoutQuery(ok, ok ? undefined : { error_message: 'Invoice is not valid' });
  } catch {
    await ctx.answerPreCheckoutQuery(false, { error_message: 'Invoice is not valid' });
  }
});

bot.on('message:successful_payment', async (ctx) => {
  const sp = ctx.message.successful_payment;
  const { u, p } = JSON.parse(sp.invoice_payload) as { u: number; p: Product };
  recordPayment(sp.telegram_payment_charge_id, u, p, sp.total_amount);
  if (p === 'ikigai') updateUser(u, { ikigai_paid: 1 });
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
