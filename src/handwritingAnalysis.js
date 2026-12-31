import { fetchWithAuth } from "./components/student/flow/flowApi";
import { findA4Sheet, placeOn, spotAt, viewOf } from "./a4Sheet";
import { measureSheet, measureSheetAsA4, measureWriting, wipeRuledLines } from "./handwritingMeasure";
import { hasEnoughWriting, measureMarks, signsFromMetrics } from "./handwritingSigns";
import { a4SheetEnabled, sizeLook } from "./personalityTest";

const loadImage = (dataUrl) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onerror = () => reject(new Error("Could not read image"));
  image.onload = () => resolve(image);
  image.src = dataUrl;
});

const canvasFor = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};

// Finds the handwriting in a photo. Each pixel is compared with the paper around it (a heavily blurred copy),
// so shadows, tinted paper and a table at the edge aren't mistaken for ink. Marks taller than
// `maxMarkHeight` of the image are dropped as not writing (a close crop of the writing allows taller ones).
const findWriting = (image, { maxSize = 900, maxMarkHeight = 0.3, ignoreRuledLines = false } = {}) => {
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const canvas = canvasFor(image.width * scale, image.height * scale);
  const { width, height } = canvas;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas unavailable");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;

  const small = canvasFor(width / 24, height / 24);
  const smallContext = small.getContext("2d", { willReadFrequently: true });
  smallContext.imageSmoothingQuality = "high";
  smallContext.drawImage(canvas, 0, 0, small.width, small.height);
  // Marks right beside a much darker area (the table around the sheet) are the sheet's edge, not writing.
  // Even dense writing only darkens a patch of paper a little, so it never trips this.
  const blocks = smallContext.getImageData(0, 0, small.width, small.height).data;
  const blockLightness = (x, y) => {
    const offset = (y * small.width + x) * 4;
    return blocks[offset] + blocks[offset + 1] + blocks[offset + 2];
  };
  const besideDarkArea = new Uint8Array(small.width * small.height);
  for (let y = 0; y < small.height; y += 1) {
    for (let x = 0; x < small.width; x += 1) {
      let darkest = Infinity, lightest = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (x + dx < 0 || y + dy < 0 || x + dx >= small.width || y + dy >= small.height) continue;
          const value = blockLightness(x + dx, y + dy);
          darkest = Math.min(darkest, value);
          lightest = Math.max(lightest, value);
        }
      }
      besideDarkArea[y * small.width + x] = darkest < lightest * 0.6 ? 1 : 0;
    }
  }
  const paperCanvas = canvasFor(width, height);
  const paperContext = paperCanvas.getContext("2d", { willReadFrequently: true });
  paperContext.imageSmoothingQuality = "high";
  paperContext.drawImage(small, 0, 0, width, height);
  const paper = paperContext.getImageData(0, 0, width, height).data;

  const ink = new Uint8Array(width * height);
  // Ink that is nearly too pale to count. With a4SheetEnabled on, printed lines are looked for in it.
  const faint = new Uint8Array(width * height);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const lightness = pixels[offset] + pixels[offset + 1] + pixels[offset + 2];
    const surround = paper[offset] + paper[offset + 1] + paper[offset + 2];
    const x = index % width, y = (index - x) / width;
    const block = Math.min(small.height - 1, Math.floor(y * small.height / height)) * small.width
      + Math.min(small.width - 1, Math.floor(x * small.width / width));
    if (besideDarkArea[block] || surround <= 180) continue;
    // Ink is clearly darker than the paper next to it.
    if (lightness < surround * 0.72) ink[index] = 1;
    if (lightness < surround * 0.85) faint[index] = 1;
  }

  const ruled = ignoreRuledLines ? wipeRuledLines(ink, a4SheetEnabled ? faint : ink, width, height) : [];

  // Keep letter-sized marks only: the edge of the sheet against a dark table also looks darker than its
  // surroundings, but it forms one long line far bigger than any word.
  const rows = new Uint32Array(height);
  const columns = new Uint32Array(width);
  const stack = new Int32Array(width * height);
  const component = [];
  const marks = [];
  let inkPixels = 0;
  for (let start = 0; start < width * height; start += 1) {
    if (ink[start] !== 1) continue;
    ink[start] = 2;
    let size = 0, minX = width, maxX = 0, minY = height, maxY = 0;
    stack[size++] = start;
    component.length = 0;
    while (size) {
      const index = stack[--size];
      const x = index % width, y = (index - x) / width;
      component.push(index);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x > 0 && ink[index - 1] === 1) { ink[index - 1] = 2; stack[size++] = index - 1; }
      if (x < width - 1 && ink[index + 1] === 1) { ink[index + 1] = 2; stack[size++] = index + 1; }
      if (y > 0 && ink[index - width] === 1) { ink[index - width] = 2; stack[size++] = index - width; }
      if (y < height - 1 && ink[index + width] === 1) { ink[index + width] = 2; stack[size++] = index + width; }
    }
    const keep = maxX - minX < width * 0.5 && maxY - minY < height * maxMarkHeight;
    if (keep && component.length >= 6) marks.push({ minX, maxX, minY, maxY });
    for (const index of component) {
      if (!keep) { ink[index] = 0; continue; }
      inkPixels += 1;
      rows[Math.floor(index / width)] += 1;
      columns[index % width] += 1;
    }
  }
  if (inkPixels < 80) throw new Error("No clear writing found");

  // Trim the outer 0.5% of ink on each side so stray specks don't stretch the writing area.
  const bounds = (counts) => {
    const trim = inkPixels * 0.005;
    let start = 0, end = counts.length - 1, seen = 0;
    while (start < end && (seen += counts[start]) <= trim) start += 1;
    seen = 0;
    while (end > start && (seen += counts[end]) <= trim) end -= 1;
    return [start, end];
  };
  const [top, bottom] = bounds(rows);
  const [left, right] = bounds(columns);
  let inside = 0;
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) inside += ink[y * width + x] ? 1 : 0;
  }
  return {
    box: { left: left / scale, top: top / scale, right: (right + 1) / scale, bottom: (bottom + 1) / scale },
    density: inside / ((right - left + 1) * (bottom - top + 1)),
    marks,
    dots: { ink, ruled, pixels, width, height, scale },
  };
};

