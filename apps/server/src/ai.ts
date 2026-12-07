import { alertOwner } from './alerts.js';
import { Buffer } from 'node:buffer';
import type { Lang } from '@karta/core';
import { config } from './config.js';

/**
 * Модели для Ики.
 * По умолчанию — Workers AI: бесплатные 10 000 «нейронов» в день на аккаунт.
 *   Qwen3-30B-A3B — самая экономная из сильных (≈25 нейронов на ответ, это ~400 ответов в день)
 *   и быстрая: активны 3 млрд параметров из 30. Распознавание голоса — Whisper large v3 turbo (≈8 нейронов за 10 секунд речи).
 * Если задан ANTHROPIC_API_KEY — ответы пишет Claude Haiku (платно, копейки; качество и скорость выше).
 */
export interface AiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

let ai: AiLike | null = null;
export function useAi(a: AiLike | null | undefined) {
  ai = a ?? null;
}

export type Msg = { role: 'user' | 'assistant'; content: string };

/**
 * Модель Ики. Есть ключ Anthropic — Claude Haiku: умнее и быстрее бесплатных (≈ 0,03 цента за ответ);
 * нет ключа — бесплатная Llama 3.3 70B в Workers AI. COACH_MODEL задаёт модель явно.
 */
const FREE_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const primary = () => config.coachModel || (config.anthropicKey ? 'claude-haiku-5-5' : FREE_MODEL);
const isClaude = (m: string) => m.startsWith('claude');
export const chatReady = () => (isClaude(primary()) ? !!config.anthropicKey || !!ai : !!ai);
export const sttReady = () => !!ai;

/**
 * Ответ модели по кусочкам — экран печатает текст и начинает озвучку с первой фразы.
 * Основная модель упала или промолчала — отвечает запасная бесплатная (если текст ещё не пошёл).
 */
/** extra — то, что меняется от вопроса к вопросу (знания из базы): идёт после кэшируемой части инструкции. */
export async function* chat(system: string, messages: Msg[], maxTokens = 450, extra = ''): AsyncGenerator<string> {
  const chain = [...new Set([primary(), ...(ai ? [FREE_MODEL] : [])])];
  let shown = false;
  let lastErr: unknown = null;
  for (const model of chain) {
    try {
      const run = isClaude(model) ? claudeChat(model, system, messages, maxTokens, extra) : workersChat(model, extra ? `${system}\n\n${extra}` : system, messages, maxTokens);
      for await (const t of run) {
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
    await alertOwner('model', `${model}: ${(lastErr as Error).message}`);
  }
  throw lastErr ?? new Error('model_disabled');
}

async function* claudeChat(model: string, system: string, messages: Msg[], maxTokens: number, extra = ''): AsyncGenerator<string> {
  if (!config.anthropicKey) throw new Error('model_disabled');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': config.anthropicKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model, max_tokens: maxTokens, stream: true,
      // правила и досье одинаковы от реплики к реплике — кэш делает их в 10 раз дешевле и быстрее
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }, ...(extra ? [{ type: 'text', text: extra }] : [])], messages,
    }),
  });
  if (!res.ok || !res.body) throw new Error(`model_error_${res.status}`);
  for await (const j of sse(res.body)) {
    const e = j as { type?: string; delta?: { type?: string; text?: string } };
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta' && e.delta.text) yield e.delta.text;
  }
}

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
