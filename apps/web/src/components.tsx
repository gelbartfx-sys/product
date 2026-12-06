import { useEffect, useState, type ReactNode } from 'react';
import type { Matrix } from '@karta/core';
import { api } from './api';
import { useApp } from './ctx';
import { haptic, tg } from './tg';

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
  const big = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
  const small = ['A2', 'B2', 'C2', 'D2', 'balance', 'money', 'love'];
  const node = (k: string, r: number) => {
    const [x, y] = POS[k];
    const hl = highlight.has(k);
    return (
      <g key={k}>
        <circle cx={x} cy={y} r={r} className={hl ? 'node hl' : k === 'E' ? 'node center' : 'node'} />
        <text x={x} y={y + (r > 14 ? 5 : 4)} textAnchor="middle" className={r > 14 ? 'num' : 'num small'}>
          {m[k as keyof Matrix]}
        </text>
      </g>
    );
  };
  const line = (a: string, b: string) => <line key={a + b} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} />;
  return (
    <svg viewBox="0 0 300 300" className="chart" role="img" aria-label="matrix">
      <g className="lines">
        {line('A', 'B')}{line('B', 'C')}{line('C', 'D')}{line('D', 'A')}
        {line('F', 'G')}{line('G', 'H')}{line('H', 'I')}{line('I', 'F')}
        {line('A', 'C')}{line('B', 'D')}
        {line('C2', 'D2')}
      </g>
      {small.map((k) => node(k, 11))}
      {big.map((k) => node(k, k === 'E' ? 20 : 17))}
    </svg>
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
    if (list.length) out.push(<ul key={`u${out.length}`}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  text.split('\n').forEach((raw) => {
    const l = raw.trim();
    if (!l) return flush();
    const h = l.match(/^#{1,3}\s+(.*)/);
    const li = l.match(/^(?:[-•●📍*]|\d+\.)\s+(.*)/);
    if (h) { flush(); out.push(<h3 key={`h${out.length}`}>{inline(h[1])}</h3>); }
    else if (li) list.push(li[1]);
    else { flush(); out.push(<p key={`p${out.length}`}>{inline(l)}</p>); }
  });
  flush();
  return <div className="reading">{out}</div>;
}

/* ---------- экран поверх: кнопка «назад» телеграма ---------- */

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
      {!tg && <button className="link back" onClick={onClose}>← {t.matrix.back}</button>}
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return <div className="spinner"><span className="dot" />{label}</div>;
}

export function ErrorBox({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return (
    <div className="card error">
      <p>{t.error}</p>
      <button className="btn ghost" onClick={onRetry}>{t.retry}</button>
    </div>
  );
}

/* ---------- экран оплаты ---------- */

export function Paywall({ product }: { product: 'ikigai' | 'map' }) {
  const { t, state, buy } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { void api.event('paywall_view', { product }); }, [product]);
  const p = t.paywall;
  const isMap = product === 'map';
  const price = isMap ? state.prices.mapMonth : state.prices.ikigai;
  const onBuy = async () => {
    if (!tg) return setMsg(p.disabled);
    setBusy(true);
    haptic();
    const ok = await buy(product);
    setBusy(false);
    setMsg(ok ? p.paid : p.failed);
  };
  return (
    <div className="card paywall">
      <h2>{isMap ? p.mapTitle : p.ikigaiTitle}</h2>
      <p className="lead">{isMap ? p.mapLead : p.ikigaiLead}</p>
      <ul className="checks">{(isMap ? p.mapItems : p.ikigaiItems).map((x) => <li key={x}>{x}</li>)}</ul>
      <button className="btn primary wide" disabled={busy} onClick={onBuy}>
        {p.buy} · {price} {p.stars} <span className="muted">{isMap ? p.month : p.once}</span>
      </button>
      {msg && <p className="note">{msg}</p>}
    </div>
  );
}
