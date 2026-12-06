import { useEffect, useState } from 'react';
import type { ActionMap, Action } from '@karta/core';
import { api } from '../api';
import { useApp } from '../ctx';
import { ErrorBox, Paywall, Spinner } from '../components';
import { haptic } from '../tg';

export function MapScreen() {
  const { state, t } = useApp();
  const [map, setMap] = useState<ActionMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [openDir, setOpenDir] = useState<number | null>(null);
  const [saved, setSaved] = useState(true);
  const k = t.map;

  useEffect(() => {
    if (state.user.mapActive) api.actionMap().then(setMap).catch(() => setFailed(true));
  }, [state.user.mapActive]);

  if (!state.user.mapActive) return <div className="screen"><Paywall product="map" /></div>;
  if (failed) return <div className="screen"><ErrorBox onRetry={() => location.reload()} /></div>;
  if (!map) return <div className="screen"><Spinner label={k.building} /></div>;

  const update = (m: ActionMap) => { setMap(m); setSaved(false); };
  const updateAction = (d: number, i: number, patch: Partial<Action>) => {
    const dirs = map.directions.map((dir, di) => di !== d ? dir : { ...dir, actions: dir.actions.map((a, ai) => ai === i ? { ...a, ...patch } : a) });
    update({ ...map, directions: dirs });
  };
  const addAction = (d: number) => {
    const dir = map.directions[d];
    if (dir.actions.length >= 8) return;
    const id = `${dir.id}a${Date.now().toString(36).slice(-5)}`;
    const dirs = map.directions.map((x, di) => di !== d ? x : { ...x, actions: [...x.actions, { id, text: k.newAction, kind: 'habit' as const, perWeek: 7 }] });
    update({ ...map, directions: dirs });
  };
  const removeAction = (d: number, i: number) => {
    const dirs = map.directions.map((x, di) => di !== d ? x : { ...x, actions: x.actions.filter((_, ai) => ai !== i) });
    update({ ...map, directions: dirs });
  };
  const save = async () => {
    await api.saveActionMap(map);
    setSaved(true);
    haptic('success');
  };

  // 3×3: центр — цель, вокруг 8 направлений
  const order = [0, 1, 2, 7, -1, 3, 6, 5, 4];

  return (
    <div className="screen">
      <label className="field">
        <span>{k.goal}</span>
        <input value={map.goal} maxLength={300} onChange={(e) => update({ ...map, goal: e.target.value })} />
      </label>
      <div className="grid9">
        {order.map((d, i) => d === -1
          ? <div key={i} className="cell goal">{map.goal}</div>
          : (
            <button key={i} className={openDir === d ? 'cell on' : 'cell'} onClick={() => setOpenDir(openDir === d ? null : d)}>
              <span>{map.directions[d].title}</span>
              <small>{map.directions[d].actions.length}/8</small>
            </button>
          ))}
      </div>

      {openDir !== null && (
        <div className="card">
          <input className="dir-title" value={map.directions[openDir].title} maxLength={120}
            onChange={(e) => update({ ...map, directions: map.directions.map((x, di) => di === openDir ? { ...x, title: e.target.value } : x) })} />
          {map.directions[openDir].actions.length === 0 && <p className="note">{k.empty}</p>}
          {map.directions[openDir].actions.map((a, i) => (
            <div key={a.id} className="action-edit">
              <input value={a.text} maxLength={200} onChange={(e) => updateAction(openDir, i, { text: e.target.value })} />
              <div className="row gap">
                <select value={a.kind === 'task' ? 'task' : String(a.perWeek ?? 7)}
                  onChange={(e) => e.target.value === 'task'
                    ? updateAction(openDir, i, { kind: 'task', perWeek: undefined })
                    : updateAction(openDir, i, { kind: 'habit', perWeek: Number(e.target.value) })}>
                  {[7, 5, 3, 2, 1].map((n) => <option key={n} value={n}>{k.habit}: {k.perWeek(n)}</option>)}
                  <option value="task">{k.task}</option>
                </select>
                <button className="link" onClick={() => removeAction(openDir, i)} aria-label="delete">✕</button>
              </div>
            </div>
          ))}
          {map.directions[openDir].actions.length < 8 && <button className="btn ghost wide" onClick={() => addAction(openDir)}>+ {k.add}</button>}
        </div>
      )}

      <button className="btn primary wide" disabled={saved} onClick={save}>{saved ? k.saved : k.save}</button>
    </div>
  );
}
