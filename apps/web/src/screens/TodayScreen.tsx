import { useEffect, useState } from 'react';
import { api, type TodayDto } from '../api';
import { useApp } from '../ctx';
import { ErrorBox, Paywall, Spinner } from '../components';
import { haptic } from '../tg';

export function TodayScreen() {
  const { state, t } = useApp();
  const [data, setData] = useState<TodayDto | null>(null);
  const [failed, setFailed] = useState(false);
  const k = t.today;

  const load = () => {
    setFailed(false);
    // карта создаётся при первом открытии вкладки «Карта», поэтому сначала убеждаемся, что она есть
    api.actionMap().then(() => api.today()).then(setData).catch(() => setFailed(true));
  };
  useEffect(() => { if (state.user.mapActive) load(); }, [state.user.mapActive]);

  if (!state.user.mapActive) return <div className="screen"><Paywall product="map" /></div>;
  if (failed) return <div className="screen"><ErrorBox onRetry={load} /></div>;
  if (!data) return <div className="screen"><Spinner label="…" /></div>;

  const toggle = async (id: string) => {
    const done = !data.done.includes(id);
    haptic(done ? 'success' : 'light');
    setData({ ...data, done: done ? [...data.done, id] : data.done.filter((x) => x !== id) });
    await api.checkin(id, done);
    // серию и неделю считает сервер — перечитываем
    api.today().then(setData).catch(() => undefined);
  };
  const allDone = data.actions.length > 0 && data.actions.every((a) => data.done.includes(a.id));
  const max = Math.max(1, ...data.week.map((w) => w.count));

  return (
    <div className="screen">
      <div className="today-head">
        <span className="muted">{k.day(data.cycleDay)}</span>
        <span className="streak">🔥 {k.streak(data.streak)}</span>
      </div>
      <h2>{data.goal}</h2>
      {data.actions.length === 0 && <p className="note">{k.empty}</p>}
      <ul className="todo">
        {data.actions.map((a) => (
          <li key={a.id}>
            <label className={data.done.includes(a.id) ? 'done' : ''}>
              <input type="checkbox" checked={data.done.includes(a.id)} onChange={() => toggle(a.id)} />
              <span>{a.text}</span>
            </label>
          </li>
        ))}
      </ul>
      {allDone && <p className="note center">{k.done}</p>}
      <div className="card">
        <span className="muted">{k.week}</span>
        <div className="week">
          {data.week.map((w) => (
            <div key={w.date} className="wcol">
              <div className="wbar" style={{ height: `${(w.count / max) * 48 + 4}px` }} />
              <small>{new Date(w.date + 'T00:00:00').toLocaleDateString(state.user.lang, { weekday: 'narrow' })}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
