// Loads NCERT textbook chapters into Supabase (public.ncert_passages) so Cogni-Flow can quote them.
//
// Put the chapter PDFs in a folder per class and subject, as NCERT's "Download complete book" zips unpack:
//   ncert/10/Science/jesc101.pdf, jesc102.pdf, ...
//   ncert/11/Physics Part 1/keph101.pdf, ...
// The subject folder name is what students see in the answer's citation, so name it the way you want it shown.
//
// Run from the project root, with SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_URL in .env.local:
//   node --env-file=.env.local scripts/ingest-ncert.mjs            (every class in ncert/)
//   node --env-file=.env.local scripts/ingest-ncert.mjs 9 10       (only these classes)
//   node --env-file=.env.local scripts/ingest-ncert.mjs --dry-run  (read the PDFs, upload nothing)
// Re-running replaces a chapter's passages, so it is safe to run again after adding books.
//
// The service-role key bypasses row-level security. It stays on your machine: never put it in a
// VITE_ variable, in Vercel, or in a commit.

import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const ROOT = path.resolve("ncert");
const PASSAGE_CHARS = 1200;
const OVERLAP_CHARS = 150;
const BATCH_SIZE = 200;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyClasses = new Set(args.filter((arg) => /^\d{1,2}$/.test(arg)).map(Number));

// NCERT's per-book extras: "ps" is the contents and foreword, "an" the answers, "a1"/"a2" appendices.
const isChapterFile = (name) => /\.pdf$/i.test(name) && !/(ps|an|a\d)\.pdf$/i.test(name);

// NCERT chapter files end in the chapter number: jesc106.pdf is chapter 6.
const chapterNumberOf = (name) => {
  const match = name.match(/(\d{2})\.pdf$/i);
  return match ? Number(match[1]) : null;
};

// Page furniture that would otherwise end up in every passage.
const isNoise = (line) => /^reprint\s+\d{4}/i.test(line) || /^\d{1,3}$/.test(line) || /^(rationalised|ncert textbook)/i.test(line);

async function readPdfPages(file) {
  const document = await getDocument({ data: new Uint8Array(await readFile(file)), useSystemFonts: true, disableFontFace: true, verbosity: 0 }).promise;
  const pages = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    let text = "";
    for (const item of items) {
      text += item.str;
      text += item.hasEOL ? "\n" : "";
    }
    const lines = text.split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => line && !isNoise(line));
    pages.push(lines.join("\n"));
  }
  await document.destroy();
  return pages;
}

// The chapter title is usually the first line on page 1 that reads like a heading.
function guessTitle(firstPage, chapterNumber) {
  const candidate = firstPage.split("\n").slice(0, 12).find((line) =>
    line.length >= 3 && line.length <= 80 && /[a-z]/i.test(line) && !/^(chapter|unit)\b/i.test(line) && !/^\d/.test(line));
  return candidate || (chapterNumber ? `Chapter ${chapterNumber}` : "Chapter");
}

