import { useState } from 'react';
import { SPHERES, type ActionMap, type Action } from '@karta/core';
import { api, K } from '../api';
import { drop, useWarm } from '../cache';
import { useApp } from '../ctx';
import { ErrorBox, Icon, Paywall, SPHERE_ICON, Spinner, st } from '../components';
import { haptic } from '../tg';

export function MapScreen() {
  const { state, t } = useApp();
  const { data, failed, reload, set } = useWarm<ActionMap>(state.user.mapActive ? K.actionMap : null, api.actionMap);
  const [map, setLocal] = useState<ActionMap | null>(null);
  const [openDir, setOpenDir] = useState<number | null>(null);
  const k = t.map;

  if (!state.user.mapActive) return <div className="screen"><Paywall product="map" /></div>;
  if (failed) return <div className="screen"><ErrorBox onRetry={reload} /></div>;
  const m = map ?? data;
  if (!m) return <div className="screen"><Spinner label={k.building} /></div>;
  const saved = map === null;

  const update = (next: ActionMap) => setLocal(next);
  const updateAction = (d: number, i: number, patch: Partial<Action>) => {
    update({ ...m, directions: m.directions.map((dir, di) => di !== d ? dir : { ...dir, actions: dir.actions.map((a, ai) => ai === i ? { ...a, ...patch } : a) }) });
  };
  const addAction = (d: number) => {
    haptic();
    const dir = m.directions[d];
    if (dir.actions.length >= 8) return;
    const id = `${dir.id}a${Date.now().toString(36).slice(-5)}`;
    update({ ...m, directions: m.directions.map((x, di) => di !== d ? x : { ...x, actions: [...x.actions, { id, text: k.newAction, kind: 'habit' as const, perWeek: 7 }] }) });
  };
  const removeAction = (d: number, i: number) => {
    haptic();
    update({ ...m, directions: m.directions.map((x, di) => di !== d ? x : { ...x, actions: x.actions.filter((_, ai) => ai !== i) }) });
  };
  const save = async () => {
    haptic('success');
    set(m);
    setLocal(null);
    drop('today:'); // шаги и прокачка пересчитываются
    await api.saveActionMap(m);
  };

  // 3×3: центр — цель, вокруг 8 направлений
  const order = [0, 1, 2, 7, -1, 3, 6, 5, 4];

  return (
    <div className="screen">
      <label className="field tile-in" style={st(0)}>
        <span>{k.goal}</span>
        <input value={m.goal} maxLength={300} onChange={(e) => update({ ...m, goal: e.target.value })} />
      </label>
      <div className="grid9">
        {order.map((d, i) => d === -1
          ? <div key={i} className="cell goal tile-in" style={st(i + 1)}>{m.goal}</div>
          : (
            <button key={i} className={openDir === d ? 'cell on tile-in' : 'cell tile-in'} style={st(i + 1)}
              onClick={() => { haptic(); setOpenDir(openDir === d ? null : d); }}>
              <span className="cell-ico"><Icon name={SPHERE_ICON[SPHERES[d].id]} size={18} /></span>
              <span>{t.spheres[SPHERES[d].id]}</span>
              <span className="mini-bar"><span style={{ width: `${(m.directions[d].actions.length / 8) * 100}%` }} /></span>
            </button>
          ))}
      </div>

      {openDir !== null && (
        <div className="tile rise" key={openDir}>
          <h3 className="dir-head"><Icon name={SPHERE_ICON[SPHERES[openDir].id]} size={18} />{t.spheres[SPHERES[openDir].id]}</h3>
          {m.directions[openDir].actions.length === 0 && <p className="note">{k.empty}</p>}
          {m.directions[openDir].actions.map((a, i) => (
            <div key={a.id} className="action-edit tile-in" style={st(i)}>
              <input value={a.text} maxLength={200} onChange={(e) => updateAction(openDir, i, { text: e.target.value })} />
              <div className="row gap">
                <select value={a.kind === 'task' ? 'task' : String(a.perWeek ?? 7)}
                  onChange={(e) => e.target.value === 'task'
                    ? updateAction(openDir, i, { kind: 'task', perWeek: undefined })
                    : updateAction(openDir, i, { kind: 'habit', perWeek: Number(e.target.value) })}>
                  {[7, 5, 3, 2, 1].map((n) => <option key={n} value={n}>{k.habit}: {k.perWeek(n)}</option>)}
                  <option value="task">{k.task}</option>
                </select>
                <button className="pill" onClick={() => removeAction(openDir, i)} aria-label="delete">✕</button>
              </div>
            </div>
          ))}
          {m.directions[openDir].actions.length < 8 && <button className="btn ghost wide" onClick={() => addAction(openDir)}>+ {k.add}</button>}
        </div>
      )}

      <button className="btn primary wide" disabled={saved} onClick={save}>{saved ? k.saved : k.save}</button>
    </div>
  );
}
