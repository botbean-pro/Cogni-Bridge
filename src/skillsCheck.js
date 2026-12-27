import { adultItems, dictationLists, limits, namingSets, passages, soundSets, testLanguages, wordLists } from "./skillsCheckContent";

// Scoring for the skills check. No React and no network in here, so it can be tested on its own.
//
// It is built to avoid false alarms. Reading, writing and numbers are only marked "refer" when two checks at least a
// week apart both show the same thing and nothing else explains it, and attention and social communication only when
// home and school both see it. Anything less is "recheck", with the reason it was held back. It never names a condition.

const DAY_MS = 86_400_000;
const storageKey = "cognibridge_skills_check";

export const shuffle = (items, random = Math.random) => {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const forClass = (list, classNumber) => list[Math.min(list.length, Math.max(1, Number(classNumber) || 1)) - 1];
const share = (items, test) => (items.length ? items.filter(test).length / items.length : 0);

/* ---------- Building each task ---------- */

export const wordTrials = (language, form) => {
  const list = wordLists[language][form % 2];
  return shuffle([...list.real.map((text) => ({ text, real: true })), ...list.made.map((text) => ({ text, real: false }))]);
};

export const passageWords = (language, form) => passages[language][form % 2].split(/\s+/);

// Sounds and naming are done once, in the child's strongest language: one they speak at home and can read, if tested.
export const mainLanguage = (child, languages) => {
  const speaks = (language) => child.speaks.includes(language);
  const reads = (language) => child.taught.includes(language);
  return languages.find((language) => speaks(language) && reads(language)) || languages.find(speaks) || languages.find(reads) || languages[0];
};

export const soundTrials = (language, form) => soundSets[language][form % 2]
  .map(([kind, word, match, others]) => ({ kind, word, match, options: shuffle([match, ...others]) }));

// Naming letters isn't fair on a child who hasn't been taught them yet, so they name pictures instead.
export const namingKind = (child, language) => (child.classNumber >= 2 && child.taught.includes(language) ? "letters" : "pictures");

export const namingTrial = (kind, language, form) => {
  const set = kind === "letters" ? namingSets.letters[language][form % 2] : namingSets.pictures[form % 2];
  const items = [];
  while (items.length < 40) {
    const next = shuffle(set);
    // The same thing twice in a row would be quicker to name.
    if (next[0] !== items[items.length - 1]) items.push(...next);
  }
  return { set, items };
};

export const dictationWords = (language, form, classNumber) => dictationLists[language][classNumber >= 5 ? 1 : 0][form % 2];

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

export const compareTrials = (classNumber, count = 20) => Array.from({ length: count }, () => {
  const top = classNumber <= 1 ? 9 : 99;
  const left = randomInt(1, top);
  let right = left;
  while (right === left) right = classNumber <= 1 ? randomInt(1, 9) : Math.min(99, Math.max(1, left + randomInt(-15, 15)));
  return { left, right };
});

export const nextSum = (classNumber) => {
  const pick = randomInt(0, 1);
  let sum;
  if (classNumber <= 2) {
    const a = randomInt(1, 9), b = randomInt(1, classNumber === 1 ? 5 : 9);
    sum = pick || a < b ? { text: `${a} + ${b}`, answer: a + b } : { text: `${a} − ${b}`, answer: a - b };
  } else if (classNumber <= 4) {
    const a = randomInt(6, 20), b = randomInt(2, 9);
    sum = pick || a < b ? { text: `${a} + ${b}`, answer: a + b } : { text: `${a} − ${b}`, answer: a - b };
  } else {
    const a = randomInt(3, 12), b = randomInt(3, 9);
    sum = pick ? { text: `${a} × ${b}`, answer: a * b } : { text: `${a * b} ÷ ${b}`, answer: a };
  }
  const options = new Set([sum.answer]);
  while (options.size < 4) options.add(Math.max(0, sum.answer + randomInt(-4, 4)));
  return { ...sum, options: shuffle([...options]) };
};

/* ---------- Reading aloud ---------- */

// Letters only, so "Moti," and "moti" match. Marks stay, because Hindi vowel signs are marks; the nukta is
// dropped, because speech-to-text writes ज़ and ज for the same word.
export const plainWord = (word) => word.normalize("NFD").replace(/\u093c/g, "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

// Lines a transcript up with the passage and says which passage words weren't heard and where the child got to.
export function alignTranscript(words, transcript) {
  const target = words.map(plainWord);
  const heard = String(transcript || "").split(/\s+/).map(plainWord).filter(Boolean);
  const rows = target.length + 1, columns = heard.length + 1;
  const best = Array.from({ length: rows }, () => new Uint16Array(columns));
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < columns; j += 1) {
      best[i][j] = target[i - 1] === heard[j - 1] ? best[i - 1][j - 1] + 1 : Math.max(best[i - 1][j], best[i][j - 1]);
    }
  }
  const matched = new Set();
  let i = target.length, j = heard.length;
  while (i > 0 && j > 0) {
    // Step back over the passage first, so repeated words ("the") match their earliest place, not the end.
    if (best[i][j] === best[i - 1][j]) i -= 1;
    else if (best[i][j] === best[i][j - 1]) j -= 1;
    else { matched.add(i - 1); i -= 1; j -= 1; }
  }
  const last = matched.size ? Math.max(...matched) : -1;
  return { last, missed: words.map((_, index) => index).filter((index) => index <= last && !matched.has(index)) };
}

