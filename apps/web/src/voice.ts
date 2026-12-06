import type { Lang } from '@karta/core';
import { api } from './api';
import { DEMO } from './tg';

/*
 * Голос Ики.
 * Говорит: фразы озвучиваются по мере того, как приходит ответ — первая звучит, пока пишется вторая.
 *   Сервер (Azure, нейтральный синтезированный голос) → бесшовно через Web Audio, следующая фраза
 *   встаёт ровно в конец предыдущей. Нет голоса на сервере или кончился бесплатный лимит —
 *   встроенный голос телефона. В демо-ссылке — голос Claude (возможность артефакта «tts»).
 * Слушает: запись с микрофона → WAV 16 кГц → распознавание на сервере (Whisper). В демо — «dictation».
 */

type Unsub = () => void;
interface ClaudeTts {
  add(lines: { text: string; language?: string }[]): Promise<unknown>;
  stop(): Promise<void>;
  onState(h: (e: { state: string; reason?: string }) => void): Unsub;
}
interface ClaudeDictation {
  start(o?: { language?: string }): Promise<void>;
  stop(): Promise<void>;
  onPartial(h: (e: { text: string }) => void): Unsub;
  onFinal(h: (e: { text: string }) => void): Unsub;
  onState(h: (e: { state: string; reason?: string }) => void): Unsub;
}

const uses = new Map<string, Promise<unknown>>();
export function claudeUse<T>(name: string): Promise<T | null> {
  const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!DEMO || !c?.use) return Promise.resolve(null);
  if (!uses.has(name)) uses.set(name, c.use(name).catch(() => null));
  return uses.get(name) as Promise<T | null>;
}

/* ---------- фразы из потока текста ---------- */

