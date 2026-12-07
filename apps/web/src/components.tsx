import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from './ctx';
import { haptic, tg } from './tg';
import { Buddy } from './buddy';

/** Порядковый номер для задержки входа плитки (tile-in). */
export const st = (i: number, extra?: CSSProperties) => ({ '--i': i, ...extra }) as CSSProperties;

/* ---------- счётчик: прокручивает только число, приставку и хвост сохраняет ---------- */

export function Count({ value, duration = 900, delay = 0 }: { value: string | number; duration?: number; delay?: number }) {
  const str = String(value);
  const m = str.match(/^(\D*)(\d+(?:[.,]\d+)?)(.*)$/);
  const [shown, setShown] = useState(m ? m[1] + (0).toFixed(decimals(m[2])) + m[3] : str);
  const from = useRef(0);
  useEffect(() => {
    if (!m) return setShown(str);
    const target = Number(m[2].replace(',', '.'));
    const d = decimals(m[2]);
    const start = from.current;
    let raf = 0;
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const k = Math.min(1, Math.max(0, (t - t0 - delay) / duration));
      const e = 1 - Math.pow(1 - k, 3);
      setShown(m[1] + (start + (target - start) * e).toFixed(d) + m[3]);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [str]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{shown}</>;
}

function decimals(s: string) {
  const i = s.search(/[.,]/);
  return i < 0 ? 0 : s.length - i - 1;
}

/** Значение, которое через кадр после монтирования переходит к цели — для дорисовки дуг и фигур. */
function useDrawn(target: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setV(target)));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return v;
}

/* ---------- иконки: простые линии, без символики ---------- */

const ICONS: Record<string, string> = {
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  coins: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  spark: 'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  battery: 'M3 7h15v10H3zM21 10.5v3M6.5 10.5v3M10 10.5v3',
  anchor: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 6v15M5 13H3a9 9 0 0 0 18 0h-2',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  calendar: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM16 8l-2.2 5.8L8 16l2.2-5.8z',
  briefcase: 'M3 7h18v13H3zM9 7V4h6v3M3 12h18',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3',
  megaphone: 'M3 10v4h4l7 4V6l-7 4zM18 8.5a5 5 0 0 1 0 7',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1.5v2M12 20.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M1.5 12h2M20.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4',
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  book: 'M3 5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H3zM21 5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H21z',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  check: 'M5 12.5l4.5 4.5L19 7',
  flame: 'M12 2s5.5 5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.8 2.2-5 0 2 1 3.2 2.3 3.2 0-3.4-1-6.2 1-8.7z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  wallet: 'M3 7h18v12H3zM6 7l2-3h8l2 3M16 13h2',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  gem: 'M12 3l6 9-6 9-6-9z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  send: 'M4 12l16-8-6 16-2.6-6.4z',
  volume: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5',
  chat: 'M4 5h16v11H10l-6 4z',
  stop: 'M7 7h10v10H7z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  wave: 'M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M18 11h.01M7 14h10',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21a2 2 0 0 0 4 0',
  install: 'M12 3v11M7.5 9.5L12 14l4.5-4.5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  share: 'M12 15V3M8 7l4-4 4 4M7 10H5v11h14V10h-2',
  plussq: 'M4 4h16v16H4zM12 8v8M8 12h8',
  dots: 'M12 5h.01M12 12h.01M12 19h.01',
  micoff: 'M15 9.5V6a3 3 0 0 0-5.6-1.5M9 9v3a3 3 0 0 0 4.8 2.4M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.5 6.5 0 0 1-.7 2.9M12 17.5V21M4 4l16 16',
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d={ICONS[name] ?? ICONS.spark} />
    </svg>
  );
}

/* ---------- дуга и кольцо прогресса ---------- */

/** Маленькое кольцо, как в фитнес-трекере. */
export function Ring({ pct, size = 52, color = 'var(--green)' }: { pct: number; size?: number; color?: string }) {
  const drawn = useDrawn(pct);
  const r = 20;
  const len = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <circle cx="24" cy="24" r={r} className="ring-track" />
      <circle cx="24" cy="24" r={r} className="ring-arc" stroke={color} strokeDasharray={`${len}`}
        style={{ strokeDashoffset: len * (1 - drawn / 100) }} transform="rotate(-90 24 24)" />
    </svg>
  );
}

/* ---------- переключатель как плитки On/Off ---------- */

export function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={on ? 'switch on' : 'switch'} onClick={onChange}>
      <span className="knob" />
    </button>
  );
}

/* ---------- экран поверх: въезжает справа, «назад» — кнопкой Telegram ---------- */

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useApp();
  useEffect(() => {
    const bb = tg?.BackButton;
    bb?.show();
    bb?.onClick(onClose);
    return () => { bb?.offClick(onClose); bb?.hide(); };
  }, [onClose]);
  return (
    <div className="sheet">
      {!tg && <button className="pill back" onClick={onClose}>← {t.back}</button>}
      {title && <h2 className="rise">{title}</h2>}
      {children}
    </div>
  );
}

