// Finds a sheet of A4 paper in a photo by its four edges. Its real size is known, so its corners give the scale of
// everything that lies on it or beside it, and undo the tilt of the phone. Pure functions on the dots of the photo.
//
// The numbers below come from 204 real photos of A4 pages (SmartDoc 2015, CC BY 4.0: five tables, one nearly white and
// one full of clutter), checked on 136 others. A wrong sheet gives a wrong letter size and no sheet only means asking for
// it, so when in doubt this finds nothing. A5 and B5 paper have the shape of A4, and no photo can tell them apart.

// In millimetres.
const SHORT = 210;
const LONG = 297;

// Edges weaker than this are the grain of the table. Above the second number they all count the same, so the faint
// edge of white paper on a pale table has a chance against a black cable.
const FAINT = 1.4;
const CLEAR = 3;
// Along a line that is already known, less is enough.
const ENOUGH = 0.8;
const MAX_LINES = 24;
// How far the corners may be off for A4, and what share of a perfect sheet it takes (`rate` below).
const MAX_MISFIT = 0.04;
const MIN_SCORE = 0.45;

// The photo at about 450 dots along its long side, in brightness from 0 to 255: thin writing is nearly gone, and a slow
// phone stays quick. `step` is how many dots of the photo make one.
const shrink = ({ light, width, height }) => {
  const step = Math.max(1, Math.round(Math.max(width, height) / 450));
  const small = { step, width: Math.floor(width / step), height: Math.floor(height / step) };
  small.dots = new Float32Array(small.width * small.height).map((_, index) => {
    const left = (index % small.width) * step, top = Math.floor(index / small.width) * step;
    let sum = 0;
    for (let y = top; y < top + step; y += 1) for (let x = left; x < left + step; x += 1) sum += light[y * width + x];
    return sum / (3 * step * step);
  });
  return small;
};

// Wipes the writing: every dot takes the brightest value within three dots, and then the darkest of those. Only dark
// marks thinner than that disappear, and the edge of the sheet stays where it was.
const wipeInk = ({ dots, width, height }) => {
  // The largest value within three dots along the rows (`stride` 1) or the columns (`stride` is the width).
  const largest = (values, stride, length) => {
    const result = new Float32Array(values.length);
    for (let index = 0; index < values.length; index += 1) {
      const at = Math.floor(index / stride) % length;
      const last = index + Math.min(3, length - 1 - at) * stride;
      let most = values[index];
      for (let near = index - Math.min(3, at) * stride; near <= last; near += stride) if (values[near] > most) most = values[near];
      result[index] = most;
    }
    return result;
  };
  const bothWays = (values) => largest(largest(values, 1, width), width, height);
  return bothWays(bothWays(dots).map((value) => -value)).map((value) => -value);
};

// How fast it gets brighter at each dot, to the right (`x`) and downwards (`y`).
const slopesOf = (dots, width, height) => {
  const slopes = { x: new Float32Array(dots.length), y: new Float32Array(dots.length) };
  for (let row = 1; row < height - 1; row += 1) {
    for (let index = row * width + 1; index < (row + 1) * width - 1; index += 1) {
      const [above, below] = [index - width, index + width];
      const falling = dots[below + 1] - dots[above - 1], rising = dots[above + 1] - dots[below - 1];
      slopes.x[index] = (falling + rising + 2 * (dots[index + 1] - dots[index - 1])) / 8;
      slopes.y[index] = (falling - rising + 2 * (dots[below] - dots[above])) / 8;
    }
  }
  return slopes;
};

const DEGREE = Math.PI / 180;
const directions = Array.from({ length: 360 }, (_, angle) => ({ x: Math.cos(angle * DEGREE), y: Math.sin(angle * DEGREE) }));

