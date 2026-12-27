import React, { useEffect, useRef, useState } from "react";
import { clearSkillsCheck, mainLanguage, readSkillsCheck, saveSkillsCheck } from "../../../skillsCheck";
import { languageLabelKeys, testLanguages } from "../../../skillsCheckContent";
import { sampleChecks } from "../../../skillsCheckSamples";
import { muteLabels, stopSpeaking } from "../flow/readAloud";
import { AdultQuestions } from "./skills/AdultQuestions";
import { DictationTask } from "./skills/DictationTask";
import { CompareTask, SumsTask } from "./skills/NumberTasks";
import { ReadingTask, WordsTask } from "./skills/ReadingTasks";
import { SkillsSummary } from "./skills/SkillsSummary";
import { NamingTask, SoundsTask } from "./skills/SoundTasks";
import "./SkillsCheckPage.css";

const newChild = { classNumber: 3, taught: ["Hindi", "English"], speaks: ["Hindi"], senses: false, missedSchool: false, unwell: false };
const explanations = [["senses", "sk_senses"], ["missedSchool", "sk_missed"], ["unwell", "sk_unwell"]];

// `lastRound` is the check before this one, if any: a repeat has to cover the same things to confirm them.
function Setup({ child, lastRound, onStart, onSample, t }) {
  const [form, setForm] = useState(child);
  const [tested, setTested] = useState(lastRound ? Object.keys(lastRound.words) : testLanguages);
  const [numbers, setNumbers] = useState(Boolean(lastRound?.compare));
  const [agreed, setAgreed] = useState(false);
  const toggle = (list, language) => (list.includes(language) ? list.filter((item) => item !== language) : testLanguages.filter((item) => item === language || list.includes(item)));
  const box = (label, checked, onChange) => <label className="sk-check" key={label}><input type="checkbox" checked={checked} onChange={onChange} /> <span>{label}</span></label>;
  return (
    <form className="sk-card" onSubmit={(event) => { event.preventDefault(); onStart(form, tested, numbers); }}>
      <h2>{t("sk_about")}</h2>
      <label className="sk-class"><span>{t("class")}</span>
        <select value={form.classNumber} onChange={(event) => setForm({ ...form, classNumber: Number(event.target.value) })}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((number) => <option key={number} value={number}>{number}</option>)}
        </select>
      </label>
      <div className="sk-languages">
        {testLanguages.map((language) => (
          <fieldset key={language}>
            <legend>{t(languageLabelKeys[language])}</legend>
            {box(t("sk_test"), tested.includes(language), () => setTested(toggle(tested, language)))}
            {box(t("sk_taught"), form.taught.includes(language), () => setForm({ ...form, taught: toggle(form.taught, language) }))}
            {box(t("sk_speaks"), form.speaks.includes(language), () => setForm({ ...form, speaks: toggle(form.speaks, language) }))}
          </fieldset>
        ))}
      </div>
      <fieldset>
        <legend>{t("sk_tick")}</legend>
        {explanations.map(([key, labelKey]) => box(t(labelKey), form[key], () => setForm({ ...form, [key]: !form[key] })))}
      </fieldset>
      {box(t("sk_numberGames"), numbers, () => setNumbers(!numbers))}
      {box(t("sk_parentOk"), agreed, () => setAgreed(!agreed))}
      <button type="submit" className="primary-btn" disabled={!agreed || !tested.length}>{t("sk_start")}</button>
      {!lastRound && (
        <div className="sk-samples">
          <h3>{t("sk_examples")}</h3>
          <p>{t("sk_madeUp")}</p>
          <div>{sampleChecks.map((sample) => <button key={sample.id} type="button" className="secondary-btn" onClick={() => onSample(sample)}>{t(sample.labelKey)}</button>)}</div>
        </div>
      )}
    </form>
  );
}