const resultForType = (type) => ({
  "Open spacing": { patternKey: "handwritingPatternOpen", meaningKey: "handwritingMeaningOpen" },
  "Balanced spacing": { patternKey: "handwritingPatternBalanced", meaningKey: "handwritingMeaningBalanced" },
  "Compact spacing": { patternKey: "handwritingPatternCompact", meaningKey: "handwritingMeaningCompact" },
}[type]);

// The on-device fallback: how much of the writing area is ink. It does not infer personality, intelligence, or diagnosis.
const typeForDensity = (density) => (density < 0.065 ? "Open spacing" : density > 0.14 ? "Compact spacing" : "Balanced spacing");

// Finds the letters again on a close crop of the writing, so small writing in a big photo still has
// enough pixels per letter. Falls back to the marks from the whole photo.
const cropMarks = (image, writing) => {
  let { marks } = writing;
  try {
    const { box } = writing;
    const margin = 0.04 * Math.max(box.right - box.left, box.bottom - box.top);
    const left = Math.max(0, box.left - margin);
    const top = Math.max(0, box.top - margin);
    const width = Math.min(image.width, box.right + margin) - left;
    const height = Math.min(image.height, box.bottom + margin) - top;
    const scale = Math.min(2, 1400 / Math.max(width, height));
    const crop = canvasFor(width * scale, height * scale);
    const context = crop.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, crop.width, crop.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, left, top, width, height, 0, 0, crop.width, crop.height);
    marks = findWriting(crop, { maxSize: 1400, maxMarkHeight: 0.6 }).marks;
  } catch {
    // Keep the first pass's marks.
  }
  return marks;
};

// The on-device result: the writing difficulties (see handwritingSigns.js) and the older spacing type,
// which is still stored and used by the career quiz.
const deviceResult = (image, writing) => {
  const metrics = measureMarks(cropMarks(image, writing));
  if (!hasEnoughWriting(metrics)) throw new Error("Not enough writing to measure");
  const type = typeForDensity(writing.density);
  return { type, ...resultForType(type), inkDensity: writing.density, signs: signsFromMetrics(metrics), metrics };
};

// TEMP (tuning harness): marks from the measuring pass.
export const __readWriting = async (dataUrl) => {
  const image = await loadImage(dataUrl);
  const writing = findWriting(image);
  return { density: writing.density, marks: cropMarks(image, writing) };
};

export const analyzeHandwritingSample = async (dataUrl) => {
  const image = await loadImage(dataUrl);
  return deviceResult(image, findWriting(image));
};

// Sends only the writing, cropped with a margin and scaled to fill the frame, so a phone photo of a whole desk
// doesn't look "open" just because the writing is small in it.
const cropForUpload = (image, box, margin = 0.06 * Math.max(box.right - box.left, box.bottom - box.top), sideMargin = margin) => {
  const left = Math.max(0, box.left - sideMargin);
  const top = Math.max(0, box.top - margin);
  const width = Math.min(image.width, box.right + sideMargin) - left;
  const height = Math.min(image.height, box.bottom + margin) - top;
  const scale = Math.min(2, 1280 / Math.max(width, height));
  const canvas = canvasFor(width * scale, height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.88);
};