/** Первая фраза уходит как можно раньше, дальше — куски от ~60 символов: так голос звучит ровно, без рывков. */
export class Phrases {
  private buf = '';
  private first = true;
  constructor(private emit: (s: string) => void) {}
  push(t: string) {
    this.buf += t;
    this.drain(false);
  }
  end() {
    this.drain(true);
  }
  private drain(final: boolean) {
    for (;;) {
      const min = this.first ? 12 : 60;
      const re = /[.!?…]+["»)]?(?=\s)/g;
      let cut = -1;
      for (let m = re.exec(this.buf); m; m = re.exec(this.buf)) {
        const end = m.index + m[0].length;
        if (end >= min) { cut = end; break; }
      }
      // длинная фраза без точки — режем по запятой, чтобы не ждать до конца
      if (cut < 0 && this.buf.length > 220) {
        const c = this.buf.lastIndexOf(', ', 200);
        if (c > 40) cut = c + 1;
      }
      if (cut < 0) {
        if (final && this.buf.trim()) this.out(this.buf);
        if (final) this.buf = '';
        return;
      }
      this.out(this.buf.slice(0, cut));
      this.buf = this.buf.slice(cut);
    }
  }
  private out(s: string) {
    const t = s.replace(/[*_#`]/g, '').trim();
    if (t) { this.first = false; this.emit(t); }
  }
}

/* ---------- говорит ---------- */

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

function deviceVoice(lang: Lang) {
  const all = synth?.getVoices() ?? [];
  const own = all.filter((v) => v.lang.toLowerCase().startsWith(lang));
  // Ики — «он»: сначала мужские голоса, затем «улучшенные» и сетевые, затем любой на этом языке
  return own.find((v) => /yuri|dmitr|pavel|daniel|aaron|alex|guy|male/i.test(v.name) && !/female/i.test(v.name))
    ?? own.find((v) => /enhanced|premium|natural|neural|google/i.test(v.name)) ?? own[0];
}

export const canSpeakOnDevice = () => !!synth && typeof SpeechSynthesisUtterance !== 'undefined';

export type SpeakState = 'idle' | 'speaking';

export class Speaker {
  private ctx: AudioContext | null = null;
  private next = 0;
  private chain: Promise<void> = Promise.resolve();
  private live = new Set<AudioBufferSourceNode>();
  private pending = 0;
  private gen = 0;
  private server: boolean;
  private claude: ClaudeTts | null = null;
  private state: SpeakState = 'idle';

  /** ctx — общий звуковой контекст голосового разговора (уже разблокирован касанием). */
  constructor(private lang: Lang, serverVoice: boolean, private onState: (s: SpeakState) => void, ctx?: AudioContext) {
    this.server = serverVoice && !DEMO;
    if (ctx) this.ctx = ctx;
    void claudeUse<ClaudeTts>('tts').then((t) => {
      this.claude = t;
      t?.onState(({ state }) => this.set(state === 'idle' ? (this.pending ? 'speaking' : 'idle') : 'speaking'));
    });
  }

  /** Вызывать из касания: телефоны разрешают звук только после действия человека. */
  unlock() {
    if (!this.server) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) { this.server = false; return; }
    this.ctx ??= new AC();
    void this.ctx.resume();
    // iOS: короткий беззвучный звук «разблокирует» вывод на всю сессию
    const b = this.ctx.createBuffer(1, 1, 22050);
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.connect(this.ctx.destination);
    s.start(0);
  }

  say(text: string) {
    const gen = this.gen;
    this.pending++;
    this.set('speaking');
    if (this.claude) {
      void this.claude.add([{ text, language: this.lang }]).catch(() => undefined).finally(() => this.done(gen));
      return;
    }
    if (this.server && this.ctx) {
      const ctx = this.ctx;
      // запрос уходит сразу, а звучит фраза строго после предыдущей
      const audio = api.tts(text).then((b) => (b ? ctx.decodeAudioData(b) : null)).catch(() => null);
      this.chain = this.chain.then(async () => {
        const buf = await audio;
        if (gen !== this.gen) return;
        if (!buf) {
          this.server = false; // лимит или ошибка — дальше говорим голосом телефона
          this.device(text, gen);
          return;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        const at = Math.max(ctx.currentTime + 0.03, this.next);
        src.start(at);
        this.next = at + buf.duration;
        this.live.add(src);
        src.onended = () => { this.live.delete(src); this.done(gen); };
      });
      return;
    }
    this.device(text, gen);
  }

  private device(text: string, gen: number) {
    if (!canSpeakOnDevice()) { this.done(gen); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = this.lang === 'ru' ? 'ru-RU' : 'en-US';
    const v = deviceVoice(this.lang);
    if (v) u.voice = v;
    u.rate = 1.02;
    // в некоторых встроенных браузерах голос «молчит» и не сообщает о конце — не зависаем
    let over = false;
    const finish = () => { if (over) return; over = true; clearTimeout(guard); this.done(gen); };
    const guard = window.setTimeout(finish, 2500 + text.length * 90);
    u.onend = u.onerror = finish;
    synth!.speak(u);
  }

  private done(gen: number) {
    if (gen !== this.gen) return;
    this.pending = Math.max(0, this.pending - 1);
    if (!this.pending) this.set('idle');
  }

  private set(s: SpeakState) {
    if (s === this.state) return;
    this.state = s;
    this.onState(s);
  }

  /** Голос идёт через Web Audio — эхо гасится, и человека можно слышать, пока Ики говорит. */
  get webAudio() {
    return this.server && !!this.ctx && !this.claude;
  }

  stop() {
    this.gen++;
    this.pending = 0;
    this.chain = Promise.resolve();
    for (const s of this.live) { try { s.stop(); } catch { /* уже остановлен */ } }
    this.live.clear();
    this.next = 0;
    synth?.cancel();
    void this.claude?.stop().catch(() => undefined);
    this.set('idle');
  }
}

/* ---------- слушает ---------- */

export interface Listener {
  start(onPartial: (text: string) => void): Promise<void>;
  /** Остановить и получить текст. */
  stop(): Promise<string>;
  cancel(): void;
}

/** Есть ли голосовой ввод: в демо — диктовка Claude, в приложении — микрофон и распознавание на сервере. */
export async function listener(lang: Lang, serverListen: boolean): Promise<Listener | null> {
  if (DEMO) {
    const d = await claudeUse<ClaudeDictation>('dictation');
    return d ? dictationListener(d, lang) : null;
  }
  if (!serverListen || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return null;
  return recorder();
}

function dictationListener(d: ClaudeDictation, lang: Lang): Listener {
  let text = '';
  let offs: Unsub[] = [];
  return {
    async start(onPartial) {
      text = '';
      offs = [
        d.onPartial(({ text: p }) => onPartial((text + ' ' + p).trim())),
        d.onFinal(({ text: f }) => { text = (text + ' ' + f).trim(); onPartial(text); }),
      ];
      await d.start({ language: lang });
    },
    async stop() {
      await d.stop().catch(() => undefined);
      offs.forEach((o) => o());
      return text;
    },
    cancel() {
      void d.stop().catch(() => undefined);
      offs.forEach((o) => o());
    },
  };
}

const MAX_SEC = 30;

function recorder(): Listener {
  let rec: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let chunks: Blob[] = [];
  let timer = 0;
  let stopped: Promise<Blob> | null = null;
  const release = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; clearTimeout(timer); };
  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      stopped = new Promise((res) => { rec!.onstop = () => res(new Blob(chunks, { type: rec!.mimeType })); });
      rec.start();
      timer = window.setTimeout(() => rec?.state === 'recording' && rec.stop(), MAX_SEC * 1000);
    },
    async stop() {
      if (rec?.state === 'recording') rec.stop();
      const blob = await stopped!;
      release();
      if (blob.size < 2000) return '';
      return api.stt(await toWav(blob));
    },
    cancel() {
      if (rec?.state === 'recording') rec.stop();
      release();
    },
  };
}

/** Любая запись телефона → WAV 16 кГц моно: этот формат распознаватель принимает всегда, и он невелик. */
async function toWav(blob: Blob): Promise<Blob> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const src = await ctx.decodeAudioData(await blob.arrayBuffer());
  void ctx.close();
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.ceil(src.duration * rate), rate);
  const node = off.createBufferSource();
  node.buffer = src;
  node.connect(off.destination);
  node.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([out], { type: 'audio/wav' });
}
