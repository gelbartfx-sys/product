import { InlineKeyboard } from 'grammy';
import { todayActions } from '@karta/core';
import { bot } from './bot.js';
import { config } from './config.js';
import { activeSubscribers, getCheckins, getMap, updateUser } from './db.js';

/**
 * Ежедневное напоминание подписчикам в их локальный час (по умолчанию 9:00).
 * В воскресенье вместо обычного текста — итог недели.
 */
export function startReminders() {
  if (!config.botToken || !config.webAppUrl) return;
  const tick = async () => {
    const now = Date.now();
    for (const u of activeSubscribers()) {
      const local = new Date(now + u.tz_offset * 60000);
      const localDate = local.toISOString().slice(0, 10);
      if (local.getUTCHours() !== u.remind_hour || u.last_remind === localDate) continue;
      const map = getMap(u.id);
      if (!map) continue;
      const since = new Date(local.getTime() - 6 * 86400000).toISOString().slice(0, 10);
      const checkins = getCheckins(u.id, since);
      const actions = todayActions(map, localDate, checkins.filter((c) => c.date < localDate));
      const isSunday = local.getUTCDay() === 0;
      const days = new Set(checkins.map((c) => c.date)).size;
      const text = u.lang === 'ru'
        ? isSunday
          ? `Итог недели: ты отмечал действия ${days} из 7 дней. Загляни в карту и выбери, что усилить на следующей неделе.`
          : `Доброе утро! На сегодня ${actions.length} шагов к цели «${map.goal}».`
        : isSunday
          ? `Week in review: you checked in on ${days} of 7 days. Open your map and pick what to strengthen next week.`
          : `Good morning! ${actions.length} steps toward "${map.goal}" today.`;
      try {
        await bot.api.sendMessage(u.id, text, {
          reply_markup: new InlineKeyboard().webApp(u.lang === 'ru' ? 'Открыть «Сегодня»' : 'Open Today', config.webAppUrl + '#today'),
        });
        updateUser(u.id, { last_remind: localDate });
      } catch (e) {
        console.error('reminder failed', u.id, (e as Error).message);
      }
    }
  };
  setInterval(() => void tick(), 10 * 60 * 1000);
  void tick();
}