// The writing difficulties are always measured on the device, so the writing has to be found here. If a
// vision model is set up (api/chat.js), it gives the spacing type instead of the ink-density estimate;
// when it's unreachable (no model set, `npm run dev`, offline) the device's own type is kept.
export const classifyHandwritingSample = async (dataUrl) => {
  const image = await loadImage(dataUrl);
  const writing = findWriting(image);
  const result = { ...deviceResult(image, writing), source: "device" };
  let response;
  try {
    response = await fetchWithAuth("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "handwriting", image: cropForUpload(image, writing.box) }),
    });
  } catch {
    return result;
  }
  const data = await response.json().catch(() => ({}));
  if (data.noWriting) throw new Error("No clear writing found");
  const keys = response.ok && resultForType(data.type);
  if (!keys) return result;
  return { ...result, type: data.type, ...keys, features: data.features, source: "ai" };
};

// For the skills check's dictation page: the cropped photo, what each AI saw in it (api/spelling.js, left empty when
// they can't be used, so the adult marks the words from the photo) and the two neatness signs that make sense for a
// list of words. `neat` is null when the letters are joined up, too few or Hindi, which the limits weren't set for.
export const readDictationPhoto = async (url, { language, count }) => {
  const image = await loadImage(url);
  const writing = findWriting(image);
  // findWriting ignores very wide marks, which can be a long joined-up word, so leave room for one on every side.
  const photo = cropForUpload(image, writing.box, (writing.box.bottom - writing.box.top) / 4, (writing.box.right - writing.box.left) / 2);
  let neat = null;
  if (language === "English") {
    const metrics = measureMarks(cropMarks(image, writing));
    const signs = signsFromMetrics(metrics);
    if (hasEnoughWriting(metrics) && !signs.includes("joined")) neat = signs.filter((sign) => sign === "size" || sign === "baseline");
  }
  let readings = [], signedOut = false;
  try {
    const response = await fetchWithAuth("/api/spelling", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: photo, language, count }),
    });
    signedOut = response.status === 401;
    const data = await response.json();
    if (response.ok && Array.isArray(data.readings)) readings = data.readings;
  } catch (error) {
    console.error("Skills check: the photo couldn't be read", error);
  }
  return { photo, readings, neat, signedOut };
};

// The book works from a full page of writing. The page asks for about 20 lines; with fewer than this it's guesswork.
const MIN_LINES = 5;
// Room for two pictures on a slow phone connection and the server's own 45 seconds for the AI.
const UPLOAD_TIMEOUT_MS = 120_000;
// The long side of the pictures the writing is measured on.
const PAGE_DOTS = 1400;

// Where nearly all the marks are, in the dots they were found in. They count once each, however big, so a pen or a dark
// gap beside the page doesn't matter.
const placeOf = (marks) => {
  if (!marks.length) throw new Error("No clear writing found");
  const nearly = (side, share) => marks.map((mark) => mark[side]).sort((a, b) => a - b)[Math.floor((marks.length - 1) * share)];
  return { left: nearly("minX", 0.02), top: nearly("minY", 0.02), right: nearly("maxX", 0.98), bottom: nearly("maxY", 0.98) };
};

// Finds the writing on a page: its separate `marks`, the `box` round nearly all of the ink, and the page as measureWriting
// takes it, `scale` times the size of the picture.
const readPage = (image) => {
  const { box, marks, dots: { ink, ruled, pixels, width, height, scale } } = findWriting(image, { maxSize: PAGE_DOTS, ignoreRuledLines: true });
  const light = new Uint16Array(width * height);
  for (let index = 0; index < light.length; index += 1) light[index] = pixels[index * 4] + pixels[index * 4 + 1] + pixels[index * 4 + 2];
  const inDots = Object.fromEntries(Object.entries(box).map(([side, value]) => [side, value * scale]));
  return { marks, box: inDots, page: { ink, ruled, light, width, height }, scale };
};

const cornersOf = ({ left, top, right, bottom }) => [[left, top], [right, top], [right, bottom], [left, bottom]];

// The part of a picture that holds all of these spots.
const around = (spots) => {
  const [across, down] = [0, 1].map((side) => spots.map((spot) => spot[side]));
  return { left: Math.min(...across), top: Math.min(...down), right: Math.max(...across), bottom: Math.max(...down) };
};

