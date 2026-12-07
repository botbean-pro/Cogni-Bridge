import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Timer, Waves } from 'lucide-react';
import { coachQuestions } from './wordBank';

// Deep Dive: answer word questions against the clock to sink through ten sea zones.
//
// The dive gets harder the deeper it goes: the top zones use the Word Coach vocabulary with three
// options and 20 seconds, the middle zones harder words with four options and 15 seconds, and the
// deepest zones the hardest words with 10 seconds. There are three oxygen tanks. A wrong answer or
// running out of time costs a tank and floats the diver up one zone; with no tanks left the dive
// ends. CogniPoints are paid for the deepest zone reached and climb steeply with depth (see
// `pointsForZones`), so going one zone deeper is always worth more than the last one.

const zones = [
  { key: 'Sunlight', depth: 50, life: '🐠' },
  { key: 'Kelp forest', depth: 150, life: '🌿' },
  { key: 'Reef shelf', depth: 300, life: '🐡' },
  { key: 'Twilight', depth: 600, life: '🦑' },
  { key: 'Drifting jellies', depth: 1200, life: '🪼' },
  { key: 'Midnight', depth: 2500, life: '🐙' },
  { key: 'Lantern fish', depth: 4000, life: '🐟' },
  { key: 'Abyss', depth: 6000, life: '🦐' },
  { key: 'Hadal', depth: 8500, life: '🦞' },
  { key: 'Trench floor', depth: 11000, life: '🐋' },
];

// CogniPoints for the number of zones reached (index 0 = still at the surface).
const pointsForZones = [0, 2, 3, 4, 6, 8, 10, 13, 16, 20, 25];
const TANKS = 3;

// Which tier a zone (the rung being answered for) belongs to, and its time limit in seconds.
const tierFor = (rung) => (rung < 3 ? { name: 'easy', seconds: 20 } : rung < 6 ? { name: 'medium', seconds: 15 } : { name: 'hard', seconds: 10 });

// The words stay in English in every language, like the rest of the Word Coach vocabulary.
const medium = [
  { word: 'abundant', kind: 'same', answer: 'plentiful', wrong: ['scarce', 'ancient', 'fragile'] },
  { word: 'fragile', kind: 'same', answer: 'delicate', wrong: ['sturdy', 'hollow', 'eager'] },
  { word: 'reluctant', kind: 'same', answer: 'unwilling', wrong: ['eager', 'cheerful', 'swift'] },
  { word: 'vast', kind: 'same', answer: 'immense', wrong: ['narrow', 'shallow', 'brief'] },
  { word: 'conceal', kind: 'same', answer: 'hide', wrong: ['reveal', 'borrow', 'repair'] },
  { word: 'cautious', kind: 'same', answer: 'careful', wrong: ['reckless', 'curious', 'sleepy'] },
  { word: 'humble', kind: 'same', answer: 'modest', wrong: ['arrogant', 'gentle', 'honest'] },
  { word: 'vivid', kind: 'same', answer: 'bright', wrong: ['dull', 'vague', 'faint'] },
  { word: 'ancient', kind: 'opposite', answer: 'modern', wrong: ['old', 'distant', 'sacred'] },
  { word: 'generous', kind: 'opposite', answer: 'selfish', wrong: ['kind', 'wealthy', 'humble'] },
  { word: 'shallow', kind: 'opposite', answer: 'deep', wrong: ['wide', 'calm', 'clear'] },
  { word: 'expand', kind: 'opposite', answer: 'shrink', wrong: ['grow', 'stretch', 'travel'] },
  { word: 'scarce', kind: 'opposite', answer: 'plentiful', wrong: ['rare', 'tiny', 'costly'] },
  { word: 'triumph', kind: 'opposite', answer: 'defeat', wrong: ['victory', 'journey', 'contest'] },
  { word: 'rigid', kind: 'opposite', answer: 'flexible', wrong: ['stiff', 'solid', 'steady'] },
  { word: 'obey', kind: 'opposite', answer: 'defy', wrong: ['follow', 'listen', 'agree'] },
];