export const wordsPerMinute = ({ last, missed, seconds }) => {
  const read = last + 1 - missed.filter((index) => index <= last).length;
  return Math.max(0, Math.round((read * 60) / Math.max(5, seconds)));
};

/* ---------- Dictation ---------- */

// A dot under a letter (nukta) is easily lost in a photo, and many people write ं for ँ, so neither counts as a mistake.
export const plainSpelling = (word) => plainWord(word).replace(/\u0901/g, "\u0902");

// Compares what the AIs read (api/spelling.js) with the dictated words. A word is only settled when two of them saw
// the same letters and both were sure; anything else is "check", which the adult has to decide. So is a word that
// belongs to another number: the child probably skipped a line, and that isn't a spelling mistake.
export const markDictation = (words, readings) => words.map((word, index) => {
  const target = plainSpelling(word);
  const others = words.filter((other) => other !== word).map(plainSpelling);
  const reads = readings.map((reading) => ({ text: reading[index]?.text || "", plain: plainSpelling(reading[index]?.text || ""), sure: reading[index]?.sure === true }));
  const agreed = reads.length >= 2 && !others.includes(reads[0].plain)
    && reads.every((read) => read.sure && read.plain && read.plain === reads[0].plain);
  // If either saw a mistake, show that one, so the adult knows what to look for on the paper.
  const read = (reads.find(({ plain }) => plain && plain !== target) || reads.find(({ plain }) => plain))?.text || "";
  return { word, read, mark: agreed ? (reads[0].plain === target ? "right" : "wrong") : "check" };
});

/* ---------- Scoring one check ---------- */

const scoreWords = (answers) => ({
  accuracy: share(answers, (answer) => answer.real === answer.said),
  ms: median(answers.map((answer) => answer.ms)),
  // Tapping through, or the same button every time, says nothing about reading.
  rushed: answers.length > 0 && (median(answers.map((answer) => answer.ms)) < limits.rushedWordMs
    || share(answers, (answer) => answer.said) >= 0.9 || share(answers, (answer) => !answer.said) >= 0.9),
});

const scoreSounds = (answers, classNumber) => ({
  accuracy: share(answers, (answer) => answer.correct),
  weak: share(answers, (answer) => answer.correct) < forClass(limits.soundsMatched, classNumber),
  rushed: median(answers.map((answer) => answer.ms)) < limits.rushedWordMs,
});

const scoreNaming = (result, classNumber) => {
  const perMinute = wordsPerMinute(result);
  return { perMinute, weak: perMinute < forClass(limits.namesPerMinute[result.kind], classNumber) };
};

// `neat` is null when the letters couldn't be measured (see readDictationPhoto in handwritingAnalysis.js).
const scoreSpelling = ({ words, neat = null }, classNumber) => {
  const mistakes = words.filter((word) => !word.right);
  const right = words.length - mistakes.length;
  return { right, total: words.length, weak: right / words.length < forClass(limits.spellingAccuracy, classNumber), neat, mistakes };
};

const scoreCompare = (answers) => {
  const ms = median(answers.map((answer) => answer.ms));
  return { accuracy: share(answers, (answer) => answer.correct), ms, rushed: answers.length > 0 && ms < limits.rushedCompareMs };
};

const noticed = (answers, items) => items.filter((item) => answers?.[item] === 2).length >= 2;

