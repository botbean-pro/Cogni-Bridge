import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { gamesPlan, readBreakState } from '../../../../breakTimer';
import { breakTips } from '../../BreakLockScreen';

// The games tab runs its own timer (10 minutes of play, then a 20-minute rest) on top of the
// site-wide screen break. Only the games pause: every other page stays open.
export const gamesNotices = { soon: 'mcGamesBreakSoon', over: 'mcGamesBreakOver' };

const TIP_MS = 30 * 1000;

const formatRemaining = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const useSecondTick = () => {
  const [, bump] = useState(0);
  useEffect(() => {
    const interval = window.setInterval(() => bump((count) => count + 1), 1000);
    return () => window.clearInterval(interval);
  }, []);
};

// Play time left, read from the same stored timer as the break, so every open tab agrees.
export function GamesPlayTimer({ studentKey, t }) {
  useSecondTick();
  const { usedSeconds } = readBreakState(studentKey, Date.now(), gamesPlan);
  const left = Math.max(0, gamesPlan.studySeconds - usedSeconds) * 1000;
  // The last minute is marked on the chip, because a game can be open when the warning is due.
  return <span className={`mc-play-timer${left <= 60 * 1000 ? ' mc-play-timer-low' : ''}`} title={t('mcPlayTimeLeft')}>
    <Timer size={15} aria-hidden="true" />
    <span className="mc-play-timer-label">{t('mcPlayTimeLeft')}</span>
    <strong>{formatRemaining(left)}</strong>
  </span>;
}

// Shown in place of the activity list (and of any open game) until the rest is over.
export function GamesBreak({ until, t }) {
  useSecondTick();
  const [skipped, setSkipped] = useState(0);
  const remaining = Math.max(0, until - Date.now());
  // Start on a different idea each break, then show a new one every 30 seconds.
  const tipIndex = (Math.floor(until / 1000) + Math.floor((gamesPlan.breakMs - remaining) / TIP_MS) + skipped) % breakTips.length;
  const { key: tipKey, Icon: TipIcon } = breakTips[tipIndex];

  return <section className="mc-intro mc-games-break">
    <h1>{t('mcGamesBreakTitle')}</h1>
    <p>{t('mcGamesBreakBody')}</p>
    <p className="mc-games-break-count">
      <span>{t('mcGamesBreakBackIn')}</span>
      <strong role="timer" aria-live="off">{formatRemaining(remaining)}</strong>
    </p>
    <div className="mc-games-break-tip">
      <span className="mc-games-break-tip-icon" aria-hidden="true"><TipIcon size={24} /></span>
      <div>
        <span className="mc-games-break-tip-label">{t('breakTryThis')}</span>
        <p>{t(tipKey)}</p>
      </div>
    </div>
    <button type="button" className="mc-primary" onClick={() => setSkipped((count) => count + 1)}>{t('breakAnotherIdea')}</button>
  </section>;
}