// The straight edges, the clearest first. A line is the direction in which it gets brighter (`x`, `y`, one long) and how
// far it lies that way from the middle of the picture (`at`), so the paper is always on the far side of it.
const findLines = (slopes, width, height) => {
  let edges = [];
  for (let index = 0; index < slopes.x.length; index += 1) {
    const size = Math.hypot(slopes.x[index], slopes.y[index]);
    if (size < FAINT) continue;
    const [x, y] = [slopes.x[index] / size, slopes.y[index] / size];
    edges.push({
      left: (index % width) + 0.5 - width / 2, top: Math.floor(index / width) + 0.5 - height / 2, x, y,
      angle: Math.round(Math.atan2(y, x) / DEGREE) + 360, weight: Math.min(size, CLEAR),
    });
  }
  // Every dot on an edge votes for the lines through it that run about its way (a Hough transform).
  const reach = Math.ceil(Math.hypot(width, height) / 2) + 1;
  const votes = new Float32Array(360 * reach * 2);
  const vote = (edge, sign) => {
    for (let turn = -5; turn <= 5; turn += 1) {
      const angle = (edge.angle + turn) % 360;
      const at = Math.round(edge.left * directions[angle].x + edge.top * directions[angle].y) + reach;
      votes[angle * reach * 2 + at] += sign * edge.weight * (1 - Math.abs(turn) / 6);
    }
  };
  edges.forEach((edge) => vote(edge, 1));

  const lines = [];
  for (let round = 0; round < MAX_LINES * 3 && lines.length < MAX_LINES; round += 1) {
    let most = 0;
    for (let index = 1; index < votes.length; index += 1) if (votes[index] > votes[most]) most = index;
    if (votes[most] < 10) break;
    let line = { ...directions[Math.floor(most / (reach * 2))], at: (most % (reach * 2)) - reach };
    const isOn = (edge, near, alike) => Math.abs(edge.left * line.x + edge.top * line.y - line.at) <= near && edge.x * line.x + edge.y * line.y > alike;
    // Fit the line to its own dots, first loosely and then closely.
    for (const near of [2.5, 1.5]) {
      const own = edges.filter((edge) => isOn(edge, near, 0.95));
      if (own.length < 8) break;
      const mean = (value) => own.reduce((sum, edge) => sum + edge.weight * value(edge), 0) / own.reduce((sum, edge) => sum + edge.weight, 0);
      const [left, top] = [mean((edge) => edge.left), mean((edge) => edge.top)];
      const angle = Math.atan2(2 * mean((edge) => (edge.left - left) * (edge.top - top)), mean((edge) => (edge.left - left) ** 2 - (edge.top - top) ** 2)) / 2;
      let [x, y] = [-Math.sin(angle), Math.cos(angle)];
      if (x * line.x + y * line.y < 0) [x, y] = [-x, -y];
      if (x * line.x + y * line.y < 0.98) break;
      line = { x, y, at: x * left + y * top };
    }
    // Its dots are taken, so the next line is another edge and not this one again.
    const taken = edges.filter((edge) => isOn(edge, 2.5, 0.9));
    if (!taken.length) { votes[most] = 0; continue; }
    taken.forEach((edge) => vote(edge, -1));
    edges = edges.filter((edge) => !isOn(edge, 2.5, 0.9));
    lines.push(line);
  }
  return lines;
};

// The map from a flat rectangle, `across` by `down`, to the four corners where it shows in a photo (clockwise from its
// top left): spot x, y on it is at (a x + b y + c) / (g x + h y + 1) and (d x + e y + f) / (g x + h y + 1).
export const viewOf = ([one, two, three, four], across, down) => {
  const [sumX, sumY] = [0, 1].map((side) => one[side] - two[side] + three[side] - four[side]);
  const [rightX, rightY, lowX, lowY] = [two[0] - three[0], two[1] - three[1], four[0] - three[0], four[1] - three[1]];
  const size = rightX * lowY - lowX * rightY;
  const g = (sumX * lowY - lowX * sumY) / size, h = (rightX * sumY - sumX * rightY) / size;
  return {
    a: (two[0] - one[0] + g * two[0]) / across, b: (four[0] - one[0] + h * four[0]) / down, c: one[0],
    d: (two[1] - one[1] + g * two[1]) / across, e: (four[1] - one[1] + h * four[1]) / down, f: one[1],
    g: g / across, h: h / down,
  };
};
export const placeOn = ({ a, b, c, d, e, f, g, h }, x, y) => {
  const depth = g * x + h * y + 1;
  return [(a * x + b * y + c) / depth, (d * x + e * y + f) / depth];
};
// The other way: the spot on the rectangle that shows at x, y in the photo.
export const spotAt = ({ a, b, c, d, e, f, g, h }, x, y) => {
  const [left, right, low, high] = [a - g * x, b - h * x, d - g * y, e - h * y];
  const size = left * high - right * low;
  return [((x - c) * high - right * (y - f)) / size, (left * (y - f) - (x - c) * low) / size];
};

