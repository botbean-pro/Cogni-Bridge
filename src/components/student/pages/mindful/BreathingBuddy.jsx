import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

// Breathing Buddy: a slow in-and-out cue.
//
// The orb changes colour on every phase, not only when animation is switched off: breathing in is
// cool blue, holding is warm amber, breathing out is green. With animation on it also changes size.
// The student sets the pace (slow / medium / fast) and how long to hold at the top of the breath;
// a hold of zero seconds skips that phase.
const BREATHS = 4;

const paces = {
  Slow: { in: 6000, out: 7000 },
  Medium: { in: 4000, out: 5000 },
  Fast: { in: 3000, out: 3000 },
};

const PHASE_IN = 'Breathe in';
const PHASE_HOLD = 'Hold';
const PHASE_OUT = 'Breathe out';

export function BreathingBuddy({ settings, t, onComplete, onStatus }) {
  const [pace, setPace] = useState('Medium');
  const [holdSeconds, setHoldSeconds] = useState(2);
  const [phase, setPhase] = useState(PHASE_IN);
  const [breathing, setBreathing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [breaths, setBreaths] = useState(0);
  const awarded = useRef(false);

  const active = breathing && !paused;
  const holdMs = holdSeconds * 1000;
  const phaseMs = phase === PHASE_IN ? paces[pace].in : phase === PHASE_HOLD ? holdMs : paces[pace].out;

  // One timer per phase, so changing the pace or the hold takes effect from the next phase on.
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setTimeout(() => {
      setPhase((current) => {
        if (current === PHASE_IN) return holdMs > 0 ? PHASE_HOLD : PHASE_OUT;
        if (current === PHASE_HOLD) return PHASE_OUT;
        setBreaths((count) => {
          const next = count + 1;
          if (next >= BREATHS && !awarded.current) {
            awarded.current = true;
            onComplete();
          }
          return next;
        });
        return PHASE_IN;
      });
    }, phaseMs);
    return () => window.clearTimeout(id);
  }, [active, phase, phaseMs, holdMs]);

  const restart = () => {
    awarded.current = false;
    setBreathing(false);
    setPaused(false);
    setPhase(PHASE_IN);
    setBreaths(0);
    onStatus('');
  };

  const orbPhase = phase === PHASE_IN ? 'in' : phase === PHASE_HOLD ? 'hold' : 'out';
  const orbClass = [
    'mc-breath-orb',
    `phase-${active ? orbPhase : 'rest'}`,
    active && settings.motion ? (phase === PHASE_OUT ? 'shrink' : 'grow') : '',
  ].filter(Boolean).join(' ');

  return <div className="mc-breath">
    <p aria-live="polite">{active ? t(phase) : paused ? t('Paused') : t('Ready when you are')}</p>
    <div className={orbClass} aria-hidden="true">{active ? (phase === PHASE_HOLD ? '◍' : '☁') : '☼'}</div>
    <p className="mc-scoreline"><strong>{t('{count} slow breaths', { count: breaths })}</strong></p>

    <div className="mc-breath-settings">
      <fieldset className="mc-breath-pace">
        <legend>{t('Breathing pace')}</legend>
        {Object.keys(paces).map((name) => <button
          key={name}
          type="button"
          className={pace === name ? 'active' : ''}
          aria-pressed={pace === name}
          onClick={() => setPace(name)}
        >{t(name)}</button>)}
      </fieldset>
      <label className="mc-breath-hold">
        <span>{t('Hold at the top')}</span>
        <input
          type="range"
          min="0"
          max="7"
          step="1"
          value={holdSeconds}
          onChange={(event) => setHoldSeconds(Number(event.target.value))}
        />
        <output>{holdSeconds === 0 ? t('No hold') : t('{seconds} seconds', { seconds: holdSeconds })}</output>
      </label>
    </div>

    <div className="mc-controls">
      <button type="button" aria-pressed={active} onClick={() => { if (!breathing) { setBreathing(true); setPaused(false); setPhase(PHASE_IN); return; } setPaused((value) => !value); }}>
        {active ? <Pause size={16} /> : <Play size={16} />} {!breathing ? t('Begin gentle breathing') : paused ? t('Continue') : t('Pause')}
      </button>
      <button type="button" onClick={restart}>{t('Start over')}</button>
    </div>
  </div>;
}
