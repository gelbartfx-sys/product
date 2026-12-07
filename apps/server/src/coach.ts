import { COACH_RULES, COACH_VOICE_RULE, dossier, type Ctx, type JourneyData, type Lang } from '@karta/core';
import type { UserRow } from './db.js';

/**
 * Инструкция Ики на сервере: общие правила и досье из ядра плюс точный список слов,
 * которые нельзя произносить (правило 2 CLAUDE.md). Этот список живёт только здесь, в браузер не уходит.
 */
export const BANNED = {
  ru: 'Запрещённые слова — никогда их не произноси, даже если человек спросит прямо: «матрица», «энергия», «аркан», «карма», «нумерология», «дата рождения», названия арканов и любые числа расчёта.',
  en: 'Banned words — never say them, even if asked directly: "matrix", "energy", "arcana", "karma", "numerology", "date of birth", arcana names and any calculation numbers.',
};

/**
 * Страховка правила 2 на выходе: если модель всё же произнесла запретное слово, заменяем его словом
 * языка качеств (падеж сохраняем). Работает по целым словам, поэтому «карман» или «дата встречи» не трогает.
 */
type Rule = [RegExp, (m: RegExpMatchArray) => string];
const CASE_EI = (e = '') => (e === 'ей' || e === 'ею' ? 'ой' : e);
const WORDS: Record<Lang, Rule[]> = {
  ru: [
    [/^матриц(а|ы|е|у|ей|ею|ам|ами|ах)?$/, (m) => 'карт' + CASE_EI(m[1])],
    [/^энерги(я|и|ю|ей|ею|ям|ями|ях)$/, (m) => ({ я: 'сила', и: 'силы', ю: 'силу', ей: 'силой', ею: 'силой', ям: 'силам', ями: 'силами', ях: 'силах' })[m[1]]!],
    [/^энергетическ(\p{L}+)$/u, (m) => 'внутренн' + m[1].replace(/^[ио]/, 'и')],
    [/^аркан(а|у|ом|е|ы|ов|ам|ами|ах)?$/, (m) => ({ '': 'качество', а: 'качества', у: 'качеству', ом: 'качеством', е: 'качестве', ы: 'качества', ов: 'качеств', ам: 'качествам', ами: 'качествами', ах: 'качествах' })[m[1] ?? '']!],
    [/^карм(а|ы|е|у|ой|ою)$/, (m) => 'задач' + ({ а: 'а', ы: 'и', е: 'е', у: 'у', ой: 'ей', ою: 'ей' })[m[1]]!],
    [/^кармическ(\p{L}+)$/u, (m) => 'жизненн' + m[1].replace(/^и/, 'ы')],
    [/^нумерологи(я|и|ю|ей|ею)$/, (m) => ({ я: 'этот подход', и: 'этого подхода', ю: 'этот подход', ей: 'этим подходом', ею: 'этим подходом' })[m[1]]!],
    [/^нумерологическ(\p{L}+)$/u, () => 'такой'],
  ],
  en: [
    [/^matrix$/, () => 'map'], [/^matri(?:ces|xes)$/, () => 'maps'],
    [/^energy$/, () => 'drive'], [/^energies$/, () => 'drives'], [/^energetic(?:al)?$/, () => 'inner'],
    [/^arcan(?:a|um|as)$/, () => 'quality'], [/^karma$/, () => 'lesson'], [/^karmic$/, () => 'life'],
    [/^numerology$/, () => 'this approach'], [/^numerological$/, () => 'such'],
  ],
};
const PHRASES: Record<Lang, Rule[]> = {
  ru: [[/(?<!\p{L})дат(а|ы|у|е|ой|ою)(\s+)рождения(?!\p{L})/giu, (m) => ({ а: 'день', ы: 'дня', у: 'день', е: 'дню', ой: 'днём', ою: 'днём' })[m[1].toLowerCase()]! + m[2] + 'рождения']],
  en: [[/\b(?:date(\s+)of(\s+)birth|birth(\s+)date)\b/giu, () => 'birthday']],
};
// слова, с которых начинается запретное сочетание: на них поток придерживает текст, пока не придёт следующее слово
const STARTS = /^(дат\p{L}*|date|of|birth)$/iu;

function keepCase(src: string, out: string) {
  if (src.length > 1 && src === src.toUpperCase()) return out.toUpperCase();
  return src[0] === src[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out;
}

export function scrub(text: string, lang: Lang) {
  let s = text;
  for (const [re, fn] of PHRASES[lang]) s = s.replace(re, (...a) => keepCase(a[0], fn(a as unknown as RegExpMatchArray)));
  return s.replace(/\p{L}+/gu, (w) => {
    const low = w.toLowerCase();
    for (const [re, fn] of WORDS[lang]) {
      const m = low.match(re);
      if (m) return keepCase(w, fn(m));
    }
    return w;
  });
}

/**
 * Поток ответа без запретных слов: отдаёт только целые слова (последнее — когда придёт пробел после него),
 * чтобы замена не разрывала слово на два куска. `next(vis)` — новая часть для экрана, `end(vis)` — остаток.
 */
export function scrubStream(lang: Lang) {
  let sent = 0;
  const cut = (vis: string) => {
    let i = vis.search(/\s\S*$/);
    if (i < 0) return 0;
    for (let k = 0; k < 3; k++) {
      const w = vis.slice(0, i).match(/(\p{L}+)\s*$/u);
      if (!w || !STARTS.test(w[1])) break;
      i = vis.slice(0, i).search(/\p{L}+\s*$/u);
    }
    return i;
  };
  const take = (out: string) => {
    if (out.length <= sent) return '';
    const d = out.slice(sent);
    sent = out.length;
    return d;
  };
  return {
    next: (vis: string) => { const n = cut(vis); return n > 0 ? take(scrub(vis.slice(0, n), lang)) : ''; },
    end: (vis: string) => take(scrub(vis, lang)),
  };
}

export function systemPrompt(u: UserRow, d: JourneyData, c: Ctx, voice = false) {
  const person = { name: u.name || u.tg_name, gender: u.gender, memo: u.coach_memo, remindHour: u.remind_hour };
  return `${COACH_RULES[c.lang]}\n${BANNED[c.lang]}${voice ? `\n${COACH_VOICE_RULE[c.lang]}` : ''}\n\n${dossier(person, d, c)}`;
}

export { addMemo, doneOf, memoOf, settingsOf, toMessages, visible } from '@karta/core';
