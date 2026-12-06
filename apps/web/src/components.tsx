import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Matrix } from '@karta/core';
import { api } from './api';
import { useApp } from './ctx';
import { DEMO, haptic, tg } from './tg';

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

/* ---------- дуга прогресса, как шкала квоты в V25 ---------- */

export function Gauge({ part, total, label, sub }: { part: number; total: number; label: string; sub: string }) {
  const pct = total ? Math.round((part / total) * 100) : 0;
  // дуга дорисовывается переходом: сначала пустая, через кадр — до значения (и при каждом изменении)
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(pct)));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  const R = 70;
  const len = Math.PI * R * 1.5; // дуга 270°
  return (
    <div className="gauge">
      <svg viewBox="0 0 180 160" aria-hidden>
        <defs>
          <linearGradient id="gg" x1="0" x2="1" y1="1" y2="0">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset=".55" stopColor="var(--green)" />
            <stop offset="1" stopColor="var(--amber)" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="88" r={R} className="g-track" strokeDasharray={`${len} 999`} transform="rotate(135 90 88)" />
        <circle cx="90" cy="88" r={R} className="g-arc" stroke="url(#gg)" strokeDasharray={`${len} 999`}
          style={{ strokeDashoffset: len * (1 - drawn / 100) }} transform="rotate(135 90 88)" />
      </svg>
      <div className="g-center">
        <span className="g-label">{label}</span>
        <span className="g-num"><Count value={pct} /><small>%</small></span>
        <span className="g-sub">{sub}</span>
      </div>
    </div>
  );
}

/* ---------- схема матрицы ---------- */

type P = [number, number];
const C: P = [150, 150];
const at = (p: P, k: number): P => [C[0] + (p[0] - C[0]) * k, C[1] + (p[1] - C[1]) * k];

const POS: Record<string, P> = {
  A: [28, 150], B: [150, 28], C: [272, 150], D: [150, 272],
  F: [64, 64], G: [236, 64], H: [236, 236], I: [64, 236], E: C,
};
POS.A2 = at(POS.A, 0.42); POS.B2 = at(POS.B, 0.42); POS.C2 = at(POS.C, 0.42); POS.D2 = at(POS.D, 0.42);
POS.balance = [196, 196]; POS.money = [222, 176]; POS.love = [176, 222];

