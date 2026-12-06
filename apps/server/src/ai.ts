import { Buffer } from 'node:buffer';
import type { Lang } from '@karta/core';
import { config } from './config.js';

/**
 * Модели для Ики.
 * По умолчанию — Workers AI: бесплатные 10 000 «нейронов» в день на аккаунт.
 *   Qwen3-30B-A3B — самая экономная из сильных (≈25 нейронов на ответ, это ~400 ответов в день)
 *   и быстрая: активны 3 млрд параметров из 30. Распознавание голоса — Whisper large v3 turbo (≈8 нейронов за 10 секунд речи).
 * Если задан ANTHROPIC_API_KEY и COACH_MODEL начинается с claude — ответы пишет Claude (платно, качество выше).
 */
export interface AiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

let ai: AiLike | null = null;
export function useAi(a: AiLike | null | undefined) {
  ai = a ?? null;
}

export type Msg = { role: 'user' | 'assistant'; content: string };

const isClaude = () => config.coachModel.startsWith('claude');
export const chatReady = () => (isClaude() ? !!config.anthropicKey : !!ai);
export const sttReady = () => !!ai;

/** Ответ модели по кусочкам — экран печатает текст и начинает озвучку с первой фразы. */
export async function* chat(system: string, messages: Msg[], maxTokens = 450): AsyncGenerator<string> {
  if (isClaude()) {
    if (!config.anthropicKey) throw new Error('model_disabled');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': config.anthropicKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: config.coachModel, max_tokens: maxTokens, stream: true,
        system: [{ type: 'text', text: system }], messages,
      }),
    });
    if (!res.ok || !res.body) throw new Error(`model_error_${res.status}`);
    for await (const j of sse(res.body)) {
      const e = j as { type?: string; delta?: { type?: string; text?: string } };
      if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta' && e.delta.text) yield e.delta.text;
    }
    return;
  }
  if (!ai) throw new Error('model_disabled');
  // основная модель; не ответила или ответ пустой — запасная, тоже бесплатная (Workers AI)
  let shown = false;
  let lastErr: unknown = null;
  for (const model of [config.coachModel, FALLBACK_MODEL]) {
    try {
      for await (const t of workersChat(model, system, messages, maxTokens)) {
        if (t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim()) shown = true;
        yield t;
      }
      if (shown) return;
      lastErr = new Error(`empty_reply_${model}`);
    } catch (e) {
      lastErr = e;
      if (shown) throw e; // текст уже пошёл — второй ответ поверх не начинаем
    }
    console.error('coach model failed', model, (lastErr as Error).message);
  }
  throw lastErr ?? new Error('model_failed');
}

/** Запасная модель: без «размышлений», хорошо пишет по-русски. */
const FALLBACK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

async function* workersChat(model: string, system: string, messages: Msg[], maxTokens: number): AsyncGenerator<string> {
  const msgs = messages.map((m) => ({ ...m }));
  // Qwen3 по умолчанию сначала «размышляет» — для живого разговора это лишняя задержка
  if (/qwen3/i.test(model) && msgs.length) msgs[msgs.length - 1].content += ' /no_think';
  const out = await ai!.run(model, {
    messages: [{ role: 'system', content: system }, ...msgs],
    max_tokens: maxTokens, temperature: 0.6, stream: true,
  });
  if (out instanceof ReadableStream) {
    for await (const j of sse(out as ReadableStream<Uint8Array>)) {
      // у разных моделей Workers AI разный формат кусочка: { response } или OpenAI-стиль { choices[0].delta.content };
      // размышления (reasoning_content) человеку не показываем
      const e = j as { response?: unknown; choices?: { delta?: { content?: unknown } }[] };
      const t = typeof e.response === 'string' ? e.response : e.choices?.[0]?.delta?.content;
      if (typeof t === 'string' && t) yield t;
    }
    return;
  }
  const r = out as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | string;
  const t = typeof r === 'string' ? r : typeof r.response === 'string' ? r.response : r.choices?.[0]?.message?.content;
  if (typeof t === 'string' && t) yield t;
}

/** Разбор потока server-sent events: строки `data: {...}`. */
async function* sse(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        yield JSON.parse(data);
      } catch { /* неполная строка — пропускаем */ }
    }
    if (done) break;
  }
}

/** Голос → текст. Короткие сообщения до ~30 секунд. */
export async function transcribe(audio: ArrayBuffer, lang: Lang): Promise<string> {
  if (!ai) throw new Error('stt_disabled');
  const r = (await ai.run('@cf/openai/whisper-large-v3-turbo', {
    audio: Buffer.from(audio).toString('base64'),
    language: lang,
    vad_filter: true,
    initial_prompt: lang === 'ru' ? 'Ики, ' : 'Iki, ', // имя проводника — чтобы распознавалось как имя
  })) as { text?: string };
  return (r.text ?? '').trim();
}