// How far four corners, measured from the middle of the photo, are from any view of an `across` by `down` sheet: its
// sides should come out at a right angle and as long as they are. That depends on the lens, and phones have 0.55 to
// 0.75 of the photo's diagonal. More lenses would let other paper through as a tilted A4 sheet.
const misfitOf = (corners, diagonal, across, down) => {
  const { a, b, d, e, g, h } = viewOf(corners, across, down);
  return Math.min(...[0.55, 0.65, 0.75].map((lens) => {
    const [side, next] = [[a, d, g * lens * diagonal], [b, e, h * lens * diagonal]];
    const angle = side.reduce((sum, value, index) => sum + value * next[index], 0) / (Math.hypot(...side) * Math.hypot(...next));
    return Math.max(Math.abs(angle), Math.abs(Math.log(Math.hypot(...side) / Math.hypot(...next))));
  }));
};

const meet = (one, two) => {
  const size = one.x * two.y - one.y * two.x;
  return [(one.at * two.y - one.y * two.at) / size, (one.x * two.at - one.at * two.x) / size];
};
const between = (from, to, share) => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];

// How strong the edge along `line` is at places from one spot to another.
const strengthsAlong = (from, to, line, slopes, width, height) => {
  const count = Math.max(16, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 3));
  return Array.from({ length: count }, (_, index) => {
    const [x, y] = between(from, to, (index + 0.5) / count);
    let best = 0;
    for (let away = -2; away <= 2; away += 1) {
      const [left, top] = [Math.floor(x + line.x * away + width / 2), Math.floor(y + line.y * away + height / 2)];
      if (left >= 0 && top >= 0 && left < width && top < height) best = Math.max(best, slopes.x[top * width + left] * line.x + slopes.y[top * width + left] * line.y);
    }
    return best;
  });
};
const shareOver = (values, least) => values.filter((value) => value >= least).length / values.length;

// From 0 to 1, how much four lines and their corners look like a sheet of A4 paper.
const rate = (lines, corners, { slopes, clean, width, height }, misfit) => {
  const along = lines.map((line, side) => strengthsAlong(corners[side], corners[(side + 1) % 4], line, slopes, width, height));
  const shown = along.map((strengths) => shareOver(strengths, ENOUGH));
  const mean = shown.reduce((sum, share) => sum + share, 0) / 4;
  if (Math.min(...shown) * mean < MIN_SCORE) return 0;
  // The edges of a sheet stop at its corners. Where they run on, this may be a part of a bigger shape: half a sheet has
  // the shape of a whole one. It is worst when both run on past the same side.
  const past = lines.map((line, side) => {
    const [from, to] = [corners[side], corners[(side + 1) % 4]];
    const alike = Math.max(ENOUGH, [...along[side]].sort((a, b) => a - b)[along[side].length >> 1] / 2);
    return [[-0.12, -0.03], [1.03, 1.12]].map(([start, end]) => shareOver(strengthsAlong(between(from, to, start), between(from, to, end), line, slopes, width, height), alike));
  });
  const both = Math.max(...past.map((_, side) => Math.min(past[(side + 3) % 4][1], past[(side + 1) % 4][0])));
  const any = past.flat().reduce((sum, share) => sum + share, 0) / 8;
  // Paper is about equally bright all over once the writing is wiped. A screen, a window or a shelf isn't.
  const view = viewOf(corners, 1, 1);
  const inside = Array.from({ length: 324 }, (_, index) => {
    const [x, y] = placeOn(view, 0.05 + (index % 18) * 0.053, 0.05 + Math.floor(index / 18) * 0.053);
    return clean[Math.min(height - 1, Math.max(0, Math.floor(y + height / 2))) * width + Math.min(width - 1, Math.max(0, Math.floor(x + width / 2)))];
  });
  const plain = shareOver(inside, [...inside].sort((a, b) => a - b)[259] * 0.7);
  return Math.min(...shown) * mean * (1 - both) * (1 - any) * plain * plain * (1 - 5 * misfit);
};

// A scan, or a photo cut along the edges of the sheet, is the sheet itself: it has the shape of A4 and paper all the way
// round. Phones take photos of other shapes.
const isWholeSheet = (clean, width, height) => {
  if (Math.abs(Math.log(Math.max(width, height) / Math.min(width, height) / (LONG / SHORT))) > 0.025) return false;
  const rim = clean.filter((_, index) => Math.min(index % width, width - 1 - (index % width), Math.floor(index / width), height - 1 - Math.floor(index / width)) < 3);
  return shareOver(rim, [...clean].sort((a, b) => a - b)[clean.length >> 1] * 0.8) > 0.97;
};

