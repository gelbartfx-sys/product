import type { Lang } from '@karta/core';
import { ApiError, api } from './api';
import { DEMO } from './tg';
import { Phrases, Speaker, claudeUse } from './voice';

/*
 * Голосовой разговор с Ики — как звонок: без кнопок между репликами.
 *   слушаю → ты говоришь → пауза ~0,8 с = реплика закончена → распознавание (Whisper) →
 *   ответ Ики потоком → голос с первой фразы → снова слушаю.
 * Перебить можно голосом посреди ответа (эхо гасит браузер, голос Ики идёт через Web Audio)
 * или касанием знака. Если человек продолжает фразу, пока Ики думает, — реплики склеиваются.
 * Начало и конец речи — по громкости с подстройкой к шуму вокруг; всё в браузере, бесплатно.
 * В демо-ссылке распознаёт диктовка Claude: после ответа Ики нужно коснуться знака (так устроена диктовка).
 */

export type CallState = 'connecting' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'paused' | 'ended';
// audio — звук не включился (браузер не дал запустить его без касания); silent — микрофон отдаёт тишину
export type CallError = 'mic' | 'audio' | 'silent' | 'limit' | 'disabled' | 'failed';

export interface CallEvents {
  state?: (s: CallState) => void;
  level?: (v: number) => void;      // громкость голоса 0..1 — знак «дышит» в такт
  user?: (text: string) => void;    // что Ики услышал
  reply?: (text: string) => void;   // ответ Ики на данный момент
  error?: (e: CallError) => void;
  memo?: () => void;
  checked?: (ids: string[]) => void; // Ики отметил задачи, которые человек назвал сделанными
  changed?: (what: string[]) => void; // Ики поменял час напоминаний или ритм
}

export interface Call {
  start(greeting: string): Promise<void>;
  end(): void;
  mute(on: boolean): void;
  /** Касание знака: перебить Ики или (в демо) начать говорить. */
  tap(): void;
  /** Голос Ики: выключен — ответы только текстом на экране. */
  speakerOn(on: boolean): void;
  on(e: CallEvents): () => void;
  readonly state: CallState;
}

export function createCall(lang: Lang, caps: { voice: boolean; listen: boolean }): Call {
  return DEMO ? new DemoCall(lang) : new VoiceCall(lang, caps.voice);
}

abstract class Base {
  state: CallState = 'connecting';
  private subs = new Set<CallEvents>();
  on(e: CallEvents) {
    this.subs.add(e);
    e.state?.(this.state);
    return () => { this.subs.delete(e); };
  }
  protected emit<K extends keyof CallEvents>(k: K, ...a: Parameters<NonNullable<CallEvents[K]>>) {
    for (const s of this.subs) (s[k] as ((...x: unknown[]) => void) | undefined)?.(...a);
  }
  protected set(s: CallState) {
    if (this.state === s || this.state === 'ended') return;
    this.state = s;
    this.emit('state', s);
  }
  protected fail(e: unknown) {
    const st = e instanceof ApiError ? e.status : 0;
    const quota = e instanceof ApiError && e.body.error === 'quota';
    this.emit('error', st === 429 || quota ? 'limit' : st === 503 ? 'disabled' : 'failed');
  }
}

/* ---------- приложение: свой микрофон, Whisper на сервере, голос Azure / телефона ---------- */

const MIN_SPEECH_MS = 350;   // короче — кашель или стук, не реплика
const END_SILENCE_MS = 650;  // такая пауза — человек договорил
const MAX_UTTER_MS = 25000;
const PRE_ROLL_MS = 400;     // начало фразы, сказанное до срабатывания

class VoiceCall extends Base implements Call {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private proc: ScriptProcessorNode | null = null;
  private speaker: Speaker | null = null;
  private wake: { release(): Promise<void> } | null = null;
  private frameMs = 43;
  private floor = 0.008;
  private above = 0;
  private below = 0;
  private pre: Float32Array[] = [];
  private utter: Float32Array[] = [];
  private voiced = 0;          // кадров с голосом в текущей реплике
  private muted = false;
  private turn = 0;            // номер реплики: устаревшие ответы отбрасываются
  private abort: AbortController | null = null;
  private carry = '';          // уже отправленный текст, если человек продолжил фразу
  private asked = '';
  private streamDone = true;
  private speaking = false;
  private silent = false;       // голос Ики выключен — только текст
  private frames = 0;           // кадров с микрофона с начала разговора
  private peak = 0;             // самая громкая точка за первые секунды — понять, слышит ли микрофон хоть что-то
  private watch: ReturnType<typeof setTimeout>[] = [];

