import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import { haptic } from '../tg';

export function Onboarding() {
  const { t, setState, state } = useApp();
  const [date, setDate] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const o = t.onboarding;

  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      setState(await api.profile({ birthDate: date, consent: true, lang: state.user.lang }));
      haptic('success');
    } catch (e) {
      setErr((e as { body?: { message?: string } }).body?.message ?? t.error);
      haptic('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="onboarding">
      <div className="glyph" aria-hidden>✦</div>
      <h1>{o.title}</h1>
      <p className="lead">{o.lead}</p>
      <label className="field">
        <span>{o.date}</span>
        <input type="date" value={date} max={new Date().toISOString().slice(0, 10)} min="1900-01-01" onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{o.consent}</span>
      </label>
      {err && <p className="note err">{err}</p>}
      <button className="btn primary wide" disabled={!date || !consent || busy} onClick={submit}>{o.cta}</button>
      <p className="note">{o.note}</p>
    </div>
  );
}
