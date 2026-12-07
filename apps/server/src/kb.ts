import { kbAdd, kbSearch } from './db.js';

/**
 * База знаний Ики (материалы методики). Владелец присылает боту документ .md/.txt — он режется на куски
 * по абзацам и попадает в полнотекстовый поиск. К каждому вопросу Ики подтягиваются 4 самых подходящих куска.
 * Термины методики человек не видит: правило про запретные слова (coach.ts) действует и на эти знания.
 */

const CHUNK = 900;

export function chunks(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const p of text.replace(/\r/g, '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
    if (cur && cur.length + p.length > CHUNK) { out.push(cur); cur = ''; }
    if (p.length > CHUNK * 1.5) {
      // очень длинный абзац — по предложениям
      for (const s of p.split(/(?<=[.!?…])\s+/)) {
        if (cur && cur.length + s.length > CHUNK) { out.push(cur); cur = ''; }
        cur = cur ? `${cur} ${s}` : s;
      }
    } else cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) out.push(cur);
  return out;
}

export async function addDocument(topic: string, text: string) {
  const parts = chunks(text);
  await kbAdd(topic.slice(0, 120), parts);
  return parts.length;
}

/**
 * Запрос для поиска: значимые слова вопроса, обрезанные до первых 4 букв — грубая замена стемминга
 * («деньги», «деньгам» → «день*»). ponytail: чередования вроде «денег» не найдутся; если не хватит —
 * смысловой поиск через Workers AI (bge-m3) + Vectorize.
 */
const STOP = new Set(['как', 'что', 'мне', 'мой', 'моя', 'это', 'для', 'или', 'так', 'где', 'когда', 'почему', 'the', 'and', 'for', 'how', 'what', 'you']);
export function ftsQuery(q: string) {
  const words = [...new Set((q.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 4)))].slice(0, 12);
  return words.map((w) => `"${w}"*`).join(' OR ');
}

/** Знания к вопросу — блок для инструкции Ики или пусто, если в базе ничего подходящего. */
export async function knowledgeFor(question: string, lang: 'ru' | 'en') {
  const q = ftsQuery(question);
  if (!q) return '';
  const found = await kbSearch(q, 4).catch(() => []);
  if (!found.length) return '';
  const head = lang === 'ru'
    ? 'Внутренние знания по методике — опирайся на них в ответе, но пересказывай своими словами, языком качеств и жизненных ситуаций. Названия систем, термины и числа отсюда не произноси.'
    : 'Internal method knowledge — use it in your answer, but retell it in your own words, in terms of qualities and life situations. Never say system names, terms or numbers from it.';
  return `${head}\n\n${found.map((f) => `— ${f.text}`).join('\n\n')}`;
}
