// Measures a page of writing for the personality test: how far the letters lean, how the lines slope, how steadily
// words sit on the line, and the gaps between lines and words. The AI that reads the photo (api/graphology.js) judges
// shapes well but measures badly, so it gets these numbers too. Pure functions on the dots of the photo.

const slopeOf = (degrees) => Math.tan((degrees * Math.PI) / 180);
const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
};
const median = (values) => quantile(values, 0.5);

// Ink fills the fewest rows (or columns) when they run along the writing, which makes this sum the largest.
const pileUp = (counts) => counts.reduce((sum, count) => sum + count * count, 0);

// The angle in degrees that scores highest: wide steps first, then fine ones round the best. Null if nothing scores.
const bestAngle = (limit, score) => {
  const search = (from, to, step) => {
    let best = { angle: null, score: 0 };
    for (let angle = from; angle <= to; angle += step) {
      const value = score(slopeOf(angle));
      if (value > best.score) best = { angle, score: value };
    }
    return best.angle;
  };
  const rough = search(-limit, limit, 2);
  return rough === null ? null : search(rough - 1.5, rough + 1.5, 0.5);
};

// Runs of positions where `on` is true.
const runsOf = (counts, on) => {
  const runs = [];
  let start = -1;
  for (let index = 0; index <= counts.length; index += 1) {
    const isOn = index < counts.length && on(counts[index]);
    if (isOn && start < 0) start = index;
    if (!isOn && start >= 0) { runs.push({ start, end: index }); start = -1; }
  }
  return runs;
};

// The value most others are within `near` of, averaged over those.
const commonest = (values, near) => {
  const closeness = (value, other) => Math.max(0, 1 - Math.abs(other - value) / near);
  const total = (value) => values.reduce((sum, other) => sum + closeness(value, other), 0);
  let best = { value: null, score: 0 };
  new Set(values).forEach((value) => {
    const score = total(value);
    if (score > best.score) best = { value, score };
  });
  return best.value === null ? null : values.reduce((sum, other) => sum + other * closeness(best.value, other), 0) / best.score;
};

// The highest points along the outline of a word (or the lowest, with `sign` -1). Each is the highest within `reach`
// columns on both sides, so every hump of a letter counts once.
const humpsOf = (outline, reach, sign) => outline.filter((value, at) => {
  for (let away = 1; away <= reach; away += 1) {
    if (sign * outline[at - away] >= sign * value || sign * outline[at + away] > sign * value) return false;
  }
  return true;
});

// The size from which a gap separates words: `least`, except in spread-out printing, where the gaps between letters are
// that big too. There the pieces between gaps are single letters, and the gaps are split where the two kinds differ most.
const wordGapFrom = (gaps, pieces, small, least) => {
  const sorted = gaps.filter((gap) => gap > least).sort((a, b) => a - b);
  if (sorted.length < 16 || median(pieces) > small * 1.6) return least;
  const logs = sorted.map(Math.log);
  const total = logs.reduce((sum, value) => sum + value, 0);
  let best = { at: 0, score: 0 }, before = 0;
  for (let at = 1; at < sorted.length; at += 1) {
    before += logs[at - 1];
    const apart = (total - before) / (sorted.length - at) - before / at;
    const score = at * (sorted.length - at) * apart * apart;
    if (score > best.score) best = { at, score };
  }
  const [letters, words] = [sorted.slice(0, best.at), sorted.slice(best.at)];
  return letters.length > words.length && median(words) > median(letters) * 1.8 ? words[0] : least;
};

