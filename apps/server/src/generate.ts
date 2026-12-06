import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import {
  BLOCKS, UNLOCK_FORM, IKIGAI_MAP_SECTIONS, calcMatrix, parseBirthDate, ageOn, periodForAge, energy, questions,
  validateMap, type ActionMap, type Lang, type Matrix, type PointKey,
} from '@karta/core';
import { config } from './config.js';
import { getAnswers, getReading, saveReading, type UserRow } from './db.js';

/* ---------- контент ---------- */

function read(rel: string): string {
  const p = path.join(config.contentDir, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
}

function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

/** Трактовка энергии из базы партнёра: сначала по позиции (блоку), потом общая. */
function interpretation(lang: Lang, blockId: string, e: number): string {
  return read(`private/interpretations/${lang}/${blockId}/${e}.md`) || read(`private/interpretations/${lang}/${e}.md`);
}

/** Образцы живых разборов партнёра — только как пример стиля и глубины, не для копирования. */
function samples(lang: Lang, maxChars = 12000): string {
  const dir = path.join(config.contentDir, 'private', 'samples', lang);
  if (!fs.existsSync(dir)) return '';
  let out = '';
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    out += `\n\n--- ${f} ---\n` + fs.readFileSync(path.join(dir, f), 'utf8');
    if (out.length > maxChars) break;
  }
  return out.slice(0, maxChars);
}

const POSITION: Partial<Record<PointKey, { ru: string; en: string }>> = {
  A: { ru: 'визитная карточка, первое впечатление', en: 'calling card, first impression' },
  B: { ru: 'духовный талант, данный от рождения', en: 'innate spiritual talent' },
  B1: { ru: 'талант, раскрывающийся через опыт', en: 'talent revealed through experience' },
  B2: { ru: 'главный талант', en: 'main talent' },
  C: { ru: 'материальная (финансовая) карма', en: 'material karma, the source of money and health' },
  C2: { ru: 'вход в денежный канал', en: 'entry to the money channel' },
  money: { ru: 'дело души, через которое приходят деньги', en: 'soul work that brings money' },
  balance: { ru: 'точка баланса, урок на стыке денег и отношений', en: 'balance point between money and relationships' },
  D: { ru: 'урок души, главный кармический урок', en: 'soul lesson, the main life lesson' },
  D1: { ru: 'кармический хвост, середина', en: 'karmic tail, middle' },
  D2: { ru: 'кармический хвост, ближе к центру', en: 'karmic tail, closer to the center' },
  E: { ru: 'зона комфорта, центр личности', en: 'comfort zone, the center of the personality' },
  personal: { ru: 'личное предназначение (до 40 лет)', en: 'personal purpose (before 40)' },
  social: { ru: 'социальное предназначение (40–60 лет)', en: 'social purpose (40–60)' },
  spiritual: { ru: 'духовное предназначение (после 60)', en: 'spiritual purpose (after 60)' },
};

const L = {
  ru: { energy: 'энергия', plus: 'в плюсе', minus: 'в минусе', kb: 'Трактовка из базы' },
  en: { energy: 'energy', plus: 'at its best', minus: 'at its worst', kb: 'Interpretation from the knowledge base' },
};

function describePoint(lang: Lang, blockId: string, key: PointKey, e: number) {
  return describePointRaw(lang, blockId, POSITION[key]?.[lang] ?? key, e);
}

function formContext(u: UserRow, lang: Lang): string {
  if (!u.form_json) return '';
  const f = JSON.parse(u.form_json) as Record<string, number>;
  return UNLOCK_FORM.map((q) => {
    const i = f[q.id];
    return i === undefined ? '' : `${q.title[lang]} — ${q.options[lang][i] ?? ''}`;
  }).filter(Boolean).join('\n');
}

function answersContext(u: UserRow, lang: Lang): string {
  const qs = questions(lang);
  const ans = getAnswers(u.id);
  return qs.map((q, i) => {
    const a = ans[i];
    if (!a) return '';
    const picked = a.selected.map((j) => q.options[j]).filter(Boolean);
    const top = (a.top ?? []).map((j) => q.options[j]).filter(Boolean);
    return [
      `${i + 1}. ${q.title}: ${picked.join('; ')}${a.own ? `; свой вариант: ${a.own}` : ''}`,
      top.length ? `   главное: ${top.join('; ')}` : '',
    ].filter(Boolean).join('\n');
  }).filter(Boolean).join('\n');
}

/* ---------- вызов модели ---------- */

const client = config.anthropicKey ? new Anthropic({ apiKey: config.anthropicKey }) : null;
const pending = new Map<string, Promise<string>>();

async function complete(system: string, user: string, maxTokens = 2500): Promise<string | null> {
  if (!client) return null;
  const res = await client.messages.create({
    model: config.model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }],
  });
  return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
}

function once(key: string, fn: () => Promise<string>): Promise<string> {
  const p = pending.get(key);
  if (p) return p;
  const np = fn().finally(() => pending.delete(key));
  pending.set(key, np);
  return np;
}

function systemPrompt(lang: Lang, file: string) {
  return fill(read(`prompts/${file}`), {
    style: read(`style-guide.${lang}.md`) || read('style-guide.ru.md'),
    samples: samples(lang),
    language: lang === 'ru' ? 'русском' : 'английском',
  });
}

/* ---------- блоки разбора ---------- */

export function blockPoints(m: Matrix, blockId: string) {
  return BLOCKS.find((b) => b.id === blockId)!.points.map((k) => ({ key: k, energy: m[k] }));
}