/** Ожидание — переливающийся шар. */
export function Spinner({ label }: { label: string }) {
  return (
    <div className="spinner">
      <Buddy size={96} mood="think" />
      {label && <span>{label}</span>}
    </div>
  );
}

/* ---------- «Прослушать»: голос Claude (capability «tts»); где его нет — кнопки нет ---------- */

type TtsState = 'idle' | 'starting' | 'speaking' | 'paused';
interface Tts {
  speak(what: string | { text: string; language?: string }[], o?: { language?: string }): Promise<unknown>;
  stop(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  onState(h: (e: { state: TtsState; reason?: string }) => void): () => void;
}
let ttsPromise: Promise<Tts | null> | null = null;
function getTts(): Promise<Tts | null> {
  const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (!c?.use) return Promise.resolve(null);
  return (ttsPromise ??= c.use('tts').then((x) => (x as Tts) ?? null, () => null));
}

/** Текст разбора без разметки, по абзацу на строку — так голос читает ровно. */
function speechLines(text: string): string[] {
  return text.split('\n').map((l) => l.replace(/^#{1,3}\s+|^(?:[-•●📍*]|\d+\.)\s+/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean).map((l) => l.slice(0, 1900));
}

export function ListenButton({ text, ready = true }: { text: string; ready?: boolean }) {
  const { t, state } = useApp();
  const [tts, setTts] = useState<Tts | null>(null);
  const [phase, setPhase] = useState<TtsState>('idle');
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    getTts().then((x) => {
      if (!alive || !x) return;
      setTts(x);
      off = x.onState(({ state: s, reason }) => { setPhase(s); if (reason === 'not_granted') setGone(true); });
    });
    return () => { alive = false; off?.(); };
  }, []);
  useEffect(() => () => { tts?.stop().catch(() => undefined); }, [tts]);
  if (!tts || gone) return null;
  const play = () => {
    haptic();
    if (phase === 'speaking' || phase === 'starting') { tts.pause().catch(() => undefined); return; }
    if (phase === 'paused') { tts.resume().catch(() => undefined); return; }
    tts.speak(speechLines(text).map((l) => ({ text: l })), { language: state.user.lang }).catch((e: { code?: string }) => {
      if (e?.code === 'not_granted') setGone(true);
    });
  };
  const on = phase !== 'idle';
  return (
    <div className="listen rise" style={st(1)}>
      <button className={on ? 'listen-btn on' : 'listen-btn'} disabled={!ready} onClick={play}>
        <span className="eq" aria-hidden><i /><i /><i /></span>
        {phase === 'speaking' || phase === 'starting' ? t.listen.pause : phase === 'paused' ? t.listen.resume : t.listen.play}
      </button>
      {on && <button className="pill" onClick={() => { haptic(); tts.stop().catch(() => undefined); }}>{t.listen.stop}</button>}
    </div>
  );
}


/* ---------- полоска шагов настройки: человек всегда видит, где он и что дальше ---------- */

export function StepBar({ i, labels, why }: { i: number; labels: string[]; why: string }) {
  const { t } = useApp();
  return (
    <div className="stepbar rise">
      <div className="sb-track">
        {labels.map((l, n) => <span key={l} className={n < i ? 'sb-seg on' : 'sb-seg'} />)}
      </div>
      <div className="sb-row">
        <span className="sb-step">{t.step(i, labels.length)} · {labels[i - 1]}</span>
      </div>
      <p className="sb-why">{why}</p>
    </div>
  );
}

/* ---------- выбор одного варианта: заливка от центра, выбор сразу ведёт дальше ---------- */

export function Choice({ options, value, onPick, start = 2 }: { options: string[]; value?: number; onPick: (i: number) => void; start?: number }) {
  return (
    <div className="options col">
      {options.map((o, n) => (
        <button key={o} className={value === n ? 'opt on tile-in' : 'opt tile-in'} style={st(n + start)} onClick={() => { haptic(); onPick(n); }}>
          <span>{o}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- шкала самочувствия 1–10 ---------- */

export function Scale({ value, onPick, lo, hi }: { value?: number; onPick: (v: number) => void; lo: string; hi: string }) {
  return (
    <div className="scale tile-in" style={st(2)}>
      <div className="scale-row">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
          <button key={v} className={value === v ? 'sc on' : 'sc'} onClick={() => { haptic(); onPick(v); }}>{v}</button>
        ))}
      </div>
      <div className="scale-cap"><span>{lo}</span><span>{hi}</span></div>
    </div>
  );
}
