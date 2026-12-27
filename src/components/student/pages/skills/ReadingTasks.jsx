import React, { useEffect, useMemo, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { alignTranscript, passageWords, wordTrials, wordsPerMinute } from "../../../../skillsCheck";
import { languageLabelKeys, languageTags } from "../../../../skillsCheckContent";
import { muteLabels } from "../../flow/readAloud";
import { useVoiceInput, voiceInputSupported } from "../../flow/useVoiceInput";
import { TaskIntro, TaskProgress } from "./TaskParts";
import { TimedMarks, useTimedMarks } from "./TimedMarks";

const READING_SECONDS = 60;

export function WordsTask({ language, form, onDone, t }) {
  const trials = useMemo(() => wordTrials(language, form), [language, form]);
  const [answers, setAnswers] = useState(null);
  const shownAt = useRef(0);
  const index = answers?.length ?? 0;
  useEffect(() => { shownAt.current = performance.now(); }, [index, answers === null]);

  if (!answers) return <TaskIntro title={t("sk_words")} help={t("sk_wordsHelp", { language: t(languageLabelKeys[language]) })} onStart={() => setAnswers([])} t={t} />;
  const trial = trials[index];
  const answer = (said) => {
    const next = [...answers, { ...trial, said, ms: Math.round(performance.now() - shownAt.current) }];
    if (next.length === trials.length) onDone(next);
    else setAnswers(next);
  };
  return (
    <div className="sk-task">
      <TaskProgress done={index + 1} total={trials.length} t={t} />
      <p className="sk-word" lang={languageTags[language]}>{trial.text}</p>
      <div className="sk-choices">
        <button type="button" className="secondary-btn" onClick={() => answer(true)}>{t("sk_real")}</button>
        <button type="button" className="secondary-btn" onClick={() => answer(false)}>{t("sk_made")}</button>
      </div>
    </div>
  );
}

// "Let the app listen" fills in the same marks from the recording, so the adult always has the last say.
export function ReadingTask({ language, form, onDone, t }) {
  const words = useMemo(() => passageWords(language, form), [language, form]);
  const marks = useTimedMarks(READING_SECONDS);
  const { phase } = marks;
  const [listening, setListening] = useState(false);
  const voice = useVoiceInput({
    language,
    onText: (text) => {
      const heard = alignTranscript(words, text);
      if (heard.last >= 0) marks.fill(heard);
    },
  });

  // The recorder switches read-aloud back on when it stops; keep it off so it can't read the passage to the child.
  useEffect(() => { muteLabels(true); }, [voice.status]);
  useEffect(() => {
    if (!listening || phase !== "ready") return;
    if (voice.status === "recording") marks.start();
    else if (voice.error) setListening(false);
  }, [voice.status, voice.error]);
  useEffect(() => { if (phase === "last" && voice.status === "recording") voice.toggle(); }, [phase]);

  if (phase === "ready") {
    return (
      <TaskIntro title={t("sk_read")} help={t("sk_readHelp", { language: t(languageLabelKeys[language]) })} onStart={marks.start} t={t}>
        {voiceInputSupported && (
          <div className="sk-listen">
            <button type="button" className="secondary-btn" disabled={voice.status !== "idle"} onClick={() => { setListening(true); voice.toggle(); }}><Mic size={18} /> {t("sk_listen")}</button>
            <small>{t("sk_listenNote")}</small>
            {voice.error && <p className="sk-error" role="alert">{t("sk_listenFailed")}</p>}
          </div>
        )}
      </TaskIntro>
    );
  }
  const waiting = phase === "last" && voice.status === "transcribing";
  return (
    <TimedMarks
      marks={marks}
      items={words}
      className="sk-passage"
      lang={languageTags[language]}
      waiting={waiting}
      lastText={t(waiting ? "voiceInputTranscribing" : voice.error ? "sk_listenFailed" : "sk_lastWord")}
      rateText={t("sk_wpm", { count: wordsPerMinute(marks.result) })}
      onDone={onDone}
      t={t}
    />
  );
}
