import { COACH_RULES, COACH_VOICE_RULE, dossier, type Ctx, type JourneyData } from '@karta/core';
import type { UserRow } from './db.js';

/**
 * Инструкция Ики на сервере: общие правила и досье из ядра плюс точный список слов,
 * которые нельзя произносить (правило 2 CLAUDE.md). Этот список живёт только здесь, в браузер не уходит.
 */
export const BANNED = {
  ru: 'Запрещённые слова — никогда их не произноси, даже если человек спросит прямо: «матрица», «энергия», «аркан», «карма», «нумерология», «дата рождения», названия арканов и любые числа расчёта.',
  en: 'Banned words — never say them, even if asked directly: "matrix", "energy", "arcana", "karma", "numerology", "date of birth", arcana names and any calculation numbers.',
};

export function systemPrompt(u: UserRow, d: JourneyData, c: Ctx, voice = false) {
  const person = { name: u.name || u.tg_name, gender: u.gender, memo: u.coach_memo, remindHour: u.remind_hour };
  return `${COACH_RULES[c.lang]}\n${BANNED[c.lang]}${voice ? `\n${COACH_VOICE_RULE[c.lang]}` : ''}\n\n${dossier(person, d, c)}`;
}

export { addMemo, doneOf, memoOf, settingsOf, toMessages, visible } from '@karta/core';
