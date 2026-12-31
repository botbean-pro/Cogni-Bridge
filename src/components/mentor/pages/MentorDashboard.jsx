import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine,
  Award,
  CalendarDays,
  ChevronRight,
  Clock3,
  Ellipsis,
  Settings,
  Video,
  Eye,
  Trash2,
  FileText,
  Home,
  Heart,
  LogOut,
  MessageCircle,
  Plus,
  TrendingUp,
  Upload,
  Accessibility,
  Users,
  Trophy,
  BadgeCheck,
  Gift,
  Lightbulb,
  LoaderCircle,
  X,
} from "lucide-react";
import { formatSession, getSessionSubjectLabel, readStudents, subjects } from "../../../constants";
import { loadMentorParentMessages } from "../../../parentPortal";
import { calculateStudentStats, formatLearningTime, readStudentActivities } from "../../../studentActivity";
import { LogoImage } from "../../Brand";
import { ScreenTimeSummary } from "../../shared/ScreenTimeSummary";
import { loadScreenTime, readLocalScreenTime } from "../../../screenTime";
import { SessionStudents } from "../SessionStudents";
import { MentorStudentPage } from "./MentorStudentPage";
import { HandwritingFindings } from "../HandwritingFindings";
import { PersonalityNotices, usePersonalityNotices } from "../PersonalityNotices";
import { useRefreshOnReturn } from "../useRefreshOnReturn";
import { MentorParentChat } from "../MentorParentChat";
import { usePageTitle } from "../../../pageTitle";
import { useActiveTabInView } from "../../../useRailScroll";
import { RailMoreSheet } from "../../shared/RailMoreSheet";
import { mentorStudentPath, parseMentorStudentPath } from "../../../routes";
import { deletePrivateSession, loadMentorPrivateSessions } from "../../../privateSessions";
import { DEMO_MENTOR_ID, createMeetLink, listStudentsForMentor, loadMentorLearningActivity, loadMentorLeaderboard, loadMentorName, loadSupportIdeas, setMyStudent } from "../../../mentorContent";
import {
  claimMentorReward,
  hasMentorClaim,
  mentorPointsLeft,
  mentorRewardById,
  mentorRewardCatalog,
  mentorRankFor,
  pointsToNextMentorRank,
  readMentorRewards,
  settleAutomaticMentorRewards,
} from "../../../mentorRewards";
import { supabase, supabaseConfigured } from "../../../supabaseClient";
import { MENTOR_EMAIL } from "../../../constants";
import { certificateReference, renderCertificatePng } from "../../../mentorCertificate";
import {
  loadMentorCheckins,
  markMentorNotificationViewed,
  respondToMentorRequest,
} from "../../../studentSensory";

// `unread` holds the number on each tab's badge.
function MentorNavigation({ tab, setTab, mentorId, mentorName, unread, accessibilityOpen, onToggleAccessibility, onBack, t }) {
  const items = [
    ["overview", Home, t("onlyUpcomingSessions")],
    ["performance", TrendingUp, t("md_perfNav")],
    ["leaderboard", Trophy, t("md_lbNav")],
    ["schedule", CalendarDays, t("mentorScheduleNav")],
    ["notes", FileText, t("mentorNotesNav")],
    ...(mentorId ? [["sensory", Heart, t("sensoryRequests")], ["messages", MessageCircle, t("md_parentNav")]] : []),
    ["settings", Settings, t("settings")],
  ];
  usePageTitle(t("pt_mentor"), items.find(([key]) => key === tab)?.[2]);
  useActiveTabInView(tab);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { setMoreOpen(false); }, [tab]);
  // The phone bar keeps four tabs (the ones with unread badges first); the rest sit behind "More".
  const barFirst = ["overview", "schedule", "sensory", "messages"];
  const barKeys = new Set([...items.filter(([key]) => barFirst.includes(key)), ...items.filter(([key]) => !barFirst.includes(key))].slice(0, 4).map(([key]) => key));
  const moreTabs = items.filter(([key]) => !barKeys.has(key));
  const moreActive = moreTabs.some(([key]) => key === tab);
  const name = mentorName || "Priya Sharma";

  return (<>
    <aside className="mentor-nav has-more">
      <div className="mentor-rail-brand">
        <span className="mentor-rail-logo"><LogoImage size={42} /></span>
        <span className="mentor-rail-brand-copy"><strong>{t("brandName")}</strong><small>{t("md_space")}</small></span>
      </div>
      {items.map(([key, Icon, label]) => (
        <button
          key={key}
          className={`${tab === key ? "active" : ""}${barKeys.has(key) ? "" : " mentor-secondary"}`}
          aria-current={tab === key ? "page" : undefined}
          title={label}
          onClick={() => setTab(key)}
        >
          <Icon size={19} /><span className="mentor-nav-label">{label}</span>{unread[key] > 0 && <span className="mentor-notification-count">{unread[key]}</span>}
        </button>
      ))}
      <button type="button" className={`mentor-more${moreActive || moreOpen ? " active" : ""}`} onClick={() => setMoreOpen((open) => !open)} aria-haspopup="dialog" aria-expanded={moreOpen} title={t("more")}>
        <Ellipsis size={19} /><span className="mentor-nav-label">{t("more")}</span>
      </button>
      <div className="mentor-rail-footer">
        <button type="button" data-accessibility-toggle aria-label={t("openAccessibility")} aria-expanded={accessibilityOpen} title={t("accessibility")} onClick={onToggleAccessibility}>
          <Accessibility size={19} /><span className="mentor-nav-label">{t("accessibility")}</span>
        </button>
        <button type="button" className="mentor-rail-logout" aria-label={t("mentorLogout")} title={t("mentorLogout")} onClick={onBack}>
          <span className="mentor-avatar-small">{name.charAt(0).toUpperCase()}</span><span className="mentor-nav-label">{name}</span><LogOut size={16} className="mentor-logout-icon" />
        </button>
      </div>
    </aside>
    <RailMoreSheet
      open={moreOpen}
      onClose={() => setMoreOpen(false)}
      ariaLabel={t("more")}
      returnFocus=".mentor-more"
      name={name}
      tabs={moreTabs.map(([key, Icon, label]) => ({ key, Icon, label, active: tab === key, onSelect: () => setTab(key) }))}
      actions={[
        { key: "accessibility", Icon: Accessibility, label: t("accessibility"), onSelect: onToggleAccessibility, accessibilityToggle: true },
        { key: "logout", Icon: LogOut, label: t("mentorLogout"), onSelect: onBack, danger: true },
      ]}
    />
  </>);
}

