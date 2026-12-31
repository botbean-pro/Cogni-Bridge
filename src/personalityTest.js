// The questionnaire half of the personality test (/personality) and the report that goes to a student's mentors. Pure
// functions, no React. The questions follow the 20-item Mini-IPIP (Donnellan, Oswald, Baird and Lucas, 2006), which
// measures the "Big Five" traits and is public domain. It was written for adults, so pe_q1 to pe_q20 in
// i18nPersonality.js ask the same things in plain words, answered yes, maybe or no. That version is ours and hasn't
// been validated in any language, so the scores are a rough guide.

// Whether students see what the book says about their handwriting, with its page numbers. It is on while people try
// the site out. Off, only their mentors see it and the student gets the short report. Switch it when the owner asks.
export const studentsSeeHandwriting = true;

// Whether the letters are measured against a sheet of A4 in the photo (src/a4Sheet.js), so that their size is only asked
// when there is none. Off, everything works as it did before: the size is asked ahead of the photo. Switch it when the
// owner asks.
export const a4SheetEnabled = false;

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
// In the order of the buttons, with what each one counts for on the 1 to 5 scale of the original.
export const answerChoices = [["yes", 5], ["maybe", 3], ["no", 1]];

export const MIN_SCORE = 4;
export const MAX_SCORE = 20;

// Thirds of the scale itself. They describe the person's own answers and are not norms: there is nothing here to
// compare them with other people.
const bandFor = (score) => (score <= 9 ? "low" : score >= 15 ? "high" : "mid");

// `answers` holds a number from 1 (not me at all) to 5 (just like me) for each question, in order. Results saved before
// the answers were yes, maybe and no can also have a 2 or a 4.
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

// What a student's mentors get (src/personalityReports.js): the scores and the handwriting reading. The single answers
// stay on the student's device.
export const toReport = ({ answers, writing }) => ({
  scores: Object.fromEntries(scoreAnswers(answers).map(({ trait, score }) => [trait, score])),
  sameAnswer: sameAnswerThroughout(answers),
  writing,
});

// A report was written by the student's browser, so the mentor's page takes only what it knows how to show.
const words = (value) => (typeof value === "string" ? value.slice(0, 400) : "");
const reading = (source) => ({ feature: words(source?.feature), look: words(source?.look), meaning: words(source?.meaning) });
export function fromReport(report) {
  const { scores, sameAnswer, writing } = report;
  return {
    scores: traits.map((trait) => {
      const score = scores[trait];
      if (!Number.isInteger(score) || score < MIN_SCORE || score > MAX_SCORE) throw new Error(`The report has no ${trait} score.`);
      return { trait, score, band: bandFor(score) };
    }),
    sameAnswer: sameAnswer === true,
    writing: Array.isArray(writing?.findings) ? {
      title: words(writing.title),
      author: words(writing.author),
      reviewed: writing.reviewed === true,
      uneven: writing.uneven === true,
      findings: writing.findings.slice(0, 100).map((finding, index) => ({
        ...reading(finding),
        id: index,
        trait: traits.includes(finding?.trait) ? finding.trait : null,
        points: finding?.points === "up" || finding?.points === "down" ? finding.points : null,
        page: Number.isInteger(finding?.page) ? finding.page : "",
        hi: reading(finding?.hi),
      })),
    } : null,
  };
}

// Results are kept on this device, apart for each student because school computers are shared. Someone who isn't
// signed in (`student` is empty) keeps theirs until the tab is closed.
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
    const sent = typeof saved.sent === "boolean" ? { sent: saved.sent } : {};
    return { answers: saved.answers, writing, step: saved.step === "writing" && !writing ? "writing" : "results", ...sent };
  } catch {
    return null;
  }
};
// `writing` is the reply from api/graphology.js, or null. `sent` says whether the student's mentors have this result:
// false means it goes to them as soon as it is finished. It is missing on results that people finished without being
// told about that, so those only go when the student asks for it.
//
// The handwriting part asks people to sign in halfway, so answers given just before signing in move to the account, and
// `step` takes them back to that part.
export const readPersonality = (student) => {
  const saved = load(student);
  if (saved || !student) return saved;
  const justNow = load("");
  if (justNow) {
    if (justNow.step === "results") delete justNow.sent;
    savePersonality(student, justNow);
    clearPersonality("");
  }
  return justNow;
};
