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

test('у каждой задачи есть руководство: шаги, совет, время, без служебных слов и пустых подстановок', async () => {
  const { TASK_KINDS, WEEKS, reminderInfo } = await import('./index.js');
  assert.equal(TASK_KINDS.length, WEEKS.ru.length);
  TASK_KINDS.forEach((tier, i) => tier.forEach((sit, j) => assert.equal(sit.length, WEEKS.ru[i][j].length)));
  for (const lang of ['ru', 'en'] as const) {
    for (let situation = 0; situation < 4; situation++) {
      const c = ctx({ paid: true, lang });
      let d = run(emptyJourney(), { type: 'profile', profile: { situation, sphere: 0, minutes: 20, days: 5, mood: 5 } }, c);
      for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: [0] } }, c);
      d = run(run(run(d, { type: 'resultSeen' }, c), { type: 'goal', level: 'medium' }, c), { type: 'start' }, c);
      const v = view(d, c);
      assert.ok('plan' in v && v.plan);
      const guides = v.plan.weeks.flatMap((w) => [w.sessionGuide, ...w.tasks.map((t) => t.guide)]);
      assert.equal(guides.length, 12);
      for (const g of guides) {
        assert.ok(g.why && g.tip && g.steps.length >= 3 && g.minutes > 0);
        assert.doesNotMatch([g.why, g.tip, ...g.steps].join(" "), /\{|матриц|аркан|карм|энерги|matrix|arcana|karm|energy/i);
      }
      assert.equal(v.plan.weeks[3].tasks[1].kind, 'check');
      assert.ok(v.plan.today.every((t) => t.guide && t.week === 1));
      const r = reminderInfo(d, c);
      assert.ok(r?.first && r.first.text === v.plan.today[0].text && !r.missed);
    }
  }
});

test('Ики: досье без чисел расчёта, служебная память скрыта, роли по очереди', async () => {
  const { dossier, visible, memoOf, addMemo, toMessages, coachGreeting } = await import('./index.js');
  const c = ctx({ paid: true });
  const d = run(run(run(run(untilResult(c), { type: 'resultSeen' }, c), { type: 'goal', level: 'light' }, c), { type: 'start' }, c), { type: 'check', id: 'w1t1', done: true }, c);
  const text = dossier({ name: 'Аня', gender: 'f', memo: '2026-12-01: работает по вечерам' }, d, c);
  assert.match(text, /Цель: .+/);
  assert.match(text, /работает по вечерам/);
  assert.doesNotMatch(text, /матриц|аркан|карм|энерги|2000-01-01/i);
  assert.equal(visible('Привет! Начни с малого.<me'), 'Привет! Начни с малого.');
  assert.equal(visible('<think>план</think> Ответ <memo>устаёт к вечеру</memo>'), 'Ответ ');
  assert.equal(memoOf('Ответ\n<memo>устаёт к вечеру</memo>'), 'устаёт к вечеру');
  assert.equal(addMemo('x'.repeat(1490), 'новое', '2026-12-02').startsWith('2026-12-02'), true);
  assert.deepEqual(toMessages([{ role: 'assistant', text: 'Привет' }, { role: 'user', text: 'а' }], 'б').map((m) => m.role), ['user']);
  assert.match(coachGreeting(view(d, c), 'ru', 'Аня'), /Аня.+цели/);
});

test('перенос из демо: ответы и путь проверяются, оплата не переносится, мусор отбрасывается', async () => {
  const { sanitizeJourney, encodeTransfer, decodeTransfer } = await import('./index.js');
  const c = ctx({ paid: true });
  const d = run(run(run(untilResult(c), { type: 'resultSeen' }, c), { type: 'goal', level: 'medium' }, c), { type: 'start' }, c);
  const evil = { ...d, plan: { ...d.plan, pass: true }, answers: { ...d.answers, 3: { selected: [999] }, 99: { selected: [0] } }, checks: [...d.checks, { date: 'x', id: 'w9s' }], hack: 1 };
  const back = decodeTransfer(encodeTransfer({ journey: evil, name: 'Аня — тест' })) as { journey: unknown; name: string };
  assert.equal(back.name, 'Аня — тест');
  const s = sanitizeJourney(back.journey, 'ru');
  assert.equal(s.plan?.pass, false);
  assert.equal(s.answers[3], undefined);
  assert.equal(s.answers[99], undefined);
  assert.equal(Object.keys(s.answers).length, 8);
  assert.deepEqual(s.profile, d.profile);
  assert.equal(s.resultSeen, true);
  assert.equal(s.goal?.level, 'medium');
  assert.ok(!('hack' in s));
  assert.deepEqual(sanitizeJourney('мусор', 'ru'), sanitizeJourney(null, 'ru'));
});

test('в текстах, которые видит человек, нет слов системы (правило 2)', async () => {
  const fs = await import('node:fs');
  const files = ['journeyText.ts', 'i18n/questions.ru.json', 'i18n/questions.en.json', '../../../apps/web/src/i18n.ts', '../../../apps/server/src/bot.ts', '../../../apps/server/src/reminders.ts']
    .map((f) => new URL(f, import.meta.url));
  const banned = /(энерги|аркан|карм|матриц|нумеролог|\benergy\b|\barcan|\bkarma\b|\bmatrix\b|numerolog)/i;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\/\/ [^\n'"`]*$/gm, '');
    // только строки в кавычках; служебные ключи вида 'energy' (id блока) не считаются
    for (const m of src.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
      const str = m[2];
      if (/^[a-z_]+$/.test(str)) continue;
      assert.doesNotMatch(str, banned, `${f.pathname.split('/').slice(-2).join('/')}: «${str.slice(0, 80)}»`);
    }
  }
});