// Demo screening page at /skills-check, off in the live app (see App.jsx). An adult runs it with the child.
// Results stay in this browser, and only the adult's summary shows them.
export function SkillsCheckPage({ t }) {
  const [saved, setSaved] = useState(readSkillsCheck);
  const [sample, setSample] = useState(null);
  const [run, setRun] = useState(null);
  const [settingUp, setSettingUp] = useState(false);
  const topRef = useRef(null);
  const step = run?.steps[run.index];
  const view = run ? `task-${run.index}` : sample ? `sample-${sample.id}` : saved && !settingUp ? "summary" : "setup";

  // Read-aloud must not read the test words out, so labels are silent while a task is open.
  useEffect(() => {
    muteLabels(Boolean(run));
    topRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    return () => { muteLabels(false); stopSpeaking(); };
  }, [view]);

  const start = (child, languages, numbers) => {
    const form = (saved?.rounds.length || 0) % 2;
    const steps = [
      ...languages.flatMap((language) => [["words", language], ["reading", language], ["dictation", language]]),
      ["sounds"], ["naming"], ...(numbers ? [["compare"], ["sums"]] : []), ["adults"],
    ];
    setRun({ child, main: mainLanguage(child, languages), numbers, form, steps, index: 0, round: { at: Date.now(), form } });
  };
  const finishStep = (result) => {
    const [kind, language] = step;
    const round = { ...run.round, [kind]: language ? { ...run.round[kind], [language]: result } : result };
    if (run.index + 1 < run.steps.length) { setRun({ ...run, round, index: run.index + 1 }); return; }
    const check = { child: run.child, rounds: [...(saved?.rounds || []), round] };
    saveSkillsCheck(check);
    setSaved(check);
    setSettingUp(false);
    setRun(null);
  };
  const remove = () => { clearSkillsCheck(); setSaved(null); setSettingUp(false); };

  const task = () => {
    const [kind, language] = step;
    const shared = { onDone: finishStep, form: run.form, classNumber: run.child.classNumber, t };
    if (kind === "words") return <WordsTask key={`words-${language}`} language={language} {...shared} />;
    if (kind === "reading") return <ReadingTask key={`reading-${language}`} language={language} {...shared} />;
    if (kind === "dictation") return <DictationTask key={`dictation-${language}`} language={language} {...shared} />;
    if (kind === "sounds") return <SoundsTask language={run.main} {...shared} />;
    if (kind === "naming") return <NamingTask child={run.child} language={run.main} {...shared} />;
    if (kind === "compare") return <CompareTask {...shared} />;
    if (kind === "sums") return <SumsTask {...shared} />;
    return <AdultQuestions numbers={run.numbers} {...shared} />;
  };

  return (
    <div className="sk-page">
      <header ref={topRef} tabIndex={-1}>
        <h1>{t("sk_title")}</h1>
        {!run && <p>{t("sk_intro")}</p>}
      </header>
      {run && <div className="sk-card">{task()}<button type="button" className="sk-quit" onClick={() => setRun(null)}>{t("cancel")}</button></div>}
      {!run && sample && (
        <div className="sk-card">
          <p className="sk-sample-name"><strong>{t(sample.labelKey)}</strong> · {t("sk_madeUp")}</p>
          <SkillsSummary check={sample.check} t={t} />
          <button type="button" className="secondary-btn" onClick={() => setSample(null)}>{t("back")}</button>
        </div>
      )}
      {view === "summary" && (
        <div className="sk-card">
          <SkillsSummary check={saved} t={t} />
          <p>{t("sk_savedHere")}</p>
          <div className="sk-actions">
            <button type="button" className="primary-btn" onClick={() => setSettingUp(true)}>{t("sk_second")}</button>
            <button type="button" className="secondary-btn" onClick={remove}>{t("sk_delete")}</button>
          </div>
        </div>
      )}
      {view === "setup" && <Setup key={settingUp ? "again" : "new"} child={saved?.child || newChild} lastRound={saved?.rounds[saved.rounds.length - 1]} onStart={start} onSample={(item) => setSample({ ...item, check: item.make() })} t={t} />}
    </div>
  );
}
