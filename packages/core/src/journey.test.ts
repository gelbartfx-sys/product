import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, emptyJourney, goalOptions, stage, tierOf, view, TEST_BLOCKS, type JourneyAction, type Ctx, type JourneyData } from './index.js';

const ctx = (over: Partial<Ctx> = {}): Ctx => ({ birthDate: '2000-01-01', lang: 'ru', paid: false, today: '2026-12-01', ...over });

function run(d: JourneyData, a: JourneyAction, c: Ctx): JourneyData {
  const r = apply(d, a, c);
  if ('error' in r) throw new Error(r.error);
  return r.data;
}

function untilResult(c = ctx()) {
  let d = run(emptyJourney(), { type: 'profile', profile: { situation: 0, sphere: 1, minutes: 20, days: 5, mood: 5 } }, c);
  for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: [0, 1] } }, c);
  return d;
}

test('этапы до оплаты: профиль → тесты → результат → направление', () => {
  const c = ctx();
  assert.equal(stage(emptyJourney(), c), 'profile');
  assert.equal(stage(emptyJourney(), ctx({ birthDate: null })), 'profile');
  let d = run(emptyJourney(), { type: 'profile', profile: { situation: 0, sphere: 1, minutes: 20, days: 5, mood: 5 } }, c);
  assert.equal(stage(d, c), 'tests');
  d = untilResult(c);
  assert.equal(stage(d, c), 'result');
  d = run(d, { type: 'resultSeen' }, c);
  assert.equal(stage(d, c), 'direction');
});

test('бесплатный вид не раскрывает платное и не говорит о расчёте', () => {
  const c = ctx();
  const d = run(untilResult(c), { type: 'resultSeen' }, c);
  const v = view(d, c);
  assert.ok('result' in v && v.result);
  assert.equal(v.result.strengths.length, 3);
  assert.ok(v.result.strengths.every((s) => s.title && s.text && s.apply === undefined));
  assert.equal(v.result.growth.text, undefined);
  assert.ok(!('goals' in v) && !('plan' in v));
  assert.doesNotMatch(JSON.stringify(v), /матриц|аркан|карм|matrix|arcana|karm/i);
  assert.equal(apply(d, { type: 'goal', level: 'light' }, c).hasOwnProperty('error'), true);
});

test('после оплаты: цель → план → трекер, прогресс и подстройка нагрузки', () => {
  const c = ctx({ paid: true });
  let d = run(untilResult(c), { type: 'resultSeen' }, c);
  assert.equal(stage(d, c), 'goal');
  const v0 = view(d, c);
  assert.ok('goals' in v0 && v0.goals?.length === 3 && v0.goals.every((g) => g.criterion));
  const first = goalOptions(d, 'ru');
  d = run(d, { type: 'goal', level: 'medium' }, c);
  assert.equal(stage(d, c), 'plan');
  d = run(d, { type: 'start' }, c);
  assert.equal(stage(d, c), 'track');

  const v1 = view(d, c);
  assert.ok('plan' in v1 && v1.plan);
  assert.equal(v1.plan.day, 1);
  assert.ok(v1.plan.today.length >= 1 && v1.plan.today.length <= 3);
  const before = v1.plan.weeks[1].sessions;

  d = run(d, { type: 'check', id: v1.plan.today[0].id, done: true }, c);
  const v2 = view(d, c);
  assert.ok('plan' in v2 && v2.plan && v2.plan.progress > 0);
  assert.deepEqual(v2.plan.daysDone, [1]);

  // через неделю — недельная отметка; «тяжело» снижает нагрузку дальше
  const c8 = { ...c, today: '2026-12-08' };
  const v3 = view(d, c8);
  assert.ok('plan' in v3 && v3.plan?.weekDue === 1);
  d = run(d, { type: 'week', mood: 6, load: 'hard' }, c8);
  const v4 = view(d, c8);
  assert.ok('plan' in v4 && v4.plan);
  assert.equal(v4.plan.weekDue, null);
  assert.equal(v4.plan.weeks[1].sessions, Math.max(1, before - 1));
  assert.equal(v4.plan.moodNow, 6);
  assert.equal(v4.plan.daysDone.length, 8);
  assert.deepEqual(v4.plan.moodLog.map((m) => m.mood), [5, 6]);

  // после 28 дней — итог и новый цикл
  const c29 = { ...c, today: '2026-12-29' };
  assert.equal(stage(d, c29), 'review');
  d = run(d, { type: 'review', achieved: 'partly', mood: 7 }, c29);
  assert.equal(stage(d, c29), 'goal');
  assert.equal(d.history.length, 1);
  assert.equal(d.history[0].moodFrom, 5);
  assert.equal(d.history[0].moodTo, 7);
  // следующий цикл — следующая ступень: цели и план не повторяют первый
  assert.notEqual(goalOptions(d, 'ru')[0].text, first[0].text);
});

test('недостигнутая цель — та же ступень', () => {
  const d = { ...emptyJourney(), history: [{ goal: 'x', criterion: 'y', level: 'light' as const, startDate: '2026-11-01', endDate: '2026-11-29', progress: 10, achieved: 'no' as const, moodFrom: 5, moodTo: 5 }], profile: { situation: 1, sphere: 0, minutes: 20, days: 5, mood: 5 } };
  assert.equal(tierOf(d), 0);
  assert.equal(tierOf({ ...d, history: [{ ...d.history[0], achieved: 'yes' as const }] }), 1);
});

test('плохие данные отклоняются', () => {
  const c = ctx();
  assert.ok('error' in apply(emptyJourney(), { type: 'profile', profile: { situation: 9, sphere: 0, minutes: 20, days: 5, mood: 5 } }, c));
  assert.ok('error' in apply(emptyJourney(), { type: 'profile', profile: { situation: 0, sphere: 0, minutes: 25, days: 5, mood: 5 } }, c));
  assert.ok('error' in apply(emptyJourney(), { type: 'answer', q: 99, answer: { selected: [0] } }, c));
  assert.ok('error' in apply(emptyJourney(), { type: 'answer', q: 0, answer: { selected: [] } }, c));
});

test('разовая цель: доступ на один цикл до итога, затем снова оплата', () => {
  const c = ctx({ passes: 1 });
  let d = run(untilResult(c), { type: 'resultSeen' }, c);
  assert.equal(stage(d, c), 'goal');
  d = run(d, { type: 'goal', level: 'light' }, c);
  d = run(d, { type: 'start' }, c);
  assert.equal(d.plan?.pass, true);
  // покупка потрачена: доступ держится за счёт оплаченного цикла
  const after = ctx({ passes: 0 });
  assert.equal(stage(d, after), 'track');
  const c29 = ctx({ passes: 0, today: '2026-12-29' });
  d = run(d, { type: 'review', achieved: 'yes', mood: 7 }, c29);
  assert.equal(stage(d, c29), 'direction');
});

test('подписка закончилась посреди пути — экран продления с прогрессом', () => {
  const c = ctx({ paid: true });
  let d = run(untilResult(c), { type: 'resultSeen' }, c);
  d = run(d, { type: 'goal', level: 'medium' }, c);
  d = run(d, { type: 'start' }, c);
  assert.equal(d.plan?.pass, false);
  const lapsed = ctx({ paid: false, today: '2026-12-10' });
  assert.equal(stage(d, lapsed), 'renew');
  const v = view(d, lapsed);
  assert.ok('frozen' in v && v.frozen && v.frozen.day === 10);
  assert.ok(!('plan' in v));
  assert.ok('error' in apply(d, { type: 'check', id: 'w2s', done: true }, lapsed));
});