// Wipes the printed lines of ruled paper (and underlines) from `ink`, in place. Letters that touch a printed line would
// otherwise be thrown out with it, or come out too tall. A printed line is long, thin and nearly level, which no stroke
// of a letter is. Only bits of a pale one count as ink, so they are looked for in `faint`, which has paler ink too.
// Returns the lines it found, each as a list of places in `ink` from left to right.
export function wipeRuledLines(ink, faint, width, height) {
  const wipe = [], ruled = [];
  const seen = new Uint8Array(ink.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = y * width + x;
      if (!faint[from] || seen[from] || (x && faint[from - 1])) continue;
      // Follow the ink to the right. It may step one dot up or down now and then, and skip small breaks.
      const path = [];
      let row = y, gap = 0, stepped = x;
      for (let across = x; across < width && gap <= 4; across += 1) {
        const step = faint[row * width + across] ? 0 : [-1, 1].find((move) => across - stepped >= 3 && row + move >= 0 && row + move < height && faint[(row + move) * width + across]);
        if (step === undefined) { gap += 1; continue; }
        if (step) { row += step; stepped = across; }
        gap = 0;
        path.push(row * width + across);
      }
      path.forEach((index) => { seen[index] = 1; });
      if (path.length < width * 0.12) continue;
      ruled.push(path);
      // Where the ink is thicker than the line itself, a letter is crossing it: leave that.
      const thickness = path.map((index) => {
        let top = index, bottom = index;
        while (top >= width && faint[top - width]) top -= width;
        while (bottom + width < ink.length && faint[bottom + width]) bottom += width;
        return { top, bottom, size: (bottom - top) / width + 1 };
      });
      const usual = median(thickness.map((run) => run.size));
      thickness.filter((run) => run.size <= usual + 2).forEach((run) => { for (let index = run.top; index <= run.bottom; index += width) wipe.push(index); });
    }
  }
  wipe.forEach((index) => { ink[index] = 0; });
  return ruled;
}

// How the paper lies and how much of it is left empty. `box` is where the writing is. `turn` is how far the paper is
// turned in the photo, in degrees (positive when its right side is higher). `margins` are shares of its width and `edges`
// are where it ends, both in the order left, right, top, bottom. With `wholeSheet` the picture is a straightened sheet, so
// its own edges are the paper's. Otherwise they are looked for against a darker table: an edge that doesn't show is null,
// and so is an answer that needs it.
export function measureSheet({ ink, light, width, height }, box, wholeSheet = false) {
  const across = (share) => box.left + (box.right - box.left) * share;
  const down = (share) => box.top + (box.bottom - box.top) * share;
  const paper = quantile(Array.from({ length: 900 }, (_, index) => (
    light[Math.round(down(Math.floor(index / 30) / 30)) * width + Math.round(across((index % 30) / 30))])), 0.7);
  // Dark for a stretch, so a ruled line or a stray mark isn't taken for the edge.
  const stretch = Math.max(4, Math.round(height * 0.008));
  // Walks outwards from the writing at 41 places and fits a straight line through where the paper ends: `at` is the
  // edge's position level with the middle of the writing.
  const findEdge = (upright, step) => {
    const edge = [];
    for (let index = 0; index <= 40; index += 1) {
      const along = Math.round((upright ? down : across)(index / 40));
      let dark = 0;
      for (let out = Math.round(upright ? (step < 0 ? box.left : box.right) : (step < 0 ? box.top : box.bottom)); out >= 0 && out < (upright ? width : height); out += step) {
        dark = light[upright ? along * width + out : out * width + along] < paper * 0.75 ? dark + 1 : 0;
        if (dark === stretch) { edge.push({ along, out: out - step * stretch }); break; }
      }
    }
    if (edge.length < 30) return null;
    const far = (edge[edge.length - 1].along - edge[0].along) / 3;
    const slope = median(edge.flatMap((a) => edge.filter((b) => b.along - a.along >= far).map((b) => (b.out - a.out) / (b.along - a.along))));
    const start = median(edge.map((dot) => dot.out - dot.along * slope));
    // A real edge is straight.
    if (median(edge.map((dot) => Math.abs(dot.out - dot.along * slope - start))) > height * 0.006) return null;
    return { slope, at: start + slope * (upright ? down : across)(0.5) };
  };
  const edges = wholeSheet
    ? [0, width, 0, height].map((at) => ({ slope: 0, at }))
    : [[true, -1], [true, 1], [false, -1], [false, 1]].map(([upright, step]) => findEdge(upright, step));
  const [left, right, top, bottom] = edges;
  const level = [top, bottom].filter(Boolean);
  const turn = level.length ? -Math.atan(level.reduce((sum, edge) => sum + edge.slope, 0) / level.length) * 180 / Math.PI : null;
  if (!edges.every(Boolean)) return { turn, margins: null, edges };
  // Every dot of ink has its own distance to each edge. Right at the rim it is the edge itself or its shadow, not
  // writing, and the nearest 0.5% may be specks.
  const sheet = right.at - left.at;
  const near = edges.map(() => new Uint32Array(1001));
  let dots = 0;
  for (let index = 0; index < ink.length; index += 1) {
    if (!ink[index]) continue;
    const x = index % width, y = (index - x) / width;
    const [aside, below] = [x - across(0.5), y - down(0.5)];
    const gaps = [x - left.at - left.slope * below, right.at + right.slope * below - x, y - top.at - top.slope * aside, bottom.at + bottom.slope * aside - y];
    if (Math.min(...gaps) < sheet * 0.025) continue;
    dots += 1;
    gaps.forEach((gap, side) => { near[side][Math.min(1000, Math.round(gap / sheet * 100))] += 1; });
  }
  const margins = near.map((counts) => {
    let gap = 0;
    for (let seen = counts[0]; seen <= dots * 0.005 && gap < 1000; seen += counts[gap]) gap += 1;
    return gap / 100;
  });
  return { turn, margins, edges };
}

