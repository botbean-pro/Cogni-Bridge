// Screen-break timers for signed-in students. The site plan locks the whole app for 5 minutes after
// 30 minutes on screen. The games plan is separate: 10 minutes of play in the Mindful
// Corner, then the games rest for 20 minutes while the rest of the site stays open. State lives in
// localStorage so a reload doesn't skip a break and every open tab shares one timer. Like the rest of
// the demo storage it's a nudge, not a secure lock.

export const sitePlan = {
  prefix: "cognibridge_break_timer",
  studySeconds: 30 * 60,
  warningSeconds: 30 * 60 - 2 * 60,
  breakMs: 5 * 60 * 1000,
};

// Time in the games tab is counted by both plans, so a long session still reaches the site break.
export const gamesPlan = {
  prefix: "cognibridge_games_break",
  studySeconds: 10 * 60,
  warningSeconds: 9 * 60,
  breakMs: 20 * 60 * 1000,
};

export const STUDY_SECONDS = sitePlan.studySeconds;
export const WARNING_SECONDS = sitePlan.warningSeconds;
export const BREAK_MS = sitePlan.breakMs;
// Being away from the site this long already counts as a break, so the timer starts over.
const AWAY_RESET_MS = 5 * 60 * 1000;
// Longest gap a single tick may add, so a throttled background tab or a sleeping laptop isn't counted.
const MAX_TICK_SECONDS = 15;

const storageKey = (studentKey, plan = sitePlan) => `${plan.prefix}:${encodeURIComponent(String(studentKey || "student").toLowerCase())}`;

const emptyState = (now) => ({ usedSeconds: 0, lastActiveAt: now, lockUntil: 0, warned: false });

export function readBreakState(studentKey, now = Date.now(), plan = sitePlan) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(studentKey, plan)) || "null");
    if (!saved || typeof saved !== "object") return emptyState(now);
    return {
      usedSeconds: Math.max(0, Number(saved.usedSeconds) || 0),
      lastActiveAt: Number(saved.lastActiveAt) || now,
      lockUntil: Number(saved.lockUntil) || 0,
      warned: saved.warned === true,
    };
  } catch {
    return emptyState(now);
  }
}

function saveBreakState(studentKey, state, plan = sitePlan) {
  try { localStorage.setItem(storageKey(studentKey, plan), JSON.stringify(state)); }
  catch { /* Storage can be unavailable in private browsing; the timer then lasts for this page only. */ }
}

export const breakStorageKey = storageKey;

// Advances the timer by one tick and returns what happened: "locked" while a break is running,
// "lockStarted" / "breakEnded" / "warning" on those transitions, otherwise "counting" or "idle".
export function tickBreakTimer(studentKey, { visible, now = Date.now(), plan = sitePlan }) {
  const state = readBreakState(studentKey, now, plan);
  if (state.lockUntil > now) return { event: "locked", lockUntil: state.lockUntil };
  if (state.lockUntil) {
    saveBreakState(studentKey, emptyState(now), plan);
    return { event: "breakEnded", lockUntil: 0 };
  }
  if (!visible) return { event: "idle", lockUntil: 0 };

  const gap = now - state.lastActiveAt;
  const next = gap > AWAY_RESET_MS
    ? emptyState(now)
    : { ...state, usedSeconds: state.usedSeconds + Math.min(MAX_TICK_SECONDS, Math.max(0, gap / 1000)), lastActiveAt: now };

  if (next.usedSeconds >= plan.studySeconds) {
    const lockUntil = now + plan.breakMs;
    saveBreakState(studentKey, { usedSeconds: 0, lastActiveAt: now, lockUntil, warned: false }, plan);
    return { event: "lockStarted", lockUntil };
  }
  let event = "counting";
  if (next.usedSeconds >= plan.warningSeconds && !next.warned) {
    next.warned = true;
    event = "warning";
  }
  saveBreakState(studentKey, next, plan);
  return { event, lockUntil: 0 };
}