export function MatrixChart({ m, highlight }: { m: Matrix; highlight: Set<string> }) {
  const big = ['E', 'A', 'B', 'C', 'D', 'F', 'G', 'H', 'I'];
  const small = ['A2', 'B2', 'C2', 'D2', 'balance', 'money', 'love'];
  let n = 0;
  const node = (k: string, r: number) => {
    const [x, y] = POS[k];
    const hl = highlight.has(k);
    const i = n++;
    return (
      <g key={k} className="pop" style={{ '--i': i, transformOrigin: `${x}px ${y}px` } as CSSProperties}>
        {hl && <circle cx={x} cy={y} r={r + 7} className="glow" />}
        <circle cx={x} cy={y} r={r} className={hl ? 'node hl' : k === 'E' ? 'node center' : 'node'} />
        <text x={x} y={y + (r > 14 ? 5 : 4)} textAnchor="middle" className={r > 14 ? 'num' : 'num small'}>
          <Count value={m[k as keyof Matrix]} delay={300 + i * 40} duration={700} />
        </text>
      </g>
    );
  };
  const line = (a: string, b: string) => (
    <line key={a + b} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} pathLength={1} />
  );
  return (
    <svg viewBox="0 0 300 300" className="chart" role="img" aria-label="matrix">
      <g className="lines">
        {line('A', 'B')}{line('B', 'C')}{line('C', 'D')}{line('D', 'A')}
        {line('F', 'G')}{line('G', 'H')}{line('H', 'I')}{line('I', 'F')}
        {line('A', 'C')}{line('B', 'D')}{line('C2', 'D2')}
      </g>
      {big.map((k) => node(k, k === 'E' ? 20 : 17))}
      {small.map((k) => node(k, 11))}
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

/* ---------- текст разбора ---------- */

function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

export function Reading({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`} className="rise" style={st(out.length)}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  text.split('\n').forEach((raw) => {
    const l = raw.trim();
    if (!l) return flush();
    const h = l.match(/^#{1,3}\s+(.*)/);
    const li = l.match(/^(?:[-•●📍*]|\d+\.)\s+(.*)/);
    if (h) { flush(); out.push(<h3 key={`h${out.length}`} className="rise" style={st(out.length)}>{inline(h[1])}</h3>); }
    else if (li) list.push(li[1]);
    else { flush(); out.push(<p key={`p${out.length}`} className="rise" style={st(out.length)}>{inline(l)}</p>); }
  });
  flush();
  return <div className="reading">{out}</div>;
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
      {!tg && <button className="pill back" onClick={onClose}>← {t.matrix.back}</button>}
      {title && <h2 className="rise">{title}</h2>}
      {children}
    </div>
  );
}

/** Ожидание — переливающийся шар, как у поиска в V25. */
export function Spinner({ label }: { label: string }) {
  return (
    <div className="spinner">
      <span className="spin-wrap"><RuneRing size={96} /><span className="orb big" /></span>
      {label && <span>{label}</span>}
    </div>
  );
}

export function ErrorBox({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return (
    <div className="tile error">
      <p>{t.error}</p>
      <button className="btn ghost" onClick={onRetry}>{t.retry}</button>
    </div>
  );
}

/* ---------- оплата: белый «чек» среди тёмного стекла ---------- */

export function Paywall({ product, i = 0, onPaid }: { product: 'ikigai' | 'map'; i?: number; onPaid?: () => void }) {
  const { t, state, buy } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { void api.event('paywall_view', { product }); }, [product]);
  const p = t.paywall;
  const isMap = product === 'map';
  const price = isMap ? state.prices.mapMonth : state.prices.ikigai;
  const onBuy = async () => {
    if (!tg && !DEMO) return setMsg(p.disabled);
    setBusy(true);
    haptic();
    const ok = await buy(product);
    setBusy(false);
    setMsg(ok ? p.paid : p.failed);
    if (ok) onPaid?.();
  };
  return (
    <div className="receipt tile-in" style={st(i)}>
      <div className="r-head">
        <span className="orb" />
        <span className="r-kicker">{isMap ? p.mapTitle : t.tabs.ikigai}</span>
      </div>
      <h2>{isMap ? p.mapLead.split('.')[0] : p.ikigaiTitle}</h2>
      <p className="r-lead">{isMap ? p.mapLead.split('.').slice(1).join('.').trim() : p.ikigaiLead}</p>
      <ul className="r-items">
        {(isMap ? p.mapItems : p.ikigaiItems).map((x, n) => (
          <li key={x} className="rise" style={st(n + 2)}>{x}</li>
        ))}
      </ul>
      <div className="r-total">
        <span>{isMap ? p.month : p.once}</span>
        <strong><Count value={price} /> ⭐</strong>
      </div>
      <button className="btn primary wide" disabled={busy} onClick={onBuy}>{p.buy}</button>
      {DEMO && !msg && <p className="r-note">{state.user.lang === 'ru' ? 'Демо: оплата проходит сразу, звёзды не списываются' : 'Demo: payment goes through instantly, no Stars are charged'}</p>}
      {msg && <p className="r-note">{msg}</p>}
    </div>
  );
}

/* ---------- руны: штрихи старшего футарка, рисуем путями (не шрифтом — на Android его может не быть) ---------- */

const RUNES: Record<string, string> = {
  fehu: 'M3 0V16M3 3L9 0M3 8L9 5',
  uruz: 'M2 16V0L9 5V16',
  thurisaz: 'M3 0V16M3 4L8 8L3 12',
  ansuz: 'M3 0V16M3 0L9 4M3 5L9 9',
  raidho: 'M3 16V0L9 4L3 8L9 16',
  kenaz: 'M8 1L2 8L8 15',
  gebo: 'M1 1L9 15M9 1L1 15',
  wunjo: 'M3 16V0L9 4L3 8',
  hagalaz: 'M2 0V16M8 0V16M2 5L8 10',
  naudiz: 'M5 0V16M2 5L8 10',
  isa: 'M5 0V16',
  jera: 'M5 1L1 5L5 9M5 7L9 11L5 15',
  eihwaz: 'M5 0V16M5 0L8 3M5 16L2 13',
  perthro: 'M2 0V16M2 0L7 3V5M2 16L7 13V11',
  algiz: 'M5 0V16M5 6L1 1M5 6L9 1',
  sowilo: 'M7 0L2 6L8 10L3 16',
  tiwaz: 'M5 0V16M1 4L5 0L9 4',
  berkanan: 'M3 0V16L9 12L3 8L9 4L3 0',
  ehwaz: 'M1 16V0L5 5L9 0V16',
  mannaz: 'M1 16V0M9 16V0M1 0L9 8M9 0L1 8',
  laguz: 'M3 16V0L9 5',
  ingwaz: 'M5 0L9 8L5 16L1 8Z',
  dagaz: 'M1 0V16L9 0V16L1 0',
  othala: 'M5 0L9 5L5 10L1 5ZM2 8L0 16M8 8L10 16',
};
const RUNE_ORDER = Object.keys(RUNES);

/** Руна блока: смысл знака подобран под блок (богатство — денежный канал, факел-ремесло — таланты и т.д.). */
export const BLOCK_RUNE: Record<string, string> = {
  card: 'ansuz', money: 'fehu', talents: 'kenaz', comfort: 'wunjo',
  lesson: 'eihwaz', interplay: 'gebo', forecast: 'jera', purpose: 'tiwaz',
};

export function Rune({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg className="rune" viewBox="-1 -1 12 18" width={size * 0.66} height={size} aria-hidden>
      <path d={RUNES[name] ?? RUNES.isa} />
    </svg>
  );
}

/** Кольцо из 24 рун вокруг схемы: отдельный слой, вращается только transform — без перерисовки. */
export function RuneRing({ size = 336 }: { size?: number }) {
  const R = 47;
  return (
    <div className="rune-ring" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="43.5" className="ring-line" />
        <circle cx="50" cy="50" r="50.5" className="ring-line faint" />
        {RUNE_ORDER.map((n, i) => (
          <g key={n} transform={`rotate(${i * 15} 50 50) translate(${50 - 1.8} ${50 - R - 1.4})`}>
            <path d={RUNES[n]} transform="scale(.36)" className="ring-rune" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Искры вокруг схемы: двигаются только transform/opacity. */
export function Motes({ n = 9 }: { n?: number }) {
  return (
    <div className="motes" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} style={{ '--i': i, left: `${(i * 37) % 100}%`, top: `${20 + ((i * 53) % 70)}%` } as CSSProperties} />
      ))}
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
  return (ttsPromise ??= c.use('tts').then((t) => (t as Tts) ?? null, () => null));
}

/** Текст разбора без разметки, по абзацу на строку — так голос читает ровно. */
function speechLines(text: string): string[] {
  return text.split('\n').map((l) => l.replace(/^#{1,3}\s+|^(?:[-•●📍*]|\d+\.)\s+/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean).map((l) => l.slice(0, 1900));
}

export function ListenButton({ text, ready = true }: { text: string; ready?: boolean }) {
  const { t, state } = useApp();
  const [tts, setTts] = useState<Tts | null>(null);
  const [st, setSt] = useState<TtsState>('idle');
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    getTts().then((x) => {
      if (!alive || !x) return;
      setTts(x);
      off = x.onState(({ state: s, reason }) => { setSt(s); if (reason === 'not_granted') setGone(true); });
    });
    return () => { alive = false; off?.(); };
  }, []);
  useEffect(() => () => { tts?.stop().catch(() => undefined); }, [tts]);
  if (!tts || gone) return null;
  const lang = state.user.lang;
  const play = () => {
    haptic();
    if (st === 'speaking' || st === 'starting') { tts.pause().catch(() => undefined); return; }
    if (st === 'paused') { tts.resume().catch(() => undefined); return; }
    tts.speak(speechLines(text).map((l) => ({ text: l })), { language: lang }).catch((e: { code?: string }) => {
      if (e?.code === 'not_granted') setGone(true);
    });
  };
  const on = st !== 'idle';
  return (
    <div className="listen rise" style={st_(1)}>
      <button className={on ? 'listen-btn on' : 'listen-btn'} disabled={!ready} onClick={play}>
        <span className="eq" aria-hidden><i /><i /><i /></span>
        {st === 'speaking' || st === 'starting' ? t.listen.pause : st === 'paused' ? t.listen.resume : t.listen.play}
      </button>
      {on && <button className="pill" onClick={() => { haptic(); tts.stop().catch(() => undefined); }}>{t.listen.stop}</button>}
    </div>
  );
}
const st_ = st;

/* ---------- один следующий шаг в конце каждого экрана ---------- */

export function NextCard({ step, onGo, i = 0 }: { step: import('./journey').Step; onGo: () => void; i?: number }) {
  const { t } = useApp();
  const n = t.next;
  let title = '', text = '', cta = '', rune = 'raidho';
  switch (step.kind) {
    case 'block':
      title = step.first ? n.start : step.block.title;
      text = step.block.teaser;
      cta = n.read;
      rune = BLOCK_RUNE[step.block.id] ?? rune;
      break;
    case 'form': title = n.formTitle; text = n.formText; cta = n.formCta; rune = 'kenaz'; break;
    case 'buy':
      title = step.product === 'ikigai' ? n.ikigaiTitle : n.mapTitle;
      text = step.product === 'ikigai' ? n.ikigaiText : n.mapText;
      cta = step.product === 'ikigai' ? n.ikigaiCta : n.mapCta;
      rune = step.product === 'ikigai' ? 'tiwaz' : 'jera';
      break;
    case 'quiz': title = n.quizTitle; text = n.quizText; cta = n.quizCta; rune = 'ansuz'; break;
    case 'today': title = n.todayTitle; text = n.todayText; cta = n.todayCta; rune = 'sowilo'; break;
  }
  return (
    <button className="next-card tile-in" style={st(i)} onClick={() => { haptic(); onGo(); }}>
      <span className="next-glow" aria-hidden />
      <span className="kicker"><span className="dot green" />{n.kicker}</span>
      <span className="next-row">
        <span className="rune-badge big"><Rune name={rune} size={20} /></span>
        <span className="next-body">
          <span className="next-title">{title}</span>
          <span className="next-text">{text}</span>
        </span>
      </span>
      <span className="next-cta">{cta} <span aria-hidden>→</span></span>
    </button>
  );
}
