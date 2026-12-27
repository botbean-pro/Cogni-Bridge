import { dictationWords } from "./skillsCheck";
import { adultItems, wordLists } from "./skillsCheckContent";

// Made-up children for showing the summary without a ten-minute check. They go through the same scoring as a
// real one. None of this is anyone's data.

const DAY_MS = 86_400_000;

// `right` of 16 words correct; the mistakes alternate so it doesn't look like one button being held down.
const words = (language, form, right, ms) => {
  const list = wordLists[language][form];
  return [...list.real, ...list.made].map((text, index) => {
    const real = index < 8;
    const wrong = (index * 5) % 16 >= right;
    return { text, real, said: wrong ? !real : real, ms };
  });
};
const sounds = (right, ms) => Array.from({ length: 8 }, (_, index) => ({ correct: index < right, ms }));
const naming = (perMinute) => ({ kind: "letters", last: 39, missed: [], seconds: 2400 / perMinute });
// `misspelled` maps the words the child got wrong to what they wrote.
const dictation = (language, form, misspelled, neat) => ({
  words: dictationWords(language, form, 4).map((word) => ({ word, read: misspelled[word] || word, right: !misspelled[word] })),
  neat,
});
const compare = (right, ms) => Array.from({ length: 20 }, (_, index) => ({ correct: index < right, ms }));
const often = (...areas) => Object.fromEntries(areas.flatMap((area) => adultItems[area]).map((item) => [item, 2]));

const round = (daysAgo, form, { hindi, english, misspelled = {}, neat = [], sound = [8, 5200], names = 70, numbers = [20, 900], sums = 14, home = {}, school = {} }) => ({
  at: Date.now() - daysAgo * DAY_MS,
  form,
  words: { Hindi: words("Hindi", form, hindi[0], hindi[2]), English: words("English", form, english[0], english[2]) },
  reading: { Hindi: { last: hindi[1] - 1, missed: [], seconds: 60 }, English: { last: english[1] - 1, missed: [], seconds: 60 } },
  dictation: { Hindi: dictation("Hindi", form, misspelled, null), English: dictation("English", form, misspelled, neat) },
  sounds: sounds(...sound),
  naming: naming(names),
  compare: compare(...numbers),
  sums: { correct: sums, seconds: 60 },
  adults: { home, school },
});

const child = (overrides) => ({ classNumber: 4, taught: ["Hindi", "English"], speaks: ["Hindi"], senses: false, missedSchool: false, unwell: false, ...overrides });

// hindi / english: [words right out of 16, words read in a minute, milliseconds per word]
export const sampleChecks = [
  {
    id: "reading",
    labelKey: "sk_sReading",
    make: () => {
      const adults = often("reading", "writing");
      const result = { hindi: [10, 24, 4600], english: [9, 19, 4900], neat: ["size"], sound: [4, 6100], names: 38, home: adults, school: adults };
      const before = { "जाल": "जल", "गिलास": "गीलास", "झूला": "झुला", "चम्मच": "चमच", bed: "deb", frog: "forg", truck: "truk", basket: "baskit", elephant: "elefant" };
      const now = { "थाली": "थालि", "किसान": "कीसान", "भालू": "भालु", "गुब्बारा": "गुबारा", snake: "snaek", brush: "bursh", pocket: "poket", umbrella: "umbrela" };
      return { child: child(), rounds: [round(15, 0, { ...result, misspelled: before }), round(0, 1, { ...result, misspelled: now, hindi: [11, 27, 4300], names: 41 })] };
    },
  },
  {
    id: "language",
    labelKey: "sk_sLanguage",
    make: () => ({ child: child({ taught: ["Hindi"] }), rounds: [round(0, 0, { hindi: [15, 66, 1700], english: [9, 18, 3900], misspelled: { "झूला": "झुला", frog: "forg", drum: "dram", truck: "trak", basket: "baskit", elephant: "elifent" } })] }),
  },
  {
    id: "rushed",
    labelKey: "sk_sRushed",
    make: () => ({ child: child(), rounds: [round(0, 0, { hindi: [8, 58, 260], english: [8, 55, 240], misspelled: { "चम्मच": "चमच", truck: "truk" }, sound: [4, 310], names: 61, numbers: [11, 190], sums: 12 })] }),
  },
  {
    id: "numbers",
    labelKey: "sk_sNumbers",
    make: () => {
      const result = { hindi: [15, 64, 1800], english: [14, 58, 2100], numbers: [15, 2500], sums: 4, home: often("attention"), school: often("maths", "attention") };
      return { child: child(), rounds: [round(16, 0, result), round(0, 1, result)] };
    },
  },
];
