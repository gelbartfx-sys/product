import type { Matrix, PointKey } from './matrix.js';
import type { ActionMap, Checkin } from './actionMap.js';

/**
 * Сферы — язык дашборда. Человек видит себя как в спортивном трекере:
 * в каких сферах у него природная склонность и где он уже «прокачан».
 * Расчёт по дате рождения остаётся внутри: наружу — только сферы и проценты.
 *
 * Порядок сфер совпадает с 8 направлениями карты действий на 90 дней,
 * поэтому отметки в трекере сразу прокачивают свою сферу.
 */
export const SPHERES = [
  { id: 'work', ru: 'Дело', en: 'Work', icon: '⚑' },
  { id: 'money', ru: 'Деньги', en: 'Money', icon: '◈' },
  { id: 'skills', ru: 'Навыки', en: 'Skills', icon: '✦' },
  { id: 'body', ru: 'Здоровье и силы', en: 'Health & vitality', icon: 'ϟ' },
  { id: 'people', ru: 'Окружение', en: 'People', icon: '◎' },
  { id: 'visibility', ru: 'Видимость', en: 'Visibility', icon: '◉' },
  { id: 'order', ru: 'Порядок', en: 'Order', icon: '▣' },
  { id: 'joy', ru: 'Отдых и радость', en: 'Rest & joy', icon: '☼' },
] as const;

export type SphereId = (typeof SPHERES)[number]['id'];

/** К каким сферам тянет каждая из 22 энергий: первая — главная. */
const AFFINITY: Record<number, SphereId[]> = {
  1: ['visibility', 'work'], 2: ['skills', 'joy'], 3: ['money', 'people', 'joy'], 4: ['order', 'work'],
  5: ['skills', 'people'], 6: ['people', 'joy'], 7: ['work', 'body'], 8: ['order', 'money'],
  9: ['skills', 'order'], 10: ['money', 'joy'], 11: ['body', 'work'], 12: ['skills', 'people'],
  13: ['body', 'work'], 14: ['body', 'joy'], 15: ['money', 'visibility'], 16: ['work', 'visibility'],
  17: ['skills', 'visibility'], 18: ['skills', 'joy'], 19: ['joy', 'visibility', 'body'], 20: ['people', 'order'],
  21: ['work', 'people'], 22: ['joy', 'body'],
};

/** Вес точки и сфера, которую точка усиливает сама по себе (визитка — видимость, деньги — деньги…). */
const POINTS: [PointKey, number, SphereId | null][] = [
  ['A', 1, 'visibility'], ['B', 1, 'skills'], ['B2', 1.2, 'skills'], ['C', 1, 'money'], ['C2', 1, 'money'],
  ['money', 1.3, 'money'], ['E', 1.2, 'body'], ['personal', 0.8, 'work'], ['D', 0.5, null],
];

/** Природная склонность по сферам, 40–95: где человеку легче всего раскрыться. */
export function spherePotential(m: Matrix): Record<SphereId, number> {
  const raw = Object.fromEntries(SPHERES.map((s) => [s.id, 0])) as Record<SphereId, number>;
  for (const [k, w, own] of POINTS) {
    (AFFINITY[m[k]] ?? []).forEach((sp, i) => { raw[sp] += w * [1, 0.6, 0.4][i]; });
    if (own) raw[own] += 0.6;
  }
  const vals = Object.values(raw);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return Object.fromEntries(SPHERES.map((s) => [
    s.id, max === min ? 65 : Math.round(40 + (55 * (raw[s.id] - min)) / (max - min)),
  ])) as Record<SphereId, number>;
}

export interface SphereProgress {
  done: number;    // отметок за 30 дней
  planned: number; // сколько было запланировано за 30 дней
  pct: number;     // выполнение плана, 0–100
  xp: number;      // опыт за весь цикл: 10 за отметку
  level: number;   // уровень: каждые 60 опыта
  toNext: number;  // доля пути до следующего уровня, 0–1
}

const XP_PER_CHECK = 10;
const XP_PER_LEVEL = 60;

/** Прокачка по сферам из отметок трекера: направление карты i = сфера i. */
export function sphereProgress(map: ActionMap, checkins: Checkin[], today: string): Record<SphereId, SphereProgress> {
  const t = new Date(today + 'T00:00:00Z').getTime();
  const since = new Date(t - 29 * 86400000).toISOString().slice(0, 10);
  const start = map.startDate > since ? map.startDate : since;
  const days = Math.max(1, Math.round((t - new Date(start + 'T00:00:00Z').getTime()) / 86400000) + 1);
  const owner = new Map<string, number>();
  map.directions.forEach((d, i) => d.actions.forEach((a) => owner.set(a.id, i)));
  return Object.fromEntries(SPHERES.map((s, i) => {
    const dir = map.directions[i];
    const planned = Math.round((dir?.actions ?? []).reduce((sum, a) =>
      sum + (a.kind === 'task' ? 1 : ((a.perWeek ?? 7) * days) / 7), 0));
    const mine = checkins.filter((c) => owner.get(c.actionId) === i);
    const done = mine.filter((c) => c.date >= since && c.date <= today).length;
    const xp = mine.length * XP_PER_CHECK;
    return [s.id, {
      done,
      planned,
      pct: planned ? Math.min(100, Math.round((done / planned) * 100)) : 0,
      xp,
      level: 1 + Math.floor(xp / XP_PER_LEVEL),
      toNext: (xp % XP_PER_LEVEL) / XP_PER_LEVEL,
    }];
  })) as Record<SphereId, SphereProgress>;
}
