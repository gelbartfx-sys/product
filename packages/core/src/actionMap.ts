/**
 * Карта действий 9×9: в центре главная цель на 90 дней,
 * вокруг 8 направлений, у каждого 8 конкретных действий.
 * Действия бывают привычкой (каждый день / N раз в неделю) или разовой задачей.
 * Из карты собирается список «Сегодня» для трекера.
 */
export interface Action {
  id: string;
  text: string;
  kind: 'habit' | 'task';
  perWeek?: number; // для привычки: сколько раз в неделю (7 = каждый день)
}

export interface Direction {
  id: string;
  title: string;
  actions: Action[]; // до 8
}

export interface ActionMap {
  goal: string;
  startDate: string; // YYYY-MM-DD
  directions: Direction[]; // ровно 8
}

export interface Checkin {
  date: string; // YYYY-MM-DD
  actionId: string;
}

/** День недели 0..6 (пн..вс) */
function weekday(date: string) {
  return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
}

/**
 * Какие привычки показать в этот день: распределяем N раз в неделю равномерно.
 * Разовые задачи показываем, пока они не отмечены.
 */
export function todayActions(map: ActionMap, date: string, done: Checkin[]): Action[] {
  const wd = weekday(date);
  const doneTasks = new Set(done.map((c) => c.actionId));
  const out: Action[] = [];
  for (const d of map.directions) {
    for (const a of d.actions) {
      if (a.kind === 'task') {
        if (!doneTasks.has(a.id)) out.push(a);
        continue;
      }
      const n = Math.min(7, Math.max(1, a.perWeek ?? 7));
      const days = Array.from({ length: n }, (_, i) => Math.floor((i * 7) / n));
      if (days.includes(wd)) out.push(a);
    }
  }
  // не больше 5 пунктов в день — экран не перегружен: сначала привычки, потом самые ранние задачи
  const habits = out.filter((a) => a.kind === 'habit');
  const tasks = out.filter((a) => a.kind === 'task');
  return [...habits, ...tasks].slice(0, 5);
}

/** Серия дней подряд, когда отмечено хотя бы одно действие (считая назад от `today`). */
export function streak(checkins: Checkin[], today: string): number {
  const days = new Set(checkins.map((c) => c.date));
  let n = 0;
  const d = new Date(today + 'T00:00:00Z');
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1); // сегодня ещё можно успеть
  while (days.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

/** День цикла 1..90 */
export function cycleDay(map: ActionMap, today: string): number {
  const ms = new Date(today + 'T00:00:00Z').getTime() - new Date(map.startDate + 'T00:00:00Z').getTime();
  return Math.min(90, Math.max(1, Math.floor(ms / 86400000) + 1));
}

export function validateMap(m: ActionMap): string | null {
  if (!m.goal?.trim() || m.goal.length > 300) return 'goal';
  if (!Array.isArray(m.directions) || m.directions.length !== 8) return 'directions';
  for (const d of m.directions) {
    if (!d.title?.trim() || d.title.length > 120) return 'direction-title';
    if (!Array.isArray(d.actions) || d.actions.length > 8) return 'actions';
    for (const a of d.actions) {
      if (!a.id || !a.text?.trim() || a.text.length > 200) return 'action';
      if (a.kind !== 'habit' && a.kind !== 'task') return 'kind';
    }
  }
  return null;
}
