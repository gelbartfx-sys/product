import { useMemo, useState } from 'react';
import { decodeTransfer, encodeTransfer } from '@karta/core';
import { api } from '../api';
import { useApp } from '../ctx';
import { Icon, Sheet, st } from '../components';
import { haptic } from '../tg';
import { demoTransfer } from '../demo';

const APP_URL = (import.meta.env.VITE_APP_URL as string | undefined) ?? 'https://iki.animio-vn.workers.dev';

/** Демо → ссылка, которая открывает приложение и переносит туда всё, что уже заполнено. */
export function TransferOut({ onClose }: { onClose: () => void }) {
  const { t } = useApp();
  const k = t.transfer;
  const link = useMemo(() => `${APP_URL}/#import=${encodeTransfer(demoTransfer())}`, []);
  const [copied, setCopied] = useState(false);
  return (
    <Sheet title={k.outTitle} onClose={onClose}>
      <p className="lead rise" style={st(1)}>{k.outLead}</p>
      <ol className="steps-list">
        {k.outSteps.map((x, n) => <li key={n} className="rise" style={st(2 + n)}><span className="sn">{n + 1}</span><span>{x}</span></li>)}
      </ol>
      <a className="btn primary emerald wide tile-in" style={st(6)} href={link} target="_blank" rel="noopener noreferrer" onClick={() => haptic('success')}>{k.open}</a>
      <button className="btn ghost wide tile-in" style={st(7)} onClick={async () => {
        try { await navigator.clipboard.writeText(link); setCopied(true); haptic('success'); } catch { setCopied(false); }
      }}>{copied ? k.copied : k.copy}</button>
      <p className="note rise" style={st(8)}>{k.outNote}</p>
    </Sheet>
  );
}

/** Приложение: человек пришёл по ссылке из демо — показываем, что перенесём, и переносим после «да». */
export function TransferIn({ code, onDone }: { code: string; onDone: () => void }) {
  const { t, state, setState, notify } = useApp();
  const k = t.transfer;
  const data = useMemo(() => { try { return decodeTransfer(code) as { birthDate?: string; journey?: { answers?: object; profile?: object; goal?: object; plan?: { goal?: string } } }; } catch { return null; } }, [code]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!data) return <Sheet title={k.inTitle} onClose={onDone}><p className="note err">{k.bad}</p></Sheet>;
  const j = data.journey ?? {};
  const answers = Object.keys(j.answers ?? {}).length;
  const had = Object.keys(state.journey.answers ?? {}).length > 0;
  const rows: string[] = [
    ...(data.birthDate ? [k.rowDate] : []),
    ...(j.profile ? [k.rowProfile] : []),
    ...(answers ? [k.rowAnswers(answers)] : []),
    ...(j.plan?.goal ? [k.rowPlan(j.plan.goal)] : []),
  ];
  const go = async () => {
    setBusy(true);
    try {
      setState(await api.importDemo(data));
      haptic('success');
      notify(k.done);
      onDone();
    } catch {
      haptic('error');
      setErr(t.error);
      setBusy(false);
    }
  };
  return (
    <Sheet title={k.inTitle} onClose={onDone}>
      <p className="lead rise" style={st(1)}>{k.inLead}</p>
      <section className="tile tile-in" style={st(2)}>
        {rows.map((r) => <p key={r} className="access-line"><Icon name="check" size={15} />{r}</p>)}
      </section>
      {had && <p className="note err rise" style={st(3)}>{k.replace}</p>}
      <p className="note rise" style={st(4)}>{k.consent}</p>
      <button className="btn primary emerald wide tile-in" style={st(5)} disabled={busy} onClick={go}>{k.confirm}</button>
      <button className="btn ghost wide tile-in" style={st(6)} disabled={busy} onClick={onDone}>{k.skip}</button>
      {err && <p className="note center err">{err}</p>}
    </Sheet>
  );
}
