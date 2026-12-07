// Draws a mentor's certificate (or letter of recommendation) onto a canvas and returns it as a PNG
// data URL, so the preview the mentor sees is the very image they download.
//
// Everything is drawn in fixed colours on white paper: the file has to look the same whatever theme
// the mentor has on. Text comes in already translated; the browser's own font fallback covers the
// Indian scripts.
import logoUrl from './assets/logo-mark.png';

const INK = '#1f3235';
const MUTED = '#5f7376';
const TEAL = '#0c8f85';
const GOLD = '#b8893a';
const PAPER = '#fffdf8';
const SANS = "'DM Sans', 'Noto Sans', system-ui, sans-serif";
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

const loadImage = (src) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = src;
});

// Breaks text into lines no wider than maxWidth. Scripts without spaces fall back to characters.
function wrapLines(context, text, maxWidth) {
  const words = String(text).split(/(\s+)/).filter((part) => part.trim());
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const attempt = line ? `${line} ${word}` : word;
    if (context.measureText(attempt).width <= maxWidth || !line) {
      line = attempt;
    } else {
      lines.push(line);
      line = word;
    }
  });
  if (line) lines.push(line);
  return lines.flatMap((entry) => {
    if (context.measureText(entry).width <= maxWidth) return [entry];
    const pieces = [];
    let piece = '';
    [...entry].forEach((character) => {
      if (context.measureText(piece + character).width > maxWidth && piece) { pieces.push(piece); piece = ''; }
      piece += character;
    });
    if (piece) pieces.push(piece);
    return pieces;
  });
}

function drawWrapped(context, text, x, y, maxWidth, lineHeight) {
  const lines = wrapLines(context, text, maxWidth);
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
}

// Shrinks a font until one line of text fits.
function fitFont(context, text, weight, size, family, maxWidth) {
  let current = size;
  context.font = `${weight} ${current}px ${family}`;
  while (current > 18 && context.measureText(text).width > maxWidth) {
    current -= 2;
    context.font = `${weight} ${current}px ${family}`;
  }
  return current;
}