export function scoreRound(round, child) {
  const adults = Object.fromEntries(Object.entries(adultItems).map(([area, items]) => [
    area, { home: noticed(round.adults?.home, items), school: noticed(round.adults?.school, items) },
  ]));
  const languages = Object.fromEntries(testLanguages.filter((language) => round.words?.[language]).map((language) => {
    const words = scoreWords(round.words[language]);
    const wpm = round.reading?.[language] ? wordsPerMinute(round.reading[language]) : 0;
    const spelling = round.dictation?.[language] ? scoreSpelling(round.dictation[language], child.classNumber) : null;
    const wordsWeak = words.accuracy < forClass(limits.wordAccuracy, child.classNumber)
      || words.ms > forClass(limits.wordMs, child.classNumber);
    const slow = wpm < forClass(limits.wordsPerMinute, child.classNumber);
    // Slow reading aloud isn't enough: the word game or the spelling has to agree before a language counts as weak.
    return [language, { ...words, wpm, spelling, wordsWeak, taught: child.taught.includes(language), weak: slow && (wordsWeak || Boolean(spelling?.weak)) }];
  }));
  const sounds = round.sounds ? scoreSounds(round.sounds, child.classNumber) : null;
  const naming = round.naming ? scoreNaming(round.naming, child.classNumber) : null;
  const score = { at: round.at, adults, homeAsked: Boolean(round.adults?.home), languages, sounds, naming };
  if (!round.compare || !round.sums) return score;
  const compare = scoreCompare(round.compare);
  const sums = Math.round((round.sums.correct * 60) / round.sums.seconds);
  return {
    ...score,
    compare,
    compareWeak: compare.accuracy < limits.compareAccuracy || compare.ms > forClass(limits.compareMs, child.classNumber),
    sums,
    sumsWeak: sums < forClass(limits.sumsPerMinute, child.classNumber),
  };
}

// Which tested languages show a sign. A language the child hasn't been taught to read yet only counts when there is
// no other to go by.
const signIn = (score, shows) => {
  const tested = Object.values(score.languages);
  const fair = tested.filter((language) => language.taught);
  return { fair, any: (fair.length ? fair : tested).some(shows), all: fair.length > 0 && fair.every(shows) };
};
// Whether an earlier check showed the same thing as this one: every fair language weak, or only some of them.
const showedBefore = (sign, all) => (score) => (all ? sign(score).all : sign(score).any);
const readingSign = (score) => signIn(score, (language) => language.weak);
const spellingSign = (score) => signIn(score, (language) => Boolean(language.spelling?.weak));

/* ---------- Putting the checks together ---------- */

const note = (key, values) => ({ key, values });
const noticedNote = ({ home, school }) => (home || school) && note(home && school ? "sk_wBoth" : home ? "sk_wHome" : "sk_wSchool");

// Why a result can't be trusted yet, whatever the area.
const repeatHolds = (scores, shows) => {
  if (scores.length < 2) return [note("sk_hOnce")];
  const [before, now] = scores.slice(-2);
  if (now.at - before.at < limits.daysBetweenChecks * DAY_MS) return [note("sk_hSoon")];
  return shows(before) ? [] : [note("sk_hOnce")];
};

const childHolds = (child) => [
  child.senses && note("sk_hSenses"),
  child.missedSchool && note("sk_hMissed"),
  child.unwell && note("sk_hUnwell"),
].filter(Boolean);

// When the tasks look fine but every adult asked is worried, it isn't "clear": tests miss children too.
const finish = (area, score, sign, why, holds, notes = []) => {
  const { home, school } = score.adults[area];
  if (sign) return { area, level: holds.length ? "recheck" : "refer", why, holds, notes };
  if (school && (home || !score.homeAsked)) return { area, level: "recheck", why: [noticedNote({ home, school })], holds: [note("sk_hTasksFine")], notes };
  return { area, level: "clear", why: [], holds: [], notes };
};

const untaughtNotes = (fair, entries) => (fair.length ? entries.filter(([, language]) => !language.taught).map(([language]) => note("sk_nNotCounted", { language })) : []);
const homeLanguageHold = (score, child) => child.speaks.some((language) => !score.languages[language]) && note("sk_hHomeLanguage");

