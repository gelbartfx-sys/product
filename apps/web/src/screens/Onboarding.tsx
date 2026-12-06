import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../ctx';
import { st, Toggle } from '../components';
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
    <div className="screen onboarding">
      <div className="hero-orb tile-in" style={st(0)}><span className="orb huge" /></div>
      <h1 className="tile-in" style={st(1)}>{o.title}</h1>
      <p className="lead muted-strong tile-in" style={st(2)}>{o.lead}</p>
      <div className="tile tile-in" style={st(3)}>
        <label className="field">
          <span>{o.date}</span>
          <input type="date" value={date} max={new Date().toISOString().slice(0, 10)} min="1900-01-01" onChange={(e) => setDate(e.target.value)} />
        </label>
        <div className="consent">
          <span>{o.consent}</span>
          <Toggle on={consent} label={o.consent} onChange={() => { haptic(); setConsent(!consent); }} />
        </div>
      </div>
      {err && <p className="note err">{err}</p>}
      <button className="btn primary wide tile-in" style={st(4)} disabled={!date || !consent || busy} onClick={submit}>{o.cta}</button>
      <p className="note center tile-in" style={st(5)}>{o.note}</p>
    </div>
  );
}
