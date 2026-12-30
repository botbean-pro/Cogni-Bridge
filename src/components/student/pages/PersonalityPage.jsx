import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Camera } from "lucide-react";
import { Link } from "react-router-dom";
import { graphologyMissing, readGraphologyPhoto } from "../../../handwritingAnalysis";
import { answerKeys, askedLooks, clearPersonality, MAX_SCORE, MIN_SCORE, questions, readPersonality, sameAnswerThroughout, savePersonality, scoreAnswers, sortFindings } from "../../../personalityTest";
import { studentTabPaths } from "../../../routes";
import { TaskProgress } from "./skills/TaskParts";
import "./SkillsCheckPage.css";
import "./PersonalityPage.css";

function Questions({ onDone, onCancel, t }) {
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const lineRef = useRef(null);
  // The buttons stay put between questions, so move focus to the new line for screen readers.
  useEffect(() => { if (index || answers.length) lineRef.current?.focus({ preventScroll: true }); }, [index]);
  const answer = (value) => {
    const next = [...answers];
    next[index] = value;
    setAnswers(next);
    if (index + 1 < questions.length) setIndex(index + 1);
    else onDone(next);
  };
  return (
    <div className="sk-card">
      <TaskProgress done={index + 1} total={questions.length} t={t} />
      <p>{t("pe_help")}</p>
      <h2 ref={lineRef} tabIndex={-1} className="pe-line">{t(questions[index].key)}</h2>
      <div className="pe-answers" role="group" aria-label={t(questions[index].key)}>
        {answerKeys.map((key, position) => (
          <button key={key} type="button" className="secondary-btn" aria-pressed={answers[index] === position + 1} onClick={() => answer(position + 1)}>{t(key)}</button>
        ))}
      </div>
      <button type="button" className="sk-quit" onClick={() => (index ? setIndex(index - 1) : onCancel())}>{t("back")}</button>
    </div>
  );
}

// Two things about the sheet that the person knows better than a photo does.
function Ask({ name, none, value, onChange, t }) {
  return (
    <label>
      <span>{t(`pe_${name}`)}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t(none)}</option>
        {askedLooks[name].map((look, index) => <option key={look} value={look}>{t(`pe_${name}${index + 1}`)}</option>)}
      </select>
    </label>
  );
}

const photoErrors = { short: "pe_short", signedOut: "pe_photoSignIn", limit: "pe_limit", failed: "pe_photoFailed" };

function Writing({ signedIn, onSignIn, onDone, t }) {
  // Shown as available until the server says otherwise: waiting for its answer left this box empty.
  const [missing, setMissing] = useState(false);
  const [size, setSize] = useState("");
  const [pressure, setPressure] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const canStart = signedIn && !missing;
  useEffect(() => {
    let open = true;
    graphologyMissing().then((result) => { if (open) setMissing(result); });
    return () => { open = false; };
  }, []);

  const readPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setReading(true);
    const url = URL.createObjectURL(file);
    try {
      const { outcome, writing } = await readGraphologyPhoto(url, { size, pressure });
      if (outcome === "read") { onDone(writing); return; }
      setError(photoErrors[outcome]);
    } catch (photoError) {
      console.error("Personality test: no writing found in the photo", photoError);
      setError("pe_photoNone");
    } finally {
      URL.revokeObjectURL(url);
    }
    setReading(false);
  };

  return (
    <div className="sk-card">
      <h2>{t("pe_writing")}</h2>
      {!canStart && <p role="status">{t(missing ? "pe_noBook" : "pe_photoSignIn")}</p>}
      {canStart && (
        <>
          <ol className="pe-steps">
            <li>{t("pe_write1")}</li>
            <li>{t("pe_write2")}</li>
            <li>
              {t("pe_write3")}
              <Ask name="size" none="pe_sizePhoto" value={size} onChange={setSize} t={t} />
              <Ask name="pressure" none="pe_notSure" value={pressure} onChange={setPressure} t={t} />
            </li>
            <li>{t("pe_write4")}</li>
          </ol>
          <p className="sk-small">{t("pe_photoNote")}</p>
        </>
      )}
      {error && <p className="sk-error" role="alert">{t(error)}</p>}
      {reading
        ? <p role="status">{t("sk_photoReading")}</p>
        : (
          <div className="sk-actions">
            {canStart && <input ref={fileRef} type="file" accept="image/*" onChange={readPhoto} hidden />}
            {canStart && <button type="button" className="primary-btn" onClick={() => fileRef.current?.click()}><Camera size={18} aria-hidden="true" /> {t("sk_photo")}</button>}
            {!signedIn && !missing && <button type="button" className="primary-btn" onClick={onSignIn}>{t("signIn")}</button>}
            <button type="button" className={missing ? "primary-btn" : "secondary-btn"} onClick={() => onDone(null)}>{t(missing ? "continue" : "pe_skip")}</button>
          </div>
        )}
    </div>
  );
}