function drawWatermark(context, width, height, text) {
  context.save();
  context.translate(width / 2, height / 2);
  context.rotate(-Math.atan2(height, width));
  context.font = `800 ${Math.round(width / 7)}px ${SANS}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = 'rgba(12, 143, 133, 0.09)';
  context.fillText(text, 0, 0);
  context.restore();
}

function drawSeal(context, x, y, radius, label) {
  context.save();
  context.fillStyle = GOLD;
  for (let point = 0; point < 24; point += 1) {
    const angle = (point / 24) * Math.PI * 2;
    context.beginPath();
    context.arc(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, radius * 0.16, 0, Math.PI * 2);
    context.fill();
  }
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#fff6e0';
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, radius * 0.8, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  fitFont(context, label, 800, Math.round(radius * 0.34), SANS, radius * 1.4);
  context.fillText(label, x, y);
  context.restore();
}

function drawCertificate(context, logo, data) {
  const width = 1600;
  const height = 1131;
  context.canvas.width = width;
  context.canvas.height = height;
  context.fillStyle = PAPER;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = TEAL;
  context.lineWidth = 14;
  context.strokeRect(36, 36, width - 72, height - 72);
  context.strokeStyle = GOLD;
  context.lineWidth = 3;
  context.strokeRect(66, 66, width - 132, height - 132);

  if (data.watermark) drawWatermark(context, width, height, data.watermark);

  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  if (logo) context.drawImage(logo, width / 2 - 48, 112, 96, 96);
  context.fillStyle = TEAL;
  context.font = `800 26px ${SANS}`;
  context.fillText('COGNI-BRIDGE', width / 2, 250);

  context.fillStyle = INK;
  fitFont(context, data.title, 800, 64, SERIF, width - 300);
  context.fillText(data.title, width / 2, 350);

  context.fillStyle = MUTED;
  context.font = `500 28px ${SANS}`;
  context.fillText(data.awardedTo, width / 2, 445);

  context.fillStyle = INK;
  fitFont(context, data.name, 700, 84, SERIF, width - 360);
  context.fillText(data.name, width / 2, 545);
  context.strokeStyle = GOLD;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(width / 2 - 360, 575);
  context.lineTo(width / 2 + 360, 575);
  context.stroke();

  context.fillStyle = INK;
  context.font = `400 32px ${SANS}`;
  drawWrapped(context, data.citation, width / 2, 650, 1000, 46);

  drawSeal(context, width / 2, 890, 74, data.sealLabel);

  context.textAlign = 'left';
  context.fillStyle = INK;
  context.font = `700 26px ${SANS}`;
  context.fillText(data.date, 200, 930);
  context.fillStyle = MUTED;
  context.font = `500 22px ${SANS}`;
  context.fillText(data.reference, 200, 970);

  context.textAlign = 'right';
  context.fillStyle = INK;
  context.font = `italic 600 34px ${SERIF}`;
  context.fillText(data.signer, width - 200, 920);
  context.strokeStyle = MUTED;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(width - 520, 940);
  context.lineTo(width - 200, 940);
  context.stroke();
}

function drawLetter(context, logo, data) {
  const width = 1240;
  const height = 1754;
  const margin = 130;
  context.canvas.width = width;
  context.canvas.height = height;
  context.fillStyle = PAPER;
  context.fillRect(0, 0, width, height);
  context.fillStyle = TEAL;
  context.fillRect(0, 0, width, 18);

  if (data.watermark) drawWatermark(context, width, height, data.watermark);

  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  if (logo) context.drawImage(logo, margin, 92, 84, 84);
  context.fillStyle = TEAL;
  context.font = `800 34px ${SANS}`;
  context.fillText('COGNI-BRIDGE', margin + 106, 136);
  context.fillStyle = MUTED;
  context.font = `500 22px ${SANS}`;
  context.fillText('cogni-bridge.app', margin + 106, 168);

  context.textAlign = 'right';
  context.fillStyle = INK;
  context.font = `600 24px ${SANS}`;
  context.fillText(data.date, width - margin, 136);
  context.fillStyle = MUTED;
  context.font = `500 20px ${SANS}`;
  context.fillText(data.reference, width - margin, 168);

  context.strokeStyle = GOLD;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(margin, 214);
  context.lineTo(width - margin, 214);
  context.stroke();

  context.textAlign = 'left';
  context.fillStyle = INK;
  fitFont(context, data.title, 800, 50, SERIF, width - margin * 2);
  context.fillText(data.title, margin, 320);

  context.font = `400 30px ${SANS}`;
  let y = 420;
  context.fillText(data.salutation, margin, y);
  y += 76;
  data.paragraphs.forEach((paragraph) => {
    y = drawWrapped(context, paragraph, margin, y, width - margin * 2, 46) + 34;
  });

  y += 30;
  context.fillText(data.closing, margin, y);
  context.font = `italic 600 42px ${SERIF}`;
  context.fillText(data.signer, margin, y + 96);
  context.strokeStyle = MUTED;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(margin, y + 120);
  context.lineTo(margin + 420, y + 120);
  context.stroke();

  drawSeal(context, width - margin - 90, y + 70, 80, data.sealLabel);

  context.fillStyle = TEAL;
  context.fillRect(0, height - 18, width, 18);
}

// A short, stable reference made from the reward and the mentor, shown on the document.
export function certificateReference(rewardId, mentorKey, issuedAt) {
  const source = `${rewardId}|${String(mentorKey || '').toLowerCase()}|${issuedAt || ''}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `CB-${(hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 7)}`;
}

// layout: 'letter' or 'certificate'. Returns a PNG data URL.
export async function renderCertificatePng(layout, data) {
  if (document.fonts?.ready) await document.fonts.ready.catch(() => {});
  const logo = await loadImage(logoUrl);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (layout === 'letter') drawLetter(context, logo, data);
  else drawCertificate(context, logo, data);
  return canvas.toDataURL('image/png');
}
