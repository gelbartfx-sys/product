import { useCallback, useEffect, useState } from 'react';
import { api, type BlockInfo } from '../api';
import { useApp } from '../ctx';
import { ErrorBox, MatrixChart, Paywall, Reading, Sheet, Spinner } from '../components';
import { haptic, share } from '../tg';

function ReadingSheet({ block, onClose }: { block: BlockInfo; onClose: () => void }) {
  const { t } = useApp();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    api.block(block.id).then((r) => setText(r.text)).catch(() => setFailed(true));
  }, [block.id]);
  useEffect(load, [load]);
  return (
    <Sheet title={block.title} onClose={onClose}>
      <div className="chips">{block.energies.map((e) => <span key={e.key} className="chip">{e.id} · {e.name}</span>)}</div>
      {failed ? <ErrorBox onRetry={load} /> : text ? <Reading text={text} /> : <Spinner label={t.matrix.loading} />}
    </Sheet>
  );
}

function UnlockForm() {
  const { t, setState } = useApp();
  const [qs, setQs] = useState<{ id: string; title: string; options: string[] }[]>([]);
  const [vals, setVals] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.form().then(setQs).catch(() => undefined); }, []);
  const ready = qs.length > 0 && qs.every((q) => vals[q.id] !== undefined);
  const submit = async () => {
    setBusy(true);
    try {
      setState(await api.submitForm(vals));
      haptic('success');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card unlock">
      <h2>{t.matrix.formTitle}</h2>
      <p className="lead">{t.matrix.formLead}</p>
      {qs.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.title}</legend>
          <div className="options">
            {q.options.map((o, i) => (
              <button key={o} className={vals[q.id] === i ? 'opt on' : 'opt'} onClick={() => { haptic(); setVals({ ...vals, [q.id]: i }); }}>{o}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <button className="btn primary wide" disabled={!ready || busy} onClick={submit}>{t.matrix.formCta}</button>
    </div>
  );
}

export function MatrixScreen() {
  const { state, t } = useApp();
  const [open, setOpen] = useState<BlockInfo | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const blocks = state.blocks ?? [];
  const m = state.matrix!;
  if (open) return <ReadingSheet block={open} onClose={close} />;

  const opened = blocks.filter((b) => b.unlocked).length;
  const free = new Set(blocks.filter((b) => b.tier === 'free').flatMap((b) => b.energies.map((e) => e.key)));
  const formBlocks = blocks.filter((b) => b.tier === 'form');
  const ikigaiBlocks = blocks.filter((b) => b.tier === 'ikigai');

  const card = (b: BlockInfo) => (
    <button key={b.id} className={b.unlocked ? 'block' : 'block locked'} disabled={!b.unlocked} onClick={() => { haptic(); setOpen(b); }}>
      <div className="block-head">
        <span className="block-title">{b.title}</span>
        {b.tier === 'free' && <span className="badge">{t.matrix.free}</span>}
        {!b.unlocked && <span className="lock" aria-hidden>🔒</span>}
      </div>
      <div className="teaser">{b.teaser}</div>
      {b.energies.length > 0 && (
        <div className="chips">{b.energies.slice(0, 4).map((e) => <span key={e.key} className="chip">{e.id} · {e.name}</span>)}</div>
      )}
    </button>
  );

  return (
    <div className="screen">
      <header className="hero">
        <MatrixChart m={m} highlight={free} />
        <div className="progress">
          <div className="bar"><span style={{ width: `${(opened / blocks.length) * 100}%` }} /></div>
          <span className="muted">{t.matrix.opened(opened, blocks.length)}</span>
        </div>
      </header>

      {blocks.filter((b) => b.tier === 'free').map(card)}
      {formBlocks.map(card)}
      {!state.user.formDone && !state.user.ikigaiPaid && !state.user.mapActive && <UnlockForm />}
      {ikigaiBlocks.map(card)}
      {!state.user.ikigaiPaid && !state.user.mapActive && <Paywall product="ikigai" />}

      {state.tail && <p className="note center">{t.matrix.tail}: {state.tail.join('-')}</p>}
      <button className="btn ghost wide" onClick={() => share(t.onboarding.title)}>{t.share}</button>
    </div>
  );
}