// The signed-in mentor's name; empty in demo mode, where the rail keeps the demo mentor's name.
function useMentorName(mentorId) {
  const [name, setName] = useState("");
  useEffect(() => {
    if (!mentorId) return undefined;
    let isCurrent = true;
    loadMentorName(mentorId)
      .then((value) => { if (isCurrent) setName(value); })
      .catch((loadError) => console.error("Loading the mentor's name failed:", loadError));
    return () => {
      isCurrent = false;
    };
  }, [mentorId]);
  return name;
}

// Loads shared check-ins for the mentor's assigned students; refreshes every 30s
// so the nav badge stays current. Postgres RLS decides what the mentor can see.
function useMentorSupport(mentorId, t) {
  const [checkins, setCheckins] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [students, setStudents] = useState([]);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!mentorId) return undefined;
    let isCurrent = true;
    const refresh = () => loadMentorCheckins(mentorId)
      .then((result) => {
        if (!isCurrent) return;
        setCheckins(result.checkins);
        setNotifications(result.notifications);
        setStudents(result.students);
        setError("");
      })
      .catch(() => {
        if (isCurrent) setError(t("md_loadFail"));
      });
    refresh();
    const interval = window.setInterval(refresh, 30000);
    return () => {
      isCurrent = false;
      window.clearInterval(interval);
    };
  }, [mentorId, version]);

  const patchNotification = (id, changes) => setNotifications((current) => current.map((item) => (
    item.id === id ? { ...item, ...changes } : item
  )));

  const markAllViewed = async () => {
    const now = new Date().toISOString();
    const unreadNotifications = notifications.filter((item) => !item.viewed_at);
    const results = await Promise.allSettled(unreadNotifications.map((item) => (
      markMentorNotificationViewed(mentorId, item.id)
    )));
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        patchNotification(unreadNotifications[index].id, { viewed_at: now });
      }
    });
    if (results.some((result) => result.status === "rejected")) {
      setError(t("md_viewedFail"));
    }
  };

  const respond = async (notificationId, message, addressed) => {
    try {
      await respondToMentorRequest(mentorId, notificationId, message, addressed);
      const now = new Date().toISOString();
      patchNotification(notificationId, {
        viewed_at: now,
        ...(addressed ? { addressed_at: now } : {}),
        mentor_message: message.trim(),
      });
      setError("");
    } catch {
      setError(t(addressed ? "md_addressFail" : "md_replyFail"));
    }
  };

  return {
    checkins,
    notifications,
    students,
    error,
    unreadCount: notifications.filter((item) => !item.viewed_at && !item.addressed_at).length,
    markAllViewed,
    respond,
    reload: () => setVersion((current) => current + 1),
  };
}

// "Ideas to try" on a shared check-in. The summary sent to the model is built from the ratings
// and the student's own note only, so no name or id leaves the browser.
function SupportIdeas({ entry, language, t }) {
  const [ideas, setIdeas] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const summary = [
    `Mood: ${entry.mood || "not given"}`,
    `Feelings: ${entry.emotions?.length ? entry.emotions.join(", ") : "not listed"}`,
    entry.energy != null ? `Energy: ${entry.energy}/5` : "",
    entry.comfort != null ? `Comfort: ${entry.comfort}/5` : "",
    entry.causes?.length ? `What made the day feel this way: ${entry.causes.join(", ")}` : "",
    `Help asked for: ${entry.mentor_help && entry.mentor_help !== "none" ? entry.mentor_help : "none"}`,
    entry.mentor_message ? `The student wrote: ${String(entry.mentor_message).slice(0, 500)}` : "",
  ].filter(Boolean).join("\n");

  const ask = () => {
    setBusy(true);
    setError("");
    loadSupportIdeas(summary, language)
      .then((result) => setIdeas(result))
      .catch(() => setError(t("md_ideasFail")))
      .finally(() => setBusy(false));
  };

  return <div className="mentor-sensory-ideas">
    <button type="button" className="mentor-ideas-button" onClick={ask} disabled={busy}>
      {busy ? <LoaderCircle size={16} className="mentor-ideas-spin" aria-hidden="true" /> : <Lightbulb size={16} aria-hidden="true" />}
      {busy ? t("md_ideasLoading") : ideas.length ? t("md_ideasAgain") : t("md_ideasAsk")}
    </button>
    {error && <p className="mentor-ideas-error" role="alert">{error}</p>}
    {ideas.length > 0 && <>
      <ul className="mentor-ideas-list">{ideas.map((idea, index) => <li key={index}>{idea}</li>)}</ul>
      <p className="mentor-ideas-note">{t("md_ideasNote")}</p>
    </>}
  </div>;
}