  constructor(private lang: Lang, private serverVoice: boolean) { super(); }

  async start(greeting: string) {
    // всё, что требует касания (звук, микрофон), — синхронно из обработчика кнопки
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || !navigator.mediaDevices?.getUserMedia) { this.emit('error', 'mic'); this.end(); return; }
    this.ctx = new AC();
    void this.ctx.resume();
    this.speaker = new Speaker(this.lang, this.serverVoice, (s) => this.onSpeaker(s), this.ctx);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch {
      this.emit('error', 'mic');
      this.end();
      return;
    }
    if (this.state === 'ended') { this.release(); return; }
    // после окна разрешения звук мог остаться на паузе (WebView Telegram, Safari) — просим ещё раз
    await this.ctx.resume().catch(() => undefined);
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.proc = this.ctx.createScriptProcessor(2048, 1, 1);
    this.frameMs = (2048 / this.ctx.sampleRate) * 1000;
    this.proc.onaudioprocess = (e) => {
      this.frame(new Float32Array(e.inputBuffer.getChannelData(0)));
      e.outputBuffer.getChannelData(0).fill(0);
    };
    src.connect(this.proc);
    this.proc.connect(this.ctx.destination);
    // проверка связи: кадры не идут — звук на паузе; идут, но тишина — микрофон не отдаёт звук
    this.watch.push(setTimeout(() => { if (!this.frames && this.state !== 'ended') this.emit('error', 'audio'); }, 2500));
    this.watch.push(setTimeout(() => { if (this.frames && this.peak < 0.0008 && this.state !== 'ended') this.emit('error', 'silent'); }, 6000));
    // экран не гаснет, пока идёт разговор (где браузер это умеет)
    void (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } })
      .wakeLock?.request('screen').then((w) => { this.wake = w; }).catch(() => undefined);
    // первым говорит Ики — как в звонке; договорит — начнём слушать
    this.streamDone = true;
    this.emit('reply', greeting);
    this.set('speaking');
    const ph = new Phrases((s) => this.speaker!.say(s));
    ph.push(greeting);
    ph.end();
    if (!this.speaking) this.set('listening');
  }

  private frame(x: Float32Array) {
    if (this.state === 'ended' || this.state === 'connecting') return;
    let sum = 0;
    for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
    const rms = Math.sqrt(sum / x.length);
    this.frames++;
    if (rms > this.peak) this.peak = rms;
    this.emit('level', this.muted ? 0 : Math.min(1, Math.max(0, (rms - this.floor) / 0.1)));
    if (this.muted) return;

    if (this.state === 'hearing') {
      this.utter.push(x);
      const endThr = Math.max(this.floor * 2, 0.01);
      if (rms >= endThr) { this.voiced++; this.below = 0; } else this.below++;
      if (this.below * this.frameMs >= END_SILENCE_MS || this.utter.length * this.frameMs >= MAX_UTTER_MS) void this.finish();
      return;
    }

    this.pre.push(x);
    if (this.pre.length * this.frameMs > PRE_ROLL_MS) this.pre.shift();
    // пока Ики говорит, порог выше: его собственный голос не должен «перебивать» его самого
    const barge = this.speaking;
    const thr = barge ? Math.max(this.floor * 6, 0.05) : Math.max(this.floor * 3.2, 0.015);
    if (rms > thr) this.above++;
    else {
      this.above = 0;
      if (this.state === 'listening') this.floor = this.floor * 0.95 + Math.min(rms, 0.05) * 0.05;
    }
    if (this.above < (barge ? 6 : 3)) return;
    if (this.state === 'listening') this.begin();
    else if (this.state === 'thinking' && !this.speaking) { this.interrupt(true); this.begin(); }
    else if (this.speaking && this.speaker?.webAudio) { this.interrupt(false); this.begin(); }
  }

  private begin() {
    this.utter = [...this.pre];
    this.voiced = this.above;
    this.above = 0;
    this.below = 0;
    this.set('hearing');
  }

  /** Человек договорил: запись уходит на сервер одним запросом — распознать и сразу ответить. */
  private async finish() {
    const frames = this.utter;
    this.utter = [];
    const enough = this.voiced * this.frameMs >= MIN_SPEECH_MS && !!this.ctx;
    const before = this.carry;
    if (!enough && !before) { this.set('listening'); return; }
    this.carry = '';
    const my = ++this.turn;
    this.set('thinking');
    if (!enough) { this.emit('user', before); void this.ask(before, my); return; }
    void this.ask(before, my, wav16k(frames, this.ctx!.sampleRate));
  }

  /** wav — реплика голосом (распознаёт сервер), без него — текст. */
  private async ask(text: string, my: number, wav?: Blob) {
    this.asked = wav ? '' : text;
    this.abort = new AbortController();
    this.streamDone = false;
    let reply = '';
    let heard = !wav;
    const ph = new Phrases((s) => { if (my === this.turn && !this.silent) this.speaker!.say(s); });
    const onText = (d: string) => {
      if (my !== this.turn) return;
      reply += d;
      ph.push(d);
      this.emit('reply', reply);
    };
    try {
      const r = wav
        ? await api.voiceSend(wav, text, (you) => {
          if (my !== this.turn || !you) return;
          heard = true;
          this.asked = you;
          this.emit('user', you);
        }, onText, this.abort.signal)
        : await api.coachSend(text, onText, { voice: true, signal: this.abort.signal });
      if (my !== this.turn) return;
      if (!heard) { this.streamDone = true; this.set('listening'); return; } // ничего не разобрали — слушаем дальше
      ph.end();
      if (r?.memo) this.emit('memo');
      if (r?.checked?.length) this.emit('checked', r.checked);
      if (r?.changed?.length) this.emit('changed', r.changed);
    } catch (e) {
      if (my !== this.turn) return;
      this.fail(e);
      this.streamDone = true;
      this.set('listening');
      return;
    }
    this.streamDone = true;
    this.asked = '';
    if (!this.speaking) this.set('listening');
  }

  private onSpeaker(s: 'idle' | 'speaking') {
    this.speaking = s === 'speaking';
    if (this.speaking && (this.state === 'thinking' || this.state === 'listening')) this.set('speaking');
    if (!this.speaking && this.streamDone && (this.state === 'speaking' || this.state === 'thinking')) this.set('listening');
  }

  /** continued — человек продолжил фразу, пока Ики думал: склеить с уже сказанным. */
  private interrupt(continued: boolean) {
    this.turn++;
    this.abort?.abort();
    this.speaker?.stop();
    this.speaking = false;
    this.streamDone = true;
    if (continued) this.carry = [this.carry, this.asked].filter(Boolean).join(' ');
    else this.carry = '';
    this.asked = '';
  }

  /**
   * Касание знака: включить звук, если браузер его придержал; перебить Ики;
   * а если голос не распознаётся сам — начать и закончить реплику вручную.
   */
  tap() {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
    if (this.state === 'speaking' || this.state === 'thinking') { this.interrupt(false); this.set('listening'); }
    else if (this.state === 'listening' && !this.muted) { this.above = 3; this.begin(); this.voiced = Math.ceil(MIN_SPEECH_MS / this.frameMs); }
    else if (this.state === 'hearing') void this.finish();
  }

  speakerOn(on: boolean) {
    this.silent = !on;
    if (!on) this.speaker?.stop(); // договаривать не нужно — ответ уже на экране
  }

  mute(on: boolean) {
    this.muted = on;
    if (on && this.state === 'hearing') this.utter = [];
    // «paused» — микрофон выключен; Ики при этом договаривает свой ответ
    this.set(on ? 'paused' : this.speaking ? 'speaking' : 'listening');
  }

  private release() {
    this.watch.forEach(clearTimeout);
    this.proc?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    void this.wake?.release().catch(() => undefined);
    this.proc = null;
    this.stream = null;
  }

  end() {
    this.turn++;
    this.abort?.abort();
    this.speaker?.stop();
    this.release();
    this.set('ended');
  }
}

