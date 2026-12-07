// Сквозная проверка сервера без сети: поток ответа Ики (формат Workers AI), память, досье, напоминание.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { applyEnv } from './config.js';
import { useSql, ensureUser, updateUser, saveJourney, getUser, coachHistory } from './db.js';
import { nodeSqlite } from './sqlite.js';
import { useAi } from './ai.js';
import { api } from './api.js';
import { reminderFor } from './reminders.js';
import { scrub, scrubStream } from './coach.js';
import { apply, emptyJourney, TEST_BLOCKS, type JourneyData, type JourneyAction } from '@karta/core';

applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/', COACH_MODEL: '@cf/qwen/qwen3-30b-a3b-fp8' });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iki-'));
useSql(nodeSqlite(path.join(dir, 't.db'), new URL('../migrations', import.meta.url).pathname));

test('Ики отвечает потоком, прячет служебное, запоминает; напоминание открывает задачу', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const c = { birthDate: '1990-05-17', lang: 'ru' as const, paid: true, today };
  const run = (d: JourneyData, a: JourneyAction) => { const r = apply(d, a, c); if ('error' in r) throw new Error(r.error); return r.data; };
  let d = run(emptyJourney(), { type: 'profile', profile: { situation: 2, sphere: 1, minutes: 20, days: 5, mood: 6 } });
  for (const b of TEST_BLOCKS) for (const q of b.questions) d = run(d, { type: 'answer', q, answer: { selected: [0, 1] } });
  d = run(run(run(d, { type: 'resultSeen' }), { type: 'goal', level: 'medium' }), { type: 'start' });

  await ensureUser(5, 'ru');
  await updateUser(5, { birth_date: '1990-05-17', coach_until: new Date(Date.now() + 86400000).toISOString(), name: 'Аня', gender: 'f', tz_offset: 0 });
  await saveJourney(5, d);

  // модель Workers AI отвечает потоком в OpenAI-формате, с размышлением и строкой памяти
  const chunks = ['<think>подумаю</think>', 'Начни с ', 'малого. ', 'Десять минут — и первый пункт списка.', '\n<memo>работает', ' по вечерам</memo>'];
  let seen: Record<string, unknown> = {};
  useAi({
    async run(model, input) {
      seen = { model, ...input };
      const enc = new TextEncoder();
      return new ReadableStream({ start(ctl) { for (const t of chunks) ctl.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`)); ctl.enqueue(enc.encode('data: [DONE]\n\n')); ctl.close(); } });
    },
  });
  const res = await api.request('/coach', { method: 'POST', headers: { authorization: 'tma dev:5', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'С чего начать?' }) });
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  const text = lines.filter((l) => l.t).map((l) => l.t).join('');
  assert.equal(text.trim(), 'Начни с малого. Десять минут — и первый пункт списка.');
  assert.deepEqual(lines.at(-1), { done: true, memo: true, checked: [], changed: [] });
  const sys = (seen.messages as { role: string; content: string }[])[0].content;
  assert.match(sys, /Запрещённые слова/);
  assert.match(sys, /Аня/);
  assert.doesNotMatch(sys, /1990/);
  assert.match((seen.messages as { content: string }[]).at(-1)!.content, /\/no_think$/);
  const u = (await getUser(5))!;
  assert.match(u.coach_memo ?? '', /работает по вечерам/);
  const hist = await coachHistory(5);
  assert.deepEqual(hist.map((h) => h.role), ['user', 'assistant']);
  assert.doesNotMatch(hist[1].text, /memo|think/);

  // напоминание: первая задача дня и кнопка, которая открывает именно её
  const r = reminderFor(u, today)!;
  assert.match(r.text, /Шаг к цели «.+» на сегодня: «.+», около \d+ мин/);
  const btn = r.kb.inline_keyboard[0][0] as { web_app?: { url: string } };
  assert.match(btn.web_app!.url, /open=task%3Aw1/);
  assert.match(JSON.stringify(r.kb.inline_keyboard[1]), /open=coach/);
});

test('доступ для проверки: по Telegram ID или @имени из FREE_ACCESS_IDS, без оплаты', async () => {
  const { access } = await import('./db.js');
  applyEnv({ FREE_ACCESS_IDS: '@Tester, 42' });
  const base = { sub_until: null, coach_until: null, form_done: 0, ikigai_paid: 0 } as unknown as Parameters<typeof access>[0];
  assert.equal(access({ ...base, id: 42, tg_username: null }).coach, true);
  assert.equal(access({ ...base, id: 7, tg_username: 'tester' }).mapActive, true);
  assert.equal(access({ ...base, id: 7, tg_username: 'other' }).coach, false);
  applyEnv({});
  assert.equal(access({ ...base, id: 42, tg_username: null }).coach, false);
});

test('основная модель молчит (только размышления) — отвечает запасная', async () => {
  applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/', COACH_MODEL: '@cf/qwen/qwen3-30b-a3b-fp8' });
  const calls: string[] = [];
  useAi({
    async run(model) {
      calls.push(model);
      const enc = new TextEncoder();
      const parts = model.includes('qwen')
        ? [{ choices: [{ delta: { reasoning_content: 'думаю…' } }] }, { choices: [{ delta: { content: null } }] }]
        : [{ response: 'Сделай первый ' }, { response: 'шаг сегодня.' }];
      return new ReadableStream({ start(ctl) { for (const p of parts) ctl.enqueue(enc.encode(`data: ${JSON.stringify(p)}\n\n`)); ctl.enqueue(enc.encode('data: [DONE]\n\n')); ctl.close(); } });
    },
  });
  const res = await api.request('/coach', { method: 'POST', headers: { authorization: 'tma dev:5', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Что делать?' }) });
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.filter((l) => l.t).map((l) => l.t).join(''), 'Сделай первый шаг сегодня.');
  assert.deepEqual(calls, ['@cf/qwen/qwen3-30b-a3b-fp8', '@cf/meta/llama-3.3-70b-instruct-fp8-fast']);
});

test('голос одним запросом: сначала что услышали, потом ответ', async () => {
  applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/' });
  useAi({
    async run(model) {
      if (model.includes('whisper')) return { text: ' Ики, с чего начать? ' };
      const enc = new TextEncoder();
      return new ReadableStream({ start(ctl) { ctl.enqueue(enc.encode(`data: ${JSON.stringify({ response: 'С малого шага.' })}\n\ndata: [DONE]\n\n`)); ctl.close(); } });
    },
  });
  const res = await api.request('/voice?date=2026-12-07', { method: 'POST', headers: { authorization: 'tma dev:5', 'content-type': 'audio/wav' }, body: new Uint8Array(2000) });
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].you, 'Ики, с чего начать?');
  assert.equal(lines.filter((l) => l.t).map((l) => l.t).join(''), 'С малого шага.');
  assert.ok(lines.at(-1).done);
});

test('личный разбор: пишется один раз под ответы, без запретных слов в инструкции нет', async () => {
  applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/' });
  let calls = 0;
  let system = '';
  const long = '## Что в тебе сильнее всего\n\n' + 'Ты умеешь доводить дело до конца. '.repeat(20);
  useAi({
    async run(_model, input) {
      calls++;
      system = String((input as { messages: { content: string }[] }).messages[0].content);
      const enc = new TextEncoder();
      return new ReadableStream({ start(ctl) { ctl.enqueue(enc.encode(`data: ${JSON.stringify({ response: long })}\n\ndata: [DONE]\n\n`)); ctl.close(); } });
    },
  });
  const ask = async () => (await (await api.request('/reading', { method: 'POST', headers: { authorization: 'tma dev:5' } })).text())
    .trim().split('\n').map((l) => JSON.parse(l));
  const first = await ask();
  assert.equal(first.filter((l) => l.t).map((l) => l.t).join('').trim(), long.trim());
  assert.ok(first.at(-1).done);
  assert.match(system, /Запрещённые слова/);
  assert.doesNotMatch(system, /1990/);
  const second = await ask();
  assert.equal(second[0].t, long.trim());
  assert.equal(calls, 1); // второй раз — из сохранённого
  const got = await (await api.request('/reading', { headers: { authorization: 'tma dev:5' } })).json();
  assert.equal(got.text, long.trim());
});

test('Ики отмечает задачу на сегодня, которую человек назвал сделанной; чужие коды не трогает', async () => {
  applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/' });
  const before = (await (await api.request('/state', { headers: { authorization: 'tma dev:5' } })).json()) as { journey: { plan?: { today: { id: string; done: boolean }[] } } };
  const open = before.journey.plan!.today.find((x) => !x.done)!;
  useAi({
    async run() {
      const enc = new TextEncoder();
      const text = `Отлично, отметил! Так держать.\n<done>${open.id}</done>\n<done>w4t2</done>`;
      return new ReadableStream({ start(ctl) { ctl.enqueue(enc.encode(`data: ${JSON.stringify({ response: text })}\n\ndata: [DONE]\n\n`)); ctl.close(); } });
    },
  });
  const res = await api.request('/coach', { method: 'POST', headers: { authorization: 'tma dev:5', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Я сделал задачу' }) });
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.filter((l) => l.t).map((l) => l.t).join('').trim(), 'Отлично, отметил! Так держать.');
  assert.deepEqual(lines.at(-1).checked, [open.id]);
  const after = (await (await api.request('/state', { headers: { authorization: 'tma dev:5' } })).json()) as typeof before;
  assert.ok(after.journey.plan!.today.find((x) => x.id === open.id)!.done);
});

test('Ики меняет час напоминаний и ритм по просьбе; недопустимые значения не применяются', async () => {
  applyEnv({ DEV_AUTH: '1', WEBAPP_URL: 'https://iki.test/' });
  const reply = (text: string) => useAi({
    async run() {
      const enc = new TextEncoder();
      return new ReadableStream({ start(ctl) { ctl.enqueue(enc.encode(`data: ${JSON.stringify({ response: text })}\n\ndata: [DONE]\n\n`)); ctl.close(); } });
    },
  });
  const ask = async () => (await (await api.request('/coach', { method: 'POST', headers: { authorization: 'tma dev:5', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Поменяй' }) })).text())
    .trim().split('\n').map((l) => JSON.parse(l));
  reply('Готово, буду напоминать в восемь, а занятия сделаем по 40 минут пять дней.\n<remind>8</remind>\n<rhythm>40/5</rhythm>');
  let lines = await ask();
  assert.deepEqual(lines.at(-1).changed.sort(), ['remind', 'rhythm']);
  assert.doesNotMatch(lines.filter((l) => l.t).map((l) => l.t).join(''), /<remind|<rhythm/);
  let st = await (await api.request('/state', { headers: { authorization: 'tma dev:5' } })).json();
  assert.equal(st.user.remindHour, 8);
  assert.equal(st.journey.profile.minutes, 40);
  reply('Хорошо.\n<remind>30</remind>\n<rhythm>25/4</rhythm>');
  lines = await ask();
  assert.deepEqual(lines.at(-1).changed, []);
  st = await (await api.request('/state', { headers: { authorization: 'tma dev:5' } })).json();
  assert.equal(st.user.remindHour, 8);
  reply('Выключил напоминания.\n<remind>off</remind>');
  lines = await ask();
  assert.deepEqual(lines.at(-1).changed, ['remind']);
});

test('страховка правила 2: запретные слова заменяются словами качеств, падеж и регистр сохраняются', () => {
  assert.equal(scrub('Твоя матрица говорит: энергии много, но карма тянет. Матрицей это не объяснить.', 'ru'),
    'Твоя карта говорит: силы много, но задача тянет. Картой это не объяснить.');
  assert.equal(scrub('Дата рождения и дату рождения не называю; аркан, арканов, кармический опыт.', 'ru'),
    'День рождения и день рождения не называю; качество, качеств, жизненный опыт.');
  // похожие обычные слова не трогаем
  assert.equal(scrub('Положи в карман; дата встречи; энергичный шаг.', 'ru'), 'Положи в карман; дата встречи; энергичный шаг.');
  assert.equal(scrub('Your Matrix and karma; the date of birth; ENERGY.', 'en'), 'Your Map and lesson; the birthday; DRIVE.');
  assert.equal(scrub('Rearrange the matrixx', 'en'), 'Rearrange the matrixx');
});

test('поток без запретных слов: слово и сочетание, разорванные на куски, всё равно заменяются', () => {
  const run = (pieces: string[], lang: 'ru' | 'en') => {
    const s = scrubStream(lang);
    let all = '', out = '';
    for (const p of pieces) { all += p; out += s.next(all); }
    return out + s.end(all);
  };
  assert.equal(run(['Тво', 'я мат', 'ри', 'ца и эне', 'ргия. Дата', ' рожд', 'ения — не про ', 'тебя.'], 'ru'),
    'Твоя карта и сила. День рождения — не про тебя.');
  assert.equal(run(['The date', ' of', ' bi', 'rth and the matr', 'ix.'], 'en'), 'The birthday and the map.');
  const plain = 'Начни с малого. Десять минут — и первый пункт списка.';
  assert.equal(run(plain.split(''), 'ru'), plain);
});
