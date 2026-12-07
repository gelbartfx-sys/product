import { useEffect, useRef, useState } from 'react';
import { useApp } from '../ctx';
import { api } from '../api';
import { Icon } from '../components';
import { Buddy, type Mood } from '../buddy';
import { DEMO, haptic } from '../tg';
import type { Call, CallError, CallState } from '../call';

/*
 * Экран голосового разговора с Ики — как звонок: большой знак в центре «дышит» в такт голосу,
 * под ним — что Ики услышал и что отвечает. Внизу — микрофон, голос Ики и «завершить», сверху — «Текстом»:
 * вернуться к переписке. Касание знака — перебить Ики (в демо — начать говорить).
 */
export function CallView({ call, onEnd, onText }: { call: Call; onEnd: () => void; onText: () => void }) {
  const { t, notify, setState } = useApp();
  const c = t.call;
  const [st, setSt] = useState<CallState>(call.state);
  const [you, setYou] = useState('');
  const [reply, setReply] = useState('');
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [err, setErr] = useState('');
  const orb = useRef<HTMLButtonElement>(null);

  useEffect(() => call.on({
    state: (s) => { setSt(s); if (s === 'hearing' || s === 'thinking') setErr(''); },
    // громкость — прямо в transform знака, без перерисовки экрана
    level: (v) => orb.current?.style.setProperty('--lvl', v.toFixed(3)),
    user: (x) => { setYou(x); setReply(''); },
    reply: setReply,
    memo: () => notify(t.coach.remembered),
    checked: (ids) => { notify(t.coach.checked(ids.length)); void api.state().then(setState).catch(() => undefined); },
    changed: () => { notify(t.coach.changed); void api.state().then(setState).catch(() => undefined); },
    error: (e: CallError) => {
      haptic('error');
      setErr(e === 'mic' ? c.errMic : e === 'audio' ? c.errAudio : e === 'silent' ? c.errSilent : e === 'limit' ? t.coach.limit : e === 'disabled' ? t.coach.disabled : t.coach.failed);
    },
  }), [call, c, t, notify, setState]);

  const mood: Mood = st === 'thinking' || st === 'connecting' ? 'think' : st === 'speaking' ? 'talk' : 'idle';
  const status = err && st !== 'speaking' ? '' : {
    connecting: c.connecting, listening: c.listening, hearing: c.hearing, thinking: c.thinking,
    speaking: c.speaking, paused: DEMO ? c.tapToTalk : c.paused, ended: '',
  }[st];

  return (
    <div className={`call call-${st}`}>
      <button className="pill call-text" onClick={() => { haptic(); onText(); }}><Icon name="keyboard" size={14} />{c.toText}</button>
      <div className="call-top rise">
        <b>{t.coach.name}</b>
        <span className="muted" aria-live="polite">{status}</span>
      </div>
      <button ref={orb} className="call-orb" aria-label={status} onClick={() => { haptic(); call.tap(); }}>
        <span className="call-ring" aria-hidden />
        <span className="call-orb-in"><Buddy size={150} mood={mood} /></span>
      </button>
      <div className="call-captions" aria-live="polite">
        {you && <p className="cap-you"><span>{c.you}:</span> {you}</p>}
        {reply && <p className="cap-ai">{reply}</p>}
        {err && <p className="note center err">{err}</p>}
      </div>
      <div className="call-controls">
        {!DEMO && (
          <button className={muted ? 'call-btn off' : 'call-btn'} aria-label={muted ? c.unmute : c.mute}
            onClick={() => { haptic(); const m = !muted; setMuted(m); call.mute(m); }}>
            <Icon name={muted ? 'micoff' : 'mic'} size={24} />
          </button>
        )}
        <button className={speaker ? 'call-btn' : 'call-btn off'} aria-label={speaker ? c.speakerOff : c.speakerOn}
          onClick={() => { haptic(); const v = !speaker; setSpeaker(v); call.speakerOn(v); }}>
          <Icon name={speaker ? 'volume' : 'mute'} size={24} />
        </button>
        <button className="call-btn end" aria-label={c.end} onClick={() => { haptic(); onEnd(); }}>
          <Icon name="close" size={26} />
        </button>
      </div>
    </div>
  );
}