function SensorySupportPage({ support, language, t }) {
  const { checkins, notifications, students, error, markAllViewed, respond } = support;
  const notificationFor = (entry) => notifications.find((item) => item.checkin_id === entry.id);
  const needsSupport = (entry) => entry.mentor_help !== "none" && !notificationFor(entry)?.addressed_at;
  // Order is fixed when check-ins load, so a card stays in place (showing "Addressed")
  // after the mentor clicks it instead of jumping away under the cursor.
  const order = useMemo(() => [...checkins]
    .sort((a, b) => Number(needsSupport(b)) - Number(needsSupport(a)) || b.created_at.localeCompare(a.created_at))
    .map((entry) => entry.id), [checkins]);
  const sortedEntries = order.map((id) => checkins.find((entry) => entry.id === id)).filter(Boolean);

  useEffect(() => {
    markAllViewed();
  }, [notifications.length]);

  return (
    <>
      <p className="mentor-kicker">{t("md_wellbeing")}</p>
      <h1 className="mentor-title">{t("md_sharedTitle")}</h1>
      <p className="mentor-subtitle">{t("md_sharedSub")}</p>
      {error && <p className="error-popup">{error}</p>}
      {sortedEntries.length === 0 ? <p className="mentor-subtitle">{t("md_noShared")}</p> : <div className="mentor-sensory-list">
        {sortedEntries.map((entry) => {
          const requestsHelp = entry.mentor_help !== "none";
          const notification = notificationFor(entry);
          const addressed = Boolean(notification?.addressed_at);
          const studentName = entry.student_name || students.find((student) => student.id === entry.student_id)?.display_name || t("md_student");
          return <article className="mentor-sensory-card" key={entry.id}>
            <div className="mentor-sensory-top"><div><strong>{studentName}{entry.sample && <small className="mentor-leaderboard-sample">{t("mr_sample")}</small>}</strong><small>{new Date(entry.created_at).toLocaleString()}</small></div>{requestsHelp && <span className={addressed ? "addressed" : "support-requested"}>{t(addressed ? "md_addressed" : "md_supportRequested")}</span>}</div>
            <p><strong>{t("md_mood")}</strong> {t(`mood_${entry.mood}`)} · <strong>{t("sn_dEmotions")}</strong> {entry.emotions?.length ? entry.emotions.map((key) => t(`emotion_${key}`)).join(", ") : t("md_notListed")}</p>
            {entry.energy != null && <p><strong>{t("sn_dEnergy")}</strong> {entry.energy}/5 · <strong>{t("sn_dComfort")}</strong> {entry.comfort}/5</p>}
            {requestsHelp && <p><strong>{t("md_helpRequested")}</strong> {t(`mentorHelp_${entry.mentor_help}`)}</p>}
            {entry.mentor_message && <blockquote>{entry.mentor_message}</blockquote>}
            {entry.day_note && <p>{entry.day_note}</p>}
            <SupportIdeas entry={entry} language={language} t={t} />
            {notification && (addressed ? (
              notification.mentor_message && <p><strong>{t("md_yourReply")}</strong> {notification.mentor_message}</p>
            ) : <div className="mentor-sensory-actions">
              <button type="button" onClick={() => respond(notification.id, "", true)}>{t("md_markAddressed")}</button>
            </div>)}
          </article>;
        })}
      </div>}
    </>
  );
}