// Redraws the part of a photo between four corners as a flat picture, the way it looks from straight above.
const straighten = (image, corners, width, height) => {
  const { left, top, right, bottom } = around(corners.map(([x, y]) => [Math.min(image.width, Math.max(0, x)), Math.min(image.height, Math.max(0, y))]));
  // Enough of the photo's own dots to draw from, without holding all of a 50-megapixel photo.
  const scale = Math.min(1, PAGE_DOTS * 1.5 / Math.max(right - left, bottom - top));
  const source = canvasFor((right - left) * scale, (bottom - top) * scale);
  const context = source.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(image, left, top, right - left, bottom - top, 0, 0, source.width, source.height);
  const from = context.getImageData(0, 0, source.width, source.height).data;
  const flat = canvasFor(width, height);
  const picture = new ImageData(flat.width, flat.height);
  const drawn = picture.data.fill(255);
  const { a, b, c, d, e, f, g, h } = viewOf(corners.map(([x, y]) => [(x - left) * scale, (y - top) * scale]), flat.width, flat.height);
  // placeOn, written out: this runs over a million times, and phones are slow.
  const [across, down] = [source.width, source.height];
  for (let row = 0.5, to = 0; row < flat.height; row += 1) {
    for (let column = 0.5; column < flat.width; column += 1, to += 4) {
      const depth = g * column + h * row + 1;
      const x = Math.min(across - 1.001, Math.max(0, (a * column + b * row + c) / depth - 0.5));
      const y = Math.min(down - 1.001, Math.max(0, (d * column + e * row + f) / depth - 0.5));
      // The four dots around that spot, each counting for as near as it is.
      const firstX = Math.floor(x), firstY = Math.floor(y);
      const shareX = x - firstX, shareY = y - firstY;
      const near = (firstY * across + firstX) * 4, below = near + across * 4;
      for (let colour = 0; colour < 3; colour += 1) {
        drawn[to + colour] = (from[near + colour] * (1 - shareX) + from[near + 4 + colour] * shareX) * (1 - shareY)
          + (from[below + colour] * (1 - shareX) + from[below + 4 + colour] * shareX) * shareY;
      }
    }
  }
  flat.getContext("2d", { willReadFrequently: true }).putImageData(picture, 0, 0);
  return flat;
};

// The writing measured with the help of the A4 sheet in the photo, or null without one, or if that doesn't work out.
// Also gives where the paper it is on lies (`paper`) and the writing itself (`place`), both in the dots of `page`.
const measureWithSheet = (image, { marks, page, scale }) => {
  const sheet = findA4Sheet(page);
  if (!sheet) return null;
  const { across, down } = sheet;
  const measureFlat = (place, width, height, wholeSheet) => {
    const perMm = PAGE_DOTS / Math.max(width, height);
    try {
      const flat = straighten(image, place.map((spot) => spot.map((value) => value / scale)), width * perMm, height * perMm);
      const writing = readPage(flat);
      const box = placeOf(writing.marks);
      const measured = measureWriting(writing.page, { ...measureSheet(writing.page, box, wholeSheet), perMm });
      // Nobody fills a page with letters under 1 mm or over 12 mm: then it wasn't A4 paper.
      if (!(measured.lines >= MIN_LINES && measured.size >= 1 && measured.size <= 12)) return null;
      const view = viewOf(place, flat.width, flat.height);
      return { ...measured, place: around(cornersOf(box).map((spot) => placeOn(view, ...spot))) };
    } catch {
      return null; // No writing there.
    }
  };

  // One look at every square millimetre of the sheet. Five lines of writing cover at least 0.5% of it.
  const view = viewOf(sheet.corners, across, down);
  let inked = 0;
  for (let y = 0.5; y < down; y += 1) {
    for (let x = 0.5; x < across; x += 1) {
      const [left, top] = placeOn(view, x, y);
      if (page.ink[Math.floor(top) * page.width + Math.floor(left)]) inked += 1;
    }
  }
  const onSheet = inked > across * down * 0.002 ? measureFlat(sheet.corners, across, down, true) : null;
  if (onSheet) {
    // An open notebook has the shape of A4 too, but lies sideways under its writing. Then nothing here has a known size.
    if (across > down) return null;
    const { left, top, right, bottom } = around(sheet.corners);
    const room = (bottom - top) * 0.03;
    return { ...onSheet, paper: { left: left - room, top: top - room, right: right + room, bottom: bottom + room } };
  }

  // The sheet is blank, so the writing is beside it. Within a centimetre of the sheet there is only its shadow.
  const others = marks.filter(({ minX, maxX, minY, maxY }) => {
    const [x, y] = spotAt(view, (minX + maxX) / 2, (minY + maxY) / 2);
    return x < -10 || y < -10 || x > across + 10 || y > down + 10;
  });
  if (!others.length) return null;
  const place = placeOf(others);
  const { left, top, right, bottom } = place;
  // Straighten the part of the table round it, as level as it is in the photo, with room for the edges of its own paper.
  const [roomX, roomY] = [(right - left) * 0.25, (bottom - top) * 0.25];
  const part = { left: Math.max(0, left - roomX), top: Math.max(0, top - roomY), right: Math.min(page.width, right + roomX), bottom: Math.min(page.height, bottom + roomY) };
  const [from, to] = [part.left, part.right].map((x) => spotAt(view, x, (part.top + part.bottom) / 2));
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const turned = ([x, y], by) => [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)];
  const area = around(cornersOf(part).map((spot) => turned(spotAt(view, ...spot), -angle)));
  const beside = measureFlat(cornersOf(area).map((spot) => placeOn(view, ...turned(spot, angle))), area.right - area.left, area.bottom - area.top, false);
  if (!beside) return null;
  // The AI judges the margins too, so it shouldn't see an empty sheet next to the page.
  const blank = around(sheet.corners);
  const paper = { left: 0, top: 0, right: page.width, bottom: page.height };
  if (blank.left >= right) paper.right = blank.left;
  else if (blank.right <= left) paper.left = blank.right;
  else if (blank.top >= bottom) paper.bottom = blank.top;
  else if (blank.bottom <= top) paper.top = blank.bottom;
  return { ...beside, paper, place };
};

