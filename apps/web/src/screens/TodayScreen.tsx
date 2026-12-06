import { api, K, type TodayDto } from '../api';
import { warm, useWarm } from '../cache';
import { useApp } from '../ctx';
import { Count, ErrorBox, Paywall, Spinner, Toggle, st } from '../components';
import { haptic } from '../tg';

// карта создаётся при первом открытии, поэтому сначала убеждаемся, что она есть
const loadToday = () => warm(K.actionMap, api.actionMap).then(() => api.today());

export function TodayScreen() {
  const { state, t } = useApp();
  const { data, failed, reload, set } = useWarm<TodayDto>(state.user.mapActive ? K.today() : null, loadToday);
  const k = t.today;

  if (!state.user.mapActive) return <div className="screen"><Paywall product="map" /></div>;
  if (failed) return <div className="screen"><ErrorBox onRetry={reload} /></div>;
  if (!data) return <div className="screen"><Spinner label="" /></div>;

  const toggle = (id: string) => {
    const done = !data.done.includes(id);
    haptic(done ? 'success' : 'light');
    // отклик сразу, сервер — в фоне; серию и неделю пересчитывает сервер
    set({ ...data, done: done ? [...data.done, id] : data.done.filter((x) => x !== id) });
    api.checkin(id, done).then(() => api.today()).then(set).catch(() => undefined);
  };
  const allDone = data.actions.length > 0 && data.actions.every((a) => data.done.includes(a.id));
  const max = Math.max(1, ...data.week.map((w) => w.count));

  return (
    <div className="screen">
      <div className="stats tile-in" style={st(0)}>
        <div className="tile stat">
          <span className="muted">{k.dayLabel}</span>
          <strong><Count value={data.cycleDay} /><small>/90</small></strong>
        </div>
        <div className="tile stat">
          <span className="muted">🔥</span>
          <strong><Count value={data.streak} /></strong>
          <span className="muted">{k.streakLabel}</span>
        </div>
      </div>
      <h2 className="tile-in" style={st(1)}>{data.goal}</h2>
      {data.actions.length === 0 && <p className="note">{k.empty}</p>}
      <ul className="todo">
        {data.actions.map((a, i) => {
          const done = data.done.includes(a.id);
          return (
            <li key={a.id} className={done ? 'tile todo-row done tile-in' : 'tile todo-row tile-in'} style={st(i + 2)} onClick={() => toggle(a.id)}>
              <span className="todo-text">{a.text}</span>
              <Toggle on={done} label={a.text} onChange={() => undefined} />
            </li>
          );
        })}
      </ul>
      {allDone && <p className="note center rise">{k.done}</p>}
      <div className="tile tile-in" style={st(data.actions.length + 2)}>
        <span className="muted">{k.week}</span>
        <div className="week">
          {data.week.map((w, i) => (
            <div key={w.date} className="wcol">
              <div className="wbar bar-in" style={st(i, { height: `${(w.count / max) * 48 + 4}px` })} />
              <small>{new Date(w.date + 'T00:00:00').toLocaleDateString(state.user.lang, { weekday: 'narrow' })}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
