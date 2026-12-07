import { createHash } from 'node:crypto';
import { dossier, type Ctx, type JourneyData, type Lang } from '@karta/core';
import type { UserRow } from './db.js';
import { BANNED } from './coach.js';

/**
 * Личный разбор: подробный текст о сильных сторонах, зоне роста и направлении — как живая консультация.
 * Модель получает только качества и ответы человека (досье из ядра) и знания из базы; чисел расчёта и терминов нет.
 * Стиль — content/style-guide.ru.md (здесь его суть: сервер в Cloudflare файлов не читает).
 */
const STYLE: Record<Lang, string> = {
  ru: `Ты пишешь личный разбор для человека в приложении iki — как живая консультация специалиста, а не текст из генератора. Человек должен чувствовать, что смотрели именно на него.
Голос: на «ты», тёпло и спокойно, без пафоса и эзотерики. Разговорные связки («давай посмотрим», «обрати внимание», «и вот здесь интересно») — не чаще одной-двух на абзац. Короткие абзацы по 2–4 предложения.
Пиши о качествах, привычках и жизненных ситуациях — убедительно и для того, кто верит в такие вещи, и для скептика: как точное наблюдение, а не предсказание.
Структура (заголовки строкой, начинающейся с «## »):
## Что в тебе сильнее всего — каждое сильное качество: как оно проявляется, когда ты в ресурсе (примеры из работы, денег, отношений), что бывает, когда оно уходит в тень, и как оно перекликается с другими качествами и с ответами человека.
## Где твоя зона роста — без обвинений, как подсказка.
## Куда расти — направление, привязанное к ситуации и цели человека.
## Что сделать на этой неделе — 3–5 конкретных действий.
В конце одна-две поддерживающие фразы.
Не называй авторов, школ и методик. Не обещай денег, здоровья, отношений — говори о склонностях и возможностях. Никаких медицинских, юридических и финансовых советов. 600–900 слов.`,
  en: `You write a personal reading for a person in the iki app — like a live consultation with a specialist, not generated text. The person should feel seen.
Voice: warm, calm, second person, no pathos or esoterics. Short paragraphs of 2–4 sentences.
Write about qualities, habits and life situations — convincing for believers and sceptics alike: an accurate observation, not a prediction.
Structure (headings on lines starting with "## "):
## What is strongest in you — each strength: how it shows when you are at your best (examples from work, money, relationships), what happens when it goes into shadow, how it connects with other qualities and with the person's answers.
## Your growth zone — no blame, as a hint.
## Where to grow — a direction tied to the person's situation and goal.
## What to do this week — 3–5 concrete actions.
End with one or two supportive sentences.
No authors, schools or methods. No promises of money, health or relationships — talk about tendencies and possibilities. No medical, legal or financial advice. 600–900 words.`,
};

export function readingPrompt(u: UserRow, d: JourneyData, c: Ctx) {
  const person = { name: u.name || u.tg_name, gender: u.gender, memo: null };
  return `${STYLE[c.lang]}\n${BANNED[c.lang]}\n\n${dossier(person, d, c)}`;
}

/** Ключ разбора: меняются ответы — собирается новый. */
export function readingKey(d: JourneyData) {
  return `map-${createHash('sha256').update(JSON.stringify(d.answers)).digest('hex').slice(0, 12)}`;
}