// For the personality test: what the server needs to read a page of handwriting, all worked out on the device. Two
// pictures: the whole sheet, because graphology also looks at the margins and where lines sit on it, and a close-up of a
// few lines, because single letters are too small to judge on a photo of a full A4 page. `size` is the look for how tall
// the small letters are, measured against the A4 sheet in the photo, or "" when none was found (with a4SheetEnabled off,
// see measureSheetAsA4). Null when there are too few lines to go by; a photo with no writing in it throws.
export const measureGraphologyPhoto = async (url) => {
  const image = await loadImage(url);
  const writing = readPage(image);
  const { page, scale } = writing;
  const everywhere = { left: 0, top: 0, right: image.width * scale, bottom: image.height * scale };
  const found = a4SheetEnabled ? placeOf(writing.marks) : writing.box;
  const { size, lines, paper = everywhere, place = found, ...measured } = a4SheetEnabled
    ? measureWithSheet(image, writing) || measureWriting(page, measureSheet(page, found))
    : measureWriting(page, measureSheetAsA4(page, found));
  if (!(lines >= MIN_LINES)) return null;
  const cut = (part, margin) => cropForUpload(image, Object.fromEntries(Object.entries(part).map(([side, value]) => [side, value / scale])), margin);
  const whole = cut(paper, 0);
  const { left, top, right, bottom } = place;
  const height = Math.min(bottom - top, 0.4 * Math.max(right - left, bottom - top));
  const middle = (top + bottom) / 2;
  const closeUp = cut({ left, top: middle - height / 2, right: Math.min(right, left + height * 1.4), bottom: middle + height / 2 });
  return { images: [whole, closeUp], measured, size: sizeLook(size) };
};

// Has that read by the server. `answers` are the looks for the size and the pressure, "" for one nobody knows. `outcome`
// is "read", "none" (the AI saw no writing), "signedOut", "limit" or "failed".
export const readGraphologyPhoto = async ({ images, measured }, answers) => {
  let response, data;
  try {
    response = await fetchWithAuth("/api/graphology", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images, measured, ...answers }),
      // The page has no buttons while it waits, so a connection that stalls has to end. Old browsers lack this and wait.
      signal: AbortSignal.timeout?.(UPLOAD_TIMEOUT_MS),
    });
    data = await response.json();
  } catch (error) {
    console.error("Personality test: the photo couldn't be read", error);
    return { outcome: "failed" };
  }
  if (data.noWriting) return { outcome: "none" };
  if (response.status === 401) return { outcome: "signedOut" };
  if (response.status === 429) return { outcome: "limit" };
  if (!response.ok || !Array.isArray(data.findings)) return { outcome: "failed" };
  return { outcome: "read", writing: data };
};

// Whether the server lacks the graphology book, or there is no server at all (`npm run dev` answers with a web page).
// A connection that fails doesn't count: the person would be told this part is off when it isn't.
export const graphologyMissing = async () => {
  try {
    const response = await fetch("/api/graphology");
    const data = await response.json().catch(() => null);
    return data?.ready !== true;
  } catch {
    return false;
  }
};
