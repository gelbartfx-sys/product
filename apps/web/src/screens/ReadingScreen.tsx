import { useCallback, useEffect, useState } from 'react';
import { api, K, type BlockInfo } from '../api';
import { useWarm } from '../cache';
import { useApp } from '../ctx';
import {
  BLOCK_ICON, ErrorBox, Gauge, Icon, ListenButton, NextCard, Paywall, Reading, Ring, Sheet, Spinner, st,
} from '../components';
import { markRead, nextStep, readSet, type Step } from '../journey';
import { DEMO, haptic, share } from '../tg';
import { streamBlock } from '../demo';

/**
 * «Разбор»: разделы о человеке. Наверху — ясность о себе и ОДИН следующий шаг,
 * ниже — разделы по ступеням. Каждый раздел открывается отдельным экраном
 * и заканчивается карточкой следующего шага.
 */
type Open =
  | { type: 'block'; id: string }
  | { type: 'form' }
  | { type: 'buy'; product: 'ikigai' | 'map' }
  | { type: 'unlocked'; before: number }
  | null;

export function ReadingScreen() {
  const { state, t, go } = useApp();
  const [open, setOpen] = useState<Open>(null);
  const [, bump] = useState(0);
  const close = useCallback(() => { setOpen(null); bump((x) => x + 1); }, []);
  const blocks = state.blocks ?? [];
  const opened = blocks.filter((b) => b.unlocked).length;

  const follow = useCallback((s: Step) => {
    if (s.kind === 'block') setOpen({ type: 'block', id: s.block.id });
    else if (s.kind === 'form') setOpen({ type: 'form' });
    else if (s.kind === 'buy' && s.product === 'ikigai') setOpen({ type: 'buy', product: 'ikigai' });
    else if (s.kind === 'buy') go('plan');
    else if (s.kind === 'quiz') go('path');
    else go('today');
    document.getElementById('scroller')?.scrollTo({ top: 0 });
  }, [go]);

  if (open?.type === 'block') {
    const b = blocks.find((x) => x.id === open.id)!;
    return <BlockSheet key={b.id} block={b} onClose={close} onNext={follow} />;
  }
  if (open?.type === 'form') return <FormSheet onClose={close} onDone={() => setOpen({ type: 'unlocked', before: opened })} />;
  if (open?.type === 'buy') {
    return (
      <Sheet title="" onClose={close}>
        <Paywall product={open.product} onPaid={() => setOpen({ type: 'unlocked', before: opened })} />
      </Sheet>
    );
  }
  if (open?.type === 'unlocked') return <UnlockedSheet before={open.before} onClose={close} onNext={follow} />;

  const read = readSet();
  const readCount = blocks.filter((b) => read.has(b.id)).length;
  const clarity = blocks.length ? Math.round((readCount / blocks.length) * 100) : 0;
  const step = nextStep(state);
  const tap = (b: BlockInfo) => {
    haptic();
    if (b.unlocked) setOpen({ type: 'block', id: b.id });
    else follow(b.tier === 'form' ? { kind: 'form' } : { kind: 'buy', product: 'ikigai' });
  };
  const groups: [string, BlockInfo[]][] = [
    [t.reading.groups.free, blocks.filter((b) => b.tier === 'free')],
    [t.reading.groups.form, blocks.filter((b) => b.tier === 'form')],
    [t.reading.groups.full, blocks.filter((b) => b.tier === 'ikigai')],
  ];
  let i = 3;

  return (
    <div className="screen">
      <header className="home-head tile-in" style={st(0)}>
        <h1>{t.reading.title}</h1>
        <p className="muted-strong">{t.reading.lead}</p>
      </header>

      <section className="tile clarity tile-in" style={st(1)}>
        <Ring pct={clarity} size={56} />
        <div>
          <span className="m-label">{t.reading.clarity}</span>
          <span className="clarity-num">{clarity}%</span>
          <span className="muted">{t.reading.count(readCount, blocks.length)}</span>
        </div>
      </section>

      <NextCard step={step} onGo={() => follow(step)} i={2} />

      {groups.map(([label, list]) => (
        <section key={label} className="tile list tile-in" style={st(i++)}>
          <div className="list-head"><span>{label}</span></div>
          {list.map((b) => (
            <button key={b.id} className={b.unlocked ? 'row-item' : 'row-item locked'} onClick={() => tap(b)}>
              <span className="ico-badge"><Icon name={BLOCK_ICON[b.id]} size={16} /></span>
              <span className="row-body">
                <span className="row-title">{b.title}</span>
                <span className="row-sub">{b.teaser}</span>
              </span>
              {read.has(b.id) ? <span className="row-done"><Icon name="check" size={16} /></span>
                : b.unlocked ? <span className="go" aria-hidden>›</span> : <span className="lock"><Icon name="lock" size={15} /></span>}
            </button>
          ))}
        </section>
      ))}

      <button className="btn ghost wide" onClick={() => share(t.onboarding.title)}>{t.share}</button>
    </div>
  );
}

