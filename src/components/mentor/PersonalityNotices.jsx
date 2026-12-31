import React, { useEffect, useState } from "react";
import { ChevronRight, Signature, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { setMyStudent } from "../../mentorContent";
import { loadPersonalityNotices } from "../../personalityReports";
import { mentorStudentPath } from "../../routes";

const POLL_MS = 30000;
const seenStorageKey = (mentorId) => `cognibridge_mentor_personality_seen:${mentorId}`;
const noticeKey = (notice) => `${notice.is_mine ? "report" : "waiting"}:${notice.student_id}`;

// Which finished personality tests this mentor still has to hear about: every student who has no mentor, and new
// results from their own students. A student without a mentor counts until the mentor has been on the home page, a
// result until the mentor has opened it. A test done again counts again.
export function usePersonalityNotices(mentorId, onHomePage) {
  const [notices, setNotices] = useState([]);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(seenStorageKey(mentorId))) || {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!mentorId) return undefined;
    let isCurrent = true;
    const refresh = () => loadPersonalityNotices()
      .then((rows) => { if (isCurrent) { setNotices(rows || []); setFailed(false); } })
      .catch((error) => {
        console.error("Loading personality test notices failed:", error);
        if (isCurrent) setFailed(true);
      });
    refresh();
    const interval = window.setInterval(refresh, POLL_MS);
    return () => {
      isCurrent = false;
      window.clearInterval(interval);
    };
  }, [mentorId, version]);

  const markSeen = (entries) => setSeen((current) => {
    const next = { ...current, ...Object.fromEntries(entries.map((entry) => [noticeKey(entry), Date.parse(entry.finished_at)])) };
    try {
      localStorage.setItem(seenStorageKey(mentorId), JSON.stringify(next));
    } catch {
      // The badge just comes back after a reload if browser storage is unavailable.
    }
    return next;
  });
  const isNew = (notice) => !(seen[noticeKey(notice)] >= Date.parse(notice.finished_at));

  const waiting = notices.filter((notice) => !notice.is_mine);
  const results = notices.filter((notice) => notice.is_mine && isNew(notice));
  const newWaiting = waiting.filter(isNew);
  useEffect(() => {
    if (onHomePage && newWaiting.length) markSeen(newWaiting);
  }, [onHomePage, notices]);

  return {
    waiting,
    results,
    failed: failed && !notices.length,
    unreadCount: results.length + (onHomePage ? 0 : newWaiting.length),
    markOpened: (studentId, finishedAt) => markSeen([{ student_id: studentId, finished_at: finishedAt, is_mine: true }]),
    reload: () => setVersion((current) => current + 1),
  };
}

const NoticeRow = ({ notice, children, t }) => (
  <li>
    <span className="mentor-leaderboard-avatar" aria-hidden="true">{notice.display_name.charAt(0).toUpperCase()}</span>
    <p><strong>{notice.display_name}</strong><small>{t("md_prFinished", { date: new Date(notice.finished_at).toLocaleDateString() })}</small></p>
    {children}
  </li>
);

// Top of the mentor's home page. Whoever adds a student without a mentor goes straight to that student's results,
// which nobody but the student could read until then.
export function PersonalityNotices({ personality, onAdded, t }) {
  const { waiting, results, failed } = personality;
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const open = (notice) => navigate(`${mentorStudentPath(notice.student_id)}#personality`);
  const add = async (notice) => {
    setSavingId(notice.student_id);
    setError("");
    try {
      await setMyStudent(notice.student_id, true);
      onAdded();
      open(notice);
    } catch (saveError) {
      console.error("Adding a student from a notice failed:", saveError);
      setError(t(saveError.fullStudent ? "md_setFull" : "md_setSaveFail"));
      setSavingId(null);
    }
  };

  return <>
    {failed && <p className="error-popup" role="alert">{t("md_prFail")}</p>}
    {waiting.length > 0 && <section className="mentor-student-card mentor-notice">
      <h2><UserPlus size={18} aria-hidden="true" /> {t("md_prWaiting")}</h2>
      <p>{t("md_prWaitingNote")}</p>
      {error && <p className="error-popup" role="alert">{error}</p>}
      <ul>{waiting.map((notice) => <NoticeRow key={notice.student_id} notice={notice} t={t}>
        <button type="button" className="mentor-student-toggle active" aria-label={t("md_prAddFor", { name: notice.display_name })} disabled={savingId !== null} onClick={() => add(notice)}>{t("md_setAdd")}</button>
      </NoticeRow>)}</ul>
    </section>}
    {results.length > 0 && <section className="mentor-student-card mentor-notice">
      <h2><Signature size={18} aria-hidden="true" /> {t("md_prNew")}</h2>
      <ul>{results.map((notice) => <NoticeRow key={notice.student_id} notice={notice} t={t}>
        <button type="button" className="mentor-profile-link" aria-label={t("md_stuViewFor", { name: notice.display_name })} onClick={() => open(notice)}>{t("md_stuView")} <ChevronRight size={16} aria-hidden="true" /></button>
      </NoticeRow>)}</ul>
    </section>}
  </>;
}
