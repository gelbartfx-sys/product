import { QUESTION_RULES, questions, validateAnswer, type Answer, type Lang } from './ikigai.js';
import { emptyJourney, LEVELS, type Cycle, type JourneyData, type Level, type Load } from './journey.js';
import { DAYS, MINUTES } from './journeyText.js';

/*
 * Перенос пути из демо в аккаунт: человек уже прошёл тесты в демо-ссылке — не заставляем отвечать заново.
 * Берём только то, что можно проверить; всё лишнее отбрасываем. Доступ (оплата) не переносится никогда.
 */

type Obj = Record<string, unknown>;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const int = (x: unknown, lo: number, hi: number) => (Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi ? (x as number) : null);
const level = (x: unknown): Level | null => (LEVELS.includes(x as Level) ? (x as Level) : null);
const list = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max) : []);

export function sanitizeJourney(raw: unknown, lang: Lang): JourneyData {
  const r = obj(raw) ?? {};
  const d = emptyJourney();

  const p = obj(r.profile);
  if (p) {
    const situation = int(p.situation, 0, 3), sphere = int(p.sphere, 0, 3), mood = int(p.mood, 1, 10);
    if (situation !== null && sphere !== null && mood !== null && MINUTES.includes(p.minutes as number) && DAYS.includes(p.days as number)) {
      d.profile = { situation, sphere, minutes: p.minutes as number, days: p.days as number, mood };
    }
  }

  const qs = questions(lang);
  for (const [k, v] of Object.entries(obj(r.answers) ?? {})) {
    const q = Number(k);
    const a = obj(v);
    if (!a || !Number.isInteger(q) || !QUESTION_RULES[q]) continue;
    const ans: Answer = { selected: list(a.selected, 30).filter((i) => Number.isInteger(i)) as number[] };
    const top = list(a.top, 5).filter((i) => Number.isInteger(i)) as number[];
    if (top.length) ans.top = top;
    const own = str(a.own, 500);
    if (own) ans.own = own;
    if (!validateAnswer(QUESTION_RULES[q], ans, qs[q].options.length)) d.answers[q] = ans;
  }
  d.resultSeen = r.resultSeen === true;

  const g = obj(r.goal);
  if (g && level(g.level)) d.goal = { level: level(g.level)!, text: str(g.text, 300), criterion: str(g.criterion, 300) };

  const pl = obj(r.plan);
  if (pl && level(pl.level) && typeof pl.startDate === 'string' && DATE.test(pl.startDate)) {
    d.plan = {
      level: level(pl.level)!,
      goal: str(pl.goal, 300),
      criterion: str(pl.criterion, 300),
      startDate: pl.startDate,
      loads: [0, 1, 2, 3].map((i) => int(list(pl.loads, 4)[i], -2, 2) ?? 0),
      situation: int(pl.situation, 0, 3) ?? undefined,
      tier: int(pl.tier, 0, 9) ?? undefined,
      pass: false, // оплата не переносится
    };
  }

  d.checks = list(r.checks, 400).map(obj).filter((c): c is Obj => !!c && typeof c.date === 'string' && DATE.test(c.date) && typeof c.id === 'string' && /^w[1-4](s|t[12])$/.test(c.id))
    .map((c) => ({ date: c.date as string, id: c.id as string }));
  d.weeks = list(r.weeks, 8).map(obj).filter((w): w is Obj => !!w && int(w.week, 1, 4) !== null && int(w.mood, 1, 10) !== null && ['easy', 'ok', 'hard'].includes(w.load as string) && typeof w.date === 'string' && DATE.test(w.date))
    .map((w) => ({ week: w.week as number, mood: w.mood as number, load: w.load as Load, date: w.date as string }));
  d.history = list(r.history, 50).map(obj).filter((h): h is Obj => !!h && !!level(h.level) && typeof h.startDate === 'string' && DATE.test(h.startDate) && typeof h.endDate === 'string' && DATE.test(h.endDate) && ['yes', 'partly', 'no'].includes(h.achieved as string))
    .map((h): Cycle => ({
      goal: str(h.goal, 300), criterion: str(h.criterion, 300), level: level(h.level)!, startDate: h.startDate as string, endDate: h.endDate as string,
      progress: int(h.progress, 0, 100) ?? 0, achieved: h.achieved as Cycle['achieved'], moodFrom: int(h.moodFrom, 1, 10) ?? 5, moodTo: int(h.moodTo, 1, 10) ?? 5,
    }));
  return d;
}

/** Ссылка-перенос: всё в части после «#», такая часть не уходит на сервер и не попадает в журналы. */
export function encodeTransfer(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeTransfer(code: string): unknown {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
}
