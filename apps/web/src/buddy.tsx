import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from './tg';

/*
 * Знак-помощник — сияющий ромбик. Плоский, без граней: мятный градиент, мягкое свечение,
 * по нему пробегает блик, рядом мерцают искры. Наклоняется к касанию, «думает» — пульсирует
 * чаще, радуется — подпрыгивает и вспыхивает. Движение — только transform и opacity.
 */

export type Mood = 'idle' | 'think' | 'happy';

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
  const spark = (x: number, y: number, s: number, cls: string) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path className={`r-spark ${cls}`} fill="#e8fff4"
        d="M0 -6 C0.8 -1.6 1.6 -0.8 6 0 C1.6 0.8 0.8 1.6 0 6 C-0.8 1.6 -1.6 0.8 -6 0 C-1.6 -0.8 -0.8 -1.6 0 -6 Z" />
    </g>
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
      <svg viewBox="0 0 100 100" aria-hidden>
        <defs>
          <linearGradient id={`rf${id}`} x1=".3" y1="0" x2=".7" y2="1">
            <stop offset="0" stopColor="#dcffee" />
            <stop offset=".45" stopColor="#3ef0a0" />
            <stop offset="1" stopColor="#10a978" />
          </linearGradient>
          <radialGradient id={`rg${id}`}>
            <stop offset="0" stopColor="#3ef0a0" stopOpacity=".55" />
            <stop offset=".55" stopColor="#3ef0a0" stopOpacity=".16" />
            <stop offset="1" stopColor="#3ef0a0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`rb${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`rc${id}`}><path d={rhomb} /></clipPath>
        </defs>
        <circle className="r-glow" cx="50" cy="50" r="46" fill={g('rg')} />
        <g className="r-lean"><g className="r-float"><g className="r-gem">
          <path d={rhomb} fill={g('rf')} stroke={g('rf')} strokeWidth="5" strokeLinejoin="round" />
          <g clipPath={g('rc')}>
            <g transform="skewX(-20)"><rect className="r-shine" x="-10" y="0" width="16" height="100" fill={g('rb')} /></g>
          </g>
        </g></g></g>
        {spark(80, 24, 0.9, 's1')}
        {spark(19, 72, 0.65, 's2')}
        {spark(84, 70, 0.5, 's3')}
      </svg>
    </span>
  );
}