/** Кадры микрофона → WAV 16 кГц моно: так распознаватель принимает всегда, а файл в 3 раза меньше. */
function wav16k(frames: Float32Array[], rate: number): Blob {
  const total = frames.reduce((n, f) => n + f.length, 0);
  const ratio = rate / 16000;
  const n = Math.floor(total / ratio);
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  let fi = 0, off = 0, acc = 0, cnt = 0, pos = 0, next = ratio, o = 0;
  while (fi < frames.length && o < n) {
    const f = frames[fi];
    acc += f[off]; cnt++; pos++;
    if (pos >= next) {
      const v = Math.max(-1, Math.min(1, acc / cnt));
      out.setInt16(44 + o * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o++; acc = 0; cnt = 0; next += ratio;
    }
    if (++off >= f.length) { off = 0; fi++; }
  }
  const str = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, n * 2, true);
  return new Blob([out], { type: 'audio/wav' });
}

/* ---------- демо-ссылка: диктовка и голос Claude ---------- */

interface Dict {
  start(o?: { language?: string }): Promise<void>;
  stop(): Promise<void>;
  onPartial(h: (e: { text: string }) => void): () => void;
  onFinal(h: (e: { text: string }) => void): () => void;
}
interface Tts {
  add(lines: { text: string; language?: string }[]): Promise<unknown>;
  stop(): Promise<void>;
  onState(h: (e: { state: string }) => void): () => void;
}

