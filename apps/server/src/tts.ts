import type { Lang } from '@karta/core';
import { config } from './config.js';

/**
 * Озвучка ответов Ики нейтральным синтезированным голосом — Azure Speech.
 * Бесплатный уровень F0: 0,5 млн символов в месяц (≈1500 ответов); сверх лимита Azure отвечает ошибкой,
 * денег не списывает — тогда приложение говорит встроенным голосом телефона.
 * Голос партнёра не клонируем (CLAUDE.md, правило 3).
 */
const VOICE: Record<Lang, [string, string]> = {
  // Ики — «он»: мужские нейтральные голоса
  ru: ['ru-RU', 'ru-RU-DmitryNeural'],
  en: ['en-US', 'en-US-GuyNeural'],
};

export const ttsReady = () => !!(config.ttsKey && config.ttsRegion);

const esc = (s: string) => s.replace(/[<>&'"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[ch]!);

/** Одна-две фразы → mp3. Короткими кусками: первая фраза звучит, пока готовится следующая. */
export async function speak(text: string, lang: Lang): Promise<Response> {
  const [xmlLang, voice] = VOICE[lang] ?? VOICE.en;
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}">`
    + `<voice name="${voice}"><prosody rate="-3%">${esc(text)}</prosody></voice></speak>`;
  return fetch(`https://${config.ttsRegion}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': config.ttsKey,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'karta-potenciala',
    },
    body: ssml,
  });
}
