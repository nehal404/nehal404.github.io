// Chalk: hand-drawn geometry and a chalk brush for a 2D canvas.
//
// Shapes are plain point lists ({x, y}) in CSS px. wobble() makes them look drawn by a hand,
// chalkSeg() lays one short piece of a line down as grainy chalk, chalkText() renders a word
// in chalk onto its own little canvas so it can be "written" left to right.

export const CHALK = {
  white: [244, 243, 236],
  yellow: [255, 224, 138],
  pink: [255, 168, 196],
  blue: [160, 214, 255],
  violet: [204, 194, 255],
  green: [176, 238, 196],
  red: [255, 112, 112],
};
export const KIND_CHALK = { trigger: 'yellow', ai: 'violet', logic: 'blue', app: 'white', human: 'pink', output: 'green' };
export const FONT = "'Caveat', 'Halo Arabic', 'Segoe Print', 'Bradley Hand', cursive";

const P = (x, y) => ({ x, y });
const TAU = Math.PI * 2;

/** Small deterministic random, so a drawing looks the same every time it is replayed. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ---- paths -------------------------------------------------------------------------------
/** Evenly spaced points along a polyline. */
export function resample(pts, step = 3) {
  const out = [P(pts[0].x, pts[0].y)];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (!d) continue;
    let t = step - carry;
    while (t <= d) {
      out.push(P(a.x + ((b.x - a.x) * t) / d, a.y + ((b.y - a.y) * t) / d));
      t += step;
    }
    carry = d - (t - step);
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > 0.5) out.push(P(last.x, last.y));
  return out;
}

/** Push every point sideways by a slow, smooth noise: the line a real hand draws. */
export function wobble(pts, amp, rand = Math.random) {
  if (!amp || pts.length < 3) return pts;
  const f1 = 0.5 + rand() * 0.8;
  const f2 = 1.6 + rand() * 1.5;
  const p1 = rand() * TAU;
  const p2 = rand() * TAU;
  const n = pts.length;
  let s = 0;
  return pts.map((p, i) => {
    if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    const u = s / 100;
    const o = amp * (0.65 * Math.sin(u * f1 * TAU + p1) + 0.35 * Math.sin(u * f2 * TAU + p2));
    return P(p.x - (ty / l) * o, p.y + (tx / l) * o);
  });
}

/** Total length and the running length at every point. */
export function measure(pts) {
  const cum = new Float32Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return { cum, len: cum[pts.length - 1] || 0 };
}

/** The point at a distance along a measured polyline (starts looking at index i0). */
export function pointAt(pts, cum, d, i0 = 0) {
  let i = Math.max(0, Math.min(i0, pts.length - 2));
  while (i < pts.length - 2 && cum[i + 1] < d) i++;
  const seg = cum[i + 1] - cum[i] || 1;
  const k = Math.max(0, Math.min(1, (d - cum[i]) / seg));
  const a = pts[i];
  const b = pts[i + 1] || a;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, i, dx: (b.x - a.x) / seg, dy: (b.y - a.y) / seg };
}

/** A rounded box drawn in one go from its top-left, running on a little past the start. */
export function roundRect(x, y, w, h, r, over = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const pts = [];
  const arc = (cx, cy, a0) => {
    for (let k = 0; k <= 8; k++) {
      const a = a0 + (Math.PI / 2) * (k / 8);
      pts.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
  };
  pts.push(P(x + r, y));
  pts.push(P(x + w - r, y));
  arc(x + w - r, y + r, -Math.PI / 2);
  pts.push(P(x + w, y + h - r));
  arc(x + w - r, y + h - r, 0);
  pts.push(P(x + r, y + h));
  arc(x + r, y + h - r, Math.PI / 2);
  pts.push(P(x, y + r));
  arc(x + r, y + r, Math.PI);
  pts.push(P(x + r + over, y + 1.5));
  return pts;
}

export function diamond(cx, cy, hw, hh, over = 0) {
  const l = P(cx - hw, cy);
  const t = P(cx, cy - hh);
  const k = over / Math.hypot(hw, hh);
  return [l, t, P(cx + hw, cy), P(cx, cy + hh), P(l.x, l.y), P(l.x + (t.x - l.x) * k + 1.5, l.y + (t.y - l.y) * k)];
}

/** A loop that doesn't quite close where it began, like a quick circle. */
export function circle(cx, cy, r, { from = -2.3, turns = 1.12, squash = 1 } = {}) {
  const pts = [];
  const n = Math.max(16, Math.round(r * 1.6));
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const a = from + TAU * turns * t;
    const rr = r * (1 + 0.06 * t);
    pts.push(P(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash));
  }
  return pts;
}