function OverviewPage({ sessions, notes, mentorId, mentorName, personality, onStudentAdded, setTab, onEditSession, t }) {
  const [openStudentsId, setOpenStudentsId] = useState(null);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const upcomingSessions = sessions.filter((session) => session.date >= today);
  const attendeeCount = upcomingSessions.reduce(
    (total, session) => total + session.attendees,
    0,
  );

  return (
    <>
      <div className="mentor-hero">
        <div>
          <p className="mentor-kicker">{t("mentorDashboard")}</p>
          <h1>{mentorName ? t("md_greeting", { name: mentorName.split(" ")[0] }) : t("goodMorningPriya")}</h1>
          <span>{t("onlyUpcomingMaths")}</span>
        </div>
        <button className="mentor-primary" onClick={() => setTab("schedule")}>
          <Plus size={18} /> {t("scheduleSession")}
        </button>
      </div>

      <PersonalityNotices personality={personality} onAdded={onStudentAdded} t={t} />

      <div className="mentor-stats">
        <article><CalendarDays size={21} /><strong>{upcomingSessions.length}</strong><span>{t("onlyUpcomingSessions")}</span></article>
        <article><Users size={21} /><strong>{attendeeCount}</strong><span>{t("totalSignUps")}</span></article>
        <article><FileText size={21} /><strong>{notes.length}</strong><span>{t("notesUploaded")}</span></article>
      </div>

      <h2 className="mentor-title">{t("sessions")}</h2>
      <div className="mentor-session-grid">
        {sessions.map((session) => (
          <article className="mentor-session-card" key={session.id}>
            <span className="mentor-subject">{getSessionSubjectLabel(session.subject, t)}</span>
            {session.studentClass && <span className="mentor-subject session-class-pill">{t("class")} {session.studentClass}</span>}
            <p className="mentor-time"><Clock3 size={14} /> {formatSession(session)}</p>
            <h3>{session.titleKey ? t(session.titleKey) : session.title}</h3>
            <p className="mentor-attendee-count">
              <Users size={16} /> {session.attendees} {t("learnersSignedUpCount")}
            </p>
            <a href={session.meetLink} target="_blank" rel="noopener noreferrer">
              {t("openGoogleMeet")} <ChevronRight size={15} />
            </a>
            <button type="button" className="mentor-edit-session" onClick={() => onEditSession(session)}>{t("editSession")}</button>
            {mentorId && session.mentorId === mentorId && (
              <>
                <button
                  type="button"
                  className="mentor-edit-session"
                  aria-expanded={openStudentsId === session.id}
                  onClick={() => setOpenStudentsId((id) => (id === session.id ? null : session.id))}
                >
                  <Users size={15} /> {t("sessionStudents")}
                </button>
                {openStudentsId === session.id && <SessionStudents sessionId={session.id} t={t} />}
              </>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function PrivateSessionsList({ mentorId, version, students, t }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!mentorId) return undefined;
    let isCurrent = true;
    loadMentorPrivateSessions(mentorId).then((result) => {
      if (isCurrent) setRows(result);
    }).catch((loadError) => {
      console.error("Private sessions failed to load:", loadError);
    });
    return () => { isCurrent = false; };
  }, [mentorId, version]);

  const cancel = async (row) => {
    if (!window.confirm(t("ps_cancelConfirm", { title: row.title }))) return;
    try {
      await deletePrivateSession(row.id);
      setRows((current) => current.filter((item) => item.id !== row.id));
      setError("");
    } catch (deleteError) {
      console.error("Private session cancel failed:", deleteError);
      setError(t("ps_deleteFail"));
    }
  };

  if (!rows.length) return null;
  return (
    <div className="uploaded-notes private-sessions-list">
      <h2>{t("ps_listTitle")}</h2>
      {error && <p className="error-popup" role="alert">{error}</p>}
      {rows.map((row) => (
        <div key={row.id}>
          <Video size={18} />
          <span><strong>{row.title}</strong><small>{students.find((student) => student.id === row.studentId)?.display_name || t("md_student")} · {row.date} · {row.time} – {row.endTime}</small></span>
          <div className="uploaded-note-actions">
            <a className="uploaded-note-download" href={row.meetLink} target="_blank" rel="noopener noreferrer"><Video size={16} /> {t("ps_join")}</a>
            <button type="button" className="uploaded-note-download uploaded-note-delete" onClick={() => cancel(row)}><Trash2 size={16} /> {t("ps_cancel")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

const sessionClasses = Array.from({ length: 12 }, (_, index) => String(index + 1));

function SchedulePage({ form, setForm, onSubmit, editing, onCancelEdit, mentorId, students, privateVersion, canSchedulePrivate, t }) {
  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const [meetStatus, setMeetStatus] = useState("idle");

  const generateMeetLink = async () => {
    setMeetStatus("creating");
    try {
      updateField("meetLink", await createMeetLink());
      setMeetStatus("idle");
    } catch (meetError) {
      console.error("Creating a Meet link failed:", meetError);
      setMeetStatus("failed");
    }
  };

  return (
    <>
      <p className="mentor-kicker">{editing ? t("editSession").toUpperCase() : t("newSession")}</p>
      <h1 className="mentor-title">{editing ? t("editSession") : t("scheduleSession")}</h1>
      <p className="mentor-subtitle">{t("publishedSessionsHome")}</p>
      <form className="schedule-form" onSubmit={onSubmit}>
        <label>
          {t("sessionTitle")}
          <input value={form.title} onChange={(event) => updateField("title", event.target.value)} placeholder={t("geometryPlaceholder")} required />
        </label>
        <label>
          {t("subject")}
          <select value={form.subject} onChange={(event) => updateField("subject", event.target.value)}>
            {subjects.map((subject) => <option key={subject} value={subject}>{getSessionSubjectLabel(subject, t)}</option>)}
          </select>
        </label>
        {!form.privateStudentId && <label>
          {t("class")}
          <select value={form.studentClass || ""} onChange={(event) => updateField("studentClass", event.target.value)}>
            <option value="">{t("md_classAll")}</option>
            {sessionClasses.map((level) => <option key={level} value={level}>{t("class")} {level}</option>)}
          </select>
        </label>}
        <div className="form-columns">
          <label>{t("date")}<input type="date" value={form.date} onChange={(event) => updateField("date", event.target.value)} required /></label>
          <label>{t("startTime")}<input type="time" value={form.time} onChange={(event) => updateField("time", event.target.value)} required /></label>
          <label>{t("endTime")}<input type="time" value={form.endTime} onChange={(event) => updateField("endTime", event.target.value)} required /></label>
        </div>
        <label className="meet-link-field">
          {t("googleMeetUrl")}
          <span className="meet-link-row">
            <input type="text" inputMode="url" value={form.meetLink} onChange={(event) => updateField("meetLink", event.target.value)} placeholder="https://meet.google.com/..." required />
            <button type="button" className="meet-link-create" onClick={generateMeetLink} disabled={meetStatus === "creating"}>
              <Video size={16} /> {meetStatus === "creating" ? t("md_meetCreating") : t("md_meetCreate")}
            </button>
          </span>
          {meetStatus === "failed" && <small className="form-hint meet-link-error" role="alert">{t("md_meetCreateFail")}</small>}
        </label>
        {canSchedulePrivate && <label>
          {t("ps_visibleTo")}
          <select value={form.privateStudentId || ""} disabled={editing} onChange={(event) => updateField("privateStudentId", event.target.value)}>
            <option value="">{t("ps_everyone")}</option>
            {students.map((student) => <option key={student.id} value={student.id}>{t("ps_onlyStudent", { name: student.display_name })}</option>)}
          </select>
          <small className="form-hint">{students.length ? t("ps_hint") : t("ps_noStudents")}</small>
        </label>}
        <div className="mentor-form-actions">
          <button className="mentor-primary" type="submit"><CalendarDays size={18} /> {editing ? t("saveChanges") : t("publishSession")}</button>
          {editing && <button type="button" className="mentor-cancel-edit" onClick={onCancelEdit}>{t("cancel")}</button>}
        </div>
      </form>
    </>
  );
}

function NotesPage({ notes, form, setForm, onSubmit, onDownload, onView, onDelete, t }) {
  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  return (
    <>
      <p className="mentor-kicker">{t("learningMaterials")}</p>
      <h1 className="mentor-title">{t("uploadNotes")}</h1>
      <p className="mentor-subtitle">{t("addSubjectForNotes")}</p>
      <form className="schedule-form notes-form" onSubmit={onSubmit}>
        <label>
          {t("notesTitle")}
          <input value={form.title} onChange={(event) => updateField("title", event.target.value)} placeholder={t("algebraPlaceholder")} required />
        </label>
        <label>
          {t("subject")}
          <select value={form.subject} onChange={(event) => updateField("subject", event.target.value)}>
            {subjects.map((subject) => <option key={subject}>{subject}</option>)}
          </select>
        </label>
        <label className="file-upload">
          <span><Upload size={18} /> {t("chooseFile")}</span>
          <input
            type="file"
            accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
            onChange={(event) => updateField("file", event.target.files?.[0] || null)}
            required
          />
          <small>{form.file?.name || t("allowedNoteFiles")}</small>
        </label>
        <button className="mentor-primary" type="submit"><Upload size={18} /> {t("uploadNotes")}</button>
      </form>

      {notes.length > 0 && (
        <div className="uploaded-notes">
          <h2>{t("uploadedNotes")}</h2>
          {notes.map((note) => (
            <div key={note.id}>
              <FileText size={18} />
              <span><strong>{note.title}</strong><small>{getSessionSubjectLabel(note.subject, t)} · {note.fileName}</small></span>
              <div className="uploaded-note-actions">
                <button type="button" className="uploaded-note-download" onClick={() => onView(note)} aria-label={`${t("md_viewNote")}: ${note.title}`}>
                  <Eye size={16} /> {t("md_viewNote")}
                </button>
                <button type="button" className="uploaded-note-download" onClick={() => onDownload(note)} aria-label={`${t("downloadNote")}: ${note.title}`}>
                  <ArrowDownToLine size={16} /> {t("downloadNote")}
                </button>
                <button type="button" className="uploaded-note-download uploaded-note-delete" onClick={() => onDelete(note)} aria-label={`${t("md_deleteNote")}: ${note.title}`}>
                  <Trash2 size={16} /> {t("md_deleteNote")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function MentorSettingsPage({ mentorId, onChanged, t }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(mentorId));
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState(null);
  const navigate = useNavigate();
  // A student can redo their handwriting check at any time, so re-read the list on the way back.
  const returns = useRefreshOnReturn();

  useEffect(() => {
    if (!mentorId) return undefined;
    let isCurrent = true;
    listStudentsForMentor().then((result) => {
      if (isCurrent) setRows(result || []);
    }).catch((loadError) => {
      console.error("Student list failed:", loadError);
      if (isCurrent) setError(t("md_setLoadFail"));
    }).finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, [mentorId, returns]);

  const toggle = async (row) => {
    const next = !row.is_mine;
    setSavingId(row.student_id);
    setError("");
    try {
      await setMyStudent(row.student_id, next);
      setRows((current) => current.map((item) => item.student_id === row.student_id ? { ...item, is_mine: next } : item));
      onChanged();
    } catch (saveError) {
      console.error("Student selection failed:", saveError);
      setError(t(saveError.fullStudent ? "md_setFull" : "md_setSaveFail"));
    } finally {
      setSavingId(null);
    }
  };

  const query = search.trim().toLowerCase();
  const visible = rows.filter((row) => !query || row.display_name.toLowerCase().includes(query));
  const mine = rows.filter((row) => row.is_mine).length;

  return <>
    <p className="mentor-kicker">{t("settings")}</p>
    <h1 className="mentor-title">{t("md_setTitle")}</h1>
    <p className="mentor-subtitle">{t("md_setSubtitle")}</p>
    {!mentorId ? <div className="performance-empty"><Settings size={24} /><h2>{t("md_setNeedSignIn")}</h2></div> : <>
      {error && <p className="error-popup" role="alert">{error}</p>}
      <div className="mentor-students-toolbar">
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("md_setSearch")} aria-label={t("md_setSearch")} />
        <span>{t("md_setSummary", { mine, total: rows.length })}</span>
      </div>
      {loading ? <p className="mentor-subtitle" role="status">{t("md_setLoading")}</p>
        : !visible.length ? <div className="performance-empty"><Users size={24} /><h2>{t("md_setEmpty")}</h2></div>
          : <div className="mentor-students-table-wrap"><table className="mentor-students-table">
            <thead><tr><th>{t("md_setColStudent")}</th><th>{t("md_setColJoined")}</th><th>{t("hw_checkLabel")}</th><th>{t("md_setColStatus")}</th><th>{t("md_stuProfile")}</th></tr></thead>
            <tbody>{visible.map((row) => <tr key={row.student_id} className={row.is_mine ? "is-mine" : ""}>
              <td><span className="mentor-leaderboard-avatar" aria-hidden="true">{row.display_name.charAt(0).toUpperCase()}</span> {row.display_name}</td>
              <td data-label={t("md_setColJoined")}>{new Date(row.joined_at).toLocaleDateString()}</td>
              <td data-label={t("hw_checkLabel")}><HandwritingFindings signs={row.handwriting_signs ?? null} compact t={t} /></td>
              <td><button type="button" className={`mentor-student-toggle${row.is_mine ? " active" : ""}`} aria-pressed={row.is_mine} disabled={savingId === row.student_id} onClick={() => toggle(row)}>
                {row.is_mine ? t("md_setRemove") : t("md_setAdd")}
              </button></td>
              <td>{row.is_mine
                ? <button type="button" className="mentor-profile-link" aria-label={t("md_stuViewFor", { name: row.display_name })} onClick={() => navigate(mentorStudentPath(row.student_id))}>
                  {t("md_stuView")} <ChevronRight size={16} aria-hidden="true" />
                </button>
                : <span className="mentor-profile-locked">{t("md_stuAddFirst")}</span>}</td>
            </tr>)}</tbody>
          </table></div>}
    </>}
  </>;
}

function StudentPerformancePage({ mentorId, assignedStudents, t }) {
  const [activities, setActivities] = useState([]);
  const [localStudents, setLocalStudents] = useState([]);
  const [loading, setLoading] = useState(Boolean(mentorId));
  const [error, setError] = useState("");
  const [screenTimeRows, setScreenTimeRows] = useState([]);

  useEffect(() => {
    let isCurrent = true;
    const refresh = async () => {
      if (mentorId) {
        try {
          const rows = await loadScreenTime(assignedStudents.map((student) => student.id));
          if (isCurrent) setScreenTimeRows(rows);
        } catch { if (isCurrent) setScreenTimeRows([]); }
      } else {
        const localRows = readStudents().filter((student) => (student.role || "Student").toLowerCase() === "student")
          .flatMap((student) => readLocalScreenTime(student.email).map((row) => ({ ...row, student_id: student.email.toLowerCase() })));
        if (isCurrent) setScreenTimeRows(localRows);
      }
    };
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    return () => { isCurrent = false; window.clearInterval(interval); };
  }, [mentorId, assignedStudents]);

  useEffect(() => {
    let isCurrent = true;
    if (mentorId) {
      setLoading(true);
      loadMentorLearningActivity().then((rows) => {
        if (isCurrent) {
          setActivities(rows.map((row) => ({
            studentId: row.student_id,
            sessionId: row.session_id,
            subject: row.subject,
            activityDate: row.activity_date,
            durationMinutes: row.duration_minutes,
          })));
          setError("");
        }
      }).catch(() => {
        if (isCurrent) setError(t("md_perfLoadFail"));
      }).finally(() => { if (isCurrent) setLoading(false); });
    } else {
      try {
        const students = readStudents().filter((student) => (student.role || "Student").toLowerCase() === "student");
        const localActivity = students.flatMap((student) => readStudentActivities(student.email).map((activity) => ({ ...activity, studentEmail: student.email.toLowerCase() })));
        if (isCurrent) { setLocalStudents(students); setActivities(localActivity); setError(""); }
      } catch {
        if (isCurrent) setError(t("md_localLoadFail"));
      } finally {
        if (isCurrent) setLoading(false);
      }
    }
    return () => { isCurrent = false; };
  }, [mentorId]);

  const students = mentorId
    ? assignedStudents.map((student) => ({ id: student.id, name: student.display_name, email: "" }))
    : localStudents.map((student) => ({ id: student.email.toLowerCase(), name: student.name || student.email, email: student.email.toLowerCase() }));
  const rows = students.map((student) => {
    const studentActivities = activities.filter((item) => mentorId ? item.studentId === student.id : item.studentEmail === student.email);
    const stats = calculateStudentStats(studentActivities);
    const latest = [...studentActivities].sort((a, b) => b.activityDate.localeCompare(a.activityDate))[0];
    return { ...student, activities: studentActivities, stats, latest };
  }).sort((a, b) => b.stats.sessionsAttended - a.stats.sessionsAttended || a.name.localeCompare(b.name));
  const totalSessions = rows.reduce((sum, row) => sum + row.stats.sessionsAttended, 0);
  const totalMinutes = activities.reduce((sum, item) => sum + item.durationMinutes, 0);
  const activeStudents = rows.filter((row) => row.stats.sessionsAttended > 0).length;

  return <>
    <p className="mentor-kicker">{t("md_progressEyebrow")}</p>
    <h1 className="mentor-title">{t("md_perfNav")}</h1>
    <p className="mentor-subtitle">{t("md_perfSub")}</p>
    <div className="performance-summary">
      <article><Users size={20} /><strong>{rows.length}</strong><span>{t("md_students")}</span></article>
      <article><CalendarDays size={20} /><strong>{totalSessions}</strong><span>{t("sessionsAttendedShort")}</span></article>
      <article><Clock3 size={20} /><strong>{formatLearningTime(totalMinutes)}</strong><span>{t("md_learningTime")}</span></article>
      <article><TrendingUp size={20} /><strong>{activeStudents}</strong><span>{t("md_activeStudents")}</span></article>
    </div>
    {error && <p className="error-popup" role="alert">{error}</p>}
    {loading ? <p className="mentor-subtitle">{t("md_loadingProgress")}</p>
      : rows.length === 0 ? <div className="performance-empty"><Users size={24} /><h2>{t("md_noStudentsTitle")}</h2><p>{t("md_noStudentsCopy")}</p></div>
        : <div className="performance-grid">{rows.map((student) => {
          const subjects = [...new Set(student.activities.map((item) => item.subject))];
          return <article className="performance-card" key={student.id}>
            <div className="performance-card-heading"><span className="performance-avatar">{student.name?.charAt(0)?.toUpperCase() || "S"}</span><div><h2>{student.name}</h2><small>{student.latest ? t("md_lastActivity", { date: new Date(`${student.latest.activityDate}T00:00:00`).toLocaleDateString() }) : t("md_noSessionsYet")}</small></div></div>
            <div className="performance-metrics"><div><strong>{student.stats.sessionsAttended}</strong><span>{t("sessions")}</span></div><div><strong>{student.stats.learningTime}</strong><span>{t("md_learningTime")}</span></div><div><strong>{student.stats.learningStreak}</strong><span>{t("md_dayStreak")}</span></div></div>
            <ScreenTimeSummary rows={screenTimeRows} studentId={student.id} t={t} />
            <div className="performance-subjects"><strong>{t("md_subjectsLabel")}</strong>{subjects.length ? <div>{subjects.map((subject) => <span key={subject}>{subject}</span>)}</div> : <small>{t("md_noSubjects")}</small>}</div>
          </article>;
        })}</div>}
  </>;
}

// The address a claimed certificate should go to: the signed-in mentor's own, or the demo one.
function useMentorEmail() {
  const [email, setEmail] = useState(supabaseConfigured ? "" : MENTOR_EMAIL);
  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    let isCurrent = true;
    supabase.auth.getUser().then(({ data }) => {
      if (isCurrent) setEmail(data?.user?.email || "");
    }).catch(() => { /* The panel just shows no address. */ });
    return () => { isCurrent = false; };
  }, []);
  return email;
}

// The certificate as the PNG it really is: drawn on a canvas from the mentor's own name and numbers.
// Until the mentor has the reward it carries a "Preview" mark and can't be downloaded.
function CertificatePreview({ reward, claim, mentorKey, mentorName, earnedPoints, sessionsTaught, onClose, t }) {
  const [image, setImage] = useState("");
  const name = mentorName || t("mentor");
  const issued = claim?.issuedAt ? new Date(claim.issuedAt) : new Date();
  const date = issued.toLocaleDateString(document.documentElement.lang || "en-IN", { dateStyle: "long" });
  const title = t(reward.titleKey);

  useEffect(() => {
    let isCurrent = true;
    const values = { name, sessions: sessionsTaught, points: earnedPoints };
    const citations = { appreciation: "mr_citeAppreciation", milestone: "mr_citeMilestone", yearTop: "mr_citeYearTop" };
    const shared = {
      title,
      name,
      date: t("mr_issuedOn", { date }),
      reference: t("mr_reference", { ref: certificateReference(reward.id, mentorKey, claim?.issuedAt) }),
      signer: t("mr_signer"),
      sealLabel: t("mentor").toUpperCase(),
      watermark: claim ? "" : t("mr_previewMark").toUpperCase(),
    };
    const data = reward.id === "recommendation"
      ? { ...shared, date, salutation: t("mr_letterSalutation"), closing: t("mr_letterClose"), paragraphs: ["mr_letterP1", "mr_letterP2", "mr_letterP3"].map((key) => t(key, values)) }
      : { ...shared, awardedTo: t("mr_awardedTo"), citation: t(citations[reward.id] || reward.noteKey, values) };
    setImage("");
    renderCertificatePng(reward.id === "recommendation" ? "letter" : "certificate", data)
      .then((url) => { if (isCurrent) setImage(url); })
      .catch(() => { if (isCurrent) setImage(""); });
    return () => { isCurrent = false; };
  }, [reward.id, Boolean(claim), claim?.issuedAt, name, earnedPoints, sessionsTaught, date, title]);

  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const fileName = `cogni-bridge-${reward.id}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "mentor"}.png`;

  return <div className="mentor-cert-preview" role="dialog" aria-modal="true" aria-label={t("mr_previewTitle")} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={`mentor-cert-sheet${reward.id === "recommendation" ? " is-letter" : ""}`}>
      <div className="mentor-cert-bar">
        <h3>{title}</h3>
        <button type="button" className="mentor-cert-close" onClick={onClose} aria-label={t("close")}><X size={18} /></button>
      </div>
      <div className="mentor-cert-image">
        {image
          ? <img src={image} alt={`${title}: ${name}`} />
          : <p role="status"><LoaderCircle className="spin" size={18} aria-hidden="true" /> {t("mr_drawing")}</p>}
      </div>
      <div className="mentor-cert-foot">
        <p className="mentor-cert-note">{t(claim ? "mr_previewYours" : "mr_previewLocked")}</p>
        {claim && image && <a className="mentor-reward-redeem mentor-cert-download" href={image} download={fileName}><ArrowDownToLine size={16} aria-hidden="true" /> {t("mr_downloadPng")}</a>}
      </div>
    </div>
  </div>;
}

// Points spent on certificates. Automatic awards arrive on their own once the mentor passes the
// threshold; manual ones are redeemed here. Emailing the certificate is still to come, so a claim is
// recorded as queued; the PNG itself can be downloaded from the preview once it's claimed.
function MentorRewardsPanel({ mentorKey, earnedPoints, sessionsTaught, email, mentorName, t }) {
  const [ledger, setLedger] = useState(() => readMentorRewards(mentorKey));
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const closePreview = useCallback(() => setPreview(null), []);

  useEffect(() => {
    const { ledger: next, issued } = settleAutomaticMentorRewards(mentorKey, earnedPoints, email);
    setLedger(next);
    setNotice(issued.length ? t("mr_autoIssued", { names: issued.map((reward) => t(reward.titleKey)).join(", ") }) : "");
  }, [mentorKey, earnedPoints, email]);

  const left = mentorPointsLeft(earnedPoints, ledger);
  const redeem = (rewardId) => {
    const result = claimMentorReward(mentorKey, rewardId, earnedPoints, email);
    if (result.error) { setError(t(result.error)); setNotice(""); return; }
    setError("");
    setLedger(result.ledger);
    setNotice(t("mr_queued", { name: t(mentorRewardById(rewardId).titleKey), email: email || t("mr_noEmail") }));
  };

  return <section className="mentor-rewards">
    <div className="mentor-rewards-head">
      <h2><Gift size={19} aria-hidden="true" /> {t("mr_heading")}</h2>
      <p>{t("mr_subtitle")}</p>
      <p className="mentor-rewards-balance">
        <strong>{left} {t("md_lbPts")}</strong>
        <span>{t("mr_earned", { points: earnedPoints })}</span>
      </p>
    </div>
    {notice && <p className="mentor-rewards-notice" role="status">{notice}</p>}
    {error && <p className="error-popup" role="alert">{error}</p>}
    <ul className="mentor-rewards-grid">{mentorRewardCatalog.map((reward) => {
      const claimed = hasMentorClaim(ledger, reward.id);
      const automatic = reward.claim === "automatic";
      return <li key={reward.id} className={`mentor-reward-card${claimed ? " is-claimed" : ""}`}>
        <span className="mentor-reward-icon" aria-hidden="true">{claimed ? <BadgeCheck size={20} /> : <Award size={20} />}</span>
        <strong>{t(reward.titleKey)}</strong>
        <small>{t(reward.noteKey)}</small>
        <span className="mentor-reward-cost">{automatic
          ? t("mr_autoAt", { points: reward.threshold })
          : t("mr_costs", { points: reward.cost })}</span>
        <div className="mentor-reward-actions">
          <button type="button" onClick={() => setPreview(reward)}>{t("mr_preview")}</button>
          {claimed
            ? <span className="mentor-reward-claimed">{t("mr_claimed")}</span>
            : automatic
              ? <span className="mentor-reward-claimed">{t("mr_notYet")}</span>
              : <button type="button" className="mentor-reward-redeem" disabled={left < reward.cost} onClick={() => redeem(reward.id)}>
                {left < reward.cost ? t("mr_short") : t("mr_redeem")}
              </button>}
        </div>
      </li>;
    })}</ul>
    {preview && <CertificatePreview
      reward={preview}
      claim={ledger.claims.find((claim) => claim.rewardId === preview.id)}
      mentorKey={mentorKey}
      mentorName={mentorName}
      earnedPoints={earnedPoints}
      sessionsTaught={sessionsTaught}
      onClose={closePreview}
      t={t}
    />}
  </section>;
}

// Where this mentor stands: their rank title, their place on the board, how far the next rank is,
// and a shout-out for whoever is top.
function MentorStanding({ mentors, currentId, t }) {
  const place = mentors.findIndex((mentor) => mentor.mentor_id === currentId);
  const me = place >= 0 ? mentors[place] : null;
  const leader = mentors[0];
  const next = me ? pointsToNextMentorRank(me.points) : null;

  return <section className="mentor-standing">
    {leader && <p className="mentor-standing-shout"><Trophy size={16} aria-hidden="true" /> {t("mr_shoutout", { name: leader.display_name, points: leader.points })}</p>}
    {me && <div className="mentor-standing-me">
      <span className="mentor-standing-rank">{t(mentorRankFor(me.points).key)}</span>
      <p>{t("mr_youArePlaced", { place: place + 1, total: mentors.length })}</p>
      {next
        ? <p className="mentor-standing-next">{t("mr_toNextRank", { points: next.needed, rank: t(next.key) })}</p>
        : <p className="mentor-standing-next">{t("mr_topRank")}</p>}
    </div>}
  </section>;
}

function MentorLeaderboardPage({ mentorId, mentorName, t }) {
  const [mentors, setMentors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const email = useMentorEmail();
  const currentId = mentorId || DEMO_MENTOR_ID;

  useEffect(() => {
    let isCurrent = true;
    loadMentorLeaderboard().then((rows) => {
      if (isCurrent) setMentors(rows || []);
    }).catch(() => {
      if (isCurrent) setError(t("md_lbError"));
    }).finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, []);

  return <>
    <p className="mentor-kicker">{t("md_lbKicker")}</p>
    <h1 className="mentor-title">{t("md_lbNav")}</h1>
    <p className="mentor-subtitle">{t("md_lbSubtitle")}</p>
    {error && <p className="error-popup" role="alert">{error}</p>}
    {loading ? <p className="mentor-subtitle" role="status">{t("md_lbLoading")}</p>
      : !mentors.length ? <div className="performance-empty"><Trophy size={24} /><h2>{t("md_lbEmptyTitle")}</h2><p>{t("md_lbEmptyCopy")}</p></div>
        : <div className="mentor-leaderboard">{mentors.map((mentor, index) => <article className={`mentor-leaderboard-row${mentor.mentor_id === currentId ? " is-current" : ""}`} key={mentor.mentor_id}>
          <span className={`mentor-leaderboard-rank${index < 3 ? " top-rank" : ""}`}>{index < 3 && <Award size={17} aria-hidden="true" />}<span>#{index + 1}</span></span>
          <span className="mentor-leaderboard-avatar" aria-hidden="true">{mentor.display_name?.charAt(0)?.toUpperCase() || "M"}</span>
          <span className="mentor-leaderboard-name">{mentor.display_name}{mentor.mentor_id === currentId && <small>{t("md_lbYou")}</small>}{mentor.sample && <small className="mentor-leaderboard-sample">{t("mr_sample")}</small>}<small className="mentor-leaderboard-rankname">{t(mentorRankFor(mentor.points).key)}</small></span>
          <span className="mentor-leaderboard-sessions">{mentor.sessions_taught} {Number(mentor.sessions_taught) === 1 ? t("md_lbSession") : t("md_lbSessions")}</span>
          <strong className="mentor-leaderboard-points">{mentor.points} {t("md_lbPts")}</strong>
        </article>)}</div>}
    {!loading && mentors.length > 0 && <MentorStanding mentors={mentors} currentId={currentId} t={t} />}
    {!loading && mentors.some((mentor) => mentor.sample) && <p className="mentor-rewards-foot">{t("mr_sampleNote")}</p>}
    {!loading && <MentorRewardsPanel
      mentorKey={mentorId || MENTOR_EMAIL}
      earnedPoints={Number(mentors.find((mentor) => mentor.mentor_id === currentId)?.points || 0)}
      sessionsTaught={Number(mentors.find((mentor) => mentor.mentor_id === currentId)?.sessions_taught || 0)}
      email={email}
      mentorName={mentorName}
      t={t}
    />}
  </>;
}

const PARENT_POLL_MS = 5000;
const parentSeenKey = (mentorId) => `cognibridge_mentor_parent_seen:${mentorId}`;

// Parent-teacher messages for this mentor, re-read every 5 seconds while the tab is visible so a
// parent's message shows up within seconds. Parent messages newer than the last visit to the
// Parent messages tab count as unread.
function useParentMessages(mentorId, viewing) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(Boolean(mentorId));
  const [error, setError] = useState(false);
  const [seenAt, setSeenAt] = useState(() => {
    try {
      return mentorId ? localStorage.getItem(parentSeenKey(mentorId)) || "" : "";
    } catch {
      return "";
    }
  });

  const reload = async () => {
    const rows = await loadMentorParentMessages(mentorId);
    setMessages(rows);
    setError(false);
  };

  useEffect(() => {
    if (!mentorId) return undefined;
    let current = true;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      loadMentorParentMessages(mentorId)
        .then((rows) => { if (current) { setMessages(rows); setError(false); } })
        .catch((loadError) => {
          console.error("Loading parent messages failed:", loadError);
          if (current) setError(true);
        })
        .finally(() => { if (current) setLoading(false); });
    };
    refresh();
    const interval = window.setInterval(refresh, PARENT_POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [mentorId]);

  const latest = messages.length ? messages[messages.length - 1].created_at : "";
  useEffect(() => {
    if (!viewing || !latest || latest <= seenAt) return;
    setSeenAt(latest);
    try {
      localStorage.setItem(parentSeenKey(mentorId), latest);
    } catch {
      // The badge just resets on reload if browser storage is unavailable.
    }
  }, [viewing, latest]);

  const unreadCount = viewing ? 0 : messages.filter((message) => message.sender_role === "parent" && message.created_at > seenAt).length;
  return { messages, loading, error, reload, unreadCount };
}

export function MentorDashboard({
  sessions,
  mentorId,
  notes,
  language = "English",
  actionError,
  tab,
  setTab,
  form,
  setForm,
  noteForm,
  setNoteForm,
  onPublishSession,
  onEditSession,
  editingSessionId,
  onCancelEdit,
  onUploadNote,
  onDownloadNote,
  onViewNote,
  onDeleteNote,
  onBack,
  accessibilityOpen,
  onToggleAccessibility,
  privateVersion,
  t,
}) {
  const support = useMentorSupport(mentorId, t);
  const mentorName = useMentorName(mentorId);
  const parentMessages = useParentMessages(mentorId, tab === "messages");
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // /mentor/students/:id isn't a tab of its own; it opens from (and highlights) Settings.
  const studentPageId = mentorId ? parseMentorStudentPath(pathname) : null;
  const activeTab = studentPageId ? "settings" : tab;
  const personality = usePersonalityNotices(mentorId, activeTab === "overview");
  const studentsChanged = () => { support.reload(); personality.reload(); };
  return (
    <main className="mentor-page">
      <div className="mentor-layout">
        <MentorNavigation tab={activeTab} setTab={setTab} mentorId={mentorId} mentorName={mentorName} unread={{ overview: personality.unreadCount, sensory: support.unreadCount, messages: parentMessages.unreadCount }} accessibilityOpen={accessibilityOpen} onToggleAccessibility={onToggleAccessibility} onBack={onBack} t={t} />
        <section className={`mentor-content route-transition${activeTab === "messages" ? " is-chat" : ""}`} key={studentPageId ? `student-${studentPageId}` : tab}>
          {actionError && <p className="error-popup">{actionError}</p>}
          {activeTab === "overview" && <OverviewPage sessions={sessions} notes={notes} mentorId={mentorId} mentorName={mentorName} personality={personality} onStudentAdded={studentsChanged} setTab={setTab} onEditSession={onEditSession} t={t} />}
          {activeTab === "performance" && <StudentPerformancePage mentorId={mentorId} assignedStudents={support.students} t={t} />}
          {studentPageId && <MentorStudentPage studentId={studentPageId} onBack={() => navigate("/mentor/settings")} onReportOpened={personality.markOpened} language={language} t={t} />}
          {!studentPageId && activeTab === "settings" && <MentorSettingsPage mentorId={mentorId} onChanged={studentsChanged} t={t} />}
          {activeTab === "leaderboard" && <MentorLeaderboardPage mentorId={mentorId} mentorName={mentorName} t={t} />}
          {activeTab === "schedule" && <><SchedulePage form={form} setForm={setForm} onSubmit={onPublishSession} editing={Boolean(editingSessionId)} onCancelEdit={onCancelEdit} mentorId={mentorId} students={support.students} privateVersion={privateVersion} canSchedulePrivate={Boolean(mentorId)} t={t} />{mentorId && <PrivateSessionsList mentorId={mentorId} version={privateVersion} students={support.students} t={t} />}</>}
          {activeTab === "notes" && <NotesPage notes={notes} form={noteForm} setForm={setNoteForm} onSubmit={onUploadNote} onDownload={onDownloadNote} onView={onViewNote} onDelete={onDeleteNote} t={t} />}
          {activeTab === "sensory" && mentorId && <SensorySupportPage support={support} language={language} t={t} />}
          {activeTab === "messages" && mentorId && <MentorParentChat mentorId={mentorId} parentMessages={parentMessages} students={support.students} t={t} />}
        </section>
      </div>
    </main>
  );
}