// The A4 sheet in a photo, or null. `light` is red plus green plus blue for each dot. `corners` go clockwise from the
// sheet's top left as it lies in the photo, in dots, and `across` and `down` are its sides that way round in mm.
export function findA4Sheet({ light, width, height }) {
  const small = shrink({ light, width, height });
  const clean = wipeInk(small);
  const picture = { slopes: slopesOf(clean, small.width, small.height), clean, width: small.width, height: small.height };
  const lines = findLines(picture.slopes, small.width, small.height);
  const diagonal = Math.hypot(small.width, small.height);
  // The next side of a sheet, going round it, is about a quarter turn further.
  const next = lines.map((line) => lines.map((other, index) => {
    const turn = Math.atan2(line.x * other.y - line.y * other.x, line.x * other.x + line.y * other.y) / DEGREE;
    return turn > 50 && turn < 130 ? index : -1;
  }).filter((index) => index >= 0));
  const shapes = [];
  const consider = (four) => {
    const sides = four.map((index) => lines[index]);
    const corners = sides.map((side, index) => meet(sides[(index + 3) % 4], side));
    // A corner may lie just outside the photo.
    if (corners.some(([x, y]) => Math.abs(x) > small.width * 0.52 || Math.abs(y) > small.height * 0.52)) return;
    if (corners.some(([x, y]) => sides.some((side) => side.x * x + side.y * y < side.at - 0.5))) return;
    const area = corners.reduce((sum, [x, y], index) => sum + x * corners[(index + 1) % 4][1] - corners[(index + 1) % 4][0] * y, 0) / 2;
    if (area < small.width * small.height * 0.05) return;
    const [upright, wide] = [misfitOf(corners, diagonal, SHORT, LONG), misfitOf(corners, diagonal, LONG, SHORT)];
    if (Math.min(upright, wide) > MAX_MISFIT) return;
    const score = rate(sides, corners, picture, Math.min(upright, wide));
    if (score > MIN_SCORE) shapes.push({ score, sides, corners, area, across: upright < wide ? SHORT : LONG });
  };
  next.forEach((seconds, first) => seconds.forEach((second) => next[second].forEach((third) => next[third].forEach((fourth) => {
    if (Math.min(second, third, fourth) > first && second !== fourth && next[fourth].includes(first)) consider([first, second, third, fourth]);
  }))));

  if (!shapes.length) {
    if (!isWholeSheet(clean, small.width, small.height)) return null;
    return { corners: [[0, 0], [width, 0], [width, height], [0, height]], across: width < height ? SHORT : LONG, down: width < height ? LONG : SHORT };
  }
  // Of shapes that lie over each other, only the best is a sheet.
  const holds = (shape, other) => {
    const [x, y] = [0, 1].map((side) => other.corners.reduce((sum, corner) => sum + corner[side], 0) / 4);
    return shape.sides.every((side) => side.x * x + side.y * y > side.at);
  };
  const sheets = [];
  shapes.sort((one, two) => two.score - one.score).forEach((shape) => {
    if (sheets.every((sheet) => !holds(sheet, shape) && !holds(shape, sheet))) sheets.push(shape);
  });
  // Someone who wrote on smaller paper puts an A4 sheet beside it. That paper may have the shape of A4 too, so the
  // bigger one is A4.
  const sheet = sheets.reduce((biggest, other) => (other.area > biggest.area ? other : biggest));
  // Start at the side that runs most nearly from left to right.
  const slants = sheet.corners.map(([x, y], index) => (sheet.corners[(index + 1) % 4][0] - x) / Math.hypot(sheet.corners[(index + 1) % 4][0] - x, sheet.corners[(index + 1) % 4][1] - y));
  const top = slants.indexOf(Math.max(...slants));
  const across = top % 2 ? SHORT + LONG - sheet.across : sheet.across;
  const corners = [0, 1, 2, 3].map((index) => sheet.corners[(top + index) % 4]).map(([x, y]) => [(x + small.width / 2) * small.step, (y + small.height / 2) * small.step]);
  return { corners, across, down: SHORT + LONG - across };
}