const hard = [
  { word: 'benevolent', kind: 'same', answer: 'kind-hearted', wrong: ['malicious', 'talkative', 'wealthy'] },
  { word: 'meticulous', kind: 'same', answer: 'thorough', wrong: ['careless', 'timid', 'hasty'] },
  { word: 'ephemeral', kind: 'same', answer: 'short-lived', wrong: ['everlasting', 'invisible', 'ancient'] },
  { word: 'candid', kind: 'same', answer: 'frank', wrong: ['secretive', 'gloomy', 'polite'] },
  { word: 'lethargic', kind: 'same', answer: 'sluggish', wrong: ['energetic', 'anxious', 'hostile'] },
  { word: 'tranquil', kind: 'same', answer: 'peaceful', wrong: ['turbulent', 'distant', 'fragile'] },
  { word: 'tenacious', kind: 'same', answer: 'persistent', wrong: ['yielding', 'nervous', 'forgetful'] },
  { word: 'impartial', kind: 'same', answer: 'fair', wrong: ['biased', 'distant', 'unsure'] },
  { word: 'lucid', kind: 'same', answer: 'clear', wrong: ['confusing', 'gloomy', 'hidden'] },
  { word: 'ambiguous', kind: 'opposite', answer: 'clear', wrong: ['vague', 'uncertain', 'complex'] },
  { word: 'frugal', kind: 'opposite', answer: 'wasteful', wrong: ['thrifty', 'careful', 'modest'] },
  { word: 'verbose', kind: 'opposite', answer: 'concise', wrong: ['wordy', 'lengthy', 'fluent'] },
  { word: 'diligent', kind: 'opposite', answer: 'lazy', wrong: ['hardworking', 'clever', 'curious'] },
  { word: 'obsolete', kind: 'opposite', answer: 'current', wrong: ['outdated', 'broken', 'rare'] },
  { word: 'elated', kind: 'opposite', answer: 'miserable', wrong: ['overjoyed', 'surprised', 'relieved'] },
  { word: 'feeble', kind: 'opposite', answer: 'strong', wrong: ['weak', 'frail', 'gentle'] },
];

const shuffle = (list) => {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
};

// The easy tier is Word Coach's two-option questions with a third option borrowed from another one.
const easyQuestion = (question) => {
  const spare = shuffle(coachQuestions).find((other) => ![question.answer, question.other].includes(other.other));
  return { ...question, options: shuffle([question.answer, question.other, spare?.other || 'maybe']) };
};
const fourWay = (question) => ({ ...question, options: shuffle([question.answer, ...question.wrong]) });

// A shuffled deck per tier, so no question repeats within a dive until its tier runs out.
const freshDecks = () => ({ easy: shuffle(coachQuestions), medium: shuffle(medium), hard: shuffle(hard) });
const source = { easy: coachQuestions, medium, hard };
const build = { easy: easyQuestion, medium: fourWay, hard: fourWay };