test('день плана укладывается в минуты из профиля, и за 4 недели открываются все задачи', () => {
  const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  for (const minutes of [10, 20, 40, 60]) for (const days of [3, 5, 7]) for (const level of ['light', 'medium', 'ambitious'] as const) {
    const start = '2026-01-05';
    const c = (today: string) => ctx({ paid: true, today });
    let d = run(emptyJourney(), { type: 'profile', profile: { situation: 1, sphere: 1, minutes, days, mood: 6 } }, c(start));
    for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: [0, 1] } }, c(start));
    d = run(run(run(d, { type: 'resultSeen' }, c(start)), { type: 'goal', level }, c(start)), { type: 'start' }, c(start));
    let over = 0;
    for (let i = 0; i < 28; i++) {
      const v = view(d, c(add(start, i)));
      assert.ok('plan' in v && v.plan);
      const items = v.plan.today;
      const sum = items.reduce((s, x) => s + x.guide.minutes, 0);
      if (items.length > 1 && sum > minutes) over++;
      // первый день — без перебора при любом ритме
      if (i === 0) assert.ok(items.length === 1 || sum <= minutes, `${minutes}/${days}/${level}: первый день ${sum} мин`);
      for (const x of items) if (!x.done) d = run(d, { type: 'check', id: x.id, done: true }, c(add(start, i)));
    }
    const end = view(d, c(add(start, 27)));
    assert.ok('plan' in end && end.plan);
    assert.deepEqual(end.plan.weeks.flatMap((w) => w.tasks.filter((t) => !t.done).map((t) => t.id)), [], `${minutes}/${days}/${level}: остались задачи`);
    // перебор допустим только при 7 днях «амбициозно» и не чаще раза в неделю
    assert.ok(over === 0 || (days === 7 && level === 'ambitious' && over <= 4), `${minutes}/${days}/${level}: перебор ${over} дн.`);
  }
});

test('карта по ответам: без флага — как раньше; с флагом ответы выбирают три качества из набора по дате', async () => {
  const { rankByAnswers } = await import('./rank.js');
  const base = (c: Ctx, sel: number[]) => {
    let d = run(emptyJourney(), { type: 'profile', profile: { situation: 0, sphere: 1, minutes: 20, days: 5, mood: 5 } }, c);
    for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: sel } }, c);
    return d;
  };
  const off = ctx({ birthDate: '1992-03-14' });
  const on = ctx({ birthDate: '1992-03-14', byAnswers: true });
  const v0 = view(base(off, [0, 1]), off);
  assert.ok('result' in v0 && v0.result);
  // набор по дате для этой синтетической даты
  const pool = rankByAnswers([16, 14, 20, 7, 3], {}).picked;
  assert.deepEqual(pool, [16, 14, 20], 'без ответов — первые три из набора');
  // ответы, которые сильно говорят за «Организатора» (4): организовывать, порядок в делах, лидер команды
  const r = rankByAnswers([16, 14, 20, 4], { 0: { selected: [2, 10], top: [2] }, 5: { selected: [15] }, 8: { selected: [5] } });
  assert.equal(r.picked[0], 4);
  assert.deepEqual(r.because[4], { q: 0, option: 2 });
  // в виде шага флаг меняет выбор только в пределах набора и подставляет поддержавший ответ
  const v1 = view(base(on, [0, 1]), on);
  assert.ok('result' in v1 && v1.result);
  assert.equal(v1.result.strengths.length, 3);
  for (const s of v1.result.strengths) assert.ok(s.echo === undefined || s.echo.includes('«'));
});

test('четыре ступени целей: первые четыре цикла подписки дают разные цели и недели', async () => {
  const { WEEKS } = await import('./journeyText.js');
  const d0 = untilResult();
  const hist = (n: number) => Array.from({ length: n }, () => ({ ...({} as JourneyData['history'][number]), achieved: 'yes' as const }));
  for (const lang of ['ru', 'en'] as const) {
    const sets = [0, 1, 2, 3].map((n) => goalOptions({ ...d0, history: hist(n) }, lang).map((g) => g.text).join('|'));
    assert.equal(new Set(sets).size, 4, `${lang}: цели ступеней повторяются`);
    // после четвёртой ступени — последняя, без ошибки
    assert.deepEqual(goalOptions({ ...d0, history: hist(6) }, lang).map((g) => g.text).join('|'), sets[3]);
    for (let s = 0; s < 4; s++) {
      const weeks = WEEKS[lang].map((tier) => tier[s].map((w) => w.join('|')).join('||'));
      assert.equal(new Set(weeks).size, 4, `${lang}: недели ситуации ${s} повторяются между ступенями`);
    }
  }
});

test('совместимость: текст есть для любой пары стилей, общая сильная сторона названа, без слов системы', async () => {
  const { compat } = await import('./compat.js');
  const ids = Array.from({ length: 22 }, (_, i) => i + 1);
  for (const lang of ['ru', 'en'] as const) for (const a of ids) for (const b of ids) {
    const r = compat([a, (a % 22) + 1, ((a + 5) % 22) + 1], [b, (b % 22) + 1, ((b + 9) % 22) + 1], lang);
    assert.ok(r.pair && r.pair.length > 20, `${lang} ${a}/${b}`);
    assert.ok(!/матриц|энерги|аркан|карм|matrix|energy|arcan|karma/i.test(r.pair + r.together + (r.shared ?? '')));
  }
  assert.match(compat([16, 14, 20], [3, 16, 7], 'ru').shared!, /«Реформатор»/);
  assert.equal(compat([16, 14, 20], [3, 9, 7], 'ru').shared, null);
});
