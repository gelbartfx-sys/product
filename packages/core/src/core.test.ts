import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reduce, calcMatrix, parseBirthDate, karmicTail, ageOn, ageScale, periodForAge,
  ENERGIES, BLOCKS, hasTier, questions, validateAnswer, QUESTION_RULES, todayActions, streak,
  type ActionMap,
} from './index.js';

test('reduce сводит к 1..22', () => {
  assert.equal(reduce(22), 22);
  assert.equal(reduce(23), 5);
  assert.equal(reduce(25), 7);
  assert.equal(reduce(37), 10);
  assert.equal(reduce(99), 18);
  assert.equal(reduce(1), 1);
  assert.throws(() => reduce(0));
});

test('parseBirthDate понимает оба формата и отсекает несуществующие даты', () => {
  assert.deepEqual(parseBirthDate('2000-01-01'), { day: 1, month: 1, year: 2000 });
  assert.deepEqual(parseBirthDate('1.1.2000'), { day: 1, month: 1, year: 2000 });
  assert.throws(() => parseBirthDate('31.02.2000'));
  assert.throws(() => parseBirthDate('завтра'));
});

test('матрица для синтетической даты 01.01.2000 (посчитано вручную)', () => {
  const m = calcMatrix('2000-01-01');
  assert.deepEqual(
    { A: m.A, B: m.B, C: m.C, D: m.D, E: m.E, F: m.F, G: m.G, H: m.H, I: m.I },
    { A: 1, B: 1, C: 2, D: 4, E: 8, F: 2, G: 3, H: 6, I: 5 },
  );
  assert.equal(m.C2, 10);
  assert.equal(m.D2, 12);
  assert.equal(m.balance, 22);
  assert.equal(m.money, 5);
  assert.equal(m.love, 7);
  assert.equal(m.personal, 8);
  assert.equal(m.social, 16);
  assert.equal(m.spiritual, 6);
  assert.deepEqual(karmicTail(m), [4, 16, 12]);
});

test('год сводится через сумму цифр: 1999 → 28 → 10', () => {
  assert.equal(calcMatrix('1999-05-05').C, 10);
});

test('возраст', () => {
  const b = { day: 10, month: 6, year: 2000 };
  assert.equal(ageOn(b, new Date(Date.UTC(2026, 5, 9))), 25);
  assert.equal(ageOn(b, new Date(Date.UTC(2026, 5, 10))), 26);
});

test('шкала возраста: 64 точки, главные каждые 10 лет', () => {
  const m = calcMatrix('2000-01-01');
  const s = ageScale(m);
  assert.equal(s.length, 64);
  assert.deepEqual(s.filter((p) => p.main).map((p) => p.energy), [m.A, m.F, m.B, m.G, m.C, m.H, m.D, m.I]);
  assert.equal(s[4].age, 5);
  assert.equal(s[4].energy, reduce(m.A + m.F));
  const p = periodForAge(m, 31);
  assert.equal(p.decade.energy, m.G);
  assert.equal(p.current.age, 30);
});

test('22 энергии и блоки', () => {
  assert.equal(ENERGIES.length, 22);
  assert.ok(ENERGIES.every((e) => e.plus.ru.length === 3 && e.minus.en.length === 3));
  assert.equal(BLOCKS.filter((b) => b.tier === 'free').length, 2);
  assert.equal(BLOCKS.filter((b) => b.tier === 'form').length, 3);
  const none = { formDone: false, ikigaiPaid: false, mapActive: false };
  assert.equal(hasTier('free', none), true);
  assert.equal(hasTier('form', none), false);
  assert.equal(hasTier('form', { ...none, formDone: true }), true);
  assert.equal(hasTier('ikigai', { ...none, mapActive: true }), true);
});

test('вопросы: одинаковое число вариантов на обоих языках', () => {
  const ru = questions('ru');
  const en = questions('en');
  assert.equal(ru.length, 9);
  ru.forEach((q, i) => assert.equal(q.options.length, en[i].options.length, q.title));
});

test('валидация ответов', () => {
  const interest = QUESTION_RULES[1]; // максимум 5
  assert.equal(validateAnswer(interest, { selected: [0, 1, 2] }, 18), null);
  assert.equal(validateAnswer(interest, { selected: [0, 1, 2, 3, 4, 5] }, 18), 'max');
  assert.equal(validateAnswer(interest, { selected: [] }, 18), 'empty');
  assert.equal(validateAnswer(interest, { selected: [], own: 'своё' }, 18), null);
  assert.equal(validateAnswer(interest, { selected: [40] }, 18), 'range');
  const energy = QUESTION_RULES[2]; // 3 главных
  assert.equal(validateAnswer(energy, { selected: [1, 2, 3, 4], top: [1, 2, 3] }, 19), null);
  assert.equal(validateAnswer(energy, { selected: [1, 2], top: [5] }, 19), 'top');
});

test('трекер: привычки по дням недели и серия', () => {
  const map: ActionMap = {
    goal: 'цель',
    startDate: '2026-12-07',
    directions: Array.from({ length: 8 }, (_, i) => ({
      id: `d${i}`,
      title: `Направление ${i}`,
      actions: i === 0
        ? [
          { id: 'daily', text: 'каждый день', kind: 'habit', perWeek: 7 },
          { id: 'twice', text: 'два раза', kind: 'habit', perWeek: 2 },
          { id: 'task', text: 'задача', kind: 'task' },
        ]
        : [],
    })),
  };
  const monday = todayActions(map, '2026-12-07', []).map((a) => a.id); // понедельник
  assert.deepEqual(monday, ['daily', 'twice', 'task']);
  const tuesday = todayActions(map, '2026-12-08', [{ date: '2026-12-07', actionId: 'task' }]).map((a) => a.id);
  assert.deepEqual(tuesday, ['daily']);
  assert.equal(streak([{ date: '2026-12-07', actionId: 'daily' }, { date: '2026-12-08', actionId: 'daily' }], '2026-12-09'), 2);
  assert.equal(streak([{ date: '2026-12-06', actionId: 'daily' }], '2026-12-09'), 0);
});

test('сферы: склонность в диапазоне 40–95, у разных дат разный профиль', async () => {
  const { spherePotential, sphereProgress, SPHERES } = await import('./index.js');
  const a = spherePotential(calcMatrix('2000-01-01'));
  const b = spherePotential(calcMatrix('1985-11-23'));
  assert.equal(Object.keys(a).length, 8);
  assert.ok(Object.values(a).every((v) => v >= 40 && v <= 95));
  assert.ok(Object.values(a).includes(95) && Object.values(a).includes(40));
  assert.notDeepEqual(a, b);
  const map: ActionMap = {
    goal: 'цель', startDate: '2026-12-01',
    directions: SPHERES.map((s, i) => ({ id: `d${i}`, title: s.ru, actions: i === 1 ? [{ id: 'm1', text: 'деньги', kind: 'habit', perWeek: 7 }] : [] })),
  };
  const p = sphereProgress(map, [{ date: '2026-12-01', actionId: 'm1' }, { date: '2026-12-02', actionId: 'm1' }], '2026-12-02');
  assert.equal(p.money.done, 2);
  assert.equal(p.money.planned, 2);
  assert.equal(p.money.pct, 100);
  assert.equal(p.money.xp, 20);
  assert.equal(p.work.planned, 0);
});
