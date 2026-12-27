import React, { useEffect, useMemo, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { namingKind, namingTrial, soundTrials, wordsPerMinute } from "../../../../skillsCheck";
import { languageTags, pictures, soundExamples } from "../../../../skillsCheckContent";
import { speak } from "../../flow/readAloud";
import { TaskIntro, TaskProgress } from "./TaskParts";
import { TimedMarks, useTimedMarks } from "./TimedMarks";

const NAMING_SECONDS = 60;

// The app says every word, and the child only sees pictures, so this tests hearing the sounds rather than reading.
export function SoundsTask({ language, form, onDone, t }) {
  const trials = useMemo(() => soundTrials(language, form), [language, form]);
  const [answers, setAnswers] = useState([]);
  // Same-start questions come first, then same-end ones, each after its own example.
  const [started, setStarted] = useState("");
  const [showWords, setShowWords] = useState(false);
  const shownAt = useRef(0);
  const { kind, word, match, options } = trials[answers.length];
  const running = started === kind;
  const lang = languageTags[language];
  const say = () => speak(`${word}. ${options.join(", ")}.`, { language });
  useEffect(() => {
    if (!running) return;
    shownAt.current = performance.now();
    say();
  }, [running, answers.length]);

  if (!running) {
    return (
      <TaskIntro
        title={t("sk_sounds")}
        help={t(kind === "start" ? "sk_startHelp" : "sk_endHelp")}
        example={(
          <p>{t("sk_practise")} <strong lang={lang}>{soundExamples[language][kind].map((item) => `${pictures[language][item]} ${item}`).join(" + ")}</strong></p>
        )}
        onStart={() => setStarted(kind)}
        t={t}
      />
    );
  }
  const answer = (picked) => {
    const next = [...answers, { correct: picked === match, ms: Math.round(performance.now() - shownAt.current) }];
    if (next.length === trials.length) onDone(next);
    else setAnswers(next);
  };
  return (
    <div className="sk-task">
      <TaskProgress done={answers.length + 1} total={trials.length} t={t} />
      <p className="sk-picture"><span role="img" aria-label={word}>{pictures[language][word]}</span>{showWords && <small lang={lang}>{word}</small>}</p>
      <p className="sk-prompt">{t(kind === "start" ? "sk_sameStart" : "sk_sameEnd")}</p>
      <div className="sk-pictures">
        {options.map((option) => (
          <button key={option} type="button" className="sk-picture" aria-label={option} onClick={() => answer(option)}>
            <span aria-hidden="true">{pictures[language][option]}</span>{showWords && <small lang={lang}>{option}</small>}
          </button>
        ))}
      </div>
      <div className="sk-actions">
        <button type="button" className="secondary-btn" onClick={say}><Volume2 size={18} /> {t("sk_again")}</button>
        {!showWords && <button type="button" className="secondary-btn" onClick={() => setShowWords(true)}>{t("sk_showWords")}</button>}
      </div>
    </div>
  );
}

export function NamingTask({ child, language, form, onDone, t }) {
  const [kind, setKind] = useState(() => namingKind(child, language));
  const { set, items } = useMemo(() => namingTrial(kind, language, form), [kind, language, form]);
  const marks = useTimedMarks(NAMING_SECONDS);
  const lang = kind === "letters" ? languageTags[language] : undefined;

  if (marks.phase === "ready") {
    return (
      <TaskIntro
        title={t("sk_naming")}
        help={t("sk_namingHelp")}
        example={<p className="sk-naming-set" lang={lang}>{set.map((item) => <span key={item}>{item}</span>)}</p>}
        onStart={marks.start}
        t={t}
      >
        {kind === "letters" && <button type="button" className="secondary-btn" onClick={() => setKind("pictures")}>{t("sk_usePictures")}</button>}
      </TaskIntro>
    );
  }
  return (
    <TimedMarks
      marks={marks}
      items={items}
      className="sk-naming"
      lang={lang}
      lastText={t("sk_lastNamed")}
      rateText={t("sk_perMinute", { count: wordsPerMinute(marks.result) })}
      onDone={(result) => onDone({ kind, ...result })}
      t={t}
    />
  );
}