function readingArea(scores, child) {
  const now = scores[scores.length - 1];
  const { fair, any, all } = readingSign(now);
  const entries = Object.entries(now.languages);
  const rushed = entries.some(([, language]) => language.rushed) || Boolean(now.sounds?.rushed);
  const adults = now.adults.reading;
  const basicsFine = now.sounds && now.naming && !now.sounds.weak && !now.naming.weak;
  // Both being weak is an early sign of reading trouble, even in a child who reads well enough for now.
  const early = !any && Boolean(now.sounds?.weak && now.naming?.weak);
  const why = [
    ...entries.filter(([, language]) => language.weak).flatMap(([language, score]) => [
      note("sk_wAloud", { language }), score.wordsWeak && note("sk_wWords", { language }), score.spelling?.weak && note("sk_wSpelling", { language }),
    ]),
    now.sounds?.weak && note("sk_wSounds"),
    now.naming?.weak && note("sk_wNaming"),
    noticedNote(adults),
  ].filter(Boolean);
  const holds = [
    rushed && note("sk_hRushed"),
    early && note("sk_hEarly"),
    !fair.length && note("sk_hNotTaught"),
    ...(any && !all ? entries.filter(([, language]) => language.taught && !language.weak).map(([language]) => note("sk_hFineIn", { language })) : []),
    homeLanguageHold(now, child),
    any && basicsFine && !adults.home && !adults.school && note("sk_hBasicsFine"),
    ...childHolds(child),
    ...(any ? repeatHolds(scores, showedBefore(readingSign, all)) : []),
  ].filter(Boolean);
  return finish("reading", now, any || early || rushed, why, holds, untaughtNotes(fair, entries));
}

// Spelling decides this one. Neatness is only shown: it is measured from one photo and hasn't been proven on children.
function writingArea(scores, child) {
  const now = scores[scores.length - 1];
  const entries = Object.entries(now.languages).filter(([, language]) => language.spelling);
  if (!entries.length) return null;
  const { fair, any, all } = spellingSign(now);
  const adults = now.adults.writing;
  const why = [...entries.filter(([, language]) => language.spelling.weak).map(([language]) => note("sk_wSpelling", { language })), noticedNote(adults)].filter(Boolean);
  const holds = [
    !fair.length && note("sk_hNotTaught"),
    ...(any && !all ? entries.filter(([, language]) => language.taught && !language.spelling.weak).map(([language]) => note("sk_hSpellFineIn", { language })) : []),
    homeLanguageHold(now, child),
    !adults.home && !adults.school && note("sk_hNobody"),
    ...childHolds(child),
    ...repeatHolds(scores, showedBefore(spellingSign, all)),
  ].filter(Boolean);
  return {
    ...finish("writing", now, any, why, holds, [
      ...untaughtNotes(fair, entries),
      ...entries.filter(([, language]) => !language.spelling.neat).map(([language]) => note("sk_nNeatSkipped", { language })),
    ]),
    mistakes: entries.flatMap(([, language]) => language.spelling.mistakes),
    neat: [...new Set(entries.flatMap(([, language]) => language.spelling.neat || []))].map((sign) => note(`hw_sign_${sign}`)),
  };
}

// The number games are optional, so this goes by the checks that included them.
function mathsArea(allScores, child) {
  const scores = allScores.filter((score) => score.compare);
  if (!scores.length) return null;
  const now = scores[scores.length - 1];
  const both = now.compareWeak && now.sumsWeak;
  const why = [both ? note("sk_wNumbers") : now.sumsWeak && note("sk_wSums"), noticedNote(now.adults.maths)].filter(Boolean);
  const holds = [
    now.compare.rushed && note("sk_hRushed"),
    now.sumsWeak && !now.compareWeak && note("sk_hPractice"),
    ...childHolds(child),
    ...repeatHolds(scores, (score) => score.sumsWeak && (score.compareWeak || !now.compareWeak)),
  ].filter(Boolean);
  return finish("maths", now, now.sumsWeak || now.compare.rushed, why, holds);
}

// Attention and social communication come from adults only, and home and school have to agree.
function adultArea(area, scores, child) {
  const now = scores[scores.length - 1];
  const { home, school } = now.adults[area];
  const notAsked = note("sk_hHomeNotAsked");
  return finish(area, now, home || school, [noticedNote({ home, school })], [
    home !== school && (now.homeAsked ? note("sk_hOnePlace") : notAsked),
    child.senses && note("sk_hSenses"),
  ].filter(Boolean), now.homeAsked || school ? [] : [notAsked]);
}

export function summarize({ child, rounds }) {
  const scores = rounds.map((round) => scoreRound(round, child));
  const areas = [readingArea(scores, child), writingArea(scores, child), mathsArea(scores, child), adultArea("attention", scores, child), adultArea("social", scores, child)];
  return { scores, areas: areas.filter(Boolean) };
}

/* ---------- Saving: this browser only ---------- */

export const readSkillsCheck = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    return saved?.child && Array.isArray(saved.rounds) && saved.rounds.length ? saved : null;
  } catch {
    return null;
  }
};
export const saveSkillsCheck = (check) => {
  try { localStorage.setItem(storageKey, JSON.stringify(check)); } catch { /* It still shows until the page closes. */ }
};
export const clearSkillsCheck = () => {
  try { localStorage.removeItem(storageKey); } catch { /* Nothing was saved. */ }
};
