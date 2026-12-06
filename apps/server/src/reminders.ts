import { InlineKeyboard } from 'grammy';
import { reminderInfo } from '@karta/core';
import { getBot, webAppUrl } from './bot.js';
import { config } from './config.js';
import { access, getJourney, remindable, updateUser, type UserRow } from './db.js';

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

/** Текст и кнопки напоминания. null — сегодня напоминать не о чем. */
export function reminderFor(u: UserRow, today: string) {
  const acc = access(u);
  const d = getJourney(u);
  const info = reminderInfo(d, { birthDate: u.birth_date, lang: u.lang, paid: acc.mapActive, passes: u.goal_passes, today });
  // нет доступа (кончилась подписка, а цикл не оплачен разово) — не напоминаем: экран продления покажет приложение
  if (!info || info.stage === 'renew') return null;
  const ru = u.lang === 'ru';
  const kb = new InlineKeyboard();
  let text: string;
  if (info.stage === 'review') {
    text = ru ? `4 недели позади. Подведём итог по цели «${info.goal}» и посмотрим, что изменилось.` : `4 weeks done. Let's review your goal "${info.goal}" and see what changed.`;
    kb.webApp(ru ? 'Подвести итог' : 'Review', webAppUrl());
  } else if (info.weekDue) {
    text = ru ? `Неделя ${info.weekDue} позади. Отметь, как ты себя чувствуешь, и план подстроится под твой ритм.` : `Week ${info.weekDue} is done. Tell us how you feel and the plan will adjust to your rhythm.`;
    kb.webApp(ru ? 'Отметить неделю' : 'Check in', webAppUrl());
  } else if (info.first) {
    const task = `«${info.first.text}»`;
    const min = ru ? `около ${info.first.minutes} мин` : `about ${info.first.minutes} min`;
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
    if (acc.coach) kb.row().webApp(ru ? 'Спросить Проводника' : 'Ask my guide', webAppUrl({ open: 'coach' }));
  } else {
    return null;
  }
  return { text, kb };
}

/**
 * Напоминания в локальный час человека (по умолчанию 9:00, выключаются в приложении):
 * задача на сегодня с кнопкой, которая открывает именно её; недельная отметка; итог цикла;
 * после пропуска — мягкое приглашение вернуться. Одно сообщение в день.
 * Node зовёт каждые 10 минут, Workers — по расписанию (cron в wrangler.toml).
 */
export async function runReminders(now = Date.now()) {
  if (!config.botToken || !config.webAppUrl) return;
  for (const u of await remindable()) {
    const local = new Date(now + u.tz_offset * 60000);
    const today = local.toISOString().slice(0, 10);
    if (local.getUTCHours() !== u.remind_hour || u.last_remind === today) continue;
    const r = reminderFor(u, today);
    if (!r) continue;
    try {
      await getBot().api.sendMessage(u.id, r.text, { reply_markup: r.kb });
      await updateUser(u.id, { last_remind: today });
    } catch (e) {
      // 403 — человек остановил бота: не стучимся до завтра
      if ((e as { error_code?: number }).error_code === 403) await updateUser(u.id, { last_remind: today });
      else console.error('reminder failed', u.id, (e as Error).message);
    }
  }
}
