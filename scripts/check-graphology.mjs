// Checks the rules the personality test (/personality) takes from the graphology book, and writes a list for the
// author to go through. It calls no AI and costs nothing. Run it after every change to the rules:
//
//   node scripts/check-graphology.mjs
//
// graphology/rules.json: `features` in the order they are shown ("ask" marks the ones the person answers, because a
//   photo can't show them), and `rules`, each with a look, its meaning, the printed page and the sentence it came from.
//   `trait` and `points` say where a reading goes in the results. A rule with `skip` is never shown: "uneven" looks
//   only lead to a kind note, because a child who finds writing hard writes like that for other reasons.
// graphology/book.txt: the book's words, with "=== page 12 ===" above each page. The PDF has no text in it, so this
//   was read from pictures of the pages.
// graphology/rules-to-check.txt: the list for the author. Once they agree, set "reviewed" to true in rules.json.
// graphology/rules-packed.txt: the rules for the live site, without the book's own sentences. Put them there with
//   npx vercel env add GRAPHOLOGY_RULES production --sensitive --force < graphology/rules-packed.txt
//   and then redeploy, because a running site keeps its old settings.
//
// The book is copyrighted and this repo is public: graphology/ is git-ignored. Don't commit anything from it.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { askedLooks, traits } from "../src/personalityTest.js";

const file = (name) => path.resolve("graphology", name);

// Students see the results, so no meaning may touch on these.
const sensitive = /\b(ill(ness)?|disease|disorder|depress\w*|suicid\w*|mental(ly)?|psycho(sis|tic|path\w*)|addict\w*|alcohol\w*|drugs?|sex(ual\w*)?|lust\w*|crim(e|inal\w*)|thie(f|ves)|steal\w*|liars?|lying|lies|dishonest\w*|deceit\w*|deceptive|fraud\w*|cheat\w*|intelligen\w*|iq|stupid\w*|parent(s|ing)? (who|were|did)|childhood)\b/i;

// Letters and digits only: the page pictures lose some spaces and punctuation.
const plain = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export function findProblems(book, bookText) {
  const parts = bookText.split(/^=== page (.+) ===$/m);
  const pages = new Map();
  for (let index = 1; index < parts.length; index += 2) pages.set(parts[index], parts[index + 1]);
  const features = new Set(book.features.map((feature) => feature.id));
  const problems = [], seen = new Set();
  for (const rule of book.rules) {
    const say = (problem) => problems.push(`${rule.id || rule.look}: ${problem}`);
    if (seen.has(rule.id)) say("used twice");
    seen.add(rule.id);
    if (!features.has(rule.feature)) say(`unknown feature "${rule.feature}"`);
    if (!rule.look) say("has no look");
    // A sentence may run on to the next page.
    const text = plain(`${pages.get(String(rule.page)) || ""} ${pages.get(String(rule.page + 1)) || ""}`);
    const quote = plain(rule.quote || "");
    if (quote.length < 12 || !text.includes(quote)) say(`its sentence isn't on page ${rule.page}`);
    if (rule.skip) {
      if (!["uneven", "harsh"].includes(rule.skip)) say(`unknown skip "${rule.skip}"`);
      continue;
    }
    if (!rule.meaning || !rule.meaning_hi || !rule.look_hi) say("a meaning or its Hindi is missing");
    if (sensitive.test(`${rule.look} ${rule.meaning}`)) say("sensitive topic");
    if (rule.trait ? !traits.includes(rule.trait) || !["up", "down"].includes(rule.points) : rule.points) say("trait and points don't fit together");
  }
  const asked = book.rules.filter((rule) => book.features.find((feature) => feature.id === rule.feature)?.ask).map((rule) => rule.id);
  const onPage = Object.values(askedLooks).flat();
  for (const id of [...asked, ...onPage]) if (!asked.includes(id) || !onPage.includes(id)) problems.push(`${id}: asked in only one of rules.json and personalityTest.js`);
  return problems;
}