/* ---------- экран раздела: текст, «Прослушать», в конце — следующий шаг ---------- */

function BlockSheet({ block, onClose, onNext }: { block: BlockInfo; onClose: () => void; onNext: (s: Step) => void }) {
  const { t, state } = useApp();
  const [live, setLive] = useState('');
  const [done, setDone] = useState(false);
  const [round, setRound] = useState(0);
  // рабочая версия: текст с сервера (обычно уже прогрет); демо: пишет Claude на глазах
  const warmText = useWarm(DEMO ? null : K.block(state.user.lang, block.id), () => api.block(block.id));
  useEffect(() => { markRead(block.id); }, [block.id]);
  useEffect(() => {
    if (!DEMO) return;
    let alive = true;
    setLive('');
    setDone(false);
    streamBlock(block.id, (x) => { if (alive) setLive(x); }, round > 0).then(() => { if (alive) setDone(true); });
    return () => { alive = false; };
  }, [block.id, round]);
  const text = DEMO ? live : warmText.data?.text ?? '';
  const finished = DEMO ? done : !!warmText.data;
  const next = nextStep(state, block.id);

  return (
    <Sheet title={block.title} onClose={onClose}>
      <div className="chips rise" style={st(1)}>
        <span className="ico-badge"><Icon name={BLOCK_ICON[block.id]} size={16} /></span>
        {block.qualities.map((q) => <span key={q} className="chip">{q}</span>)}
      </div>
      {text && <ListenButton text={text} ready={finished} />}
      {!DEMO && warmText.failed ? <ErrorBox onRetry={warmText.reload} />
        : text ? <div className="tile"><Reading text={text} /></div>
        : <Spinner label={DEMO ? t.reading.writing : t.matrix.loading} />}
      {finished && <NextCard step={next} onGo={() => onNext(next)} />}
      {DEMO && done && (
        <button className="btn ghost wide" onClick={() => { haptic(); setRound(round + 1); }}>{t.reading.again}</button>
      )}
    </Sheet>
  );
}

/* ---------- анкета: по вопросу на экран ---------- */

function FormSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, state, setState } = useApp();
  const qs = useWarm(K.form(state.user.lang), api.form).data ?? [];
  const [i, setI] = useState(0);
  const [vals, setVals] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  if (!qs.length) return <Sheet title={t.matrix.formTitle} onClose={onClose}><Spinner label="" /></Sheet>;
  const q = qs[i];
  const pick = async (n: number) => {
    haptic();
    const next = { ...vals, [q.id]: n };
    setVals(next);
    if (i < qs.length - 1) { setTimeout(() => setI(i + 1), 260); return; } // выбор подпрыгнул — и следующий вопрос
    setBusy(true);
    try {
      setState(await api.submitForm(next));
      haptic('success');
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t.matrix.formTitle} onClose={onClose}>
      <div className="dots rise">{qs.map((x, n) => <span key={x.id} className={n <= i ? 'on' : ''} />)}</div>
      <div key={q.id}>
        <p className="muted rise" style={st(1)}>{t.form.step(i + 1, qs.length)}</p>
        <h3 className="q-title rise" style={st(2)}>{q.title}</h3>
        <div className="options col">
          {q.options.map((o, n) => (
            <button key={o} disabled={busy} className={vals[q.id] === n ? 'opt on tile-in' : 'opt tile-in'} style={st(n + 3)} onClick={() => pick(n)}>
              <span>{o}</span>
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

/* ---------- «Открыто ещё N»: дуга дорастает, новые разделы вспыхивают ---------- */

function UnlockedSheet({ before, onClose, onNext }: { before: number; onClose: () => void; onNext: (s: Step) => void }) {
  const { t, state } = useApp();
  const blocks = state.blocks ?? [];
  const now = blocks.filter((b) => b.unlocked).length;
  const fresh = blocks.filter((b) => b.unlocked).slice(before);
  const next = nextStep(state);
  return (
    <Sheet title="" onClose={onClose}>
      <div className="unlock-hero tile-in" style={st(0)}>
        <Gauge part={now} total={blocks.length} label={now === blocks.length ? t.unlocked.all.toUpperCase() : t.matrix.gauge}
          sub={`${now} / ${blocks.length}`} />
        <h2>{now === blocks.length ? t.unlocked.all : t.unlocked.more(now - before)}</h2>
        <p className="muted-strong">{t.unlocked.lead}</p>
        <div className="fresh">
          {fresh.map((b, i) => (
            <span key={b.id} className="fresh-item pop-in" style={st(i + 2)}>
              <span className="ico-badge big"><Icon name={BLOCK_ICON[b.id]} size={20} /></span>
              <span className="fresh-title">{b.title}</span>
            </span>
          ))}
        </div>
      </div>
      <NextCard step={next} onGo={() => onNext(next)} i={3} />
    </Sheet>
  );
}
