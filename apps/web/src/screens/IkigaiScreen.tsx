import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { Answer } from '@karta/core';
import { api, K, type QuestionDto } from '../api';
import { drop, peek, put, warm } from '../cache';
import { scrollTop, useApp } from '../ctx';
import { ErrorBox, ListenButton, NextCard, Paywall, Reading, Spinner, st } from '../components';
import { markRead, nextStep } from '../journey';
import { DEMO, haptic } from '../tg';
import { streamIkigai } from '../demo';

type QData = Awaited<ReturnType<typeof api.questions>>;

export function IkigaiScreen() {
  const { state, t, go } = useApp();
  const lang = state.user.lang;
  const unlocked = state.user.ikigaiPaid || state.user.mapActive;
  const cachedQ = peek<QData>(K.questions(lang));
  const cachedMap = peek<{ text: string }>(K.ikigaiMap(lang));
  const [qs, setQs] = useState<QuestionDto[]>(cachedQ?.questions ?? []);
  const [answers, setAnswers] = useState<Record<number, Answer>>(cachedQ?.answers ?? {});
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'loading' | 'quiz' | 'building' | 'result' | 'error'>(cachedMap ? 'result' : 'loading');
  const [mapText, setMapText] = useState(cachedMap?.text ?? '');
  const k = t.ikigai;

  const buildMap = useCallback(async () => {
    setMode('building');
    if (DEMO) {
      // текст карты появляется по мере того, как его пишет Claude
      await streamIkigai((x) => { setMapText(x); setMode('result'); });
      haptic('success');
      return;
    }
    try {
      setMapText((await warm(K.ikigaiMap(lang), api.ikigaiMap)).text);
      setMode('result');
      haptic('success');
    } catch {
      setMode('error');
    }
  }, [lang]);

  useEffect(() => {
    if (!unlocked || cachedMap) return;
    warm(K.questions(lang), api.questions).then((r) => {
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
  }, [unlocked, lang, buildMap]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!unlocked) return <div className="screen"><Paywall product="ikigai" /></div>;
  if (mode === 'loading') return <div className="screen"><Spinner label="" /></div>;
  if (mode === 'building') return <div className="screen"><Spinner label={k.building} /></div>;
  if (mode === 'error') return <div className="screen"><ErrorBox onRetry={() => location.reload()} /></div>;
  if (mode === 'result') {
    markRead('ikigai-map');
    const next = nextStep(state);
    return (
      <div className="screen">
        <h2 className="rise">{k.result}</h2>
        {mapText && <ListenButton text={mapText} />}
        <div className="tile"><Reading text={mapText} /></div>
        <NextCard step={next} onGo={() => go(next.kind === 'buy' ? 'map' : next.kind === 'today' ? 'today' : next.kind === 'quiz' ? 'map' : 'matrix')} />
        <button className="btn ghost wide" onClick={async () => {
          if (!qs.length) {
            const r = await warm(K.questions(lang), api.questions);
            setQs(r.questions);
            setAnswers(r.answers);
          }
          setStep(0);
          setMode('quiz');
        }}>{k.edit}</button>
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
    else haptic('error');
  };
  const toggleTop = (i: number) => {
    haptic();
    const top = a.top ?? [];
    if (top.includes(i)) set({ ...a, top: top.filter((x) => x !== i) });
    else if (top.length < (q.top ?? 0)) set({ ...a, top: [...top, i] });
  };
  const next = async () => {
    haptic();
    put(K.questions(lang), { questions: qs, answers: { ...answers, [step]: a }, unlocked: true });
    if (step < qs.length - 1) {
      // ответ сохраняем в фоне — следующий вопрос показываем сразу
      void api.answer(step, a);
      setStep(step + 1);
      scrollTop();
    } else {
      setMode('building');
      await api.answer(step, a); // карте нужны все ответы на сервере
      drop(K.ikigaiMap(lang));
      void buildMap();
    }
  };

  return (
    <div className="screen quiz">
      <div className="progress">
        <div className="bar"><span style={{ '--p': (step + 1) / qs.length } as CSSProperties} /></div>
        <span className="muted">{k.progress(step + 1, qs.length)}{q.extra ? ` · ${k.extra}` : ''}</span>
      </div>
      <div key={step}>
      <h2 className="rise" style={st(0)}>{q.title}</h2>
      <p className="lead rise" style={st(1)}>{q.prompt}</p>
      <p className="note rise" style={st(2)}>{q.hint}{q.max ? ` ${k.max(q.max)}.` : ''}{q.top ? ` ${k.top(q.top)}.` : ''}</p>
      <div className="options col">
        {q.options.map((o, i) => {
          const on = a.selected.includes(i);
          return (
            <div key={i} className={on ? 'opt on row tile-in' : 'opt row tile-in'} style={st(i + 3)}>
              <button className="opt-text" onClick={() => toggle(i)}><span>{o}</span></button>
              {q.top && on && (
                <button className={a.top?.includes(i) ? 'star on' : 'star'} onClick={() => toggleTop(i)} aria-label="top">★</button>
              )}
            </div>
          );
        })}
        <input className="own" placeholder={k.own} value={a.own ?? ''} maxLength={300} onChange={(e) => set({ ...a, own: e.target.value })} />
      </div>
      <div className="nav">
        {step > 0 && <button className="btn ghost" onClick={() => { haptic(); setStep(step - 1); }}>{k.prev}</button>}
        <button className="btn primary grow" disabled={count === 0} onClick={next}>{step === qs.length - 1 ? k.finish : k.next}</button>
      </div>
      </div>
    </div>
  );
}