class DemoCall extends Base implements Call {
  private dict: Dict | null = null;
  private tts: Tts | null = null;
  private text = '';
  private partial = '';
  private last = 0;
  private timer = 0;
  private offs: (() => void)[] = [];
  private abort: AbortController | null = null;
  private turn = 0;
  private lines = 0;
  private silent = false;

  constructor(private lang: Lang) { super(); }

  async start(greeting: string) {
    [this.dict, this.tts] = await Promise.all([claudeUse<Dict>('dictation'), claudeUse<Tts>('tts')]);
    this.emit('reply', greeting);
    if (!this.dict) { this.emit('error', 'mic'); return; }
    this.offs.push(
      this.dict.onPartial(({ text }) => { this.partial = text; this.last = Date.now(); this.emit('user', (this.text + ' ' + text).trim()); }),
      this.dict.onFinal(({ text }) => { this.text = (this.text + ' ' + text).trim(); this.partial = ''; this.last = Date.now(); this.emit('user', this.text); }),
    );
    // приветствие голосом; диктовке нужно касание, поэтому дальше — по касанию знака
    if (this.tts) {
      this.set('speaking');
      void this.tts.add([{ text: greeting, language: this.lang }]).catch(() => undefined)
        .finally(() => { if (this.state === 'speaking') this.set('paused'); });
    } else this.set('paused');
  }

  tap() {
    if (!this.dict) return;
    if (this.state === 'speaking' || this.state === 'thinking') { this.turn++; this.abort?.abort(); void this.tts?.stop().catch(() => undefined); }
    if (this.state === 'hearing') { void this.finish(); return; }
    this.text = '';
    this.partial = '';
    this.last = Date.now();
    this.dict.start({ language: this.lang }).catch(() => { this.emit('error', 'mic'); this.set('paused'); });
    this.set('hearing');
    clearInterval(this.timer);
    // реплика закончена, если секунду нет новых слов
    this.timer = window.setInterval(() => {
      const idle = Date.now() - this.last;
      if ((this.text && !this.partial && idle > 1000) || idle > 2500) void this.finish();
    }, 200);
  }

  private async finish() {
    clearInterval(this.timer);
    await this.dict?.stop().catch(() => undefined);
    const q = (this.text + ' ' + this.partial).trim();
    if (!q) { this.set('paused'); return; }
    const my = ++this.turn;
    this.set('thinking');
    this.abort = new AbortController();
    let reply = '';
    let done = false;
    this.lines = 0;
    // после последней фразы ответа — ждём касания (диктовка без касания не включается)
    const settle = () => { if (my === this.turn && done && this.lines === 0) this.set('paused'); };
    const ph = new Phrases((s) => {
      if (my !== this.turn || !this.tts || this.silent) return;
      this.lines++;
      this.set('speaking');
      void this.tts.add([{ text: s, language: this.lang }]).catch(() => undefined).finally(() => { this.lines--; settle(); });
    });
    try {
      await api.coachSend(q, (d) => { if (my === this.turn) { reply += d; ph.push(d); this.emit('reply', reply); } }, { voice: true, signal: this.abort.signal });
      ph.end();
    } catch (e) {
      if (my === this.turn) this.fail(e);
    }
    done = true;
    settle();
  }

  mute() { /* в демо микрофон включается только касанием */ }

  speakerOn(on: boolean) {
    this.silent = !on;
    if (!on) { void this.tts?.stop().catch(() => undefined); if (this.state === 'speaking') this.set('paused'); }
  }

  end() {
    this.turn++;
    clearInterval(this.timer);
    this.abort?.abort();
    void this.dict?.stop().catch(() => undefined);
    void this.tts?.stop().catch(() => undefined);
    this.offs.forEach((o) => o());
    this.set('ended');
  }
}