export function DeepDive({ t, onComplete, onStatus }) {
  const decks = useRef(freshDecks());
  const draw = (rung) => {
    const { name } = tierFor(rung);
    if (!decks.current[name].length) decks.current[name] = shuffle(source[name]);
    return build[name](decks.current[name].pop());
  };

  const [started, setStarted] = useState(false);
  const [rung, setRung] = useState(0);
  const [question, setQuestion] = useState(() => draw(0));
  const [tanks, setTanks] = useState(TANKS);
  const [deepest, setDeepest] = useState(0);
  const [picked, setPicked] = useState('');
  const [over, setOver] = useState('');
  const [left, setLeft] = useState(tierFor(0).seconds * 1000);
  const deadline = useRef(0);
  const awarded = useRef(false);

  const tier = tierFor(rung);
  const depth = rung === 0 ? 0 : zones[rung - 1].depth;
  const formatDepth = useMemo(() => (metres) => metres.toLocaleString(document.documentElement.lang || 'en-IN'), []);
  const deepestMetres = deepest === 0 ? 0 : zones[deepest - 1].depth;

  const endDive = (reason, reached) => {
    setOver(reason);
    if (!awarded.current && pointsForZones[reached] > 0) {
      awarded.current = true;
      onComplete(pointsForZones[reached]);
    }
  };

  // Each new question gets the full time for its tier.
  const ask = (nextRung) => {
    setRung(nextRung);
    setQuestion(draw(nextRung));
    setLeft(tierFor(nextRung).seconds * 1000);
    deadline.current = Date.now() + tierFor(nextRung).seconds * 1000;
  };

  const answer = (option) => {
    if (picked || over || !started) return;
    setPicked(option);
    const right = option === question.answer;
    window.setTimeout(() => {
      setPicked('');
      if (right) {
        const next = rung + 1;
        const reached = Math.max(deepest, next);
        setDeepest(reached);
        if (next >= zones.length) {
          setRung(next);
          endDive('floor', reached);
          return;
        }
        ask(next);
        return;
      }
      const remaining = tanks - 1;
      setTanks(remaining);
      if (remaining <= 0) {
        endDive('air', deepest);
        return;
      }
      ask(Math.max(0, rung - 1));
    }, 900);
  };

  // The clock runs only while a question is waiting for an answer.
  useEffect(() => {
    if (!started || picked || over) return undefined;
    if (!deadline.current) deadline.current = Date.now() + left;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, deadline.current - Date.now());
      setLeft(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        answer('__timeout__');
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [started, picked, over, question]);

  const start = () => {
    deadline.current = Date.now() + tierFor(rung).seconds * 1000;
    setStarted(true);
  };

  const restart = () => {
    decks.current = freshDecks();
    awarded.current = false;
    deadline.current = 0;
    setRung(0);
    setQuestion(draw(0));
    setTanks(TANKS);
    setDeepest(0);
    setPicked('');
    setOver('');
    setLeft(tierFor(0).seconds * 1000);
    setStarted(false);
    onStatus('');
  };

  const seconds = Math.ceil(left / 1000);
  const timedOut = picked === '__timeout__';

  return <div className="mc-dive">
    <ol className="mc-dive-ladder" aria-label={t('How deep you are')}>
      {[...zones].reverse().map((zone) => {
        const index = zones.indexOf(zone);
        const reached = index < rung;
        const here = index === rung && !over;
        return <li
          key={zone.key}
          className={`mc-dive-rung tier-${tierFor(index).name}${reached ? ' is-passed' : ''}${here ? ' is-here' : ''}`}
          aria-current={here ? 'step' : undefined}
        >
          <span className="mc-dive-life" aria-hidden="true">{zone.life}</span>
          <span className="mc-dive-zone">{t(zone.key)}</span>
          <span className="mc-dive-depth">{t('{metres} m', { metres: formatDepth(zone.depth) })}</span>
          <span className="mc-dive-pay" aria-hidden="true">+{pointsForZones[index + 1]}</span>
        </li>;
      })}
    </ol>

    <div className="mc-dive-panel">
      <div className="mc-dive-status">
        <p className="mc-dive-now">
          <Waves size={17} aria-hidden="true" />
          {over === 'floor' ? t('You reached the trench floor.')
            : over === 'air' ? t('Out of oxygen at {metres} m.', { metres: formatDepth(depth) })
              : t('You are at {metres} m.', { metres: formatDepth(depth) })}
        </p>
        <span className="mc-dive-air" aria-label={t('Oxygen: {count} of 3', { count: tanks })}>
          {Array.from({ length: TANKS }, (_, index) => <span key={index} className={index < tanks ? 'full' : 'empty'} aria-hidden="true">🫧</span>)}
        </span>
      </div>

      {over ? <>
        {over === 'floor' && <p className="mc-scoreline"><strong>{t('The whole dive, all ten zones.')}</strong></p>}
        <p className="mc-scoreline"><strong>{t('This depth is worth {points} CogniPoints.', { points: pointsForZones[deepest] })}</strong></p>
        <p className="mc-scoreline">{t('Deepest so far: {metres} m', { metres: formatDepth(deepestMetres) })}</p>
        <div className="mc-controls"><button type="button" onClick={restart}>{t('Dive again')}</button></div>
      </> : !started ? <>
        <p className="mc-dive-hint"><ArrowDown size={15} aria-hidden="true" /> {t('Deeper zones have harder words, less time and more points.')}</p>
        <div className="mc-controls"><button type="button" className="mc-primary" onClick={start}>{t('Start the dive')}</button></div>
      </> : <>
        <div className={`mc-dive-timer${seconds <= 5 ? ' is-low' : ''}`} role="timer" aria-label={t('{seconds} s', { seconds })}>
          <Timer size={15} aria-hidden="true" />
          <span className="mc-dive-timer-bar"><span style={{ width: `${Math.min(100, (left / (tier.seconds * 1000)) * 100)}%` }} /></span>
          <span className="mc-dive-timer-text">{t('{seconds} s', { seconds })}</span>
        </div>
        <p className="mc-dive-question">{question.kind === 'same'
          ? t('Which word means the same as “{word}”?', { word: question.word })
          : t('Which word means the opposite of “{word}”?', { word: question.word })}</p>
        <div className="mc-dive-options">
          {question.options.map((option) => <button
            key={option}
            type="button"
            disabled={Boolean(picked)}
            className={picked ? (option === question.answer ? 'right' : option === picked ? 'wrong' : '') : ''}
            onClick={() => answer(option)}
          >{option}</button>)}
        </div>
        {picked && <p className="mc-dive-feedback" role="status">{picked === question.answer
          ? t('Down you go.')
          : timedOut ? t('Out of time. You lost an oxygen tank and floated up.')
            : t('Wrong. You lost an oxygen tank and floated up.')}</p>}
        <p className="mc-dive-hint"><ArrowDown size={15} aria-hidden="true" /> {t('Deeper zones have harder words, less time and more points.')}</p>
        <p className="mc-scoreline">{t('This depth is worth {points} CogniPoints.', { points: pointsForZones[deepest] })}</p>
        <div className="mc-controls"><button type="button" onClick={restart}>{t('Start over')}</button></div>
      </>}
    </div>
  </div>;
}
