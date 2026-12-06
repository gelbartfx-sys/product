import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from './tg';

/*
 * Знак-помощник — объёмный сияющий ромбик. Четыре грани со своим светом дают объём,
 * вокруг постоянно дышит свечение и расходятся мягкие волны, по граням бежит блик,
 * ромбик парит, покачивается и слегка поворачивается. Наклоняется к касанию,
 * «думает» — всё ускоряется, радуется — подпрыгивает и вспыхивает, говорит — свечение пульсирует в такт.
 * Движение — только transform и opacity.
 */

export type Mood = 'idle' | 'think' | 'happy' | 'talk';

export function Buddy({ size = 96, mood = 'idle', track = false, tappable = false }: {
  size?: number; mood?: Mood; track?: boolean; tappable?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const ref = useRef<HTMLSpanElement>(null);
  const [joy, setJoy] = useState(false);

  // наклоняется к касанию или курсору; через 2,5 с без движения возвращается
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    let raf = 0;
    let idle = 0;
    const lean = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 160);
        el.style.setProperty('--rot', `${(dx / d) * 9 * k}deg`);
        el.style.setProperty('--ly', `${(dy / d) * 3 * k}px`);
        clearTimeout(idle);
        idle = window.setTimeout(() => {
          el.style.setProperty('--rot', '0deg');
          el.style.setProperty('--ly', '0px');
        }, 2500);
      });
    };
    window.addEventListener('pointermove', lean, { passive: true });
    window.addEventListener('pointerdown', lean, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      window.removeEventListener('pointermove', lean);
      window.removeEventListener('pointerdown', lean);
    };
  }, [track]);

  useEffect(() => {
    if (!joy) return;
    const t = setTimeout(() => setJoy(false), 1300);
    return () => clearTimeout(t);
  }, [joy]);

  const m = joy ? 'happy' : mood;
  const g = (n: string) => `url(#${n}${id})`;
  const rhomb = 'M50 10 L77 50 L50 90 L23 50 Z';
  const lin = (name: string, a: string, b: string, x1 = '0', y1 = '0', x2 = '1', y2 = '1') => (
    <linearGradient id={`${name}${id}`} x1={x1} y1={y1} x2={x2} y2={y2}>
      <stop offset="0" stopColor={a} />
      <stop offset="1" stopColor={b} />
    </linearGradient>
  );
  return (
    <span
      ref={ref}
      className={`buddy ${m}${tappable ? ' tap' : ''}`}
      style={{ width: size, height: size }}
      onClick={tappable ? () => { haptic('success'); setJoy(true); } : undefined}
      role="img"
      aria-label="помощник"
    >
      <svg viewBox="-30 -30 160 160" aria-hidden>
        <defs>
          {lin('tl', '#f0fff7', '#74f5c0')}
          {lin('tr', '#9ff8d2', '#27d18c', '1', '0', '0', '1')}
          {lin('bl', '#45eea4', '#12b07e', '0', '0', '1', '1')}
          {lin('br', '#1bbf86', '#07805b', '1', '0', '0', '1')}
          <radialGradient id={`rg${id}`}>
            <stop offset="0" stopColor="#3ef0a0" stopOpacity=".7" />
            <stop offset=".5" stopColor="#3ef0a0" stopOpacity=".22" />
            <stop offset="1" stopColor="#3ef0a0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`rs${id}`}>
            <stop offset="0" stopColor="#3ef0a0" stopOpacity=".45" />
            <stop offset="1" stopColor="#3ef0a0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`rh${id}`}>
            <stop offset="0" stopColor="#fff" stopOpacity=".85" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`rb${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`rc${id}`}><path d={rhomb} /></clipPath>
        </defs>

        <circle className="r-wave w1" cx="50" cy="50" r="30" fill="none" stroke="#3ef0a0" strokeWidth="1.2" />
        <circle className="r-wave w2" cx="50" cy="50" r="30" fill="none" stroke="#3ef0a0" strokeWidth="1.2" />
        <circle className="r-glow" cx="50" cy="50" r="48" fill={g('rg')} />
        <ellipse className="r-floor" cx="50" cy="97" rx="18" ry="3.2" fill={g('rs')} />

        <g className="r-lean"><g className="r-float"><g className="r-sway"><g className="r-gem">
          <path d={rhomb} fill="#2fd892" stroke="#2fd892" strokeWidth="5" strokeLinejoin="round" />
          <path className="f-tl" d="M50 10 L23 50 L50 50 Z" fill={g('tl')} />
          <path className="f-tr" d="M50 10 L77 50 L50 50 Z" fill={g('tr')} />
          <path className="f-bl" d="M23 50 L50 90 L50 50 Z" fill={g('bl')} />
          <path className="f-br" d="M77 50 L50 90 L50 50 Z" fill={g('br')} />
          <path d="M50 12 L50 88 M25 50 L75 50" stroke="#fff" strokeWidth=".7" opacity=".35" />
          <path d={rhomb} fill="none" stroke="#e9fff5" strokeWidth="1.1" strokeLinejoin="round" opacity=".5" />
          <ellipse cx="41" cy="34" rx="6" ry="9" fill={g('rh')} transform="rotate(32 41 34)" opacity=".7" />
          <g clipPath={g('rc')}>
            <g transform="skewX(-20)"><rect className="r-shine" x="-10" y="0" width="14" height="100" fill={g('rb')} /></g>
          </g>
        </g></g></g></g>
      </svg>
    </span>
  );
}