// The same while the A4 sheet is switched off (a4SheetEnabled in personalityTest.js), as it was worked out before: the
// margins go by the box round the writing, and any paper is taken as A4 when its sides show, which gives `perMm`.
export function measureSheetAsA4(page, place) {
  const box = { ...place, right: Math.min(place.right, page.width - 1), bottom: Math.min(place.bottom, page.height - 1) };
  const { turn, edges } = measureSheet(page, box);
  const [left, right, top, bottom] = edges;
  const sheet = left && right ? right.at - left.at : null;
  let margins = null;
  if (edges.every(Boolean)) {
    // On a turned sheet the corners of the writing stick out, so its straight box is a little too big on every side.
    const lost = Math.abs(slopeOf(turn));
    const [sideways, upwards] = [lost * (box.bottom - box.top) / 2, lost * (box.right - box.left) / 2];
    margins = [box.left + sideways - left.at, right.at - box.right + sideways, box.top + upwards - top.at, bottom.at - box.bottom + upwards]
      .map((gap) => Math.round(gap / sheet * 100) / 100);
  }
  return { turn, margins, perMm: sheet && sheet / 210 };
}

// `ink` marks the dots of ink on a page of `width` by `height`, and `ruled` is what wipeRuledLines found. Returns null
// without at least three clear lines. Angles are in degrees: `lean` is positive to the right, slopes are positive when
// a line climbs. Lengths are in heights of a small letter, except `small` itself, which is in dots.
export function measureInk({ ink, ruled = [], width, height }) {
  const all = [];
  for (let index = 0; index < ink.length; index += 1) if (ink[index]) all.push({ x: index % width, y: Math.floor(index / width) });
  if (all.length < 1500) return null;
  // Enough dots for a steady answer without slowing a phone down.
  const every = Math.ceil(all.length / 40000);
  const thin = (dots) => dots.filter((_, index) => index % every === 0);

  // Straighten the lines. The two halves are measured apart, because a line can rise and then fall.
  const middle = (quantile(all.map((dot) => dot.x), 0.02) + quantile(all.map((dot) => dot.x), 0.98)) / 2;
  const room = Math.ceil(width * slopeOf(17));
  const rowsAt = (dots, tilt) => {
    const rows = new Float64Array(height + room * 2);
    dots.forEach((dot) => { rows[Math.round(dot.y + (dot.x - middle) * tilt) + room] += 1; });
    return rows;
  };
  const halves = [all.filter((dot) => dot.x < middle), all.filter((dot) => dot.x >= middle)];
  const slopes = halves.map((dots) => bestAngle(14, (tilt) => pileUp(rowsAt(thin(dots), tilt))) || 0);
  const straightened = ({ x, y }) => ({ x, y: y + (x - middle) * slopeOf(slopes[x < middle ? 0 : 1]) + room });
  all.forEach((dot) => { dot.y = straightened(dot).y; });

  // The rows with the most ink are the bodies of the small letters, one band a line.
  const rows = new Float64Array(height + room * 2);
  all.forEach((dot) => { rows[Math.round(dot.y)] += 1; });
  const busy = quantile([...rows].filter(Boolean), 0.9) * 0.5;
  const bands = runsOf(rows, (count) => count >= busy);
  const highest = Math.max(...bands.map((band) => band.end - band.start));
  const lines = bands.filter((band) => band.end - band.start >= highest * 0.4);
  if (lines.length < 3) return null;
  const pitch = median(lines.slice(1).map((line, index) => line.end - lines[index].end));
  let small = median(lines.map((line) => line.end - line.start));

  // Give each dot its nearest line and its height above that line's foot, which is what a lean moves sideways.
  const reach = Math.max(small * 1.5, pitch / 2);
  const placed = [];
  let near = 0;
  const away = (line, dot) => Math.abs((line.start + line.end) / 2 - dot.y);
  [...all].sort((a, b) => a.y - b.y).forEach((dot) => {
    while (near < lines.length - 1 && away(lines[near + 1], dot) < away(lines[near], dot)) near += 1;
    if (away(lines[near], dot) <= reach) placed.push({ line: near, x: dot.x, up: Math.round(lines[near].end - dot.y) });
  });
  const side = Math.ceil(reach * 2.5);
  const span = width + side * 2;
  const columnOf = (dot, shear) => side + Math.min(width + side - 1, Math.max(-side, Math.round(dot.x - dot.up * shear)));
  // The lean that turns the most tall strokes into unbroken upright columns. Joining strokes and round letters lean
  // their own way, so they don't count.
  const stemsAt = (shear) => {
    const count = new Float64Array(lines.length * span);
    const low = new Float64Array(count.length).fill(Infinity);
    const high = new Float64Array(count.length).fill(-Infinity);
    placed.forEach((dot) => {
      const column = dot.line * span + columnOf(dot, shear);
      count[column] += 1;
      if (dot.up < low[column]) low[column] = dot.up;
      if (dot.up > high[column]) high[column] = dot.up;
    });
    return count.reduce((sum, ink, column) => {
      const tall = high[column] - low[column];
      return tall > small * 1.2 && ink > tall * 0.85 ? sum + ink * ink : sum;
    }, 0);
  };
  const lean = bestAngle(46, stemsAt);

  // Words are separated by wide empty columns. In each word, the humps along the bottom give its foot and the humps
  // along the top give the heights of its letters; the commonest height is that of the small letters. The better
  // height gives better word gaps, so it goes round three times.
  const shear = slopeOf(lean || 0);
  const columns = new Uint32Array(lines.length * span);
  placed.forEach((dot) => { columns[dot.line * span + columnOf(dot, shear)] += 1; });
  const inkRuns = lines.map((_, line) => runsOf(columns.subarray(line * span, (line + 1) * span), Boolean));
  const allGaps = inkRuns.flatMap((runs) => runs.slice(1).map((run, index) => run.start - runs[index].end));
  let words = [], gaps = [], letterGaps = [];
  for (let pass = 0; pass < 3; pass += 1) {
    const least = small * 0.55;
    const pieces = inkRuns.flatMap((runs) => runs.reduce((list, run, index) => {
      if (!index || run.start - runs[index - 1].end >= least) list.push(0);
      list[list.length - 1] += run.end - run.start;
      return list;
    }, []));
    const wide = wordGapFrom(allGaps, pieces, small, least);
    gaps = allGaps.filter((gap) => gap >= wide && gap < small * 8);
    letterGaps = allGaps.filter((gap) => gap < wide);
    words = [];
    const wordAt = new Int32Array(columns.length);
    inkRuns.forEach((runs, line) => runs.forEach((run, index) => {
      if (!index || run.start - runs[index - 1].end >= wide) words.push({ line, from: run.start, ink: 0, top: [], bottom: [] });
      wordAt.fill(words.length - 1, line * span + run.start, line * span + run.end);
    }));
    placed.forEach((dot) => {
      const column = columnOf(dot, shear);
      const word = words[wordAt[dot.line * span + column]];
      const at = column - word.from;
      word.ink += 1;
      word.top[at] = Math.max(word.top[at] ?? -Infinity, dot.up);
      word.bottom[at] = Math.min(word.bottom[at] ?? Infinity, dot.up);
    });
    const usual = median(words.map((word) => word.ink));
    const hump = Math.max(2, Math.round(small * 0.25));
    words = words.filter((word) => word.ink >= usual * 0.3).map((word) => {
      const feet = humpsOf(word.bottom, hump, -1);
      const foot = commonest(feet.filter((up) => Math.abs(up) < small), small * 0.25);
      return { line: word.line, foot, x: Math.round(word.from - side + word.top.length / 2), tops: humpsOf(word.top, hump, 1).map((up) => up - foot + 1), tails: feet.map((up) => foot - up) };
    }).filter((word) => word.foot !== null);
    small = commonest(words.flatMap((word) => word.tops).filter((top) => top > small * 0.6 && top < small * 2), small * 0.2) || small;
  }
  // The taller half counts, because the dots on i, the letter t and commas are shorter than real tall letters and tails.
  const reachOf = (sizes, least) => {
    const long = sizes.map((size) => size / small).filter((size) => size > least);
    return long.length < 12 ? null : quantile(long, 0.75);
  };
  const tall = reachOf(words.flatMap((word) => word.tops), 1.25);
  const tail = reachOf(words.flatMap((word) => word.tails), 0.35);
  // How far words sit from the usual height of their own line.
  const feet = lines.map((_, line) => words.filter((word) => word.line === line).map((word) => word.foot)).filter((list) => list.length >= 3);
  const offLine = feet.flatMap((list) => list.map((foot) => Math.abs(foot - median(list)) / small));

  // On lined paper: how high the foot of a word sits above the nearest printed line.
  const printed = ruled.map((path) => {
    const heightAt = [];
    path.map((index) => straightened({ x: index % width, y: Math.floor(index / width) })).forEach((dot) => { heightAt[dot.x] = dot.y; });
    return heightAt;
  });
  const lifts = words.map((word) => printed.map((heightAt) => (heightAt[word.x] - lines[word.line].end + word.foot - 1) / small)
    .filter((lift) => Math.abs(lift) < 1.5).sort((a, b) => Math.abs(a) - Math.abs(b))[0]).filter((lift) => lift !== undefined);

  const round = (value) => Math.round(value * 10) / 10;
  return {
    small,
    lines: lines.length,
    // The book measures the lean from the line of writing, so a tilted photo makes no difference.
    lean: lean === null ? null : Math.round(lean + (slopes[0] + slopes[1]) / 2),
    slopes,
    offLine: offLine.length ? round(quantile(offLine, 0.75)) : null,
    // Empty space between the tails of one line and the tall letters of the next, as the book measures it.
    space: round(pitch / small - (tall || 1) - (tail || 0)),
    tall: tall && round(tall),
    tail: tail && round(tail),
    wordGaps: gaps.length < 8 ? null : [0.25, 0.5, 0.75].map((share) => round(quantile(gaps, share) / small)),
    letterGap: letterGaps.length < 30 ? null : round(median(letterGaps) / small),
    lift: lifts.length < 3 ? null : round(median(lifts)),
  };
}

// Everything measured on a page, given what measureSheet says about the paper. Slopes are taken from the paper's own edges
// when they show (`fromSheet`). `perMm` is how many dots go in a millimetre, which gives `size`, the height of a small
// letter in mm; without it that is null.
export function measureWriting(page, { turn, margins, perMm = null }) {
  const measured = measureInk(page);
  if (!measured) return { margins };
  const { small, slopes, ...rest } = measured;
  return {
    ...rest,
    slopes: slopes.map((slope) => Math.round((slope - (turn || 0)) * 10) / 10),
    fromSheet: turn !== null,
    margins,
    size: perMm && Math.round(small / perMm * 10) / 10,
  };
}