export function line(a, b, before = 0, after = 0) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  return [P(a.x - ux * before, a.y - uy * before), P(b.x + ux * after, b.y + uy * after)];
}

export function cubic(p0, p1, p2, p3, n = 40) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const u = 1 - t;
    pts.push(P(
      u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    ));
  }
  return pts;
}

/** An orthogonal route with its corners rounded off. */
export function rounded(pts, r) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const c = pts[i];
    const b = pts[i + 1];
    const d1 = Math.hypot(c.x - a.x, c.y - a.y) || 1;
    const d2 = Math.hypot(b.x - c.x, b.y - c.y) || 1;
    const rr = Math.min(r, d1 / 2, d2 / 2);
    const s = P(c.x - ((c.x - a.x) / d1) * rr, c.y - ((c.y - a.y) / d1) * rr);
    const e = P(c.x + ((b.x - c.x) / d2) * rr, c.y + ((b.y - c.y) / d2) * rr);
    out.push(s);
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const u = 1 - t;
      out.push(P(u * u * s.x + 2 * u * t * c.x + t * t * e.x, u * u * s.y + 2 * u * t * c.y + t * t * e.y));
    }
    out.push(e);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** A "V" at the end of a line pointing along dir. */
export function arrowHead(end, dir, len = 11, spread = 0.48) {
  const back = Math.atan2(-dir.y, -dir.x);
  return [
    P(end.x + Math.cos(back + spread) * len, end.y + Math.sin(back + spread) * len),
    P(end.x, end.y),
    P(end.x + Math.cos(back - spread) * len, end.y + Math.sin(back - spread) * len),
  ];
}

/** Direction of the last few pixels of a polyline. */
export function endDir(pts) {
  const b = pts[pts.length - 1];
  let a = pts[pts.length - 2];
  for (let i = pts.length - 2; i >= 0; i--) {
    a = pts[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 8) break;
  }
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return P((b.x - a.x) / d, (b.y - a.y) / d);
}

// ---- little icons, each a list of strokes ----------------------------------------------
export function iconName(n) {
  const t = `${n.tool || ''} ${n.label || ''}`.toLowerCase();
  if (n.kind === 'human') return 'person';
  if (n.kind === 'logic') return null;
  if (/reply|confirm|send|respond/.test(t) && n.kind !== 'trigger') return 'plane';
  if (/sheet|excel|airtable|notion|database|crm/.test(t)) return 'sheet';
  if (/whatsapp|slack|telegram|sms|teams|message|chat/.test(t)) return 'bubble';
  if (/mail|gmail|outlook|inbox/.test(t)) return 'envelope';
  if (n.kind === 'ai') return 'sparkle';
  if (n.kind === 'trigger') return 'bolt';
  return 'box';
}

export function icon(name, cx, cy, s) {
  switch (name) {
    case 'envelope':
      return [roundRect(cx - s * 0.72, cy - s * 0.46, s * 1.44, s * 0.92, 2, 4), [P(cx - s * 0.7, cy - s * 0.42), P(cx, cy + s * 0.1), P(cx + s * 0.7, cy - s * 0.42)]];
    case 'sparkle': {
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const a = -Math.PI / 2 + (Math.PI / 4) * k;
        const r = k % 2 ? s * 0.17 : s * 0.62;
        pts.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
      return [pts, circle(cx + s * 0.62, cy - s * 0.5, s * 0.1, { turns: 1 })];
    }
    case 'sheet':
      return [
        roundRect(cx - s * 0.58, cy - s * 0.62, s * 1.16, s * 1.24, 2, 4),
        [P(cx - s * 0.58, cy - s * 0.2), P(cx + s * 0.58, cy - s * 0.2)],
        [P(cx - s * 0.58, cy + s * 0.2), P(cx + s * 0.58, cy + s * 0.2)],
        [P(cx - s * 0.12, cy - s * 0.62), P(cx - s * 0.12, cy + s * 0.62)],
      ];
    case 'bubble': {
      const pts = [];
      for (let k = 0; k <= 26; k++) {
        const a = 2.25 + TAU * 0.92 * (k / 26);
        pts.push(P(cx + Math.cos(a) * s * 0.68, cy - s * 0.06 + Math.sin(a) * s * 0.5));
      }
      pts.push(P(cx - s * 0.62, cy + s * 0.68));
      pts.push(P(cx - s * 0.18, cy + s * 0.4));
      return [pts];
    }
    case 'person':
      return [circle(cx, cy - s * 0.36, s * 0.24, { turns: 1.05 }), cubic(P(cx - s * 0.56, cy + s * 0.62), P(cx - s * 0.5, cy - s * 0.05), P(cx + s * 0.5, cy - s * 0.05), P(cx + s * 0.56, cy + s * 0.62), 16)];
    case 'plane':
      return [
        [P(cx - s * 0.68, cy - s * 0.04), P(cx + s * 0.66, cy - s * 0.48), P(cx + s * 0.12, cy + s * 0.58), P(cx - s * 0.04, cy + s * 0.12), P(cx - s * 0.68, cy - s * 0.04)],
        [P(cx - s * 0.04, cy + s * 0.12), P(cx + s * 0.66, cy - s * 0.48)],
      ];
    case 'bolt':
      return [[P(cx + s * 0.16, cy - s * 0.66), P(cx - s * 0.32, cy + s * 0.08), P(cx + s * 0.08, cy + s * 0.08), P(cx - s * 0.16, cy + s * 0.66)]];
    default:
      return [roundRect(cx - s * 0.55, cy - s * 0.55, s * 1.1, s * 1.1, 3, 4), [P(cx - s * 0.25, cy), P(cx - s * 0.05, cy + s * 0.22), P(cx + s * 0.3, cy - s * 0.24)]];
  }
}

