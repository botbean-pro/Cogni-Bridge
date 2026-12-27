import React, { useEffect, useRef, useState } from "react";
import { Square } from "lucide-react";
import { classNames } from "../../../../constants";

// Reading aloud and quick naming are marked the same way: the adult taps what the child misses, presses Stop (or the
// time runs out), then taps the last one the child got to.
export function useTimedMarks(limit) {
  // ready → running → last (tap the last one) → check
  const [phase, setPhase] = useState("ready");
  const [missed, setMissed] = useState([]);
  const [last, setLast] = useState(-1);
  const [secondsLeft, setSecondsLeft] = useState(limit);
  const startedAt = useRef(0);
  const seconds = useRef(limit);

  const start = () => { startedAt.current = performance.now(); setPhase("running"); };
  const stop = () => {
    seconds.current = Math.min(limit, (performance.now() - startedAt.current) / 1000);
    setPhase("last");
  };
  useEffect(() => {
    if (phase !== "running") return undefined;
    const timer = window.setInterval(() => {
      const left = Math.ceil(limit - (performance.now() - startedAt.current) / 1000);
      setSecondsLeft(Math.max(0, left));
      if (left <= 0) stop();
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase]);

  const fill = (marks) => { setMissed(marks.missed); setLast(marks.last); setPhase("check"); };
  const tap = (index) => {
    if (phase === "last") fill({ last: index, missed: missed.filter((item) => item <= index) });
    else if (phase === "check" && index > last) setLast(index);
    else setMissed(missed.includes(index) ? missed.filter((item) => item !== index) : [...missed, index]);
  };
  return { phase, secondsLeft, start, stop, fill, tap, result: { last, missed, seconds: seconds.current } };
}

export function TimedMarks({ marks, items, className, lang, lastText, rateText, waiting = false, onDone, t }) {
  const { phase, result } = marks;
  return (
    <div className="sk-task">
      <div className="sk-task-bar">
        {phase === "running" && <><strong>{t("sk_seconds", { count: marks.secondsLeft })}</strong><button type="button" className="primary-btn" onClick={marks.stop}><Square size={16} /> {t("stop")}</button></>}
        {phase === "last" && <p role="status">{lastText}</p>}
        {phase === "check" && <><p role="status">{t("sk_fixMarks")} <strong>{rateText}</strong></p><button type="button" className="primary-btn" onClick={() => onDone(result)}>{t("continue")}</button></>}
      </div>
      <div className={className} lang={lang}>
        {items.map((item, index) => (
          <button
            key={index}
            type="button"
            disabled={waiting}
            className={classNames("sk-mark", result.missed.includes(index) && "is-missed", phase === "check" && index > result.last && "is-unread")}
            aria-pressed={result.missed.includes(index)}
            onClick={() => marks.tap(index)}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}
