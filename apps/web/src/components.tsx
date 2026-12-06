import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SPHERES, type SphereId } from '@karta/core';
import { api } from './api';
import { useApp } from './ctx';
import type { Step } from './journey';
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
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d={ICONS[name] ?? ICONS.spark} />
    </svg>
  );
}

/** Иконка раздела разбора — по смыслу раздела. */
export const BLOCK_ICON: Record<string, string> = {
  card: 'eye', money: 'coins', talents: 'spark', comfort: 'battery',
  lesson: 'anchor', interplay: 'link', forecast: 'calendar', purpose: 'compass',
};

/** Иконка сферы прокачки. */
export const SPHERE_ICON: Record<SphereId, string> = {
  work: 'briefcase', money: 'coins', skills: 'spark', body: 'bolt',
  people: 'users', visibility: 'megaphone', order: 'grid', joy: 'sun',
};

/* ---------- дуга и кольцо прогресса ---------- */

export function Gauge({ part, total, label, sub }: { part: number; total: number; label: string; sub: string }) {
  const pct = total ? Math.round((part / total) * 100) : 0;
  const drawn = useDrawn(pct);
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

/* ---------- профиль прокачки: паутинка по 8 сферам, как карточка игрока ---------- */

export function Radar({ potential, realized, short }: {
  potential: Record<SphereId, number>;
  realized?: Partial<Record<SphereId, number>>;
  short: Record<SphereId, string>;
}) {
  const C = [160, 132];
  const R = 92;
  const n = SPHERES.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [C[0] + Math.cos(a) * R * (v / 100), C[1] + Math.sin(a) * R * (v / 100)];
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).map((x) => x.toFixed(1)).join(',')).join(' ');
  const pot = SPHERES.map((s) => potential[s.id] ?? 0);
  const real = realized ? SPHERES.map((s) => Math.max(4, realized[s.id] ?? 0)) : null;
  const top = new Set([...SPHERES].sort((a, b) => (potential[b.id] ?? 0) - (potential[a.id] ?? 0)).slice(0, 3).map((s) => s.id));
  return (
    <svg className="radar" viewBox="0 0 320 264" role="img" aria-label="profile">
      {[25, 50, 75, 100].map((v) => <polygon key={v} points={poly(SPHERES.map(() => v))} className="r-grid" />)}
      {SPHERES.map((s, i) => {
        const [x, y] = pt(i, 100);
        return <line key={s.id} x1={C[0]} y1={C[1]} x2={x} y2={y} className="r-axis" />;
      })}
      <polygon points={poly(pot)} className="r-pot" style={{ transformOrigin: `${C[0]}px ${C[1]}px` }} />
      {real && <polygon points={poly(real)} className="r-real" style={{ transformOrigin: `${C[0]}px ${C[1]}px` }} />}
      {SPHERES.map((s, i) => {
        const [x, y] = pt(i, pot[i]);
        return <circle key={s.id} cx={x} cy={y} r={top.has(s.id) ? 4.5 : 3} className={top.has(s.id) ? 'r-dot top' : 'r-dot'} style={st(i)} />;
      })}
      {SPHERES.map((s, i) => {
        const [x, y] = pt(i, 122);
        const anchor = Math.abs(x - C[0]) < 8 ? 'middle' : x > C[0] ? 'start' : 'end';
        return (
          <text key={s.id} x={x} y={y + 4} textAnchor={anchor} className={top.has(s.id) ? 'r-label top' : 'r-label'}>{short[s.id]}</text>
        );
      })}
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

/** Ожидание — переливающийся шар. */
export function Spinner({ label }: { label: string }) {
  return (
    <div className="spinner">
      <span className="orb big" />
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
        <span className="r-kicker">{isMap ? p.mapKicker : p.ikigaiKicker}</span>
      </div>
      <h2>{isMap ? p.mapTitle : p.ikigaiTitle}</h2>
      <p className="r-lead">{isMap ? p.mapLead : p.ikigaiLead}</p>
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

/* ---------- один следующий шаг в конце каждого экрана ---------- */

export function NextCard({ step, onGo, i = 0 }: { step: Step; onGo: () => void; i?: number }) {
  const { t } = useApp();
  const n = t.next;
  let title = '', text = '', cta = '', icon = 'arrow';
  switch (step.kind) {
    case 'block':
      title = step.first ? n.start : step.block.title;
      text = step.block.teaser;
      cta = n.read;
      icon = BLOCK_ICON[step.block.id] ?? icon;
      break;
    case 'form': title = n.formTitle; text = n.formText; cta = n.formCta; icon = 'spark'; break;
    case 'buy':
      title = step.product === 'ikigai' ? n.ikigaiTitle : n.mapTitle;
      text = step.product === 'ikigai' ? n.ikigaiText : n.mapText;
      cta = step.product === 'ikigai' ? n.ikigaiCta : n.mapCta;
      icon = step.product === 'ikigai' ? 'compass' : 'target';
      break;
    case 'quiz': title = n.quizTitle; text = n.quizText; cta = n.quizCta; icon = 'compass'; break;
    case 'today': title = n.todayTitle; text = n.todayText; cta = n.todayCta; icon = 'flame'; break;
  }
  return (
    <button className="next-card tile-in" style={st(i)} onClick={() => { haptic(); onGo(); }}>
      <span className="next-glow" aria-hidden />
      <span className="kicker"><span className="dot green" />{n.kicker}</span>
      <span className="next-row">
        <span className="ico-badge big"><Icon name={icon} size={20} /></span>
        <span className="next-body">
          <span className="next-title">{title}</span>
          <span className="next-text">{text}</span>
        </span>
      </span>
      <span className="next-cta">{cta} <span aria-hidden>→</span></span>
    </button>
  );
}
