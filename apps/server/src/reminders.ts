import { alertOwner } from './alerts.js';
import { InlineKeyboard } from 'grammy';
import { reminderInfo } from '@karta/core';
import { getBot, webAppUrl } from './bot.js';
import { config, freeAccess } from './config.js';
import { access, deletePushSub, getJourney, lapsedCandidates, pushSubs, remindable, track, updateUser, winbackSent, type UserRow } from './db.js';
import { sendPush, vapidPublicKey, type PushMessage } from './webpush.js';

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

/** Текст, кнопки (для бота) и короткий заголовок с адресом (для пуша). null — сегодня напоминать не о чем. */
export function reminderFor(u: UserRow, today: string) {
  const acc = access(u);
  const d = getJourney(u);
  const info = reminderInfo(d, { birthDate: u.birth_date, lang: u.lang, paid: acc.mapActive, passes: u.goal_passes, today, byAnswers: config.mapByAnswers });
  // нет доступа (кончилась подписка, а цикл не оплачен разово) — не напоминаем: экран продления покажет приложение
  if (!info || info.stage === 'renew') return null;
  const ru = u.lang === 'ru';
  const kb = new InlineKeyboard();
  let text: string;
  let title: string;
  let url = '/';
  if (info.stage === 'review') {
    title = ru ? '4 недели позади' : '4 weeks done';
    text = ru ? `4 недели позади. Подведём итог по цели «${info.goal}» и посмотрим, что изменилось.` : `4 weeks done. Let's review your goal "${info.goal}" and see what changed.`;
    kb.webApp(ru ? 'Подвести итог' : 'Review', webAppUrl());
  } else if (info.weekDue) {
    title = ru ? `Неделя ${info.weekDue} позади` : `Week ${info.weekDue} done`;
    text = ru ? `Неделя ${info.weekDue} позади. Отметь, как ты себя чувствуешь, и план подстроится под твой ритм.` : `Week ${info.weekDue} is done. Tell us how you feel and the plan will adjust to your rhythm.`;
    kb.webApp(ru ? 'Отметить неделю' : 'Check in', webAppUrl());
  } else if (info.first) {
    const task = `«${info.first.text}»`;
    const min = ru ? `около ${info.first.minutes} мин` : `about ${info.first.minutes} min`;
    url = `/?open=task:${info.first.id}`;
    title = info.missed ? (ru ? 'Вернуться легко' : 'Easy to come back')
      : info.streak > 1 ? (ru ? `${info.streak} ${plural(info.streak, 'день', 'дня', 'дней')} подряд` : `${info.streak} days in a row`)
      : (ru ? 'Шаг на сегодня' : 'Today\'s step');
    if (info.missed) {
      text = ru ? `Вчера не вышло — так бывает. Вернуться легко: сегодня один шаг — ${task}, ${min}.` : `Yesterday didn't work out — that happens. Coming back is easy: one step today — ${task.replace(/[«»]/g, '"')}, ${min}.`;
    } else if (info.streak > 1) {
      text = ru
        ? `${info.streak} ${plural(info.streak, 'день', 'дня', 'дней')} подряд — так держать. Шаг на сегодня: ${task}, ${min}. Пройдено ${info.progress}% пути к цели.`
        : `${info.streak} days in a row — keep it up. Today's step: ${task.replace(/[«»]/g, '"')}, ${min}. ${info.progress}% of the way to your goal.`;
    } else {
      text = ru ? `Шаг к цели «${info.goal}» на сегодня: ${task}, ${min}. Внутри — как сделать по шагам.` : `Today's step toward "${info.goal}": ${task.replace(/[«»]/g, '"')}, ${min}. Inside: how to do it step by step.`;
    }
    kb.webApp(ru ? 'Открыть задачу' : 'Open the task', webAppUrl({ open: `task:${info.first.id}` }));
    if (acc.coach) kb.row().webApp(ru ? 'Спросить Ики' : 'Ask Iki', webAppUrl({ open: 'coach' }));
  } else {
    return null;
  }
  return { text, kb, push: { title, body: text, url, tag: 'iki-remind', badge: 1, lang: u.lang } satisfies PushMessage };
}

/**
 * Напоминания в локальный час человека (по умолчанию 9:00, выключаются в приложении).
 * Каналы: сообщение бота (если не выключено) и пуш на каждое устройство, где включены уведомления.
 * задача на сегодня с кнопкой, которая открывает именно её; недельная отметка; итог цикла;
 * после пропуска — мягкое приглашение вернуться. Одно сообщение в день.
 * Node зовёт каждые 10 минут, Workers — по расписанию (cron в wrangler.toml).
 */
