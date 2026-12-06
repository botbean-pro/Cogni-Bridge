import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, Waves } from 'lucide-react';
import { coachQuestions } from './wordBank';

// Deep Dive: a word ladder that runs downwards instead of upwards.
//
// Each rung is a deeper part of the sea. Answer the word question and you sink one zone; miss it
// and you float back up to the last safe zone you passed (the ladder marks three of them), so a
// wrong answer costs some depth but never the whole dive. Reaching the trench floor finishes it.
//
// The questions come from the same vocabulary as Word Coach, with a third option mixed in from
// another question so each rung is a three-way choice.

const zones = [
  { key: 'Sunlight', depth: 50, life: '🐠' },
  { key: 'Kelp forest', depth: 150, life: '🌿' },
  { key: 'Reef shelf', depth: 300, life: '🐡' },
  { key: 'Twilight', depth: 600, life: '🦑', safe: true },
  { key: 'Drifting jellies', depth: 1200, life: '🪼' },
  { key: 'Midnight', depth: 2500, life: '🐙' },
  { key: 'Lantern fish', depth: 4000, life: '🐟', safe: true },
  { key: 'Abyss', depth: 6000, life: '🦐' },
  { key: 'Hadal', depth: 8500, life: '🦞' },
  { key: 'Trench floor', depth: 11000, life: '🐋', safe: true },
];

const shuffle = (list) => [...list].sort(() => Math.random() - 0.5);

// One question per rung, each with three options.
const dealDive = () => {
  const picked = shuffle(coachQuestions).slice(0, zones.length);
  return picked.map((question, index) => {
    const spare = coachQuestions.find((other) => ![question.answer, question.other].includes(other.other)
      && other.other !== picked[(index + 1) % picked.length].answer);
    return {
      ...question,
      options: shuffle([question.answer, question.other, spare?.other || 'maybe']),
    };
  });
};

// The deepest safe zone at or above the rung the student just fell from.
const fallBackTo = (rung) => {
  for (let index = rung - 1; index >= 0; index -= 1) {
    if (zones[index].safe) return index + 1;
  }
  return 0;
};

export function DeepDive({ t, onComplete, onStatus }) {
  const [questions, setQuestions] = useState(dealDive);
  const [rung, setRung] = useState(0);
  const [picked, setPicked] = useState('');
  const [deepest, setDeepest] = useState(0);
  const [finished, setFinished] = useState(false);
  const awarded = useRef(false);

  const question = questions[rung];
  const depth = rung === 0 ? 0 : zones[rung - 1].depth;
  const formatDepth = useMemo(() => (metres) => metres.toLocaleString(document.documentElement.lang || 'en-IN'), []);

  const pick = (option) => {
    if (picked || finished) return;
    setPicked(option);
    const right = option === question.answer;
    window.setTimeout(() => {
      setPicked('');
      if (right) {
        const next = rung + 1;
        setDeepest((best) => Math.max(best, next));
        if (next >= zones.length) {
          setFinished(true);
          if (!awarded.current) {
            awarded.current = true;
            onComplete();
          }
          return;
        }
        setRung(next);
        return;
      }
      setRung(fallBackTo(rung));
    }, 900);
  };

  const restart = () => {
    awarded.current = false;
    setQuestions(dealDive());
    setRung(0);
    setPicked('');
    setDeepest(0);
    setFinished(false);
    onStatus('');
  };

  return <div className="mc-dive">
    <ol className="mc-dive-ladder" aria-label={t('How deep you are')}>
      {[...zones].reverse().map((zone) => {
        const index = zones.indexOf(zone);
        const reached = index < rung;
        const here = index === rung && !finished;
        return <li
          key={zone.key}
          className={`mc-dive-rung${reached ? ' is-passed' : ''}${here ? ' is-here' : ''}${zone.safe ? ' is-safe' : ''}`}
          aria-current={here ? 'step' : undefined}
        >
          <span className="mc-dive-life" aria-hidden="true">{zone.life}</span>
          <span className="mc-dive-zone">{t(zone.key)}</span>
          <span className="mc-dive-depth">{t('{metres} m', { metres: formatDepth(zone.depth) })}</span>
          {zone.safe && <span className="mc-dive-safe">{t('safe')}</span>}
        </li>;
      })}
    </ol>

    <div className="mc-dive-panel">
      <p className="mc-dive-now">
        <Waves size={17} aria-hidden="true" />
        {finished
          ? t('You reached the trench floor.')
          : t('You are at {metres} m.', { metres: formatDepth(depth) })}
      </p>

      {finished ? <>
        <p className="mc-scoreline"><strong>{t('The whole dive, all ten zones.')}</strong></p>
        <div className="mc-controls"><button type="button" onClick={restart}>{t('Dive again')}</button></div>
      </> : <>
        <p className="mc-dive-question">{question.kind === 'same'
          ? t('Which word means the same as “{word}”?', { word: question.word })
          : t('Which word means the opposite of “{word}”?', { word: question.word })}</p>
        <div className="mc-dive-options">
          {question.options.map((option) => <button
            key={option}
            type="button"
            disabled={Boolean(picked)}
            className={picked ? (option === question.answer ? 'right' : option === picked ? 'wrong' : '') : ''}
            onClick={() => pick(option)}
          >{option}</button>)}
        </div>
        {picked && <p className="mc-dive-feedback" role="status">{picked === question.answer
          ? t('Down you go.')
          : t('Back up to the last safe zone. Try this one again.')}</p>}
        <p className="mc-dive-hint"><ArrowDown size={15} aria-hidden="true" /> {t('A wrong answer only costs you depth, never the dive.')}</p>
        <p className="mc-scoreline">{t('Deepest so far: {metres} m', { metres: formatDepth(deepest === 0 ? 0 : zones[deepest - 1].depth) })}</p>
        <div className="mc-controls"><button type="button" onClick={restart}>{t('Start over')}</button></div>
      </>}
    </div>
  </div>;
}
