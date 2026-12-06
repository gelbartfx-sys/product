import { Bot, InlineKeyboard } from 'grammy';
import { normalizeLang, type Lang } from '@karta/core';
import { config } from './config.js';
import { ensureUser, getUser, recordPayment, track, updateUser } from './db.js';

export const bot = new Bot(config.botToken || 'disabled');

export type Product = 'ikigai' | 'map';

const T = {
  ru: {
    hello: 'Узнай, в чём ты сильнее, чем думаешь. Укажи дату рождения — и бесплатно получишь свой профиль: как тебя видят и где твои деньги.',
    open: 'Открыть мой профиль',
    menu: 'Карта',
    paid: { ikigai: 'Оплата прошла. Открывай приложение: 9 вопросов уже ждут.', map: 'Подписка активна. Карта на 90 дней и трекер открыты.' },
    support: 'По вопросам оплаты напиши сюда в ответ — мы ответим в течение суток. Возврат звёзд возможен, если разбор ещё не был сформирован.',
    title: { ikigai: 'Твоё дело: 9 вопросов и карта', map: 'Карта на 90 дней' },
    desc: {
      ikigai: 'Ещё 3 раздела, 9 вопросов и личная карта твоего дела с тремя экспериментами на 30 дней',
      map: 'План на 90 дней по 8 сферам, шаги на каждый день, уровни прокачки и напоминания',
    },
  },
  en: {
    hello: 'Find out where you are stronger than you think. Enter your birth date and get your profile for free: how people see you and where your money is.',
    open: 'Open my profile',
    menu: 'Map',
    paid: { ikigai: 'Payment received. Open the app: your 9 questions are waiting.', map: 'Subscription active. Your 90-day map and tracker are open.' },
    support: 'For payment questions, reply here and we will answer within a day. Stars can be refunded if the reading has not been generated yet.',
    title: { ikigai: 'Your path: 9 questions and a map', map: '90-day map' },
    desc: {
      ikigai: '3 more sections, 9 questions and a personal path map with three 30-day experiments',
      map: 'A 90-day plan across 8 areas, daily steps, levels and reminders',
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
