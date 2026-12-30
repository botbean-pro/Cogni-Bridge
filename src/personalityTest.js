// The questionnaire half of the personality test (/personality): the 20-item Mini-IPIP (Donnellan, Oswald, Baird
// and Lucas, 2006), which measures the "Big Five" traits. Its items come from the International Personality Item
// Pool, which is public domain. Pure functions, no React. Item text is pe_q1 to pe_q20 in i18nPersonality.js; the
// English wording is the original, the other languages are our own translations and haven't been validated.

export const traits = ["outgoing", "kindness", "organised", "calm", "imagination"];

// The scale as published, in order. "calm" is its neuroticism scale turned round (a high score is a calm person),
// so every trait reads as a strength.
const items = [
  ["outgoing", 1], ["kindness", 1], ["organised", 1], ["calm", -1], ["imagination", 1],
  ["outgoing", -1], ["kindness", -1], ["organised", -1], ["calm", 1], ["imagination", -1],
  ["outgoing", 1], ["kindness", 1], ["organised", 1], ["calm", -1], ["imagination", -1],
  ["outgoing", -1], ["kindness", -1], ["organised", -1], ["calm", 1], ["imagination", -1],
];
export const questions = items.map(([trait, direction], index) => ({ key: `pe_q${index + 1}`, trait, direction }));
export const answerKeys = ["pe_a1", "pe_a2", "pe_a3", "pe_a4", "pe_a5"];

export const MIN_SCORE = 4;
export const MAX_SCORE = 20;

// Thirds of the scale itself. They describe the person's own answers and are not norms: there is nothing here to
// compare them with other people.
const bandFor = (score) => (score <= 9 ? "low" : score >= 15 ? "high" : "mid");

// `answers` holds 1 (very inaccurate) to 5 (very accurate) for each question, in order.
export function scoreAnswers(answers) {
  if (answers.length !== questions.length || answers.some((answer) => !Number.isInteger(answer) || answer < 1 || answer > 5)) {
    throw new Error("Every question needs an answer from 1 to 5.");
  }
  return traits.map((trait) => {
    const score = questions.reduce((sum, question, index) => (
      question.trait === trait ? sum + (question.direction > 0 ? answers[index] : 6 - answers[index]) : sum), 0);
    return { trait, score, band: bandFor(score) };
  });
}

// Some items are worded the other way round, so one answer for all of them can't be a real description.
export const sameAnswerThroughout = (answers) => new Set(answers).size === 1;

// What the page asks about the sheet: how tall a small letter is, for people with a ruler, and what the back feels
// like, which no photo shows. The ids are the book's looks in graphology/rules.json; the labels are pe_size1,
// pe_pressure1, ...
export const askedLooks = {
  size: ["size-tiny", "size-small", "size-medium", "size-large", "size-huge"],
  pressure: ["pressure-light", "pressure-medium", "pressure-heavy", "pressure-deep"],
};

// Without an answer, the size comes from the photo: `mm` is the height of a small letter (src/handwritingMeasure.js).
// The book's sizes are "less than 2", "about 2", "about 3", "4 to 5" and "more than 5" mm.
export const sizeLook = (mm) => (mm ? askedLooks.size[[1.75, 2.5, 3.5, 5.25].filter((limit) => mm >= limit).length] : "");

// Puts the book's readings of the handwriting under the traits. They sit beside the person's own answers and never
// change the score, because studies haven't found that handwriting shows personality. Don't add them up either: we
// hide the book's harsh readings, so a total would lean towards the kind ones ("organised" for nearly everyone).
export const sortFindings = (findings) => ({
  byTrait: Object.fromEntries(traits.map((trait) => [trait, findings.filter((finding) => finding.trait === trait)])),
  others: findings.filter((finding) => !finding.trait),
});

// Results stay on this device, apart for each student because school computers are shared. Someone who isn't signed in
// (`student` is empty) keeps theirs until the tab is closed.
const storageKey = "cognibridge_personality";
const placeFor = (student) => (student ? [localStorage, `${storageKey}:${encodeURIComponent(student)}`] : [sessionStorage, storageKey]);

export const savePersonality = (student, result) => {
  try {
    const [store, key] = placeFor(student);
    store.setItem(key, JSON.stringify(result));
  } catch { /* It still shows until the page closes. */ }
};
export const clearPersonality = (student) => {
  try {
    const [store, key] = placeFor(student);
    store.removeItem(key);
  } catch { /* Nothing was saved. */ }
};
const load = (student) => {
  try {
    const [store, key] = placeFor(student);
    const saved = JSON.parse(store.getItem(key) || "null");
    scoreAnswers(saved.answers);
    const writing = Array.isArray(saved.writing?.findings) ? saved.writing : null;
    return { answers: saved.answers, writing, step: saved.step === "writing" && !writing ? "writing" : "results" };
  } catch {
    return null;
  }
};
// `writing` is the reply from api/graphology.js, or null. The handwriting part asks people to sign in halfway, so
// answers given just before signing in move to the account, and `step` takes them back to that part.
export const readPersonality = (student) => {
  const saved = load(student);
  if (saved || !student) return saved;
  const justNow = load("");
  if (justNow) {
    savePersonality(student, justNow);
    clearPersonality("");
  }
  return justNow;
};
