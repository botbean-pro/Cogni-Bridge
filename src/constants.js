import { CalendarDays, Home, Sparkles, Trophy } from "lucide-react";

export const MENTOR_EMAIL = "mentor@cognibridge.com";
export const MENTOR_PASSWORD = "password123";
export const DEMO_STUDENT_EMAIL = "student@cognibridge.com";
export const DEMO_STUDENT_PASSWORD = "student123";

export const initialSessions = [
  { id: "algebra-basics", subject: "Maths", title: "Algebra Basics", date: "2026-12-08", time: "16:00", endTime: "17:00", meetLink: "https://meet.google.com/algebra-basics", attendees: 12, description: "Build confidence with variables, expressions, and simple equations.", titleKey: "algebraBasicsTitle", descriptionKey: "algebraBasicsDescription", learnKeys: ["algebraLearnVariable", "algebraLearnExpression", "algebraLearnEquation"], learn: ["Identify variables and constants", "Simplify basic algebraic expressions", "Solve one-step equations together"] },
  { id: "fractions-workshop", subject: "Maths", title: "Fractions Workshop", date: "2026-12-08", time: "10:00", endTime: "11:00", meetLink: "https://meet.google.com/fractions-workshop", attendees: 8, titleKey: "fractionsWorkshopTitle", descriptionKey: "fractionsWorkshopDescription", learnKeys: ["fractionsLearnCompare", "fractionsLearnAddSubtract", "fractionsLearnApply"], description: "Use visual models and practical examples to compare and work with fractions.", learn: ["Compare fractions using visual models", "Add and subtract like fractions", "Apply fractions to everyday problems"] }
];

export const navigation = [[Home, "Home", "home"], [CalendarDays, "Sessions", "sessions"], [Trophy, "Cogni Board", "leaderboard"], [Sparkles, "Cogni-Flow AI", "flow"]];
export const demoStudents = [
  { name: "Aarav", email: "aarav@cognibridge.com", password: "password123", role: "Student" },
  { name: "Meera", email: "meera@cognibridge.com", password: "password123", role: "Student" },
  { name: "Harsh", email: "harsh@cognibridge.com", password: "password123", role: "Student" },
  { name: "Saanvi", email: "saanvi@cognibridge.com", password: "password123", role: "Student" },
  { name: "Samar", email: "samar@cognibridge.com", password: "password123", role: "Student" },
  { name: "Ishita", email: "ishita@cognibridge.com", password: "password123", role: "Student" },
  { name: "Vibhor", email: "vibhor@cognibridge.com", password: "password123", role: "Student" },
];
export const subjects = ["Maths", "Science", "English", "SST", "Hindi", "Languages", "Computer Science", "Artificial Intelligence", "Art"];
// What a student can pick in "Choose your subjects" (sign-up and Settings). Mentors can still run Languages sessions.
export const studentSubjects = subjects.filter((subject) => subject !== "Languages");
export const sessionSubjectTranslations = {
  Maths: "subjectMaths",
  Science: "subjectScience",
  English: "subjectEnglish",
  SST: "subjectSST",
  Hindi: "subjectHindi",
  Languages: "subjectLanguages",
  "Computer Science": "subjectComputerScience",
  "Artificial Intelligence": "subjectArtificialIntelligence",
  Art: "subjectArt",
};
export const getSessionSubjectLabel = (subject, t) => sessionSubjectTranslations[subject] ? t(sessionSubjectTranslations[subject]) : subject || t("subjectMaths");
const sessionTitleTranslations = {
  "plants and photosynthesis": "plantsPhotosynthesisTitle",
  "speaking with confidence": "speakingWithConfidenceTitle",
  "intro to scratch coding": "introScratchCodingTitle",
};
export const getSessionTitle = (session, t) => {
  if (session.titleKey) return t(session.titleKey);
  const titleKey = sessionTitleTranslations[String(session.title || "").toLowerCase()];
  return titleKey ? t(titleKey) : session.title;
};
export const indianLanguages = [["English", "English"], ["हिन्दी", "Hindi"], ["বাংলा", "Bengali"], ["తెలుగు", "Telugu"], ["मराठी", "Marathi"], ["தமிழ்", "Tamil"], ["ગુજરાતી", "Gujarati"], ["ಕನ್ನಡ", "Kannada"], ["മലയാളം", "Malayalam"], ["ਪੰਜਾਬੀ", "Punjabi"]];

// The AI chat can answer in these too. The UI catalog (i18n.js) still only covers indianLanguages.
export const learningLanguages = [...indianLanguages, ["Français", "French"], ["Deutsch", "German"], ["Español", "Spanish"], ["中文", "Chinese"], ["संस्कृतम्", "Sanskrit"]];
export const classNames = (...names) => names.filter(Boolean).join(" ");
export const formatLocalizedDate = (date, options) => new Date(date).toLocaleDateString(
  typeof document !== "undefined" ? (document.documentElement.lang || "en-IN") : "en-IN",
  options,
);
export const formatSession = (s) => `${formatLocalizedDate(`${s.date}T${s.time}`, { weekday: "short", month: "short", day: "numeric" })}, ${s.time} – ${s.endTime}`;
export const readStudents = () => {
  try {
    const value = JSON.parse(localStorage.getItem("cognibridge_students") || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

// Email check for the sign-in and create-account forms. The browser's type="email" accepts things
// like "a@b" and "me@gmial.com", so this adds the part schools actually trip over: a real-looking
// domain, no throwaway inbox, and a nudge when a popular provider is misspelt. It is a shape and
// spelling check only — nothing here proves the mailbox exists.
const knownMailDomains = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com",
  "yahoo.in", "icloud.com", "me.com", "protonmail.com", "proton.me", "rediffmail.com",
  "zoho.com", "zohomail.in", "aol.com", "yandex.com",
];
const disposableMailDomains = [
  "mailinator.com", "tempmail.com", "temp-mail.org", "10minutemail.com", "guerrillamail.com",
  "yopmail.com", "trashmail.com", "sharklasers.com", "dispostable.com", "fakeinbox.com",
  "throwawaymail.com", "getnada.com", "mailDrop.cc",
];

const editDistance = (a, b) => {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length][b.length];
};

// Returns null when the address looks usable, otherwise { key, values } for t().
export const emailAddressProblem = (rawEmail) => {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email) return { key: "em_missing" };
  const parts = email.split("@");
  if (parts.length !== 2) return { key: "em_shape" };
  const [local, domain] = parts;
  if (!local || local.length > 64 || /^[.]|[.]$|[.][.]/.test(local)) return { key: "em_shape" };
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local)) return { key: "em_shape" };
  if (!domain || domain.length > 253) return { key: "em_domainShape" };
  const labels = domain.split(".");
  if (labels.length < 2) return { key: "em_domainShape" };
  if (labels.some((label) => !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(label))) return { key: "em_domainShape" };
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,24}$/.test(tld)) return { key: "em_domainTld" };
  if (disposableMailDomains.includes(domain)) return { key: "em_disposable" };
  if (!knownMailDomains.includes(domain)) {
    // A school or company domain is fine; only a near-miss of a popular one is worth questioning.
    const suggestion = knownMailDomains.find((known) => editDistance(domain, known) <= 2);
    if (suggestion) return { key: "em_didYouMean", values: { address: `${local}@${suggestion}` } };
  }
  return null;
};