// Splits a chapter into passages of about PASSAGE_CHARS, breaking at a paragraph or sentence where it can,
// with a little overlap so an idea cut at a boundary still appears whole in one of the two passages.
function toPassages(pages) {
  const passages = [];
  let buffer = "";
  let bufferPage = 1;
  const flush = () => {
    const content = buffer.trim();
    if (content.length >= 80) passages.push({ content, page_start: bufferPage });
  };
  pages.forEach((pageText, index) => {
    const paragraphs = pageText.split(/\n(?=[A-Z0-9•(])/).map((paragraph) => paragraph.replace(/\n/g, " ").trim()).filter(Boolean);
    for (const paragraph of paragraphs) {
      if (!buffer) bufferPage = index + 1;
      if (buffer.length + paragraph.length + 1 <= PASSAGE_CHARS) {
        buffer = buffer ? `${buffer} ${paragraph}` : paragraph;
        continue;
      }
      // Too long: fill the passage up to a sentence end, then start the next one with some overlap.
      let rest = buffer ? `${buffer} ${paragraph}` : paragraph;
      while (rest.length > PASSAGE_CHARS) {
        const window = rest.slice(0, PASSAGE_CHARS);
        const sentenceEnd = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "));
        const cut = sentenceEnd > PASSAGE_CHARS / 2 ? sentenceEnd + 1 : window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : PASSAGE_CHARS;
        buffer = rest.slice(0, cut);
        flush();
        const overlapStart = Math.max(0, cut - OVERLAP_CHARS);
        const nextSpace = rest.indexOf(" ", overlapStart);
        rest = rest.slice(nextSpace > 0 && nextSpace < cut ? nextSpace + 1 : cut).trim();
        bufferPage = index + 1;
      }
      buffer = rest;
    }
  });
  flush();
  return passages;
}

async function listDirs(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

async function main() {
  try {
    await stat(ROOT);
  } catch {
    console.error(`No ncert/ folder found at ${ROOT}. Create it and add PDFs as ncert/<class>/<subject>/<chapter>.pdf.`);
    process.exit(1);
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!dryRun && (!url || !serviceKey)) {
    console.error("Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local, then run with: node --env-file=.env.local scripts/ingest-ncert.mjs");
    process.exit(1);
  }
  const supabase = dryRun ? null : createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let totalPassages = 0;
  let totalChars = 0;
  for (const classDir of await listDirs(ROOT)) {
    const classLevel = Number(classDir.replace(/\D/g, ""));
    if (!(classLevel >= 1 && classLevel <= 12)) {
      console.warn(`Skipping ncert/${classDir}: the folder name should be a class number from 1 to 12.`);
      continue;
    }
    if (onlyClasses.size && !onlyClasses.has(classLevel)) continue;

    for (const subject of await listDirs(path.join(ROOT, classDir))) {
      const subjectDir = path.join(ROOT, classDir, subject);
      const files = (await readdir(subjectDir)).filter(isChapterFile).sort();
      for (const file of files) {
        const sourceFile = `${classLevel}/${subject}/${file}`;
        let pages;
        try {
          pages = await readPdfPages(path.join(subjectDir, file));
        } catch (error) {
          console.warn(`  ${sourceFile}: could not read the PDF (${error.message}); skipped.`);
          continue;
        }
        const chapterNumber = chapterNumberOf(file);
        const chapterTitle = guessTitle(pages[0] || "", chapterNumber).slice(0, 200);
        const rows = toPassages(pages).map((passage, chunkIndex) => ({
          class_level: classLevel,
          subject: subject.slice(0, 80),
          chapter_number: chapterNumber,
          chapter_title: chapterTitle,
          source_file: sourceFile,
          page_start: passage.page_start,
          chunk_index: chunkIndex,
          content: passage.content.slice(0, 4000),
        }));
        const chars = rows.reduce((sum, row) => sum + row.content.length, 0);
        if (!rows.length) {
          console.warn(`  ${sourceFile}: no text found (a scanned or Hindi-font PDF?); skipped.`);
          continue;
        }

        if (!dryRun) {
          const { error: deleteError } = await supabase.from("ncert_passages").delete().eq("source_file", sourceFile);
          if (deleteError) throw new Error(`${sourceFile}: ${deleteError.message}`);
          for (let start = 0; start < rows.length; start += BATCH_SIZE) {
            const { error: insertError } = await supabase.from("ncert_passages").insert(rows.slice(start, start + BATCH_SIZE));
            if (insertError) throw new Error(`${sourceFile}: ${insertError.message}`);
          }
        }
        totalPassages += rows.length;
        totalChars += chars;
        console.log(`  Class ${classLevel} ${subject} — ${chapterNumber ? `ch ${chapterNumber}: ` : ""}${chapterTitle} (${rows.length} passages)`);
      }
    }
  }

  const megabytes = (totalChars / 1024 / 1024).toFixed(1);
  console.log(`\n${dryRun ? "Would upload" : "Uploaded"} ${totalPassages} passages, ${megabytes} MB of text (about ${(megabytes * 3).toFixed(0)} MB in the database with its search index).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