export async function runReminders(now = Date.now()) {
  const viaBot = !!config.botToken && !!config.webAppUrl;
  const viaPush = !!vapidPublicKey();
  if (!viaBot && !viaPush) return;
  for (const u of await remindable()) {
    const local = new Date(now + u.tz_offset * 60000);
    const today = local.toISOString().slice(0, 10);
    if (local.getUTCHours() !== u.remind_hour || u.last_remind === today) continue;
    const subs = viaPush ? await pushSubs(u.id) : [];
    const toBot = viaBot && !!u.remind_tg;
    if (!toBot && !subs.length) continue;
    const r = reminderFor(u, today);
    if (!r) continue;
    // done — сегодня больше не напоминать: дошло хоть куда-то или человек остановил бота
    let done = false;
    if (toBot) {
      try {
        await getBot().api.sendMessage(u.id, r.text, { reply_markup: r.kb });
        done = true;
      } catch (e) {
        if ((e as { error_code?: number }).error_code === 403) done = true;
        else {
          console.error('reminder failed', u.id, (e as Error).message);
          await alertOwner('reminders', `${u.id}: ${(e as Error).message}`);
        }
      }
    }
    for (const s of subs) {
      try {
        const res = await sendPush(s, r.push);
        if (res.gone) await deletePushSub(s.endpoint); // приложение удалено или уведомления выключены
        else if (res.ok) done = true;
        else console.error('push failed', u.id, res.status);
      } catch (e) {
        console.error('push failed', u.id, (e as Error).message);
      }
    }
    if (done) await updateUser(u.id, { last_remind: today });
  }
}

/* ---------- возврат ушедших: подписка кончилась и не продлена ---------- */

export const WINBACK_DAYS = [3, 7, 14];
const DAY = 24 * 3600 * 1000;

/**
 * Письмо на 3-й, 7-й и 14-й день паузы: что человек уже сделал и кнопка «продолжить».
 * Пропущенные отметки не догоняем — уходит только самая поздняя из наступивших. После 16 дней — молчим.
 */
export function winbackFor(u: UserRow, now: number) {
  // доступ без оплаты (владелец, тестировщики) — не пишем; оплаченный срок ещё идёт — days < 0, тоже не пишем
  if (freeAccess(u)) return null;
  const ends = [u.sub_until, u.coach_until].filter(Boolean).map((x) => Date.parse(x!)).filter((x) => !Number.isNaN(x));
  if (!ends.length) return null;
  const end = Math.max(...ends);
  const days = Math.floor((now - end) / DAY);
  if (days < WINBACK_DAYS[0] || days > 16) return null;
  const day = [...WINBACK_DAYS].reverse().find((d) => days >= d)!;
  const d = getJourney(u);
  const steps = d.checks.length;
  const goals = d.history.length;
  const goal = d.plan?.goal ?? d.history.at(-1)?.goal;
  const ru = u.lang === 'ru';
  let text: string;
  if (day === 14) {
    text = ru
      ? `${goal ? `Цель «${goal}» ждёт. ` : ''}Всё, что ты сделал, сохранилось: ${steps} ${plural(steps, 'шаг', 'шага', 'шагов')}. Вернуться можно в любой день — с того же места.`
      : `${goal ? `Your goal "${goal}" is waiting. ` : ''}Everything you did is saved: ${steps} steps. You can come back any day, right where you left off.`;
  } else {
    const done = ru
      ? `${steps} ${plural(steps, 'шаг', 'шага', 'шагов')}${goals ? ` и ${goals} ${plural(goals, 'цель', 'цели', 'целей')}` : ''}`
      : `${steps} steps${goals ? ` and ${goals} ${goals === 1 ? 'goal' : 'goals'}` : ''}`;
    text = ru
      ? `Твой путь на паузе ${days} ${plural(days, 'день', 'дня', 'дней')}. За время с iki у тебя ${done}. Всё сохранилось — продолжим с того же места?`
      : `Your path has been paused for ${days} days. With iki you have done ${done}. Everything is saved — shall we pick up where you left off?`;
  }
  const kb = new InlineKeyboard().webApp(ru ? 'Продолжить путь' : 'Continue my path', webAppUrl());
  return { key: `${day}:${new Date(end).toISOString().slice(0, 10)}`, day, text, kb };
}

/** Раз в день в час напоминаний: письма возврата ботом. Выключенные напоминания и остановленный бот — не пишем. */
export async function runWinback(now = Date.now()) {
  if (!config.botToken || !config.webAppUrl) return;
  for (const u of await lapsedCandidates()) {
    const local = new Date(now + u.tz_offset * 60000);
    const today = local.toISOString().slice(0, 10);
    if (local.getUTCHours() !== u.remind_hour || u.last_remind === today) continue;
    const w = winbackFor(u, now);
    if (!w || (await winbackSent(u.id, w.key))) continue;
    try {
      await getBot().api.sendMessage(u.id, w.text, { reply_markup: w.kb });
    } catch (e) {
      if ((e as { error_code?: number }).error_code !== 403) {
        console.error('winback failed', u.id, (e as Error).message);
        await alertOwner('reminders', `возврат ${u.id}: ${(e as Error).message}`);
        continue;
      }
    }
    await track(u.id, 'winback', { key: w.key });
    await updateUser(u.id, { last_remind: today });
  }
}
