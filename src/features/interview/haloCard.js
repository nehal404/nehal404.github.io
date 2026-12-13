/**
 * The shareable "Interviewed by Halo" card: a 1200×630 PNG (the size social sites preview)
 * drawn on a canvas from the mock-interview report. No name or CV details are on it, only
 * the role, the score, the recommendation and the two top strengths.
 */

const W = 1200;
const H = 630;

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

/** A furball of light with a face, like Halo on the site. */
function drawHalo(ctx, cx, cy, r, happy) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4);
  glow.addColorStop(0, 'rgba(255,255,255,0.32)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 2.5, cy - r * 2.5, r * 5, r * 5);
  // fur: soft curved strands from a sphere
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * r * 0.85;
    const x0 = cx + Math.cos(a) * d;
    const y0 = cy + Math.sin(a) * d;
    const len = r * (0.35 + rnd() * 0.55) * (0.6 + (d / r) * 0.6);
    const bend = (rnd() - 0.5) * 0.7;
    const x1 = x0 + Math.cos(a + bend) * len;
    const y1 = y0 + Math.sin(a + bend) * len;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`;
    ctx.lineWidth = 0.6 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5, x1, y1);
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  core.addColorStop(0, 'rgba(255,255,255,0.95)');
  core.addColorStop(0.6, 'rgba(255,255,255,0.55)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // face
  ctx.save();
  ctx.fillStyle = '#0a0a0c';
  ctx.strokeStyle = '#0a0a0c';
  ctx.lineCap = 'round';
  const sep = r * 0.24;
  const ey = cy - r * 0.08;
  if (happy) {
    ctx.lineWidth = r * 0.06;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * sep, ey + r * 0.05, r * 0.09, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  } else {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * sep, ey, r * 0.075, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(cx + s * sep + r * 0.025, ey - r * 0.035, r * 0.022, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0a0a0c';
    }
  }
  ctx.lineWidth = r * 0.045;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.12, r * 0.12, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.restore();
}

export async function drawHaloCard({ role, report }) {
  const sans = '"Geist Variable", system-ui, sans-serif';
  const mono = '"Geist Mono Variable", ui-monospace, monospace';
  const serif = '"Instrument Serif", Georgia, serif';
  await Promise.all(
    ['500 20px "Geist Variable"', '400 20px "Geist Mono Variable"', 'italic 400 20px "Instrument Serif"'].map((f) =>
      document.fonts?.load(f).catch(() => null),
    ),
  );

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  // drifting dust
  let seed = 11;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.08 + rnd() * 0.35})`;
    const s = 0.6 + rnd() * 1.6;
    ctx.fillRect(rnd() * W, rnd() * H, s, s);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(28.5, 28.5, W - 57, H - 57);

  const score = Number(report.overall) || 0;
  drawHalo(ctx, 250, 300, 118, score >= 3.5);

  const x = 480;
  const maxW = W - x - 80;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `400 17px ${mono}`;
  ctx.letterSpacing = '4px';
  ctx.fillText('INTERVIEWED BY HALO', x, 110);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = '#fff';
  ctx.font = `500 44px ${sans}`;
  const title = wrap(ctx, `${role.level ? `${role.level} ` : ''}${role.title}`, maxW, 2);
  title.forEach((l, i) => ctx.fillText(l, x, 168 + i * 52));
  let y = 168 + title.length * 52 + 70;

  ctx.font = `400 118px ${serif}`;
  ctx.fillText(score.toFixed(1), x, y);
  const sw = ctx.measureText(score.toFixed(1)).width;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `400 34px ${sans}`;
  ctx.fillText('/ 5', x + sw + 14, y);

  // recommendation chip
  const reco = String(report.recommendation || '').toUpperCase();
  if (reco) {
    ctx.font = `500 15px ${mono}`;
    ctx.letterSpacing = '2px';
    const cw = ctx.measureText(reco).width + 30;
    const cx = x + sw + 100;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(cx, y - 40, cw, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.fillText(reco, cx + 15, y - 16);
    ctx.letterSpacing = '0px';
  }

  y += 52;
  ctx.font = `400 20px ${sans}`;
  for (const s of (report.strengths || []).slice(0, 2)) {
    const lines = wrap(ctx, s, maxW - 26, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText('+', x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(lines[0], x + 26, y);
    y += 34;
  }

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `400 15px ${mono}`;
  ctx.letterSpacing = '3px';
  ctx.fillText('MOCK INTERVIEW · NEHALALAA.COM', x, H - 66);
  ctx.letterSpacing = '0px';

  return canvas;
}