// What the book says about each look, with an arrow for a reading that points to more or less of a trait. The book
// comes in English and Hindi; the other languages show the English.
function Readings({ list, language, t }) {
  const hindi = language === "Hindi";
  return (
    <ul className="pe-readings">
      {list.map((finding) => {
        const { feature, look, meaning } = hindi ? finding.hi : finding;
        const Arrow = finding.points === "up" ? ArrowUp : ArrowDown;
        return (
          <li key={finding.id}>
            {finding.points && <Arrow size={18} role="img" aria-label={t(finding.points === "up" ? "pe_handUp" : "pe_handDown")} />}
            <div>
              <p lang={hindi ? "hi" : "en"}>{meaning}</p>
              <p className="sk-small"><span lang={hindi ? "hi" : "en"}>{feature}: {look}</span> · <span className="pe-nowrap">{t("pe_page", { n: finding.page })}</span></p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Results({ result, saved, skillsCheck, language, onAddWriting, onDelete, t }) {
  const { answers, writing } = result;
  const matched = writing?.findings.length > 0;
  const { byTrait, others } = sortFindings(writing?.findings || []);
  return (
    <>
      <section className="sk-card">
        {sameAnswerThroughout(answers) && <p className="sk-error">{t("pe_same")}</p>}
        {writing && <p>{t(matched ? "pe_evidence" : "pe_noMatch")}</p>}
        <ul className="pe-traits">
          {scoreAnswers(answers).map(({ trait, score, band }) => (
            <li key={trait}>
              <h2>{t(`pe_${trait}`)}</h2>
              <div className="pe-sides">
                <div>
                  {matched && <h3>{t("pe_fromAnswers")}</h3>}
                  <p className="pe-score">{t("pe_outOf", { score })}</p>
                  <div className="pe-track" aria-hidden="true"><i style={{ width: `${((score - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * 100}%` }} /></div>
                  <p>{t(band === "mid" ? "pe_mid" : `pe_${trait}_${band}`)}</p>
                </div>
                {matched && (
                  <div>
                    <h3>{t("pe_fromWriting")}</h3>
                    {byTrait[trait].length ? <Readings list={byTrait[trait]} language={language} t={t} /> : <p>{t("pe_handNone")}</p>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="sk-small">{t("pe_scaleNote")}</p>
      </section>
      {writing && (
        <section className="sk-card">
          {others.length > 0 && <h2>{t("pe_more")}</h2>}
          {others.length > 0 && <Readings list={others} language={language} t={t} />}
          {writing.uneven && <p>{t("pe_uneven")}</p>}
          <p>{t("pe_dyslexia")}{skillsCheck && <> {t("pe_dyslexiaCheck")} <Link to={studentTabPaths.skills}>{t("sk_title")}</Link></>}</p>
          {matched && <p className="sk-small">{t("pe_source", { title: writing.title, author: writing.author })} {!writing.reviewed && t("pe_unchecked")}</p>}
        </section>
      )}
      <div className="sk-actions">
        <button type="button" className="primary-btn" onClick={onAddWriting}>{t(writing ? "pe_newPhoto" : "pe_addWriting")}</button>
        <button type="button" className="secondary-btn" onClick={onDelete}>{t("pe_delete")}</button>
      </div>
      {saved && <p className="sk-small">{t("sk_savedHere")}</p>}
    </>
  );
}

// Personality test at /personality: a standard questionnaire, then a photo of the person's handwriting, read with a
// graphology book (api/graphology.js). The results stand side by side, but the handwriting never changes a score,
// because only the questionnaire has research behind it. The server reads photos for signed-in people only, unless
// there are no accounts at all (demo mode); `signedIn` is true then. `student` is whose results these are, empty for
// someone without an account, and `skillsCheck` says whether that page is on.
export function PersonalityPage({ student, signedIn, skillsCheck, onSignIn, language, t }) {
  const [result, setResult] = useState(() => readPersonality(student));
  const [step, setStep] = useState(result?.step || "intro");
  const topRef = useRef(null);
  useEffect(() => {
    topRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const keep = (next) => { savePersonality(student, next); setResult(next); setStep(next.step); };
  const remove = () => { clearPersonality(student); setResult(null); setStep("intro"); };

  return (
    <div className="sk-page pe-page">
      <header ref={topRef} tabIndex={-1}><h1>{t("pe_title")}</h1></header>
      {step === "intro" && (
        <div className="sk-card">
          <p>{t("pe_intro")}</p>
          <button type="button" className="primary-btn" onClick={() => setStep("questions")}>{t("sk_begin")}</button>
        </div>
      )}
      {step === "questions" && <Questions onDone={(answers) => keep({ answers, writing: null, step: "writing" })} onCancel={() => setStep("intro")} t={t} />}
      {step === "writing" && <Writing signedIn={signedIn} onSignIn={onSignIn} onDone={(writing) => keep({ ...result, writing: writing || result.writing, step: "results" })} t={t} />}
      {step === "results" && <Results result={result} saved={Boolean(student)} skillsCheck={skillsCheck} language={language} onAddWriting={() => keep({ ...result, step: "writing" })} onDelete={remove} t={t} />}
    </div>
  );
}
