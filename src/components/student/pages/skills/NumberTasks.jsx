import React, { useEffect, useMemo, useRef, useState } from "react";
import { compareTrials, nextSum } from "../../../../skillsCheck";
import { TaskIntro, TaskProgress } from "./TaskParts";

const SUM_SECONDS = 45;

export function CompareTask({ classNumber, onDone, t }) {
  const trials = useMemo(() => compareTrials(classNumber), [classNumber]);
  const [answers, setAnswers] = useState(null);
  const shownAt = useRef(0);
  const index = answers?.length ?? 0;
  useEffect(() => { shownAt.current = performance.now(); }, [index, answers === null]);

  if (!answers) return <TaskIntro title={t("sk_compare")} help={t("sk_compareHelp")} onStart={() => setAnswers([])} t={t} />;
  const { left, right } = trials[index];
  const answer = (picked) => {
    const next = [...answers, { correct: picked === Math.max(left, right), ms: Math.round(performance.now() - shownAt.current) }];
    if (next.length === trials.length) onDone(next);
    else setAnswers(next);
  };
  return (
    <div className="sk-task">
      <TaskProgress done={index + 1} total={trials.length} t={t} />
      <p className="sk-prompt">{t("sk_compare")}</p>
      <div className="sk-choices sk-numbers">
        {[left, right].map((number, side) => <button key={`${index}-${side}`} type="button" className="secondary-btn" onClick={() => answer(number)}>{number}</button>)}
      </div>
    </div>
  );
}

export function SumsTask({ classNumber, onDone, t }) {
  const [sum, setSum] = useState(null);
  const [correct, setCorrect] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(SUM_SECONDS);
  const correctRef = useRef(0);
  const running = sum !== null;
  useEffect(() => {
    if (!running) return undefined;
    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      const left = Math.ceil(SUM_SECONDS - (performance.now() - startedAt) / 1000);
      setSecondsLeft(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(timer);
        onDone({ correct: correctRef.current, seconds: SUM_SECONDS });
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!sum) return <TaskIntro title={t("sk_sums")} help={t("sk_sumsHelp")} onStart={() => setSum(nextSum(classNumber))} t={t} />;
  const answer = (value) => {
    if (value === sum.answer) { correctRef.current = correct + 1; setCorrect(correct + 1); }
    setSum(nextSum(classNumber));
  };
  return (
    <div className="sk-task">
      <p className="sk-progress"><strong>{t("sk_seconds", { count: secondsLeft })}</strong></p>
      <p className="sk-word">{sum.text}</p>
      <div className="sk-choices sk-numbers">
        {sum.options.map((value) => <button key={value} type="button" className="secondary-btn" onClick={() => answer(value)}>{value}</button>)}
      </div>
    </div>
  );
}
