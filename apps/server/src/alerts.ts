import { config } from './config.js';
import { alertDue, ownerIds } from './db.js';
import { getBot } from './bot.js';

const LABEL: Record<string, string> = {
  coach: 'Ики не ответил',
  quota: 'Кончился дневной лимит модели — Ики отвечает «устал»',
  model: 'Основная модель не ответила, сработала запасная',
  reading: 'Не написался подробный разбор',
  reminders: 'Не ушло напоминание',
  bot: 'Ошибка в боте (оплата, вход или команды)',
};

/**
 * Пишет владельцам (ADMIN_IDS) в бота о сбое, чтобы его замечал владелец, а не человек.
 * Каждый вид сбоя — не чаще раза в час; само оповещение никогда не ломает основной запрос.
 */
export async function alertOwner(kind: string, detail: string) {
  try {
    if (!config.botToken || !config.adminIds) return;
    const ids = await ownerIds(config.adminIds);
    if (!ids.length || !(await alertDue(kind))) return;
    const text = `⚠️ iki: ${LABEL[kind] ?? kind}\n${detail.slice(0, 300)}\n\nТакое же оповещение — не раньше чем через час. Подробности — в журнале Cloudflare.`;
    for (const id of ids) await getBot().api.sendMessage(id, text).catch(() => undefined);
  } catch {
    // ponytail: оповещение — вспомогательное, его сбой молча пропускаем
  }
}
