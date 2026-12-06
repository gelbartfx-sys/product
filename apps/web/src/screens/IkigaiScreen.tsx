import { useCallback, useEffect, useState } from 'react';
import type { Answer } from '@karta/core';
import { api, type QuestionDto } from '../api';
import { useApp } from '../ctx';
import { ErrorBox, Paywall, Reading, Spinner } from '../components';
import { haptic } from '../tg';

export function IkigaiScreen() {
  const { state, t, go } = useApp();
  const unlocked = state.user.ikigaiPaid || state.user.mapActive;
  const [qs, setQs] = useState<QuestionDto[]>([]);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'loading' | 'quiz' | 'building' | 'result' | 'error'>('loading');
  const [mapText, setMapText] = useState('');
  const k = t.ikigai;

  const buildMap = useCallback(async () => {
    setMode('building');
    try {
      setMapText((await api.ikigaiMap()).text);
      setMode('result');
      haptic('success');
    } catch {
      setMode('error');
    }
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    api.questions().then((r) => {
      setQs(r.questions);
      setAnswers(r.answers);
      const required = r.questions.filter((q) => !q.extra).length;
      const done = Object.keys(r.answers).length;
      if (done >= required) void buildMap();
      else {
        setStep(Math.min(done, r.questions.length - 1));
        setMode('quiz');
      }
    }).catch(() => setMode('error'));
  }, [unlocked, buildMap]);

  if (!unlocked) return <div className="screen"><Paywall product="ikigai" /></div>;
  if (mode === 'loading') return <div className="screen"><Spinner label="…" /></div>;
  if (mode === 'building') return <div className="screen"><Spinner label={k.building} /></div>;
  if (mode === 'error') return <div className="screen"><ErrorBox onRetry={() => location.reload()} /></div>;
  if (mode === 'result') {
    return (
      <div className="screen">
        <h2>{k.result}</h2>
        <Reading text={mapText} />
        <button className="btn primary wide" onClick={() => go('map')}>{k.toMap}</button>
        <button className="btn ghost wide" onClick={() => { setStep(0); setMode('quiz'); }}>{k.edit}</button>
      </div>
    );
  }

  const q = qs[step];
  const a: Answer = answers[step] ?? { selected: [] };
  const set = (next: Answer) => setAnswers({ ...answers, [step]: next });
  const count = a.selected.length + (a.own?.trim() ? 1 : 0);
  const toggle = (i: number) => {
    haptic();
    if (a.selected.includes(i)) set({ ...a, selected: a.selected.filter((x) => x !== i), top: a.top?.filter((x) => x !== i) });
    else if (!q.max || count < q.max) set({ ...a, selected: [...a.selected, i] });
  };
  const toggleTop = (i: number) => {
    const top = a.top ?? [];
    if (top.includes(i)) set({ ...a, top: top.filter((x) => x !== i) });
    else if (top.length < (q.top ?? 0)) set({ ...a, top: [...top, i] });
  };
  const valid = count > 0;
  const next = async () => {
    await api.answer(step, a);
    if (step < qs.length - 1) { setStep(step + 1); window.scrollTo(0, 0); }
    else void buildMap();
  };

  return (
    <div className="screen quiz">
      <div className="progress">
        <div className="bar"><span style={{ width: `${((step + 1) / qs.length) * 100}%` }} /></div>
        <span className="muted">{k.progress(step + 1, qs.length)}{q.extra ? ` · ${k.extra}` : ''}</span>
      </div>
      <h2>{q.title}</h2>
      <p className="lead">{q.prompt}</p>
      <p className="note">{q.hint}{q.max ? ` ${k.max(q.max)}.` : ''}{q.top ? ` ${k.top(q.top)}.` : ''}</p>
      <div className="options col">
        {q.options.map((o, i) => {
          const on = a.selected.includes(i);
          return (
            <div key={i} className={on ? 'opt on row' : 'opt row'}>
              <button className="opt-text" onClick={() => toggle(i)}>{o}</button>
              {q.top && on && (
                <button className={a.top?.includes(i) ? 'star on' : 'star'} onClick={() => toggleTop(i)} aria-label="top">★</button>
              )}
            </div>
          );
        })}
        <input className="own" placeholder={k.own} value={a.own ?? ''} maxLength={300} onChange={(e) => set({ ...a, own: e.target.value })} />
      </div>
      <div className="nav">
        {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>{k.prev}</button>}
        <button className="btn primary grow" disabled={!valid} onClick={next}>{step === qs.length - 1 ? k.finish : k.next}</button>
      </div>
    </div>
  );
}
