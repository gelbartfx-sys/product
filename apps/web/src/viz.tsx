import type { CSSProperties, ReactNode } from 'react';
import { Icon, st } from './components';
import { haptic } from './tg';

/*
 * Показатели и маленькие графики. Всё движение — transform и opacity:
 * полосы растут через scaleX/scaleY от нуля, клетки и точки входят по очереди.
 * Числа берутся только из реальных данных пути (ответы, ритм, отметки), ничего не выдумываем.
 */

const pv = (p: number) => ({ '--p': Math.max(0, Math.min(1, p)) }) as CSSProperties;

/** Горизонтальная полоса заполнения. */
export function Meter({ value, max, tone = 'mint' }: { value: number; max: number; tone?: 'mint' | 'accent' | 'amber' }) {
  return (
    <span className={`meter ${tone}`} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span style={pv(max ? value / max : 0)} />
    </span>
  );
}

/** Столбики: выполнено поверх запланированного (план — бледная подложка). */
export function Bars({ done, planned, labels, now, tall }: { done: number[]; planned?: number[]; labels: string[]; now?: number; tall?: boolean }) {
  const max = Math.max(1, ...done, ...(planned ?? []));
  return (
    <div className={tall ? 'bars tall' : 'bars'}>
      {done.map((v, i) => (
        <div key={i} className={now === i ? 'bar-col now' : 'bar-col'}>
          <div className="bar-box">
            {planned && <span className="bar-plan" style={{ ...pv(planned[i] / max), ...st(i) }} />}
            <span className="bar-done" style={{ ...pv(v / max), ...st(i) }} />
          </div>
          {tall && <span className="bar-num">{planned ? `${v}/${planned[i]}` : v}</span>}
          <span className="bar-label">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** Календарь цикла: 28 клеток, яркость — число отметок за день. */
export function Heat({ days, total = 28 }: { days: number[]; total?: number }) {
  return (
    <div className="heat">
      {Array.from({ length: total }, (_, i) => {
        const v = days[i];
        const cls = v === undefined ? 'hc future' : `hc l${Math.min(3, v)}${i === days.length - 1 ? ' today' : ''}`;
        return <span key={i} className={cls} style={st(i)} />;
      })}
    </div>
  );
}

/** Последние 7 дней точками — для плитки серии. */
export function Week7({ days }: { days: number[] }) {
  const last = days.slice(-7);
  const cells = [...Array(7 - last.length).fill(null), ...last] as (number | null)[];
  return (
    <span className="week7">
      {cells.map((v, i) => <span key={i} className={v === null ? 'w7 empty' : v > 0 ? 'w7 on' : 'w7'} style={st(i)} />)}
    </span>
  );
}

/** Отрезки недель цикла: заполнение каждой недели и текущая неделя. */
export function WeekStrip({ fills, now, labels, onClick }: { fills: number[]; now: number; labels: string[]; onClick?: () => void }) {
  return (
    <button className="weekstrip" onClick={() => { haptic(); onClick?.(); }}>
      {fills.map((f, i) => (
        <span key={i} className={i + 1 === now ? 'ws now' : i + 1 < now ? 'ws past' : 'ws'}>
          <span className="ws-bar"><span style={{ ...pv(f), ...st(i) }} /></span>
          <span className="ws-label">{labels[i]}</span>
        </span>
      ))}
    </button>
  );
}

/** Плитка показателя: подпись, крупное значение, маленький график; по касанию — подробности. */
export function Metric({ icon, label, value, sub, i, onOpen, children, tone }: {
  icon: string; label: string; value: ReactNode; sub?: ReactNode; i: number; onOpen?: () => void; children?: ReactNode; tone?: string;
}) {
  const body = (
    <>
      <span className="mt-head"><span className={`mt-ico ${tone ?? ''}`}><Icon name={icon} size={15} /></span>{label}{onOpen && <span className="go">›</span>}</span>
      <span className="mt-value">{value}</span>
      {sub && <span className="mt-sub">{sub}</span>}
      {children && <span className="mt-viz">{children}</span>}
    </>
  );
  return onOpen
    ? <button className="metric tile-in" style={st(i)} onClick={() => { haptic(); onOpen(); }}>{body}</button>
    : <div className="metric tile-in" style={st(i)}>{body}</div>;
}

/** Ряд маленьких фактов: число и подпись. */
export function Facts({ items, i0 = 0 }: { items: [ReactNode, string][]; i0?: number }) {
  return (
    <div className="facts">
      {items.map(([v, l], n) => (
        <div key={l} className="fact tile-in" style={st(i0 + n)}>
          <span className="fact-v">{v}</span>
          <span className="fact-l">{l}</span>
        </div>
      ))}
    </div>
  );
}

/** Уровень сложности цели тремя делениями. */
export function Level3({ n }: { n: number }) {
  return <span className="lvl3">{[1, 2, 3].map((k) => <span key={k} className={k <= n ? 'on' : ''} />)}</span>;
}
