import React, { useEffect, useRef, useState } from "react";
import { Signature } from "lucide-react";
import { useLocation } from "react-router-dom";
import { loadPersonalityReport } from "../../personalityReports";
import { MAX_SCORE, MIN_SCORE, sortFindings, studentsSeeHandwriting } from "../../personalityTest";
import { HandwritingReadings, HandwritingSource } from "../shared/HandwritingReadings";

function FullReport({ report, name, language, t }) {
  const { scores, sameAnswer, writing, finishedAt } = report;
  const matched = writing?.findings.length > 0;
  const { byTrait, others } = sortFindings(writing?.findings || []);
  return <>
    <p>{t("md_prFinished", { date: new Date(finishedAt).toLocaleDateString() })} · {t("md_prQuotes", { name })}</p>
    {sameAnswer && <p><strong>{t("pe_same")}</strong></p>}
    {writing && <p>{t(matched ? "pe_evidence" : "pe_noMatch")} {matched && !studentsSeeHandwriting && t("md_prHidden", { name })}</p>}
    <ul className="mentor-traits">
      {scores.map(({ trait, score, band }) => <li key={trait}>
        <h3>{t(`pe_${trait}`)}</h3>
        <div className="mentor-trait-sides">
          <div>
            {matched && <h4>{t("pe_fromAnswers")}</h4>}
            <p><strong>{t("pe_outOf", { score })}</strong></p>
            <div className="mentor-trait-track" aria-hidden="true"><i style={{ width: `${((score - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * 100}%` }} /></div>
            <p>“{t(`pe_${trait}_${band}`)}”</p>
          </div>
          {matched && <div>
            <h4>{t("pe_fromWriting")}</h4>
            {byTrait[trait].length ? <HandwritingReadings list={byTrait[trait]} arrows language={language} t={t} /> : <p>{t("pe_handNone")}</p>}
          </div>}
        </div>
      </li>)}
    </ul>
    <p className="mentor-history-note">{t("pe_scaleNote")}</p>
    {others.length > 0 && <>
      <h3>{t("pe_more")}</h3>
      <HandwritingReadings list={others} language={language} t={t} />
    </>}
    {writing?.uneven && <p>{t("pe_uneven")}</p>}
    {writing && <p>{t("pe_dyslexia")}</p>}
    {matched && <HandwritingSource writing={writing} t={t} />}
  </>;
}

// A student's personality test (/personality) as their mentors see it: the scores, the sentences the student was shown,
// and what the graphology book says about the handwriting. The handwriting never changes a score.
export function PersonalityReport({ studentId, name, returns, onOpened, language, t }) {
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("loading");
  const cardRef = useRef(null);
  const { hash } = useLocation();

  useEffect(() => {
    let isCurrent = true;
    loadPersonalityReport(studentId)
      .then((loaded) => {
        if (!isCurrent) return;
        setReport(loaded);
        setStatus("ready");
        if (loaded) onOpened(studentId, loaded.finishedAt);
      })
      .catch((loadError) => {
        console.error("Personality report failed:", loadError);
        if (isCurrent) setStatus("failed");
      });
    return () => {
      isCurrent = false;
    };
  }, [studentId, returns]);

  // The notices on the home page link here.
  useEffect(() => {
    if (status !== "loading" && hash === "#personality") cardRef.current?.scrollIntoView();
  }, [status]);

  return <section className="mentor-student-card mentor-personality" id="personality" ref={cardRef}>
    <h2><Signature size={18} aria-hidden="true" /> {t("pe_title")}</h2>
    {status === "loading" && <p className="mentor-history-note" role="status">{t("md_stuLoading")}</p>}
    {status === "failed" && <p className="mentor-history-note" role="alert">{t("md_prFail")}</p>}
    {status === "ready" && !report && <p className="mentor-history-note">{t("md_prNone", { name })}</p>}
    {report && <FullReport report={report} name={name} language={language} t={t} />}
  </section>;
}
