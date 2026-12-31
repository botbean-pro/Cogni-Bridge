import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, CircleHelp, HeartHandshake, Leaf, Lightbulb, ListChecks, MessagesSquare, Send, X } from "lucide-react";
import { Link } from "react-router-dom";
import { graphologyMissing, measureGraphologyPhoto, readGraphologyPhoto } from "../../../handwritingAnalysis";
import { deletePersonalityReport, sendPersonalityReport } from "../../../personalityReports";
import { a4SheetEnabled, answerChoices, askedLooks, clearPersonality, MAX_SCORE, MIN_SCORE, questions, readPersonality, sameAnswerThroughout, savePersonality, scoreAnswers, studentsSeeHandwriting } from "../../../personalityTest";
import { studentTabPaths } from "../../../routes";
import { loadAssignedMentors } from "../../../studentSensory";
import { HandwritingReadings, HandwritingSource } from "../../shared/HandwritingReadings";
import { TaskProgress } from "./skills/TaskParts";
import "./SkillsCheckPage.css";
import "./PersonalityPage.css";

const answerIcons = { yes: Check, maybe: CircleHelp, no: X };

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
        {answerChoices.map(([choice, value]) => {
          const Icon = answerIcons[choice];
          return <button key={choice} type="button" className="secondary-btn" aria-pressed={answers[index] === value} onClick={() => answer(value)}><Icon size={20} aria-hidden="true" /> {t(`pe_${choice}`)}</button>;
        })}
      </div>
      <button type="button" className="sk-quit" onClick={() => (index ? setIndex(index - 1) : onCancel())}>{t("back")}</button>
    </div>
  );
}

// Something about the sheet that the person knows better than the photo does. `none` is the choice for no answer.
function Ask({ name, none = "pe_notSure", value, onChange, t }) {
  return (
    <label className="pe-ask">
      <span>{t(`pe_${name}`)}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t(none)}</option>
        {askedLooks[name].map((look, index) => <option key={look} value={look}>{t(`pe_${name}${index + 1}`)}</option>)}
      </select>
    </label>
  );
}

// Loops of two heights, joined up like handwriting and standing on the ruled line at y = 78.
const smallLoop = "c14.3 0 26-12.6 26-21.8c0-4.5-3.1-6.2-6.5-6.2c-7.3 0-10.9 7-10.9 15.4c0 7.8 6.5 12.6 17.4 12.6";
const tallLoop = "c15.4 0 28-24.3 28-42.1c0-8.6-3.4-11.9-7-11.9c-7.8 0-11.8 13.5-11.8 29.7c0 15.1 7 24.3 18.8 24.3";
const joinedUpLine = `M12 78${[smallLoop, tallLoop, smallLoop, smallLoop, tallLoop, smallLoop, smallLoop, smallLoop, tallLoop, smallLoop].join("")}c10 0 18-3 26-8`;

