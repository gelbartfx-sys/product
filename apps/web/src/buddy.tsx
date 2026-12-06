import { useEffect, useId, useRef, useState } from 'react';
import { haptic } from './tg';

/*
 * Помощник — силуэт персонажа «Проводника»: худи с капюшоном, тёмная овальная голова
 * в живом салатовом пламени, на голове — светящиеся глаза. Эмоции — глазами и пламенем:
 * моргает, оглядывается, смотрит туда, куда касаются, щурится и разгорается, когда думает,
 * улыбается глазами-дугами, когда радуется. Движение — только transform и opacity.
 */

export type Mood = 'idle' | 'think' | 'happy';

export function Buddy({ size = 96, mood = 'idle', track = false, tappable = false, head = false }: {
  size?: number; mood?: Mood; track?: boolean; tappable?: boolean; head?: boolean;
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
        const dy = e.clientY - (r.top + r.height * 0.4);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 140) * 3;
        el.style.setProperty('--lx', `${(dx / d) * k}px`);
        el.style.setProperty('--ly', `${(dy / d) * k * 0.8}px`);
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
  const g = (n: string) => `url(#${n}${id})`;
  const eye = (x: number) => (
    <g className="b-eye">
      <ellipse cx={x} cy="50" rx="6" ry="8" fill={g('eg')} />
      <rect x={x - 2.6} y="45.5" width="5.2" height="9" rx="2.6" fill="#e6ffb0" />
    </g>
  );
  return (
    <span
      ref={ref}
      className={`buddy ${m}${tappable ? ' tap' : ''}`}
      style={{ width: size, height: size }}
      onClick={tappable ? () => { haptic('success'); setJoy(true); } : undefined}
      role="img"
      aria-label="проводник"
    >
      <svg viewBox={head ? '26 2 68 68' : '0 0 120 120'} aria-hidden>
        <defs>
          <linearGradient id={`fl${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f4ffc8" />
            <stop offset=".45" stopColor="#c4f27a" />
            <stop offset="1" stopColor="#5fc248" stopOpacity=".55" />
          </linearGradient>
          <radialGradient id={`gl${id}`}>
            <stop offset="0" stopColor="#b6f06a" stopOpacity=".5" />
            <stop offset="1" stopColor="#b6f06a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`hd${id}`} cx=".42" cy=".35" r=".75">
            <stop offset="0" stopColor="#26302a" />
            <stop offset="1" stopColor="#060807" />
          </radialGradient>
          <radialGradient id={`eg${id}`}>
            <stop offset="0" stopColor="#d4ff7a" stopOpacity=".55" />
            <stop offset="1" stopColor="#d4ff7a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`hz${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a3a31" />
            <stop offset=".72" stopColor="#151e19" />
            <stop offset="1" stopColor="#111814" stopOpacity="0" />
          </linearGradient>
        </defs>

        <ellipse className="g-glow" cx="60" cy="44" rx="40" ry="38" fill={g('gl')} />

        {!head && (
          <g className="g-body">
            <path d="M2 120 C4 100 15 89 32 84 C40 81 44 77 46 72 L74 72 C76 77 80 81 88 84 C105 89 116 100 118 120 Z" fill={g('hz')} />
            <path d="M33 85 C40 90 46 104 47 120 M87 85 C80 90 74 104 73 120" fill="none" stroke="#0b100d" strokeWidth="1.2" opacity=".6" />
          </g>
        )}

        <g className="g-head">
          <g className="g-fire">
            <path className="g-flame f2" d="M40 60 C30 60 22 54 20 45 C19 39 22 34 26 31 C25 38 28 44 34 46 C37 47 39 50 40 52 Z" fill={g('fl')} />
            <path className="g-flame f3" d="M80 58 C90 57 97 50 98 41 C99 35 96 30 92 28 C93 35 90 41 85 43 C82 44 80 47 79 50 Z" fill={g('fl')} />
            <path className="g-flame f4" d="M66 17 C70 9 78 6 86 9 C82 10 77 13 74 18 C72 21 70 23 68 24 Z" fill={g('fl')} />
            <path className="g-flame f5" d="M46 24 C42 18 42 12 45 7 C46 13 49 17 52 20 Z" fill={g('fl')} />
            <path className="g-flame f1" d="M44 70 C36 64 32 54 35 44 C37 36 43 30 47 24 C51 17 53 10 57 3 C58 11 62 13 66 18 C73 26 82 32 83 45 C84 56 80 65 74 71 C66 76 52 76 44 70 Z" fill={g('fl')} />
            <path className="g-flame f6" d="M47 66 C41 60 39 52 41 45 C43 38 48 33 51 27 C54 21 56 16 58 11 C60 18 64 21 67 25 C73 32 78 38 78 47 C78 56 75 63 70 67 C63 71 53 71 47 66 Z" fill="#f6ffd8" opacity=".55" />
          </g>
          <ellipse cx="60" cy="50" rx="16.5" ry="21" fill={g('hd')} />
          <ellipse cx="60" cy="50" rx="16.5" ry="21" fill="none" stroke="#d8ff9a" strokeWidth="1" opacity=".35" />
          <g className="b-follow"><g className="b-look">
            <g className="b-open">{eye(53.5)}{eye(66.5)}</g>
            <g className="b-joy" fill="none" stroke="#e6ffb0" strokeWidth="2.6" strokeLinecap="round">
              <path d="M49.5 52 Q53.5 46 57.5 52" />
              <path d="M62.5 52 Q66.5 46 70.5 52" />
            </g>
          </g></g>
        </g>

        {!head && (
          <path className="g-hood" d="M33 88 C32 75 39 66 48 67 C53 72 67 72 72 67 C81 66 88 75 87 88 C76 93 44 93 33 88 Z" fill="#1d2a23" stroke="#4a6655" strokeWidth=".9" />
        )}
        {!head && (
          <path d="M53 87 L51 101 M67 87 L69 101" stroke="#3a5244" strokeWidth="1.3" strokeLinecap="round" />
        )}
      </svg>
    </span>
  );
}