export async function blockText(u: UserRow, blockId: string): Promise<string> {
  const lang = u.lang;
  const cached = getReading(u.id, `block:${blockId}`, lang);
  if (cached) return cached;
  return once(`${u.id}:${blockId}:${lang}`, async () => {
    const def = BLOCKS.find((b) => b.id === blockId)!;
    const birth = parseBirthDate(u.birth_date!);
    const m = calcMatrix(birth);
    let points = blockPoints(m, blockId).map((p) => describePoint(lang, blockId, p.key, p.energy)).join('\n');
    if (blockId === 'forecast') {
      const age = ageOn(birth);
      const p = periodForAge(m, age);
      const ru = lang === 'ru';
      points = [
        ru ? `Возраст: ${age}` : `Age: ${age}`,
        describePointRaw(lang, 'forecast', ru ? `десятилетие с ${p.decade.age} лет` : `decade from age ${p.decade.age}`, p.decade.energy),
        describePointRaw(lang, 'forecast', ru ? `текущий период с ${p.current.age} лет` : `current period from age ${p.current.age}`, p.current.energy),
        describePointRaw(lang, 'forecast', ru ? `следующий период с ${p.next.age} лет` : `next period from age ${p.next.age}`, p.next.energy),
      ].join('\n');
    }
    const userMsg = [
      `Блок: ${def.title[lang]}`,
      `Что человек должен получить: ${def.teaser[lang]}`,
      `Точки матрицы этого блока:\n${points}`,
      formContext(u, lang) ? `Что человек рассказал о себе:\n${formContext(u, lang)}` : '',
      answersContext(u, lang) ? `Ответы на 9 вопросов:\n${answersContext(u, lang)}` : '',
    ].filter(Boolean).join('\n\n');

    const text = (await complete(systemPrompt(lang, 'reading.md'), userMsg)) ?? demoText(lang, def.title[lang], points);
    saveReading(u.id, `block:${blockId}`, lang, text);
    return text;
  });
}

function describePointRaw(lang: Lang, blockId: string, label: string, e: number) {
  const info = energy(e);
  const kb = interpretation(lang, blockId, e);
  const l = L[lang];
  return [
    `• ${label}: ${l.energy} ${e} (${info.name[lang]})`,
    `  ${l.plus}: ${info.plus[lang].join(', ')}; ${l.minus}: ${info.minus[lang].join(', ')}`,
    kb ? `  ${l.kb}:\n${kb}` : '',
  ].filter(Boolean).join('\n');
}

function demoText(lang: Lang, title: string, points: string) {
  const note = lang === 'ru'
    ? 'Демо-текст: ключ для генерации разбора ещё не подключён, поэтому здесь только энергии и ключевые слова.'
    : 'Demo text: the reading generator is not connected yet, so only the energies and keywords are shown.';
  return `${title}\n\n${points}\n\n${note}`;
}

/* ---------- карта после 9 вопросов ---------- */

export async function ikigaiMapText(u: UserRow): Promise<string> {
  const lang = u.lang;
  const cached = getReading(u.id, 'ikigai-map', lang);
  if (cached) return cached;
  return once(`${u.id}:ikigai:${lang}`, async () => {
    const m = calcMatrix(u.birth_date!);
    const keyPoints: PointKey[] = ['A', 'B', 'B2', 'C', 'C2', 'money', 'D', 'E', 'personal'];
    const userMsg = [
      `Ключевые точки матрицы:\n${keyPoints.map((k) => describePoint(lang, 'ikigai', k, m[k])).join('\n')}`,
      formContext(u, lang) ? `О себе:\n${formContext(u, lang)}` : '',
      `Ответы на 9 вопросов:\n${answersContext(u, lang)}`,
      `Разделы карты по порядку: ${IKIGAI_MAP_SECTIONS.join(', ')}`,
    ].filter(Boolean).join('\n\n');
    const text = (await complete(systemPrompt(lang, 'ikigai-map.md'), userMsg, 4000))
      ?? demoText(lang, lang === 'ru' ? 'Твоя карта' : 'Your map', answersContext(u, lang));
    saveReading(u.id, 'ikigai-map', lang, text);
    return text;
  });
}

/* ---------- карта действий 9×9 ---------- */

export async function buildActionMap(u: UserRow): Promise<ActionMap> {
  const lang = u.lang;
  const ikigai = await ikigaiMapText(u);
  const today = new Date().toISOString().slice(0, 10);
  const raw = await complete(systemPrompt(lang, 'action-map.md'), `Карта человека:\n${ikigai}\n\nОтветы:\n${answersContext(u, lang)}`, 4000);
  if (raw) {
    try {
      const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as ActionMap;
      json.startDate = today;
      json.directions = json.directions.slice(0, 8).map((d, i) => ({
        ...d,
        id: `d${i + 1}`,
        actions: (d.actions ?? []).slice(0, 8).map((a, j) => ({ ...a, id: `d${i + 1}a${j + 1}`, kind: a.kind === 'task' ? 'task' : 'habit' })),
      }));
      if (!validateMap(json)) return json;
    } catch { /* ниже — пустой каркас */ }
  }
  return emptyMap(lang, today);
}

export function emptyMap(lang: Lang, startDate: string): ActionMap {
  const titles = lang === 'ru'
    ? ['Дело', 'Деньги', 'Навыки', 'Энергия и тело', 'Окружение', 'Видимость', 'Порядок', 'Отдых и радость']
    : ['Work', 'Money', 'Skills', 'Energy and body', 'People', 'Visibility', 'Order', 'Rest and joy'];
  return {
    goal: lang === 'ru' ? 'Моя цель на 90 дней' : 'My 90-day goal',
    startDate,
    directions: titles.map((title, i) => ({ id: `d${i + 1}`, title, actions: [] })),
  };
}