// How the photo is judged: the same limits as describeMeasured in api/graphology.js and sizeLook in personalityTest.js.
const limits = [
  "Slant: up to 3 degrees is upright, 4 to 12 a little, 13 to 20 about 15 degrees, and more is a lot.",
  "Line direction: under 1 degree is level, 1 to 2 gentle, and more is steep (samples 1.5 to 1.8).",
  "Line shape: words up to 0.1 off their line are dead straight, 0.1 to 0.3 is a natural wobble, and more is wavy or jumping.",
  "On lined paper: up to 0.1 from the printed line is on it, 0.2 to 0.4 above is just above, 0.5 or more above is far above, and 0.2 or more below is cut through (pages 14 to 16).",
  "Letter size: under 1.75 mm is \"less than 2\", up to 2.5 \"about 2\", up to 3.5 \"about 3\", up to 5.25 \"4 to 5\", and more is \"more than 5\". This takes the sheet as A4.",
  "Tall letters: 3 or more is towering, and 1.4 or less is hardly taller. Sample 5.2 calls 2.1 short, but a lot of children's print is like that, so this is stricter on purpose.",
  "Letter tails: 1.4 or more is long, and 0.4 or less is hardly below the line. Sample 5.7 calls 1.0 short; this is stricter for the same reason.",
  "Small letters: big when tall letters are up to 1.8 and tails up to 0.8, and tiny when tall letters are 2.2 or more, or tails 1.3 or more (samples 5.3 and 5.4).",
  "Line spacing: under 0.1 of empty space is touching, and 1 or more is wide (samples 8.1 to 8.3).",
  "Word spacing: 1.3 to 2.2 is average (the book says 1.5 to 2).",
  "Letter spacing: 0.5 or more is far apart.",
  "Margins: an eighth of the sheet's width is 12.5%. Under 7% is narrow, and over 18% is wide.",
];

export function forAuthor(book) {
  const shown = book.rules.filter((rule) => !rule.skip);
  const lines = [
    `Rules taken from ${book.title}`,
    "Please check that each one says what the book says, and mark anything that is wrong or missing.",
    "\"Counts as\" is how the test sorts a reading under its five traits. That sorting is ours, not the book's.",
  ];
  for (const { id, name, ask } of book.features) {
    const rules = shown.filter((rule) => rule.feature === id);
    if (rules.length) lines.push("", `${name.toUpperCase()}${ask ? " (the person answers this, because a photo can't show it)" : ""}`);
    for (const rule of rules) {
      lines.push(`  ${rule.look}`, `      Means: ${rule.meaning}`);
      if (rule.trait) lines.push(`      Counts as: ${rule.points === "up" ? "more" : "less"} ${{ kindness: "caring about others", imagination: "imaginative" }[rule.trait] || rule.trait}`);
      lines.push(`      Page ${rule.page}: "${rule.quote}"`);
    }
  }
  const hidden = (skip) => book.rules.filter((rule) => rule.skip === skip).map((rule) => `  ${book.features.find((feature) => feature.id === rule.feature).name}: ${rule.look} (page ${rule.page})`);
  lines.push(
    "", "SEEN BUT NOT EXPLAINED TO THE STUDENT",
    "A child who finds writing hard may write like this for that reason, so they get a kind note instead:", ...hidden("uneven"),
    "Too upsetting to read about yourself:", ...hidden("harsh"),
    "", "HOW THE PHOTO IS MEASURED",
    "Where the book gives no number, we measured its own samples. Please change any limit that looks wrong.",
    "Lengths are in small-letter heights, the height of an n, unless it says otherwise.", ...limits.map((limit) => `  ${limit}`),
    "", "LEFT OUT",
    "  Changing pressure (page 44) and the glossary (pages 100 to 106) apart from the circled i dots.",
    "  Anything about parents, childhood, health, honesty, crime, sex, money or intelligence.",
  );
  return `${lines.join("\n")}\n`;
}

// What api/graphology.js unpacks from the GRAPHOLOGY_RULES setting.
export const packRules = (book) => (
  gzipSync(JSON.stringify({ ...book, rules: book.rules.map(({ quote, ...rule }) => rule) }), { level: 9 }).toString("base64"));

async function main() {
  const book = JSON.parse(await readFile(file("rules.json"), "utf8"));
  const problems = findProblems(book, await readFile(file("book.txt"), "utf8"));
  if (problems.length) throw new Error(problems.join("\n"));
  await writeFile(file("rules-to-check.txt"), forAuthor(book));
  await writeFile(file("rules-packed.txt"), packRules(book));
  const hidden = book.rules.filter((rule) => rule.skip).length;
  console.log(`${book.rules.length} rules, every sentence found in the book. ${hidden} are never shown to students.`);
  console.log(`${book.reviewed ? "The author has checked them" : "Ask the author to check them"}: ${file("rules-to-check.txt")}`);
  console.log(`The live site keeps its old rules until you add the new ones to Vercel: ${file("rules-packed.txt")}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
