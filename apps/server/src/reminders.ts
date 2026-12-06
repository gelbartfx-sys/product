import { InlineKeyboard } from 'grammy';
import { reminderInfo } from '@karta/core';
import { bot } from './bot.js';
import { config } from './config.js';
import { activeSubscribers, getJourney, updateUser } from './db.js';

/**
 * Ежедневное напоминание подписчикам в их локальный час (по умолчанию 9:00):
 * сколько шагов на сегодня. В день недельной отметки — приглашение отметить неделю,
 * после 4 недель — подвести итог цикла.
 */
export function startReminders() {
  if (!config.botToken || !config.webAppUrl) return;
  const tick = async () => {
    const now = Date.now();
    for (const u of activeSubscribers()) {
      const local = new Date(now + u.tz_offset * 60000);
      const today = local.toISOString().slice(0, 10);
      if (local.getUTCHours() !== u.remind_hour || u.last_remind === today) continue;
      const info = reminderInfo(getJourney(u), { birthDate: u.birth_date, lang: u.lang, paid: true, today });
      if (!info) continue;
      const ru = u.lang === 'ru';
      const text = info.stage === 'review'
        ? (ru ? `4 недели позади. Подведём итог по цели «${info.goal}» и посмотрим, что изменилось.` : `4 weeks done. Let's review your goal "${info.goal}" and see what changed.`)
        : info.weekDue
          ? (ru ? `Неделя ${info.weekDue} позади. Отметь, как ты себя чувствуешь, и мы подстроим план под твой ритм.` : `Week ${info.weekDue} is done. Tell us how you feel and we will adjust the plan to your rhythm.`)
          : info.steps
            ? (ru ? `Доброе утро! На сегодня ${info.steps} ${info.steps === 1 ? 'шаг' : 'шага'} к цели «${info.goal}».` : `Good morning! ${info.steps} step${info.steps === 1 ? '' : 's'} toward "${info.goal}" today.`)
            : null;
      if (!text) continue;
      try {
        await bot.api.sendMessage(u.id, text, {
          reply_markup: new InlineKeyboard().webApp(ru ? 'Открыть мой путь' : 'Open my path', config.webAppUrl),
        });
        updateUser(u.id, { last_remind: today });
      } catch (e) {
        console.error('reminder failed', u.id, (e as Error).message);
      }
    }
  };
  setInterval(() => void tick(), 10 * 60 * 1000);
  void tick();
}