// ---- the brush ---------------------------------------------------------------------------
/** One short piece of chalk line from a to b: grainy dabs, little holes, a puff of dust. */
export function chalkSeg(ctx, a, b, w, rgb, alpha = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (!d) return;
  ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const n = Math.max(1, Math.ceil(d / (w * 0.4)));
  for (let i = 0; i < n; i++) {
    const t = (i + Math.random()) / n;
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    for (let k = 0; k < 3; k++) {
      const s = w * (0.3 + Math.random() * 0.36);
      ctx.globalAlpha = (0.26 + Math.random() * 0.52) * alpha;
      ctx.fillRect(x + (Math.random() - 0.5) * w * 0.9 - s / 2, y + (Math.random() - 0.5) * w * 0.9 - s / 2, s, s);
    }
  }
  // chalk skips over the grain of the board
  ctx.globalCompositeOperation = 'destination-out';
  const holes = Math.ceil(d * 0.45);
  for (let i = 0; i < holes; i++) {
    const t = Math.random();
    const s = 0.6 + Math.random() * 1.1;
    ctx.globalAlpha = 0.35 + Math.random() * 0.5;
    ctx.fillRect(a.x + dx * t + (Math.random() - 0.5) * w - s / 2, a.y + dy * t + (Math.random() - 0.5) * w - s / 2, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';
  // a little dust beside the line
  if (Math.random() < d * 0.08) {
    const t = Math.random();
    const off = (Math.random() < 0.5 ? -1 : 1) * w * (0.9 + Math.random() * 1.6);
    ctx.globalAlpha = (0.08 + Math.random() * 0.12) * alpha;
    ctx.fillRect(a.x + dx * t - (dy / d) * off, a.y + dy * t + (dx / d) * off, 1.2, 1.2);
  }
  ctx.globalAlpha = 1;
}

const measurer = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
const fontOf = (size, weight) => `${weight} ${size}px ${FONT}`;

export function textWidth(str, size, weight = 500) {
  measurer.font = fontOf(size, weight);
  return measurer.measureText(str).width;
}

/** Word-wrap to maxW. */
export function wrap(str, size, weight, maxW) {
  measurer.font = fontOf(size, weight);
  const lines = [];
  let cur = '';
  for (const word of String(str).split(/\s+/)) {
    const t = cur ? `${cur} ${word}` : word;
    if (cur && measurer.measureText(t).width > maxW) {
      lines.push(cur);
      cur = word;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** A word in chalk on its own canvas: { cv, w, h } in CSS px (cv is at dpr). */
export function chalkText(str, size, rgb, weight, dpr, rand = Math.random) {
  measurer.font = fontOf(size, weight);
  const w = Math.ceil(measurer.measureText(str).width) + 8;
  const h = Math.ceil(size * 1.4);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(h * dpr));
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  c.font = fontOf(size, weight);
  c.textBaseline = 'middle';
  c.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.94)`;
  c.save();
  c.translate(4, h / 2 + size * 0.04);
  c.textAlign = 'left';
  if (/[\u0590-\u08FF]/.test(str)) c.direction = 'rtl'; // numbers and names fall where an Arabic reader expects them
  c.rotate((rand() - 0.5) * 0.03);
  c.fillText(str, 0, 0);
  c.restore();
  // the grain: tiny bites out of every letter
  c.globalCompositeOperation = 'destination-out';
  const n = Math.round(w * h * 0.2);
  for (let i = 0; i < n; i++) {
    const s = 0.5 + rand() * 1.1;
    c.globalAlpha = 0.22 + rand() * 0.6;
    c.fillRect(rand() * w, rand() * h, s, s);
  }
  return { cv, w, h };
}
