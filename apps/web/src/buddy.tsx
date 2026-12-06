import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from './tg';

/*
 * Помощник — собственный персонаж приложения: стеклянная мордочка с радужной каймой
 * и живыми глазами. Моргает, смотрит туда, куда касаются, «думает», пока идёт расчёт,
 * радуется по касанию. Всё движение — transform и opacity, без фильтров.
 */

export type Mood = 'idle' | 'think' | 'happy';

export function Buddy({ size = 96, mood = 'idle', track = false, tappable = false }: {
  size?: number; mood?: Mood; track?: boolean; tappable?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const ref = useRef<HTMLSpanElement>(null);
  const [joy, setJoy] = useState(false);

  // взгляд следует за касанием или курсором; через 2,5 с без движения — снова оглядывается сам
  useEffect(() => {
    const el = ref.current;
    if (!el || !track) return;
    let raf = 0;
    let idle = 0;
    const look = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 140) * 3.2;
        el.style.setProperty('--lx', `${(dx / d) * k}px`);
        el.style.setProperty('--ly', `${(dy / d) * k}px`);
        el.classList.add('track');
        clearTimeout(idle);
        idle = window.setTimeout(() => {
          el.classList.remove('track');
          el.style.setProperty('--lx', '0px');
          el.style.setProperty('--ly', '0px');
        }, 2500);
      });
    };
    window.addEventListener('pointermove', look, { passive: true });
    window.addEventListener('pointerdown', look, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      window.removeEventListener('pointermove', look);
      window.removeEventListener('pointerdown', look);
    };
  }, [track]);

  useEffect(() => {
    if (!joy) return;
    const t = setTimeout(() => setJoy(false), 1300);
    return () => clearTimeout(t);
  }, [joy]);

  const m = joy ? 'happy' : mood;
  const eye = (cx: number) => (
    <g className="b-eye">
      <circle cx={cx} cy="47" r="11" fill="#f4fff9" />
      <g className="b-follow"><g className="b-look">
        <circle cx={cx} cy="48" r="6.2" fill="#3ef0a0" />
        <circle cx={cx} cy="48" r="3.1" fill="#0d1512" />
        <circle cx={cx - 2.2} cy="45.6" r="1.7" fill="#fff" />
      </g></g>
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
          <linearGradient id={`rim${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff5fa2" />
            <stop offset=".28" stopColor="#ffb340" />
            <stop offset=".5" stopColor="#30d158" />
            <stop offset=".74" stopColor="#3b9cff" />
            <stop offset="1" stopColor="#8f5bff" />
          </linearGradient>
        </defs>
        <g className="b-body">
          <rect className="b-rim" x="7" y="12" width="86" height="78" rx="33" fill={`url(#rim${id})`} />
          <rect x="11.5" y="16.5" width="77" height="69" rx="29" fill="#16141b" />
          <ellipse cx="50" cy="25" rx="25" ry="5" fill="#fff" opacity=".07" />
          <g className="b-open">{eye(35)}{eye(65)}</g>
          <g className="b-joy" fill="none" stroke="#3ef0a0" strokeWidth="4.2" strokeLinecap="round">
            <path d="M25 50 Q35 39 45 50" />
            <path d="M55 50 Q65 39 75 50" />
          </g>
          <ellipse cx="24" cy="64" rx="5" ry="3" fill="#ff5fa2" opacity=".28" />
          <ellipse cx="76" cy="64" rx="5" ry="3" fill="#ff5fa2" opacity=".28" />
          <path className="b-mouth" d="M43.5 66 Q50 71.5 56.5 66" fill="none" stroke="#f4fff9" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      </svg>
    </span>
  );
}
