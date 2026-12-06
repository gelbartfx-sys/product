import { useCallback, useState } from 'react';
import { api, K, type BlockInfo } from '../api';
import { useWarm } from '../cache';
import { useApp } from '../ctx';
import { BLOCK_RUNE, ErrorBox, Gauge, MatrixChart, Motes, Paywall, Reading, Rune, RuneRing, Sheet, Spinner, st } from '../components';
import { haptic, share } from '../tg';

function ReadingSheet({ block, onClose }: { block: BlockInfo; onClose: () => void }) {
  const { t, state } = useApp();
  // текст обычно уже прогрет в простое — открывается мгновенно
  const { data, failed, reload } = useWarm(K.block(state.user.lang, block.id), () => api.block(block.id));
  const text = data?.text;
  return (
    <Sheet title={block.title} onClose={onClose}>
      <div className="chips rise" style={st(1)}><span className="rune-badge"><Rune name={BLOCK_RUNE[block.id]} size={15} /></span>{block.energies.map((e) => <span key={e.key} className="chip"><b>{e.id}</b> {e.name}</span>)}</div>
      {failed ? <ErrorBox onRetry={reload} /> : text ? <div className="tile"><Reading text={text} /></div> : <Spinner label={t.matrix.loading} />}
    </Sheet>
  );
}

function UnlockForm({ i }: { i: number }) {
  const { t, setState, state } = useApp();
  const qs = useWarm(K.form(state.user.lang), api.form).data ?? [];
  const [vals, setVals] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const ready = qs.length > 0 && qs.every((q) => vals[q.id] !== undefined);
  const submit = async () => {
    setBusy(true);
    try {
      const s = await api.submitForm(vals);
      haptic('success');
      setState(s);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="tile accent-edge tile-in" style={st(i)}>
      <span className="kicker"><span className="dot green" />{t.matrix.formKicker}</span>
      <h2>{t.matrix.formTitle}</h2>
      <p className="muted-strong">{t.matrix.formLead}</p>
      {qs.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.title}</legend>
          <div className="options">
            {q.options.map((o, n) => (
              <button key={o} className={vals[q.id] === n ? 'opt on' : 'opt'} onClick={() => { haptic(); setVals({ ...vals, [q.id]: n }); }}>
                <span>{o}</span>
              </button>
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
  const showForm = !state.user.formDone && !state.user.ikigaiPaid && !state.user.mapActive;
  const showPaywall = !state.user.ikigaiPaid && !state.user.mapActive;
  let i = 2;

  const card = (b: BlockInfo) => (
    <button key={b.id} className={b.unlocked ? 'tile block tile-in' : 'tile block locked tile-in'} style={st(i++)} disabled={!b.unlocked}
      onClick={() => { haptic(); setOpen(b); }}>
      <div className="block-head">
        <span className="rune-badge"><Rune name={BLOCK_RUNE[b.id]} size={15} /></span>
        <span className="block-title">{b.title}</span>
        {b.tier === 'free' && <span className="badge"><span className="dot green" />{t.matrix.free}</span>}
        {!b.unlocked && <span className="lock" aria-hidden>🔒</span>}
        {b.unlocked && <span className="go" aria-hidden>›</span>}
      </div>
      <div className="teaser">{b.teaser}</div>
      {b.energies.length > 0 && (
        <div className="chips">{b.energies.slice(0, 4).map((e) => <span key={e.key} className="chip"><b>{e.id}</b> {e.name}</span>)}</div>
      )}
    </button>
  );

  return (
    <div className="screen">
      <section className="tile hero tile-in" style={st(0)}>
        <div className="chart-wrap">
          <RuneRing />
          <Motes />
          <MatrixChart m={m} highlight={free} />
        </div>
      </section>
      <section className="tile tile-in gauge-tile" style={st(1)}>
        <Gauge part={opened} total={blocks.length} label={t.matrix.gauge} sub={t.matrix.openedShort(opened, blocks.length)} />
      </section>

      {blocks.filter((b) => b.tier === 'free').map(card)}
      {blocks.filter((b) => b.tier === 'form').map(card)}
      {showForm && <UnlockForm i={i++} />}
      {blocks.filter((b) => b.tier === 'ikigai').map(card)}
      {showPaywall && <Paywall product="ikigai" i={i++} />}

      {state.tail && <p className="note center">{t.matrix.tail}: {state.tail.join('-')}</p>}
      <button className="btn ghost wide" onClick={() => share(t.onboarding.title)}>{t.share}</button>
    </div>
  );
}