// While the photo is read, about ten seconds: a line of writing that keeps writing itself.
function WritingLoader({ t }) {
  const textRef = useRef(null);
  useEffect(() => { textRef.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="sk-card pe-loading">
      <svg viewBox="0 0 330 110" aria-hidden="true">
        <path className="pe-rules" d="M0 22H330M0 50H330M0 78H330M0 106H330" />
        <path className="pe-ink" pathLength="1" d={joinedUpLine} />
        <circle className="pe-nib" r="5" style={{ offsetPath: `path("${joinedUpLine}")` }} />
      </svg>
      <p ref={textRef} tabIndex={-1} role="status">{t("pe_loading")}</p>
    </div>
  );
}

const photoErrors = { none: "pe_photoNone", signedOut: "pe_photoSignIn", limit: "pe_limit", failed: "pe_photoFailed" };

function Writing({ signedIn, shares, onSignIn, onDone, t }) {
  // Shown as available until the server says otherwise: waiting for its answer left this box empty.
  const [missing, setMissing] = useState(false);
  const [pressure, setPressure] = useState("");
  const [size, setSize] = useState("");
  // A photo without an A4 sheet to measure the letters against. It waits for the person to say how tall they are.
  const [unsized, setUnsized] = useState(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const headingRef = useRef(null);
  const canStart = signedIn && !missing;
  useEffect(() => {
    let open = true;
    graphologyMissing().then((result) => { if (open) setMissing(result); });
    return () => { open = false; };
  }, []);
  // The card makes room for the animation and may come back with a message or a question, all at the top.
  useEffect(() => { window.scrollTo({ top: 0 }); }, [reading]);
  useEffect(() => { if (unsized && !reading) headingRef.current?.focus({ preventScroll: true }); }, [unsized, reading]);

  const send = async (photo, knownSize) => {
    setReading(true);
    const { outcome, writing } = await readGraphologyPhoto(photo, { size: knownSize, pressure });
    if (outcome === "read") { onDone(writing); return; }
    // Back to the steps, where the message comes with a way to skip.
    setUnsized(null);
    setError(photoErrors[outcome]);
    setReading(false);
  };
  const choosePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setUnsized(null);
    setReading(true);
    const url = URL.createObjectURL(file);
    let photo;
    try {
      photo = await measureGraphologyPhoto(url);
      if (!photo) setError("pe_short");
    } catch (photoError) {
      console.error("Personality test: no writing found in the photo", photoError);
      setError("pe_photoNone");
    } finally {
      URL.revokeObjectURL(url);
    }
    // With the A4 sheet switched off, the size was asked ahead of the photo.
    if (photo && !a4SheetEnabled) { await send(photo, size || photo.size); return; }
    if (photo?.size) { await send(photo, photo.size); return; }
    if (photo) setUnsized(photo);
    setReading(false);
  };

  if (reading) return <WritingLoader t={t} />;
  const photoInput = canStart && <input ref={fileRef} type="file" accept="image/*" onChange={choosePhoto} hidden />;
  if (unsized) {
    return (
      <div className="sk-card">
        <h2 ref={headingRef} tabIndex={-1} className="pe-heading">{t("pe_sizeTitle")}</h2>
        <p>{t("pe_noSheet")}</p>
        <Ask name="size" value={size} onChange={setSize} t={t} />
        <div className="sk-actions">
          <button type="button" className="primary-btn" onClick={() => send(unsized, size)}>{t("continue")}</button>
          {photoInput}
          <button type="button" className="secondary-btn" onClick={() => fileRef.current?.click()}><Camera size={18} aria-hidden="true" /> {t("pe_otherPhoto")}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="sk-card">
      <h2>{t("pe_writing")}</h2>
      {error && <p className="sk-error" role="alert">{t(error)}</p>}
      {!canStart && <p role="status">{t(missing ? "pe_noBook" : "pe_photoSignIn")}</p>}
      {canStart && (
        <>
          <ol className="pe-steps">
            <li>{t("pe_write1")}</li>
            <li>{t("pe_write2")}</li>
            <li>
              {t(a4SheetEnabled ? "pe_write3A4" : "pe_write3")}
              {!a4SheetEnabled && <Ask name="size" none="pe_sizePhoto" value={size} onChange={setSize} t={t} />}
              <Ask name="pressure" value={pressure} onChange={setPressure} t={t} />
            </li>
            <li>
              {t(a4SheetEnabled ? "pe_write4A4" : "pe_write4")}
              {a4SheetEnabled && <p className="sk-small">{t("pe_sheetNote")}</p>}
            </li>
          </ol>
          <p className="sk-small">{t("pe_photoNote")}</p>
        </>
      )}
      {shares && <p>{t("pe_shareNote")}</p>}
      <div className="sk-actions">
        {photoInput}
        {canStart && <button type="button" className="primary-btn" onClick={() => fileRef.current?.click()}><Camera size={18} aria-hidden="true" /> {t("sk_photo")}</button>}
        {!signedIn && !missing && <button type="button" className="primary-btn" onClick={onSignIn}>{t("signIn")}</button>}
        <button type="button" className={missing ? "primary-btn" : "secondary-btn"} onClick={() => onDone(null)}>{t(missing ? "continue" : "pe_skip")}</button>
      </div>
    </div>
  );
}

const traitIcons = { outgoing: MessagesSquare, kindness: HeartHandshake, organised: ListChecks, calm: Leaf, imagination: Lightbulb };

// The short report: for each trait a dot between two ends that are both fine, and one sentence. No scores, because a
// child reads a number as a mark. The sentence says it all, so screen readers skip the rest.
const Traits = ({ answers, t }) => (
  <ul className="pe-traits">
    {scoreAnswers(answers).map(({ trait, score, band }) => {
      const Icon = traitIcons[trait];
      return (
        <li key={trait}>
          <span className="pe-icon" aria-hidden="true"><Icon size={24} /></span>
          <div>
            <p>{t(`pe_${trait}_${band}`)}</p>
            <div className="pe-scale" aria-hidden="true"><i style={{ "--at": (score - MIN_SCORE) / (MAX_SCORE - MIN_SCORE) }} /></div>
            <p className="pe-ends" aria-hidden="true"><span>{t(`pe_${trait}_opposite`)}</span><span>{t(`pe_${trait}`)}</span></p>
          </div>
        </li>
      );
    })}
  </ul>
);

// The handwriting part of the results, for as long as students see it (studentsSeeHandwriting in personalityTest.js).
function WritingNotes({ writing, skillsCheck, language, t }) {
  const matched = writing.findings.length > 0;
  return (
    <>
      <p>{t(matched ? "pe_evidence" : "pe_noMatch")}</p>
      {matched && <HandwritingReadings list={writing.findings} language={language} t={t} />}
      {writing.uneven && <p>{t("pe_uneven")} {t("pe_writingHard")}</p>}
      <p>{t("pe_dyslexia")}{skillsCheck && <> {t("pe_dyslexiaCheck")} <Link to={studentTabPaths.skills}>{t("sk_title")}</Link></>}</p>
      {matched && <HandwritingSource writing={writing} t={t} />}
    </>
  );
}

// Sends a finished test to the student's mentors and says who has it. Whoever has no mentor yet is told what happens
// instead: every mentor hears that this student needs one, and only the one who adds them can read the results.
function Sharing({ student, result, onSent, t }) {
  const [sending, setSending] = useState(result.sent === false);
  const [mentors, setMentors] = useState(null);
  const send = async () => {
    setSending(true);
    try {
      await sendPersonalityReport(result);
      onSent(result);
    } catch (error) {
      console.error("Personality test: the results didn't reach the mentors", error);
    }
    setSending(false);
  };
  useEffect(() => { if (sending) send(); }, []);
  useEffect(() => {
    if (!result.sent) return undefined;
    let open = true;
    loadAssignedMentors(student)
      .then((rows) => { if (open) setMentors(rows); })
      .catch((error) => console.error("Personality test: the mentors' names didn't load", error));
    return () => { open = false; };
  }, [result.sent]);

  const status = () => {
    if (sending) return t("pe_sending");
    if (!result.sent) return t("pe_notShared");
    if (!mentors) return "";
    return mentors.length ? t("pe_shared", { names: mentors.map((mentor) => mentor.display_name).join(", ") }) : t("pe_noMentor");
  };
  return (
    <div className="pe-sharing">
      <Send size={20} aria-hidden="true" />
      <p role="status">{status()}</p>
      {!sending && !result.sent && <button type="button" className="secondary-btn" onClick={send}>{t("pe_share")}</button>}
    </div>
  );
}

function Results({ student, result, shares, skillsCheck, language, onSent, onAddWriting, onDelete, t }) {
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const { answers, writing } = result;
  const remove = async () => {
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await onDelete();
    } catch (error) {
      console.error("Personality test: the mentors' copy couldn't be deleted", error);
      setDeleteFailed(true);
      setDeleting(false);
    }
  };
  return (
    <>
      <section className="sk-card">
        <h2>{t("pe_you")}</h2>
        {sameAnswerThroughout(answers) && <p className="sk-error">{t("pe_same")}</p>}
        <Traits answers={answers} t={t} />
        <p className="sk-small">{t("pe_youNote")}</p>
      </section>
      {writing && (
        <section className="sk-card">
          <h2>{t("pe_writing")}</h2>
          {/* Without mentors to send them to (demo mode) the notes would have no reader, so they always show there. */}
          {studentsSeeHandwriting || !shares
            ? <WritingNotes writing={writing} skillsCheck={skillsCheck} language={language} t={t} />
            : <p>{t("pe_notesInReport")} {writing.uneven && t("pe_writingHard")}</p>}
        </section>
      )}
      {shares && <Sharing student={student} result={result} onSent={onSent} t={t} />}
      <div className="sk-actions">
        <button type="button" className="primary-btn" onClick={onAddWriting}>{t(writing ? "pe_newPhoto" : "pe_addWriting")}</button>
        <button type="button" className="secondary-btn" disabled={deleting} onClick={remove}>{t("pe_delete")}</button>
      </div>
      {deleteFailed && <p className="sk-error" role="alert">{t("pe_deleteFailed")}</p>}
      {student && !shares && <p className="sk-small">{t("sk_savedHere")}</p>}
    </>
  );
}

// Personality test at /personality: a short questionnaire, then a photo of the person's handwriting, read with a
// graphology book (api/graphology.js). The handwriting never changes a score, because only the questionnaire has
// research behind it. The server reads photos for signed-in people only, unless there are no accounts at all (demo
// mode); `signedIn` is true then. `student` is whose results these are, empty for someone without an account. `shares`
// is true for a student whose mentors get the results, and `skillsCheck` says whether that page is on.
export function PersonalityPage({ student, signedIn, shares, skillsCheck, onSignIn, language, t }) {
  const [result, setResult] = useState(() => readPersonality(student));
  const [step, setStep] = useState(result?.step || "intro");
  const latest = useRef(result);
  const topRef = useRef(null);
  useEffect(() => {
    topRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const keep = (next) => { latest.current = next; savePersonality(student, next); setResult(next); setStep(next.step); };
  // By the time the mentors have them, the person may already be adding a page or have left.
  const markSent = (sentResult) => { if (latest.current === sentResult) keep({ ...sentResult, sent: true }); };
  const remove = async () => {
    if (shares) await deletePersonalityReport(student);
    latest.current = null;
    clearPersonality(student);
    setResult(null);
    setStep("intro");
  };

  return (
    <div className="sk-page pe-page">
      <header ref={topRef} tabIndex={-1}><h1>{t("pe_title")}</h1></header>
      {step === "intro" && (
        <div className="sk-card">
          <p>{t("pe_intro")}</p>
          {shares && <p>{t("pe_shareNote")}</p>}
          <button type="button" className="primary-btn" onClick={() => setStep("questions")}>{t("sk_begin")}</button>
        </div>
      )}
      {step === "questions" && <Questions onDone={(answers) => keep({ answers, writing: null, step: "writing", sent: false })} onCancel={() => setStep("intro")} t={t} />}
      {step === "writing" && <Writing signedIn={signedIn} shares={shares} onSignIn={onSignIn} onDone={(writing) => keep({ ...result, step: "results", ...(writing && { writing, sent: false }) })} t={t} />}
      {step === "results" && <Results student={student} result={result} shares={shares} skillsCheck={skillsCheck} language={language} onSent={markSent} onAddWriting={() => keep({ ...result, step: "writing" })} onDelete={remove} t={t} />}
    </div>
  );
}
