import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from './tg';

/*
 * Помощник — это только глаза на тёмном стеклянном экране с радужной каймой.
 * Все эмоции и действия — формой и движением глаз: моргает, оглядывается,
 * смотрит туда, куда касаются, щурится и смотрит вверх, когда думает,
 * улыбается глазами-дугами, когда радуется. Движение — только transform и opacity.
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
        const k = Math.min(1, d / 140) * 6;
        el.style.setProperty('--lx', `${(dx / d) * k}px`);
        el.style.setProperty('--ly', `${(dy / d) * k * 0.7}px`);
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
  const eye = (x: number) => (
    <g className="b-eye">
      <ellipse cx={x + 8} cy="50" rx="17" ry="20" fill={`url(#glow${id})`} />
      <rect x={x} y="37" width="16" height="26" rx="8" fill="#3ef0a0" />
      <rect x={x + 3.5} y="40.5" width="4" height="7" rx="2" fill="#d9fff0" opacity=".85" />
    </g>
  );
  return (
    <span
      ref={ref}
      className={`buddy ${m}${tappable ? ' tap' : ''}`}
      style={{ width: size, height: size * 0.84 }}
      onClick={tappable ? () => { haptic('success'); setJoy(true); } : undefined}
      role="img"
      aria-label="помощник"
    >
      <svg viewBox="0 8 100 84" aria-hidden>
        <defs>
          <linearGradient id={`rim${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff5fa2" />
            <stop offset=".28" stopColor="#ffb340" />
            <stop offset=".5" stopColor="#30d158" />
            <stop offset=".74" stopColor="#3b9cff" />
            <stop offset="1" stopColor="#8f5bff" />
          </linearGradient>
          <radialGradient id={`glow${id}`}>
            <stop offset="0" stopColor="#3ef0a0" stopOpacity=".45" />
            <stop offset="1" stopColor="#3ef0a0" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="b-body">
          <rect className="b-rim" x="4" y="14" width="92" height="72" rx="34" fill={`url(#rim${id})`} />
          <rect x="8" y="18" width="84" height="64" rx="30" fill="#0f0e13" />
          <ellipse cx="50" cy="26" rx="28" ry="4.5" fill="#fff" opacity=".07" />
          <g className="b-follow"><g className="b-look">
            <g className="b-open">{eye(26)}{eye(58)}</g>
            <g className="b-joy" fill="none" stroke="#3ef0a0" strokeWidth="6" strokeLinecap="round">
              <path d="M24 55 Q34 39 44 55" />
              <path d="M56 55 Q66 39 76 55" />
            </g>
          </g></g>
        </g>
      </svg>
    </span>
  );
}
