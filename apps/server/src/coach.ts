import { COACH_RULES, dossier, type Ctx, type JourneyData } from '@karta/core';
import type { UserRow } from './db.js';

/**
 * Инструкция Проводнику на сервере: общие правила и досье из ядра плюс точный список слов,
 * которые нельзя произносить (правило 2 CLAUDE.md). Этот список живёт только здесь, в браузер не уходит.
 */
const BANNED = {
  ru: 'Запрещённые слова — никогда их не произноси, даже если человек спросит прямо: «матрица», «энергия», «аркан», «карма», «нумерология», «дата рождения», названия арканов и любые числа расчёта.',
  en: 'Banned words — never say them, even if asked directly: "matrix", "energy", "arcana", "karma", "numerology", "date of birth", arcana names and any calculation numbers.',
};

export function systemPrompt(u: UserRow, d: JourneyData, c: Ctx) {
  const person = { name: u.name || u.tg_name, gender: u.gender, memo: u.coach_memo };
  return `${COACH_RULES[c.lang]}\n${BANNED[c.lang]}\n\n${dossier(person, d, c)}`;
}

export { addMemo, memoOf, toMessages, visible } from '@karta/core';
