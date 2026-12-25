// ChalkBoard: Halo designs a workflow on a chalkboard.
//
// It sketches a first idea fast (a tangle), frowns, crosses it out and wipes the board with its
// own fur. It tries again (a neat line that misses steps), marks what's wrong in coloured chalk,
// gets cross, wipes harder and sneezes from the dust. The third try is the real design: an
// organised flowchart with numbered steps. Then the chalk catches the site's light, and a
// sample item can run through it.
//
// Once the design is lit, Halo offers to walk the visitor through it step by step, runs a sample
// item through it on its own, and writes what it gives back (hours a week, a year) on the board.
//
// The visitor can also try to break it: tap a step, Halo cracks it in red chalk, says what went
// wrong, then draws the fix (retries, fallbacks, a person in the loop) and heals it.
//
// Under the board: a race against doing it by hand, sliders for the visitor's own numbers (Halo
// rewrites the payoff), and the design as an n8n file. "I want one like this" opens a message form.
//
// createChalkBoard(root, wf, { contactUrl, email, task }) → { design(), run(), skip(), destroy(), stats }
// design() resolves once the design is on the board and lit; the guided part goes on from there.

import '@fontsource/caveat/500.css';
import '@fontsource/caveat/600.css';
import '@fontsource/caveat/700.css';
import './chalkboard.css';
import { createHaloAvatar } from '../halo/HaloAvatar.js';
import { line as haloLine } from '../halo/haloLines.js';
import { boardLayout } from './boardLayout.js';
import {
  CHALK, KIND_CHALK, FONT, rng, resample, wobble, measure, pointAt, roundRect, diamond, circle, line, cubic,
  arrowHead, endDir, icon, iconName, chalkSeg, chalkText, wrap, textWidth,
} from './chalk.js';
import { createLightLayer, TINT } from './LightLayer.js';
import { boardStrings } from './strings.js';
import { openMessageCard } from './MessageCard.js';
import { downloadN8n } from './n8nExport.js';
import { loadArabicChalk } from './arabicChalk.js';
import { count } from '../../shared/visits.js';

const CANCEL = Symbol('cancel');
// How fast Halo draws and writes, relative to the speeds written below (lower is slower).
const DRAW_PACE = 0.62;
const WRITE_PACE = 0.5;
const TAU = Math.PI * 2;
const P = (x, y) => ({ x, y });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const linear = (t) => t;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const mixTint = (a, b) => [0, 1, 2].map((i) => ((TINT[a] || TINT.app)[i] + (TINT[b] || TINT.app)[i]) / 2);

export function createChalkBoard(root, wf, opts = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const byId = new Map(wf.nodes.map((n) => [n.id, n]));
  const T = boardStrings(wf.language);
  const notes = wf.draftNotes || {};
  const roi = { autoSeconds: 5, unit: 'tasks', ...(wf.roiInputs || {}) }; // the visitor can change these
  root.classList.add('cb');
  root.innerHTML = `
    <div class="cb-board" role="img">
      <canvas class="cb-layer cb-smudge"></canvas>
      <canvas class="cb-layer cb-shape"></canvas>
      <canvas class="cb-layer cb-text"></canvas>
      <canvas class="cb-layer cb-light"></canvas>
      <canvas class="cb-layer cb-mark"></canvas>
      <div class="cb-flash"></div>
      <div class="cb-veils"></div>
      <canvas class="cb-layer cb-fx"></canvas>
      <div class="cb-hits"></div>
      <div class="cb-ledge" aria-hidden="true">
        <span class="cb-piece" data-c="white"></span><span class="cb-piece" data-c="yellow"></span><span class="cb-piece" data-c="pink"></span><span class="cb-piece" data-c="blue"></span><span class="cb-eraser"></span>
      </div>
      <button type="button" class="cb-skip" hidden>${T.skipFinal}</button>
    </div>
    <div class="cb-halo"><div class="cb-halo-avatar" aria-hidden="true"></div></div>
    <p class="cb-bubble" aria-live="polite"></p>
    <p class="cb-tip" hidden></p>
    <div class="cb-inspect" hidden>
      <ol class="cb-steps"></ol>
      <div class="cb-card"><p class="cb-card-title"></p><dl></dl></div>
      <div class="cb-race">
        <div class="cb-lane is-halo"><span class="cb-who">${T.withHalo}</span><span class="cb-bar"><i></i></span><span class="cb-time"></span></div>
        <div class="cb-lane is-hand"><span class="cb-who">${T.byHand}</span><span class="cb-bar"><i></i></span><span class="cb-time"></span></div>
        <p class="cb-race-note"></p>
      </div>
    </div>
    <div class="cb-extras" hidden>
      <div class="cb-tune" hidden>
        <p class="cb-tune-title">${T.tuneTitle}</p>
        <label><span class="cb-tune-label"><b data-v="vol"></b> <span data-unit></span> ${T.aWeek}</span><input type="range" name="vol" min="5" max="500" step="5"></label>
        <label><span class="cb-tune-label"><b data-v="min"></b> ${T.minEach}</span><input type="range" name="min" min="1" max="60" step="1"></label>
      </div>
      <button type="button" class="cb-save"><span aria-hidden="true">↓</span> <span class="cb-save-label">${T.save}</span></button>
      <button type="button" class="cb-n8n"><span aria-hidden="true">↓</span> ${T.n8n} <small>.json</small></button>
    </div>
    <ol class="cb-sr"></ol>`;
  const $ = (s) => root.querySelector(s);
  const boardEl = $('.cb-board');
  const cvs = { smudge: $('.cb-smudge'), shape: $('.cb-shape'), text: $('.cb-text'), mark: $('.cb-mark'), fx: $('.cb-fx') };
  const g = Object.fromEntries(Object.entries(cvs).map(([k, c]) => [k, c.getContext('2d')]));
  const light = createLightLayer($('.cb-light'));
  const veils = $('.cb-veils');
  const hits = $('.cb-hits');
  const ledgeEl = $('.cb-ledge');
  const skipBtn = $('.cb-skip');
  const haloEl = $('.cb-halo');
  const avatarEl = $('.cb-halo-avatar');
  const bubble = $('.cb-bubble');
  if (wf.language === 'ar') for (const el of root.querySelectorAll('.cb-bubble, .cb-inspect, .cb-extras, .cb-tip, .cb-skip')) el.dir = 'rtl';
  const tipEl = $('.cb-tip');
  const inspect = $('.cb-inspect');
  const halo = createHaloAvatar(avatarEl, { strands: 700 });
  boardEl.setAttribute('aria-label', `${wf.title}. ${wf.summary || ''}`);
  $('.cb-sr').innerHTML = wf.nodes.map((n) => `<li>${esc(n.label)} (${esc(n.tool)}): ${esc(n.detail || '')}</li>`).join('');

  // ---------- state ----------
  let W = 0;
  let H = 0;
  let dpr = 1;
  let S = 84; // Halo's size
  let L = null; // layout
  let plan = null;
  let phase = 'idle'; // idle → drafting → ready → running → ran
  let token = 0;
  let clock = 0;
  const pen = { x: 0, y: 0, hand: 1, side: 1, color: 'white', holding: false, writing: false };
  const free = { x: -200, y: -200 }; // where Halo flies when it isn't holding the pen
  const pos = { x: -200, y: -200, s: 1 }; // where Halo is drawn
  let hold = 0;
  let ink = null; // bounds of what's on the board
  let pitchArea = null; // an empty patch of board for the payoff
  let pitched = false;
  let pendingAsk = null;
  let pickResolve = null; // set while Halo waits for the visitor to tap a step
  let glitchId = null; // the step that's broken right now
  let anchor = null; // during the tour the bubble sits over the step being explained
  const dust = [];
  let bubbleSize = { w: 0, h: 0 };
  const stats = { fps: 0, frame: 0, light: 0 };

  // the brush that erases: a soft round pad
  const pad = document.createElement('canvas');
  pad.width = pad.height = 64;
  {
    const c = pad.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.95)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
  }

  // ---------- layout ----------
  function layout() {
    W = boardEl.clientWidth;
    L = boardLayout(wf, W);
    pitchArea = findPitchArea();
    if (!pitchArea) {
      // no empty patch big enough: the board grows a strip at the bottom for it
      const h = L.vertical ? 190 : 170;
      pitchArea = { x: L.pad, y: L.H - L.bottom + 4, w: W - L.pad * 2, h };
      L.H += h + 8;
    }
    H = L.H;
    boardEl.style.height = `${H}px`;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of Object.values(cvs)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    for (const c of Object.values(g)) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    light.resize(W, H, dpr);
    S = avatarEl.clientWidth || 84;
    paintSlate();
    plan = buildPlan();
    ink = null;
  }

  /** The biggest empty rectangle on the board (clear of steps, arrows, the ledge and Halo's perch). */
  function findPitchArea() {
    const obs = [];
    const add = (x0, y0, x1, y1) => obs.push({ x0, y0, x1, y1 });
    for (const b of L.nodes.values()) {
      const e = b.shape === 'diamond' ? 28 : 18;
      add(b.x - 18, b.y - e, b.x + b.w + 18, b.y + b.h + e);
    }
    for (const e of L.edges) {
      const q = e.pts.filter((_, i) => i % 3 === 0 || i === e.pts.length - 1);
      for (let i = 1; i < q.length; i++) add(Math.min(q[i - 1].x, q[i].x) - 14, Math.min(q[i - 1].y, q[i].y) - 14, Math.max(q[i - 1].x, q[i].x) + 14, Math.max(q[i - 1].y, q[i].y) + 14);
      if (e.label) add(e.lx - 30, e.ly - 18, e.lx + 30, e.ly + 18);
    }
    const sz = avatarEl.clientWidth || 84;
    add(ledgeEl.offsetLeft - sz * 1.1, L.H - 30 - sz, W, L.H);
    const X0 = L.pad;
    const X1 = W - L.pad;
    const Y0 = L.top - 6;
    const Y1 = L.H - 58;
    const hit = (x, y, w, h) => obs.some((o) => x < o.x1 && x + w > o.x0 && y < o.y1 && y + h > o.y0);
    const sizes = [];
    for (const h of [180, 160, 140]) for (let w = Math.min(520, X1 - X0); w >= 320; w -= 40) sizes.push([w, h]);
    sizes.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
    for (const [w, h] of sizes) {
      for (let y = Y0; y + h <= Y1; y += 10) {
        for (let x = X0; x + w <= X1; x += 12) if (!hit(x, y, w, h)) return { x, y, w, h };
      }
    }
    return null;
  }

  function paintSlate() {
    const c = g.smudge;
    const R = rng(3);
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#fff';
    const n = Math.round((W * H) / 70);
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.012 + R() * 0.03;
      const s = 0.6 + R() * 1.2;
      c.fillRect(R() * W, R() * H, s, s);
    }
    // ghosts of old lessons, wiped long ago
    const ghostLine = (pts, w) => {
      const q = resample(wobble(resample(pts, 6), 2, R), 3);
      for (let i = 1; i < q.length; i++) chalkSeg(c, q[i - 1], q[i], w, CHALK.white, 0.06);
    };
    ghostLine(circle(W * 0.8, H * 0.32, 38), 7);
    ghostLine(line(P(W * 0.08, H * 0.78), P(W * 0.3, H * 0.7)), 8);
    ghostLine(cubic(P(W * 0.42, H * 0.18), P(W * 0.52, H * 0.04), P(W * 0.6, H * 0.4), P(W * 0.68, H * 0.2)), 7);
    c.globalAlpha = 1;
  }

  // ---------- the three drafts ----------
  function buildPlan() {
    const R = rng(11);
    const mk = makers(R);
    return { a: draftTangle(mk, R), b: draftLinear(mk, R), c: draftFinal(mk), p: draftPitch(mk) };
  }

  function makers(R) {
    return {
      stroke(pts, o = {}) {
        const q = resample(wobble(resample(pts, 5), o.rough ?? 1.2, R), 3);
        const { cum, len } = measure(q);
        return { type: 'stroke', pts: q, cum, len, w: o.w ?? 2.8, color: o.color || 'white', speed: (o.speed ?? 1400) * DRAW_PACE, layer: o.layer || 'shape', group: o.group, gtype: o.gtype, tint: o.tint };
      },
      text(str, x, cy, o = {}) {
        const t = chalkText(str, o.size ?? 21, CHALK[o.color || 'white'], o.weight ?? 500, dpr, R);
        const left = o.align === 'center' ? x - t.w / 2 : o.align === 'right' ? x - t.w + 4 : x - 4;
        return { type: 'text', str, size: o.size ?? 21, weight: o.weight ?? 500, cv: t.cv, w: t.w, h: t.h, x: left, y: cy - t.h / 2, speed: (o.speed ?? 560) * WRITE_PACE, color: o.color || 'white', rtl: RTL.test(str) };
      },
      cut: (x, y, r) => ({ type: 'cut', x, y, r }),
    };
  }

  const titleY = () => (L.vertical ? 36 : 48);
  const isRtl = wf.language === 'ar'; // Arabic: title on the right, version tag on the left
  const tagX = () => (isRtl ? L.pad + 6 : W - L.pad - (L.vertical ? 40 : 54));
  const titleX = () => (isRtl ? W - L.pad : L.pad);
  const version = (mk, v) => mk.text(v, tagX(), titleY(), { size: 24, weight: 700, color: 'yellow', speed: 380 });

  /** v1: fast, every box wired to every other, loops and all. */
  function draftTangle(mk, R) {
    const v = L.vertical;
    const pick = wf.nodes.filter((n) => n.kind !== 'logic' && n.kind !== 'human').slice(0, v ? 4 : 5);
    const cols = v ? 2 : 3;
    const rows = Math.ceil(pick.length / cols);
    const x0 = L.pad + 6;
    const x1 = W - L.pad - 6;
    const y0 = L.top - 34;
    const y1 = H - L.bottom + 6;
    const cw = (x1 - x0) / cols;
    const ch = (y1 - y0) / rows;
    const cells = [...Array(cols * rows).keys()].sort(() => R() - 0.5);
    const bw = v ? 118 : 134;
    const bh = v ? 50 : 56;
    const boxes = pick.map((n, i) => {
      const c = cells[i] % cols;
      const r = Math.floor(cells[i] / cols);
      const cx = x0 + cw * (c + 0.5) + (R() - 0.5) * cw * 0.35;
      const cy = y0 + ch * (r + 0.5) + (R() - 0.5) * ch * 0.3;
      return { n, x: clamp(cx - bw / 2, x0, x1 - bw), y: clamp(cy - bh / 2, y0, y1 - bh), w: bw, h: bh };
    });
    const items = [version(mk, 'v1')];
    boxes.forEach((b) => {
      items.push(mk.stroke(roundRect(b.x, b.y, b.w, b.h, 6, 18), { rough: 3.2, speed: 2400, w: 2.6 }));
      const lines = wrap(b.n.label, 18, 600, b.w - 12).slice(0, 2);
      lines.forEach((ln, k) => items.push(mk.text(ln, b.x + b.w / 2, b.y + b.h / 2 + (k - (lines.length - 1) / 2) * 17, { size: 18, weight: 600, align: 'center', speed: 1000 })));
    });
    const links = boxes.map((_, i) => [i, (i + 2) % boxes.length]);
    links.push([boxes.length - 1, 0], [1, 3 % boxes.length]);
    links.forEach(([i, j], k) => {
      if (i === j) return;
      const a = boxes[i];
      const b = boxes[j];
      const s = k % 2 ? P(a.x + a.w, a.y + a.h * 0.5) : P(a.x + a.w * 0.5, a.y + a.h);
      const e = k % 2 ? P(b.x + b.w * 0.5, b.y) : P(b.x, b.y + b.h * 0.5);
      const rv = () => P((R() - 0.5) * (v ? 220 : 320), (R() - 0.5) * 260);
      const c1 = rv();
      const c2 = rv();
      let pts = cubic(s, P(s.x + c1.x, s.y + c1.y), P(e.x + c2.x, e.y + c2.y), e, 50);
      if (k === 1) {
        // a loop-the-loop halfway
        const m = pts[25];
        pts = [...pts.slice(0, 25), ...circle(m.x, m.y - 18, 18, { from: Math.PI / 2, turns: 1 }), ...pts.slice(25)];
      }
      pts = pts.map((p) => P(clamp(p.x, 10, W - 10), clamp(p.y, 10, H - 10)));
      const st = mk.stroke(pts, { rough: 2.5, speed: 2600, w: 2.2 });
      items.push(st);
      if (k % 2 === 0) items.push(mk.stroke(arrowHead(st.pts[st.pts.length - 1], endDir(st.pts), 10), { rough: 0.5, speed: 1500, w: 2.2 }));
    });
    items.push(mk.text('??', (x0 + x1) / 2 + (R() - 0.5) * 60, (y0 + y1) / 2, { size: 36, weight: 700, color: 'yellow', align: 'center', speed: 500 }));
    const bx = Math.min(...boxes.map((b) => b.x)) - 12;
    const by = Math.min(...boxes.map((b) => b.y)) - 12;
    const ex = Math.max(...boxes.map((b) => b.x + b.w)) + 12;
    const ey = Math.max(...boxes.map((b) => b.y + b.h)) + 12;
    const marks = [{
      say: notes.tangle || 'Hmm… that’s spaghetti.',
      mood: 'dizzy',
      items: [
        mk.stroke(line(P(bx, by), P(ex, ey)), { color: 'pink', w: 4.2, speed: 2800, rough: 3 }),
        mk.stroke(line(P(ex, by), P(bx, ey)), { color: 'pink', w: 4.2, speed: 2800, rough: 3 }),
      ],
    }];
    return { items, marks };
  }

  /** v2: neat, but it skips the hard parts. */
  function draftLinear(mk, R) {
    const v = L.vertical;
    const runIds = wf.run?.length ? wf.run : wf.nodes.map((n) => n.id);
    const ai = runIds.find((id, i) => i > 0 && byId.get(id).kind === 'ai');
    const logic = runIds.find((id) => byId.get(id).kind === 'logic');
    const ids = runIds.filter((id) => id !== ai && !['logic', 'human'].includes(byId.get(id).kind));
    const n = ids.length;
    const items = [
      mk.text(`${wf.title.split(/[,→:]/)[0].trim()}…`, titleX(), titleY(), { size: v ? 24 : 29, weight: 700, speed: 900, align: isRtl ? 'right' : 'left' }),
      version(mk, 'v2'),
    ];
    const boxes = [];
    if (!v) {
      const gap = 66;
      const w = Math.min(176, (W - L.pad * 2 - gap * (n - 1)) / n);
      const h = 76;
      const x0 = (W - (n * w + (n - 1) * gap)) / 2;
      ids.forEach((id, i) => boxes.push({ id, x: x0 + i * (w + gap), y: L.top + 6 + (R() - 0.5) * 10, w, h }));
    } else {
      const gap = 46;
      const w = Math.min(200, W - L.pad * 2 - 130);
      const h = 66;
      ids.forEach((id, i) => boxes.push({ id, x: L.pad + 6 + (R() - 0.5) * 8, y: L.top + i * (h + gap), w, h }));
    }
    boxes.forEach((b, i) => {
      if (i) items.push(...arrowBetween(mk, boxes[i - 1], b));
      items.push(mk.stroke(roundRect(b.x, b.y, b.w, b.h, 8, 14), { rough: 2.2, speed: 1900, w: 2.6 }));
      const lines = wrap(byId.get(b.id).label, 20, 600, b.w - 18).slice(0, 2);
      lines.forEach((ln, k) => items.push(mk.text(ln, b.x + b.w / 2, b.y + b.h / 2 + (k - (lines.length - 1) / 2) * 20, { size: 20, weight: 600, align: 'center', speed: 760 })));
    });
    const marks = [];
    if (ai && boxes.length > 1) {
      const a = boxes[0];
      const b = boxes[1];
      const m = v ? P(a.x + a.w / 2, (a.y + a.h + b.y) / 2) : P((a.x + a.w + b.x) / 2, a.y + a.h / 2);
      marks.push({
        say: notes.missingAi || `Wait… who’ll ${lowerFirst(byId.get(ai).label)}?`,
        mood: 'thinking',
        items: [
          mk.text('?', v ? m.x + 34 : m.x, v ? m.y : m.y - 38, { size: 46, weight: 700, color: 'yellow', align: 'center', speed: 240 }),
          mk.stroke(v ? [P(m.x + 16, m.y - 9), P(m.x + 6, m.y), P(m.x + 16, m.y + 9)] : [P(m.x - 10, m.y + 18), P(m.x, m.y + 7), P(m.x + 10, m.y + 18)], { color: 'yellow', w: 3, speed: 600, rough: 0.4 }),
        ],
      });
    }
    if (logic) {
      const after = runIds[runIds.indexOf(logic) + 1];
      const t = boxes.find((b) => b.id === after) || boxes[Math.min(1, boxes.length - 1)];
      let zig;
      let tx;
      let ty;
      let al;
      if (!v) {
        const x = t.x + t.w / 2;
        const y0 = t.y + t.h + 8;
        zig = [P(x, y0), P(x - 11, y0 + 16), P(x + 9, y0 + 27), P(x - 5, y0 + 46)];
        tx = x;
        ty = y0 + 70;
        al = 'center';
      } else {
        const y = t.y + t.h / 2;
        const x0 = t.x + t.w + 8;
        zig = [P(x0, y), P(x0 + 14, y - 11), P(x0 + 22, y + 8), P(x0 + 40, y - 4)];
        tx = x0 + 2;
        ty = y + 32;
        al = 'left';
      }
      const zs = mk.stroke(zig, { color: 'pink', w: 3, speed: 700, rough: 0.3 });
      marks.push({
        say: notes.missingLogic || `And if “${byId.get(logic).label}” is a no?`,
        mood: 'curious',
        items: [
          zs,
          mk.stroke(arrowHead(zs.pts[zs.pts.length - 1], endDir(zs.pts), 9), { color: 'pink', w: 3, speed: 600, rough: 0.2 }),
          mk.text(notes.logicMark || T.whatIfNot, tx, ty, { size: 23, weight: 700, color: 'pink', align: al, speed: 420 }),
        ],
      });
    }
    return { items, marks };
  }

  function arrowBetween(mk, a, b) {
    const v = L.vertical;
    const s = v ? P(a.x + a.w / 2, a.y + a.h + 8) : P(a.x + a.w + 8, a.y + a.h / 2);
    const e = v ? P(b.x + b.w / 2, b.y - 8) : P(b.x - 8, b.y + b.h / 2);
    const st = mk.stroke(line(s, e), { rough: 1.6, speed: 1800, w: 2.3 });
    return [st, mk.stroke(arrowHead(st.pts[st.pts.length - 1], endDir(st.pts), 10), { rough: 0.3, speed: 1200, w: 2.3 })];
  }

  /** v3: the real design, organised and numbered. */
  function draftFinal(mk) {
    const v = L.vertical;
    const items = [];
    const size = v ? 25 : 32;
    const lines = wrap(isRtl ? wf.title.replace(/→/g, '←') : wf.title, size, 700, W - L.pad * 2 - (v ? 64 : 120)).slice(0, 2);
    lines.forEach((ln, i) => items.push(mk.text(ln, titleX(), titleY() + i * size * 1.05, { size, weight: 700, speed: 760, align: isRtl ? 'right' : 'left' })));
    const last = items[items.length - 1];
    const uy = last.y + last.h * 0.86;
    const tw = Math.max(...items.map((t) => t.w));
    items.push(mk.stroke(isRtl ? line(P(W - L.pad + 2, uy), P(W - L.pad - tw + 8, uy + 1.5)) : line(P(L.pad - 2, uy), P(L.pad + tw - 8, uy + 1.5)), { w: 2.2, speed: 2200, rough: 1.4, layer: 'text' }));
    items.push(version(mk, 'v3'));
    const drawn = new Set();
    const used = new Set();
    for (const id of buildOrder()) {
      const ei = L.edges.findIndex((e, i) => !used.has(i) && e.to === id && drawn.has(e.from));
      if (ei >= 0) {
        used.add(ei);
        items.push(...edgeItems(mk, ei));
      }
      items.push(...nodeItems(mk, id));
      drawn.add(id);
    }
    L.edges.forEach((_, i) => !used.has(i) && items.push(...edgeItems(mk, i)));
    const tx = tagX() + 40;
    const ty = titleY();
    const tick = mk.stroke([P(tx - 8, ty), P(tx - 1, ty + 8), P(tx + 13, ty - 11)], { color: 'yellow', w: 3.2, speed: 500, rough: 0.3, layer: 'text' });
    return { items, tick };
  }

  /** What the automation gives back, in chalk: hours a week, circled, and hours a year. */
  function draftPitch(mk) {
    const a = pitchArea;
    if (!wf.roiInputs || !a) return null;
    const week = (roi.volumePerWeek * roi.minutesPerItem * roi.automatedShare) / 60;
    const num = `${week < 10 ? week.toFixed(1) : Math.round(week)}h`;
    const big = L.vertical ? 50 : 58;
    const numW = textWidth(num, big, 700);
    const r = numW / 2 + 20;
    const unit = roi.unit || T.tasks;
    const lines = [
      [T.backWeek, 24, 'white', 600],
      [T.aYear(Math.round(week * 46)), 24, 'white', 600],
      [T.byHandLine(roi.volumePerWeek, unit, roi.minutesPerItem), 19, 'blue', 600],
    ];
    const linesW = Math.max(...lines.map(([t, sz, , wt]) => textWidth(t, sz, wt)));
    const items = [mk.text(notes.pitchHead || T.pitchHead, a.x + 12, a.y + 16, { size: 21, weight: 600, speed: 700 })];
    const side = a.w >= 24 + r * 2 + 26 + linesW;
    let cx;
    let cy;
    if (side) {
      cx = a.x + 14 + r;
      cy = a.y + 34 + (a.h - 34) / 2;
      lines.forEach(([t, sz, c, wt], i) => items.push(mk.text(t, cx + r + 24, cy + (i - 1) * 27, { size: sz, weight: wt, color: c, speed: 640 })));
    } else {
      cx = a.x + a.w / 2;
      cy = a.y + 34 + big * 0.62;
      lines.forEach(([t, sz, c, wt], i) => items.push(mk.text(t, cx, cy + big * 0.62 + 20 + i * 25, { size: sz, weight: wt, color: c, align: 'center', speed: 640 })));
    }
    items.splice(1, 0,
      mk.text(num, cx, cy, { size: big, weight: 700, color: 'yellow', align: 'center', speed: 260 }),
      mk.stroke(circle(cx, cy + 2, r, { squash: clamp((big * 0.78) / r, 0.45, 1) }), { color: 'yellow', w: 3, speed: 1100, rough: 1, layer: 'text' }),
    );
    return { items };
  }

  function buildOrder() {
    const first = wf.nodes.find((n) => n.kind === 'trigger') || wf.nodes[0];
    const order = [];
    const seen = new Set();
    const queue = [first.id];
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      order.push(id);
      wf.edges.filter((e) => e.from === id).forEach((e) => queue.push(e.to));
    }
    wf.nodes.forEach((n) => !seen.has(n.id) && order.push(n.id));
    return order;
  }

  function nodeItems(mk, id) {
    const n = byId.get(id);
    const b = L.nodes.get(id);
    const kc = KIND_CHALK[n.kind] || 'white';
    const out = [];
    const outline = b.shape === 'diamond' ? diamond(b.cx, b.cy, b.w / 2, b.h / 2 + 10, 18) : roundRect(b.x, b.y, b.w, b.h, b.shape === 'pill' ? 30 : 12, 16);
    out.push(mk.stroke(outline, { w: 2.8, speed: 1500, rough: 1.1, group: id, gtype: 'outline', tint: TINT[n.kind] || TINT.app }));
    // the step number sits on the corner, the outline broken under it
    const bp = b.shape === 'diamond' ? P(b.cx - b.w * 0.25, b.cy - (b.h / 2 + 10) / 2) : P(b.x + 3, b.y + 3);
    out.push(mk.cut(bp.x, bp.y, 16));
    out.push(mk.stroke(circle(bp.x, bp.y, 12.5), { w: 2, speed: 1600, rough: 0.5, layer: 'text' }));
    out.push(mk.text(b.num, bp.x, bp.y + 1, { size: b.num.length > 1 ? 16 : 19, weight: 700, align: 'center', speed: 300 }));
    const ic = iconName(n);
    const hasIcon = ic && b.shape !== 'diamond' && !L.vertical;
    if (hasIcon) icon(ic, b.cx, b.y + 23, 11).forEach((pts) => out.push(mk.stroke(pts, { w: 2, color: kc, speed: 900, rough: 0.4, layer: 'text' })));
    const showTool = b.shape !== 'diamond';
    const toolY = b.y + b.h - (L.vertical ? 14 : 15);
    const maxW = b.shape === 'diamond' ? b.w * 0.56 : b.w - 22;
    let size = L.vertical ? 19 : 21;
    let lines = wrap(n.label, size, 600, maxW);
    if (lines.length > 2) {
      size -= 3;
      lines = wrap(n.label, size, 600, maxW).slice(0, 2);
    }
    let mid = b.cy;
    if (b.shape !== 'diamond') {
      const topY = hasIcon ? b.y + 37 : b.y + 10;
      const botY = toolY - 12;
      mid = (topY + botY) / 2;
    }
    lines.forEach((ln, i) => out.push(mk.text(ln, b.cx, mid + (i - (lines.length - 1) / 2) * size * 1.02, { size, weight: 600, align: 'center', speed: 620 })));
    if (showTool) out.push(mk.text(n.tool, b.cx, toolY, { size: 17, weight: 600, color: kc, align: 'center', speed: 520 }));
    return out;
  }

  function edgeItems(mk, ei) {
    const e = L.edges[ei];
    const tint = mixTint(byId.get(e.from).kind, byId.get(e.to).kind);
    const st = mk.stroke(e.pts, { w: 2.3, speed: 1500, rough: 0.7, group: `e${ei}`, gtype: 'flow', tint });
    const out = [st, mk.stroke(arrowHead(st.pts[st.pts.length - 1], endDir(st.pts), 11), { w: 2.3, speed: 1200, rough: 0.3, group: `e${ei}:h`, gtype: 'flow', tint })];
    if (e.label) out.push(mk.text(e.label, e.lx, e.ly, { size: 19, weight: 700, color: 'blue', align: 'center', speed: 420 }));
    return out;
  }

  // ---------- animation plumbing ----------
  // How unhurried Halo is at the board: multiplies flying, moving the chalk and drawing/writing.
  const PACE = 1.6;
  const tweens = new Set();
  function tween(ms, fn, curve = easeInOut) {
    if (reduced) ms = Math.min(ms, 120);
    const mine = token;
    return new Promise((resolve, reject) => {
      const t0 = performance.now();
      const tw = (now) => {
        if (mine !== token) {
          tweens.delete(tw);
          reject(CANCEL);
          return;
        }
        const k = Math.min(1, (now - t0) / Math.max(1, ms));
        fn(curve(k), k);
        if (k >= 1) {
          tweens.delete(tw);
          resolve();
        }
      };
      tweens.add(tw);
    });
  }
  const pause = (ms) => {
    const mine = token;
    return wait(reduced ? Math.min(ms, 100) : ms).then(() => {
      if (mine !== token) throw CANCEL;
    });
  };
  const RTL = /[\u0590-\u08FF]/;
  const guarded = (fn) => async (...a) => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e !== CANCEL) throw e;
    }
  };
  function begin(next) {
    halo.stopCleaning();
    pos.s = 1;
    root.querySelector('.cb-msg-wrap')?.remove();
    token++;
    sayTok++;
    bubble.classList.remove('is-on', 'is-ask');
    bubble.onclick = null;
    anchor = null;
    pickResolve = null;
    boardEl.classList.remove('is-picking');
    endGlitch(false);
    if (pendingAsk) {
      const reject = pendingAsk;
      pendingAsk = null;
      reject(CANCEL);
    }
    phase = next;
    return token;
  }

  // ---------- Halo and the pen ----------
  const handOffset = (side) => ({ x: side * (0.36 * S + 8), y: 0.12 * S + 10 });
  function takePen(color) {
    if (!pen.holding) {
      free.x = pos.x;
      free.y = pos.y;
      hold = 0;
      const o = handOffset(pen.hand);
      pen.x = pos.x + o.x;
      pen.y = pos.y + o.y;
      pen.side = pen.hand;
    }
    pen.holding = true;
    setColor(color || pen.color);
    halo.gesture(pen.hand === 1 ? 'chalk' : 'chalk-left', 1e7);
  }
  function dropPen() {
    if (pen.holding) {
      free.x = pos.x;
      free.y = pos.y;
    }
    pen.holding = false;
    pen.writing = false;
    hold = 0;
    halo.gesture('none', 0);
  }
  function setColor(c) {
    pen.color = c;
    ledgeEl.dataset.holding = c;
  }
  function chooseHand(x) {
    const side = x < S * 1.05 ? -1 : 1;
    if (side === pen.hand) return;
    pen.hand = side;
    if (pen.holding) halo.gesture(side === 1 ? 'chalk' : 'chalk-left', 1e7);
  }
  function fly(x, y, ms = 420) {
    ms *= PACE;
    const x0 = free.x;
    const y0 = free.y;
    const lift = Math.min(60, Math.hypot(x - x0, y - y0) * 0.22);
    return tween(ms, (k) => {
      free.x = x0 + (x - x0) * k;
      free.y = y0 + (y - y0) * k - Math.sin(k * Math.PI) * lift;
    });
  }
  function perch() {
    return { x: ledgeEl.offsetLeft - S * 0.5, y: H - 18 - S * 0.42 };
  }

  let sayTok = 0;
  /** Halo's speech bubble, typed out. Resolves after it has been read. */
  async function say(text, holdMs = 1100, { block = true } = {}) {
    holdMs = Math.max(holdMs, 900 + text.length * 45);
    const mine = ++sayTok;
    const my = token;
    bubble.textContent = '';
    bubble.onclick = null;
    bubble.classList.remove('is-ask');
    bubble.classList.toggle('is-long', text.length > 34);
    bubble.classList.add('is-on');
    const job = (async () => {
      for (let i = 1; i <= text.length; i++) {
        if (mine !== sayTok) return;
        bubble.textContent = text.slice(0, i);
        bubbleSize = { w: bubble.offsetWidth, h: bubble.offsetHeight };
        if (i % 2) halo.speak(text[i - 1]);
        await wait(reduced ? 0 : 36);
      }
      await wait(reduced ? 200 : holdMs);
      if (mine === sayTok) bubble.classList.remove('is-on');
    })();
    if (!block) return;
    await job;
    if (my !== token) throw CANCEL;
  }

  /** Halo asks something and waits for the visitor to pick an answer. Resolves to the answer's key. */
  function ask(text, options, { count = '', pick = false } = {}) {
    const mine = ++sayTok;
    bubble.onclick = null;
    bubble.classList.toggle('is-long', text.length > 34);
    bubble.classList.toggle('is-wide', !!anchor && !L.vertical);
    bubble.classList.add('is-on', 'is-ask');
    bubble.innerHTML = `<span class="cb-say"></span>${count ? `<span class="cb-count">${count}</span>` : ''}<span class="cb-opts" hidden>${options
      .map((o) => `<button type="button" class="cb-opt${o.main ? ' is-main' : ''}" data-k="${o.k}">${esc(o.l)}</button>`)
      .join('')}</span>`;
    const sayEl = bubble.querySelector('.cb-say');
    const optsEl = bubble.querySelector('.cb-opts');
    const remeasure = () => (bubbleSize = { w: bubble.offsetWidth, h: bubble.offsetHeight });
    let full = false;
    const reveal = () => {
      full = true;
      sayEl.textContent = text;
      optsEl.hidden = false;
      remeasure();
    };
    (async () => {
      for (let i = 1; i <= text.length && !full; i++) {
        if (mine !== sayTok) return;
        sayEl.textContent = text.slice(0, i);
        if (i % 3 === 0) halo.speak(text[i - 1]);
        remeasure();
        await wait(reduced ? 0 : 26);
      }
      if (mine === sayTok) reveal();
    })();
    return new Promise((resolve, reject) => {
      pendingAsk = reject;
      const done = (k) => {
        pendingAsk = null;
        pickResolve = null;
        bubble.onclick = null;
        anchor = null;
        bubble.classList.remove('is-on', 'is-ask');
        resolve(k);
      };
      if (pick) pickResolve = (id) => done(`step:${id}`);
      bubble.onclick = (e) => {
        const b = e.target.closest('.cb-opt');
        if (!b) {
          reveal();
          return;
        }
        done(b.dataset.k);
      };
    });
  }

  /** Halo asks for a short typed answer. Resolves to the text, or '' if the visitor backs out. */
  function askText(text, { placeholder = '', send = 'Ask', back = 'Never mind' } = {}) {
    const mine = ++sayTok;
    bubble.onclick = null;
    bubble.classList.add('is-on', 'is-ask', 'is-long', 'is-typing');
    bubble.innerHTML = `<span class="cb-say"></span><form class="cb-type"><input type="text" maxlength="200" autocomplete="off" aria-label="${esc(text)}" placeholder="${esc(placeholder)}"><span class="cb-opts"><button type="submit" class="cb-opt is-main">${esc(send)}</button><button type="button" class="cb-opt" data-k="back">${esc(back)}</button></span></form>`;
    bubble.querySelector('.cb-say').textContent = text;
    const input = bubble.querySelector('input');
    input.dir = 'auto';
    bubbleSize = { w: bubble.offsetWidth, h: bubble.offsetHeight };
    setTimeout(() => input.focus({ preventScroll: true }), 60);
    return new Promise((resolve, reject) => {
      pendingAsk = reject;
      const done = (v) => {
        pendingAsk = null;
        bubble.classList.remove('is-on', 'is-ask', 'is-typing');
        if (mine === sayTok) bubble.innerHTML = '';
        resolve(v);
      };
      bubble.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (v.length >= 4) done(v);
        else input.focus();
      });
      bubble.querySelector('[data-k="back"]').addEventListener('click', () => done(''));
      input.addEventListener('keydown', (e) => e.key === 'Escape' && done(''));
    });
  }

  // ---------- drawing ----------
  function grow(x, y, m = 4) {
    if (!ink) ink = { x0: x - m, y0: y - m, x1: x + m, y1: y + m };
    else {
      ink.x0 = Math.min(ink.x0, x - m);
      ink.y0 = Math.min(ink.y0, y - m);
      ink.x1 = Math.max(ink.x1, x + m);
      ink.y1 = Math.max(ink.y1, y + m);
    }
  }
  function travel(to, quick) {
    const from = { x: pen.x, y: pen.y };
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    if (d < 3) return Promise.resolve();
    const ms = clamp(d * (quick ? 0.3 : 0.42), 60, 300) * PACE;
    const lift = Math.min(34, d * 0.18);
    pen.writing = false;
    return tween(ms, (k) => {
      pen.x = from.x + (to.x - from.x) * k;
      pen.y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * lift;
    });
  }
  async function playStroke(it, quick) {
    chooseHand(it.pts[0].x);
    setColor(it.color);
    await travel(it.pts[0], quick);
    const c = g[it.layer];
    const rgb = CHALK[it.color];
    let i = 0;
    pen.writing = true;
    await tween((it.len / it.speed) * 1000 * PACE, (k) => {
      const to = k * it.len;
      while (i < it.pts.length - 1 && it.cum[i + 1] <= to) {
        chalkSeg(c, it.pts[i], it.pts[i + 1], it.w, rgb);
        grow(it.pts[i + 1].x, it.pts[i + 1].y, it.w);
        i++;
      }
      const p = pointAt(it.pts, it.cum, to, i);
      pen.x = p.x;
      pen.y = p.y;
    }, linear);
    for (; i < it.pts.length - 1; i++) chalkSeg(c, it.pts[i], it.pts[i + 1], it.w, rgb);
    pen.writing = false;
  }
  async function playText(it, quick) {
    // Arabic starts at the right edge and runs left, like a hand would write it
    const at = (d) => (it.rtl ? it.w - d : d);
    chooseHand(it.x + at(0));
    setColor(it.color);
    await travel(P(it.x + at(4), it.y + it.h * 0.62), quick);
    let done = 0;
    pen.writing = true;
    const slice = (a, b) => (it.rtl ? sliceText(it, it.w - b, it.w - a) : sliceText(it, a, b));
    await tween((it.w / it.speed) * 1000 * PACE, (k) => {
      const to = Math.min(it.w, Math.ceil(k * it.w));
      if (to > done) {
        slice(done, to);
        done = to;
      }
      pen.x = it.x + at(to);
      pen.y = it.y + it.h * (0.56 + 0.2 * Math.sin(clock * 34));
    }, linear);
    if (done < it.w) slice(done, it.w);
    grow(it.x, it.y, 0);
    grow(it.x + it.w, it.y + it.h, 0);
    pen.writing = false;
  }
  function sliceText(it, a, b) {
    const sx = a * dpr;
    const sw = Math.min(it.cv.width - sx, (b - a) * dpr);
    if (sw <= 0) return;
    g[it.layer || 'text'].drawImage(it.cv, sx, 0, sw, it.cv.height, it.x + a, it.y, sw / dpr, it.h);
  }
  function cut(it) {
    const c = g.shape;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(it.x, it.y, it.r, 0, TAU);
    c.fill();
    c.restore();
  }
  async function play(items, quick = false) {
    for (const it of items) {
      if (it.type === 'stroke') await playStroke(it, quick);
      else if (it.type === 'text') await playText(it, quick);
      else cut(it);
    }
  }
  function instant(items) {
    for (const it of items) {
      if (it.type === 'stroke') {
        for (let i = 1; i < it.pts.length; i++) chalkSeg(g[it.layer], it.pts[i - 1], it.pts[i], it.w, CHALK[it.color]);
        it.pts.forEach((p, i) => i % 6 === 0 && grow(p.x, p.y, it.w));
      } else if (it.type === 'text') {
        sliceText(it, 0, it.w);
        grow(it.x, it.y, 0);
        grow(it.x + it.w, it.y + it.h, 0);
      } else cut(it);
    }
  }

  // ---------- wiping ----------
  function snapshot() {
    const c = document.createElement('canvas');
    c.width = cvs.shape.width;
    c.height = cvs.shape.height;
    const x = c.getContext('2d');
    x.drawImage(cvs.shape, 0, 0);
    x.drawImage(cvs.text, 0, 0);
    return c;
  }
  /** What was wiped leaves a faint smear on the slate. */
  function ghost(snap) {
    const c = g.smudge;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 0.05;
    c.filter = 'blur(1.5px)';
    c.drawImage(snap, 3 * dpr, 1 * dpr);
    c.restore();
  }
  function clearChalk() {
    g.shape.clearRect(0, 0, W, H);
    g.text.clearRect(0, 0, W, H);
    ink = null;
  }
  function eraseLine(a, b, r, layers = [g.shape, g.text]) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(d / (r * 0.35)));
    for (const c of layers) {
      c.save();
      c.globalCompositeOperation = 'destination-out';
      for (let k = 1; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const y = a.y + ((b.y - a.y) * k) / n;
        c.drawImage(pad, x - r, y - r, r * 2, r * 2);
      }
      c.restore();
    }
  }
  /** Halo scrubs the board with its own fur, in a zigzag. */
  async function wipe(vigor = 0.7) {
    if (!ink) return;
    dropPen();
    halo.gesture('wipe', 1e7);
    const r = S * 0.5;
    const x0 = clamp(ink.x0 - 10, 0, W);
    const x1 = clamp(ink.x1 + 10, 0, W);
    const y0 = clamp(ink.y0 - 10, 0, H);
    const y1 = clamp(ink.y1 + 10, 0, H);
    const rows = Math.max(2, Math.ceil((y1 - y0) / (r * 1.45)));
    const zig = [];
    for (let i = 0; i < rows; i++) {
      const y = y0 + r * 0.5 + (i * (y1 - y0 - r)) / (rows - 1);
      zig.push(P(i % 2 ? x1 : x0, y), P(i % 2 ? x0 : x1, y));
    }
    const path = resample(zig, 4);
    const { cum, len } = measure(path);
    const snap = snapshot();
    await fly(path[0].x, path[0].y, 300);
    // Halo wipes with its own fur, so what was on the board ends up on Halo
    const picked = ['yellow', 'pink', 'blue', 'green', 'violet', 'red'];
    let next = 0.1;
    let prev = path[0];
    let j = 0;
    await tween((len / (1600 + 1000 * vigor)) * 1000, (k) => {
      const p = pointAt(path, cum, k * len, j);
      j = p.i;
      eraseLine(prev, p, r);
      if (k > next) {
        next += 0.2 - vigor * 0.06;
        halo.smudge(CHALK[picked[Math.floor(Math.random() * picked.length)]]);
      }
      free.x = p.x;
      free.y = p.y + Math.sin(clock * 42) * 3 * vigor;
      for (let m = 0; m < 2 + vigor * 4; m++) dustSpeck(p.x + (Math.random() - 0.5) * r * 1.6, p.y + (Math.random() - 0.5) * r * 1.2, true, CHALK.white);
      prev = p;
    }, linear);
    ghost(snap);
    clearChalk();
    halo.gesture('none', 0);
  }

  // ---------- dust & the chalk in Halo's hand ----------
  function dustSpeck(x, y, big, rgb = CHALK[pen.color] || CHALK.white) {
    if (dust.length > 500) return;
    dust.push({
      x, y,
      vx: (Math.random() - 0.5) * (big ? 140 : 30),
      vy: (Math.random() - 0.5) * (big ? 90 : 10) - (big ? 25 : 0),
      life: 0.5 + Math.random() * 0.8,
      age: 0,
      s: 0.8 + Math.random() * (big ? 2 : 1.2),
      a: 0.22 + Math.random() * 0.35,
      rgb,
    });
  }
  function drawFx(dt) {
    const c = g.fx;
    c.clearRect(0, 0, W, H);
    let j = 0;
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      d.age += dt;
      if (d.age >= d.life) continue;
      d.vy += 260 * dt;
      d.vx *= 1 - dt * 2;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      c.globalAlpha = d.a * (1 - d.age / d.life);
      c.fillStyle = `rgb(${d.rgb[0]},${d.rgb[1]},${d.rgb[2]})`;
      c.fillRect(d.x, d.y, d.s, d.s);
      dust[j++] = d;
    }
    dust.length = j;
    c.globalAlpha = 1;
    if (!pen.holding || hold < 0.3) return;
    // the stick of chalk, from the tip back to Halo's hand
    const h = halo.handAt(pen.hand);
    const o = handOffset(pen.hand);
    const hx = h.x || h.y ? pos.x - S / 2 + h.x : pos.x + o.x - 8 * pen.hand;
    const hy = h.x || h.y ? pos.y - S / 2 + h.y : pos.y + o.y - 10;
    let vx = hx - pen.x;
    let vy = hy - pen.y;
    const l = Math.hypot(vx, vy) || 1;
    const len = clamp(l, 8, 18);
    vx = (vx / l) * len;
    vy = (vy / l) * len;
    const rgb = CHALK[pen.color] || CHALK.white;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.lineWidth = 6.6;
    c.beginPath();
    c.moveTo(pen.x, pen.y);
    c.lineTo(pen.x + vx, pen.y + vy);
    c.stroke();
    c.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    c.lineWidth = 4.6;
    c.stroke();
  }

  /** "You, by hand": a grey chalk dot that barely leaves the first step while the order races. */
  function drawGhost() {
    const a = L.nodes.get(wf.run[0]);
    const b = L.nodes.get(wf.run[1]);
    const f = clamp(handGot * (wf.run.length - 1), 0, 1);
    const x = L.vertical ? a.x - 2 : a.cx - a.w * 0.28 + (b.cx - a.cx) * f;
    const y = L.vertical ? a.y + a.h + 14 + (b.y - a.y) * f : a.y + a.h + 22;
    const c = g.fx;
    c.globalAlpha = 0.75;
    c.fillStyle = 'rgb(190,190,184)';
    c.beginPath();
    c.arc(x, y, 4 + Math.sin(clock * 3) * 0.6, 0, TAU);
    c.fill();
    c.font = `600 17px ${FONT}`;
    if (isRtl) {
      c.textAlign = 'right';
      c.fillText(T.youByHand, x - 9, y + 5);
      c.textAlign = 'left';
    } else c.fillText(T.youByHand, x + 9, y + 5);
    c.globalAlpha = 1;
  }

  // ---------- light ----------
  async function ignite(now = false) {
    const groups = new Map();
    for (const it of plan.c.items) {
      if (!it.group) continue;
      if (!groups.has(it.group)) groups.set(it.group, { id: it.group, type: it.gtype, tint: it.tint, pts: [] });
      groups.get(it.group).pts.push(...it.pts);
    }
    light.setGroups([...groups.values()]);
    boardEl.classList.add('is-lit');
    if (now || reduced) {
      for (const gr of light.groups.values()) gr.level = gr.target = 1;
      return;
    }
    boardEl.classList.remove('is-igniting');
    void boardEl.offsetWidth;
    boardEl.classList.add('is-igniting');
    const lit = new Set();
    await tween(1150, (k) => {
      const sx = -60 + k * (W + 120);
      for (const gr of light.groups.values()) {
        if (lit.has(gr.id) || gr.cx > sx) continue;
        lit.add(gr.id);
        gr.target = 1;
        gr.flare = 1;
        light.burst(gr.id, gr.type === 'outline' ? 70 : 24);
      }
    }, linear);
    await pause(250);
  }

  // ---------- after the design ----------
  let onReady = null;
  const extras = $('.cb-extras');
  const tune = $('.cb-tune');
  function finish() {
    phase = 'ready';
    extras.hidden = false;
    tune.hidden = !pitched;
    onReady?.();
    onReady = null;
    skipBtn.hidden = true;
    dropPen();
    setColor('');
    hits.innerHTML = wf.nodes
      .map((n) => {
        const b = L.nodes.get(n.id);
        return `<button type="button" class="cb-hit" data-id="${n.id}" aria-label="${esc(`${n.label}: ${n.detail || ''}`)}" style="left:${b.x}px;top:${b.y - (b.shape === 'diamond' ? 10 : 0)}px;width:${b.w}px;height:${b.h + (b.shape === 'diamond' ? 20 : 0)}px"></button>`;
      })
      .join('');
  }
  function showTip(id) {
    const n = byId.get(id);
    const b = L.nodes.get(id);
    if (!n?.detail) return;
    tipEl.textContent = n.detail;
    tipEl.hidden = false;
    const w = Math.min(240, W - 20);
    tipEl.style.width = `${w}px`;
    tipEl.style.left = `${clamp(b.cx - w / 2, 10, W - w - 10)}px`;
    const below = b.y + b.h + 16;
    tipEl.style.top = `${below + 70 < H ? below : b.y - 16}px`;
    tipEl.classList.toggle('is-above', below + 70 >= H);
  }
  hits.addEventListener('pointerover', (e) => {
    const h = e.target.closest('.cb-hit');
    if (h) showTip(h.dataset.id);
  });
  hits.addEventListener('pointerout', (e) => {
    if (e.target.closest('.cb-hit')) tipEl.hidden = true;
  });
  hits.addEventListener('focusin', (e) => {
    const h = e.target.closest('.cb-hit');
    if (h) showTip(h.dataset.id);
  });
  hits.addEventListener('focusout', () => (tipEl.hidden = true));
  hits.addEventListener('click', (e) => {
    const h = e.target.closest('.cb-hit');
    if (h && pickResolve) {
      tipEl.hidden = true;
      pickResolve(h.dataset.id);
    }
  });

  function edgeOf(groupId) {
    const m = /^e(\d+)/.exec(groupId);
    return m ? L.edges[+m[1]] : null;
  }

  // ---------- the public moves ----------
  async function design() {
    await fontsReady;
    const my = begin('drafting');
    pitched = false;
    extras.hidden = true;
    g.mark.clearRect(0, 0, W, H);
    if (ink) ghost(snapshot());
    clearChalk();
    light.clear();
    boardEl.classList.remove('is-lit', 'is-igniting');
    veils.innerHTML = '';
    hits.innerHTML = '';
    inspect.hidden = true;
    tipEl.hidden = true;
    dropPen();
    setColor('');
    halo.start();
    haloEl.classList.add('is-on');
    skipBtn.hidden = false;
    if (reduced) {
      instant(plan.c.items);
      instant([plan.c.tick]);
      const p = perch();
      free.x = p.x;
      free.y = p.y;
      await ignite(true);
      finish();
      startGuide('offer');
      return;
    }
    // Halo flies in and picks up a stick of white chalk
    free.x = W + 10;
    free.y = H * 0.34;
    pos.s = 0.4;
    await tween(360, (k) => {
      pos.s = 0.4 + 0.6 * k;
      free.x = W + 10 - 70 * k;
    }, ease);
    halo.setState('happy', { holdMs: 1000 });
    // A long opening (e.g. the studio explaining a ready-made design) is read out in full first;
    // a short one plays while Halo picks up the chalk.
    const hello = notes.hello || T.hello;
    if (hello.length > 60) await say(hello, 900);
    else say(hello, 900, { block: false });
    const piece = ledgeEl.querySelector('[data-c="white"]');
    const px = ledgeEl.offsetLeft + piece.offsetLeft + piece.offsetWidth / 2;
    const py = ledgeEl.offsetTop;
    pen.hand = 1;
    await fly(px - handOffset(1).x, py - handOffset(1).y - 4, 560);
    takePen('white');
    await pause(200);
    if (my !== token) return;

    // v1: a fast tangle
    halo.setState('curious');
    await play(plan.a.items, true);
    await critique(plan.a.marks[0]);
    await pause(700);
    await wipe(0.6);

    // v2: neat but missing the hard parts
    takePen('white');
    halo.setState('curious');
    await play(plan.b.items, true);
    for (const m of plan.b.marks) {
      await critique(m);
      await pause(500);
    }
    dropPen();
    await fly(free.x, free.y - 16, 220);
    halo.setState('angry', { holdMs: 1300 });
    await say(notes.again || T.again, 450);
    halo.dust = 0.8;
    await wipe(1);
    halo.blow();
    await pause(470);
    say('Achoo!', 450, { block: false });
    await pause(1300);

    // v3: properly, tongue out
    halo.setState('focus');
    say(notes.final || T.final, 800, { block: false });
    takePen('white');
    await play(plan.c.items);
    await play([plan.c.tick]);
    dropPen();
    const p = perch();
    halo.setState('happy', { holdMs: 2000 });
    await fly(p.x, p.y, 520);
    await say(notes.done || T.done, 450);
    await ignite();
    await tidy();
    finish();
    startGuide('offer');
  }

  /** Only now does Halo notice it's covered in chalk. */
  async function tidy() {
    if (halo.smudges < 5) return;
    const my = token;
    const p = perch();
    await Promise.all([scaleTo(1.75, 420), fly(p.x - S * 0.35, p.y - S * 0.5, 380)]);
    await halo.cleanUp({ pace: 1.3, on: (step) => my === token && say(haloLine(step, wf.language === 'ar' ? 'ar' : 'en'), 300, { block: false }) });
    if (my !== token) throw CANCEL;
    await Promise.all([scaleTo(1, 380), fly(p.x, p.y, 380)]);
  }

  /** Halo frowns at the draft, says what's wrong and marks it in coloured chalk. */
  async function critique(mark) {
    dropPen();
    await fly(free.x, free.y - 14, 200);
    halo.setState(mark.mood);
    await say(mark.say, 650);
    takePen(mark.items[0].color);
    await play(mark.items);
  }

  // ---------- the guided part ----------
  function spotBeside(b, s) {
    const half = (S * s) / 2;
    const right = b.x + b.w + half * 1.7 < W - 4;
    return { right, x: right ? b.x + b.w + half * 0.84 : b.x - half * 0.84, y: L.vertical ? b.cy + b.h * 0.16 : b.y + b.h * 0.86 };
  }
  function scaleTo(s, ms = 300) {
    const s0 = pos.s;
    return tween(ms, (k) => (pos.s = s0 + (s - s0) * k));
  }
  function undim() {
    for (const gr of light.groups.values()) gr.dim = 0;
  }

  /** Halo flies to each step, points at it and explains it. The visitor moves on with Next. */
  async function tour() {
    phase = 'touring';
    veils.innerHTML = '';
    inspect.hidden = true;
    tipEl.hidden = true;
    const order = buildOrder();
    await scaleTo(0.82);
    for (let k = 0; k < order.length; k++) {
      const id = order[k];
      const n = byId.get(id);
      const b = L.nodes.get(id);
      const at = spotBeside(b, 0.82);
      halo.gesture('none', 0);
      if (L.vertical) follow(b);
      await fly(at.x, at.y, 460);
      halo.gesture(at.right ? 'point' : 'point-right', 1e7);
      halo.setState(n.kind === 'human' ? 'shy' : n.kind === 'ai' ? 'happy' : 'idle', { holdMs: 1600 });
      for (const gr of light.groups.values()) {
        const e = edgeOf(gr.id);
        gr.dim = gr.id === id || (e && e.to === id) ? 0 : 0.85;
      }
      const g0 = light.group(id);
      if (g0) g0.flare = 1;
      light.burst(id, 90);
      const last = k === order.length - 1;
      const ex = b.shape === 'diamond' ? 10 : 0;
      anchor = { x: b.cx, top: b.y - ex, bottom: b.y + b.h + ex };
      const key = await ask(n.explain || n.detail || n.label, [
        { k: 'next', l: last ? T.gotIt : T.next, main: true },
        ...(last ? [] : [{ k: 'skip', l: T.skip }]),
      ], { count: `${k + 1}/${order.length}` });
      if (key === 'skip') break;
    }
    anchor = null;
    halo.gesture('none', 0);
    undim();
    await scaleTo(1, 250);
    phase = 'ready';
  }

  async function pitch() {
    if (!plan.p) return;
    phase = 'pitching';
    veils.innerHTML = '';
    if (L.vertical) {
      // on a phone the data card would cover the payoff
      inspect.hidden = true;
      follow(pitchArea);
    }
    undim();
    halo.setState('happy', { holdMs: 1200 });
    takePen('yellow');
    await play(plan.p.items);
    dropPen();
    setColor('');
    pitched = true;
    tune.hidden = false;
    phase = 'ran';
  }

  async function toPerch() {
    const p = perch();
    if (Math.hypot(free.x - p.x, free.y - p.y) > 4) await fly(p.x, p.y, 520);
  }

  async function guide(first = 'offer') {
    let next = first;
    for (;;) {
      if (next === 'offer') {
        next = await ask(notes.offer || T.offer, [
          { k: 'tour', l: T.yesShow, main: true },
          { k: 'run', l: T.justRun },
        ]);
      } else if (next === 'tour') {
        await tour();
        next = 'run';
      } else if (next === 'run') {
        phase = 'ready';
        await toPerch();
        halo.setState('curious');
        await say(notes.showRun || T.showRun, 500);
        await run();
        if (!pitched) await pitch();
        next = 'close';
      } else if (next === 'close') {
        await toPerch();
        halo.setState('happy', { holdMs: 1500 });
        if (L.vertical) anchor = { x: W / 2, top: pitchArea.y - 2, bottom: pitchArea.y + pitchArea.h };
        next = await ask(pitchLine(), [
          { k: 'cta', l: opts.ctaLabel || T.wantOne, main: true },
          { k: 'break', l: T.tryBreak },
          { k: 'run', l: T.runAgain },
        ]);
      } else if (next === 'break') {
        await toPerch();
        await scaleTo(1, 150);
        halo.setState('curious');
        boardEl.classList.add('is-picking');
        const k = await ask(notes.breakAsk || T.breakAsk, [{ k: 'close', l: T.neverMind }], { pick: true });
        boardEl.classList.remove('is-picking');
        next = k.startsWith('step:') ? await breakStep(k.slice(5), await ownWhatIf(k.slice(5))) : 'close';
      } else if (next === 'cta') {
        opts.onCta?.();
        let said = notes.ctaThanks || T.ctaThanks;
        if (opts.contactUrl) {
          halo.setState('happy', { holdMs: 1200 });
          const task = (opts.task?.() || '').trim();
          const result = await openMessageCard(root, {
            url: opts.contactUrl,
            email: opts.email,
            message: `Hi Nehal,\n\nI’d like an automation like “${wf.title}”.${task ? `\n\nWhat I do by hand today: ${task}` : ''}\n\n`,
            context: `automation designer · ${wf.title}`,
          });
          said = result === 'sent' ? T.sent : result === 'draft' ? T.draft : T.closed;
          halo.setState(result === 'closed' ? 'idle' : 'happy', { holdMs: 2400 });
        } else halo.setState('happy', { holdMs: 2000 });
        if (L.vertical) anchor = { x: W / 2, top: pitchArea.y - 2, bottom: pitchArea.y + pitchArea.h };
        next = await ask(said, [
          { k: 'break', l: T.tryBreak },
          { k: 'run', l: T.runAgain },
        ]);
      } else return;
    }
  }
  const startGuide = (first) => guarded(guide)(first);

  function yearHours() {
    return Math.round(((roi.volumePerWeek * roi.minutesPerItem * roi.automatedShare) / 60) * 46);
  }
  function pitchLine() {
    const y = yearHours();
    const head =
      y >= 320 ? T.months(Math.round(y / 160)) : y >= 140 ? T.month : y >= 35 ? T.weeks(Math.round(y / 40)) : T.hours(y);
    return `${head} ${notes.pitchTail || ''}`.trim();
  }

  // ---------- break it ----------
  /** What can go wrong at a step, and how the automation copes. A step can say it in wf; else by kind. */
  function breaksFor(n) {
    if (n.breaks) return n.breaks;
    return (T.breaks[n.kind] || T.breaks.app)(n.tool);
  }

  function startGlitch(id) {
    const gr = light.group(id);
    if (!gr) return;
    glitchId = id;
    gr.tint0 = gr.tint;
    gr.tint = [1, 0.35, 0.35];
  }
  function endGlitch(heal = true) {
    if (!glitchId) return;
    const gr = light.group(glitchId);
    if (gr) {
      gr.tint = gr.tint0 || gr.tint;
      gr.dim = 0;
      if (heal) {
        gr.flare = 1;
        light.burst(glitchId, 130);
      }
    }
    glitchId = null;
  }

  /** A free spot next to box b for a w×h note: below, above, beside, wherever nothing's drawn. */
  function noteSpot(b, w, h) {
    const ex = b.shape === 'diamond' ? 12 : 0;
    const obs = [];
    for (const o of L.nodes.values()) obs.push({ x0: o.x - 6, y0: o.y - 10, x1: o.x + o.w + 6, y1: o.y + o.h + 10 });
    for (const e of L.edges) {
      for (let i = 1; i < e.pts.length; i += 2) {
        const a = e.pts[i - 1];
        const c = e.pts[i];
        obs.push({ x0: Math.min(a.x, c.x) - 5, y0: Math.min(a.y, c.y) - 5, x1: Math.max(a.x, c.x) + 5, y1: Math.max(a.y, c.y) + 5 });
      }
      if (e.label) obs.push({ x0: e.lx - 20, y0: e.ly - 12, x1: e.lx + 20, y1: e.ly + 12 });
    }
    if (pitched && pitchArea) obs.push({ x0: pitchArea.x, y0: pitchArea.y, x1: pitchArea.x + pitchArea.w, y1: pitchArea.y + pitchArea.h });
    // the title and the version tag
    for (const it of plan.c.items) if (it.type === 'text' && it.y + it.h < L.top - 16) obs.push({ x0: it.x - 8, y0: it.y - 6, x1: it.x + it.w + 8, y1: it.y + it.h + 6 });
    obs.push(isRtl ? { x0: 0, y0: 0, x1: tagX() + 80, y1: titleY() + 24 } : { x0: tagX() - 20, y0: 0, x1: W, y1: titleY() + 24 });
    obs.push({ x0: ledgeEl.offsetLeft - 10, y0: H - 40, x1: W, y1: H });
    const fit = (r) => ({ x: clamp(r.x, 8, W - w - 8), y: clamp(r.y, 8, H - h - 8) });
    const below = b.y + b.h + ex + 12;
    const above = b.y - ex - 12 - h;
    const tries = [];
    for (const dy of [0, 26, 52]) for (const k of [0, -0.5, 0.5, -1, 1]) tries.push({ x: b.cx - w / 2 + k * w * 0.6, y: below + dy });
    for (const dy of [0, -26]) for (const k of [0, -0.5, 0.5, -1, 1]) tries.push({ x: b.cx - w / 2 + k * w * 0.6, y: above + dy });
    tries.push({ x: b.x + b.w + 12, y: b.cy - h / 2 }, { x: b.x - 12 - w, y: b.cy - h / 2 });
    for (let i = 0; i < tries.length; i++) tries[i] = fit(tries[i]);
    const overlap = (r) => obs.reduce((sum, o) => sum + Math.max(0, Math.min(r.x + w, o.x1) - Math.max(r.x, o.x0)) * Math.max(0, Math.min(r.y + h, o.y1) - Math.max(r.y, o.y0)), 0);
    return tries.find((r) => overlap(r) === 0) || tries.reduce((a, r) => (overlap(r) < overlap(a) ? r : a));
  }

  function crackPts(b, R) {
    const ex = b.shape === 'diamond' ? 10 : 0;
    const a = P(b.x + b.w * (0.28 + R() * 0.1), b.y - ex - 6);
    const z = P(b.x + b.w * (0.62 + R() * 0.1), b.y + b.h + ex + 6);
    const main = [a];
    const n = 7;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      main.push(P(a.x + (z.x - a.x) * t + (i % 2 ? 1 : -1) * (7 + R() * 7), a.y + (z.y - a.y) * t));
    }
    main.push(z);
    const m1 = main[2];
    const m2 = main[5];
    return [main, [m1, P(m1.x - 16, m1.y + 9), P(m1.x - 24, m1.y + 6)], [m2, P(m2.x + 15, m2.y + 4), P(m2.x + 22, m2.y + 13)]];
  }

  /** The visitor broke step id: crack, panic, fix, heal. Resolves to the visitor's next choice. */
  /** With a brain behind the board, the visitor can say what goes wrong in their own words. */
  async function ownWhatIf(id) {
    if (!opts.whatIf) return null;
    const n = byId.get(id);
    const b = L.nodes.get(id);
    const my = token;
    const ex = b.shape === 'diamond' ? 10 : 0;
    anchor = { x: b.cx, top: b.y - ex, bottom: b.y + b.h + ex };
    const c = await ask(T.whatBreaks(n.label), [
      { k: 'own', l: T.illTell, main: true },
      { k: 'halo', l: T.youPick },
    ]);
    if (c !== 'own') return null;
    anchor = { x: b.cx, top: b.y - ex, bottom: b.y + b.h + ex };
    const what = await askText(T.whatIf, { placeholder: T.whatIfHint, send: T.breakIt, back: T.neverMind });
    if (my !== token) throw CANCEL;
    if (!what) return null;
    halo.setState('thinking', { holdMs: 4000 });
    say(T.letMeThink, 600, { block: false });
    let r = null;
    try {
      r = await opts.whatIf({ title: wf.title, nodes: wf.nodes.map(({ id: i, label, tool, kind }) => ({ id: i, label, tool, kind })) }, id, what);
    } catch {
      r = null;
    }
    if (my !== token) throw CANCEL;
    if (r?.breaks?.what) return r.breaks;
    await say(r?.refusal || r?.message || T.slipped, 600);
    return null;
  }

  async function breakStep(id, custom = null) {
    phase = 'breaking';
    const n = byId.get(id);
    const b = L.nodes.get(id);
    const br = custom || breaksFor(n);
    const R = rng(id.length * 7 + Math.round(clock));
    const mk = makers(R);
    g.mark.clearRect(0, 0, W, H);
    veils.innerHTML = '';
    undim();
    if (L.vertical) follow(b);
    const ex = b.shape === 'diamond' ? 10 : 0;
    anchor = { x: b.cx, top: b.y - ex, bottom: b.y + b.h + ex };
    // crack it, in red chalk
    const cracks = crackPts(b, R).map((pts, i) => ({ ...mk.stroke(pts, { color: 'red', w: i ? 2.4 : 3.4, speed: 1700, rough: 0.2, layer: 'mark' }), raw: pts }));
    await scaleTo(0.82, 200);
    takePen('red');
    await play(cracks);
    dropPen();
    startGlitch(id);
    for (let i = 0; i < 26; i++) dustSpeck(b.cx + (Math.random() - 0.5) * b.w, b.cy + (Math.random() - 0.5) * b.h, true, CHALK.red);
    const at = spotBeside(b, 0.82);
    await fly(at.x, at.y, 380);
    halo.setState('surprised', { holdMs: 1800 });
    await say(br.what, 600);
    halo.setState('thinking', { holdMs: 1800 });
    await say(notes.breakThink || T.breakThink, 400);
    // draw the fix as a note next to the step
    const lines = br.fix.slice(0, 2);
    const tw = Math.max(...lines.map((t) => textWidth(t, 21, 600)));
    const w = tw + 54;
    const h = lines.length * 26 + 22;
    const spot = noteSpot(b, w, h);
    const note = [
      mk.stroke(roundRect(spot.x, spot.y, w, h, 9, 12), { color: 'green', w: 2, speed: 1500, rough: 0.8, layer: 'mark' }),
      mk.stroke(circle(spot.x + 22, spot.y + 24, 8, { from: -0.6, turns: 0.82 }), { color: 'green', w: 2.4, speed: 700, rough: 0.2, layer: 'mark' }),
    ];
    const loop = note[1].pts;
    note.push(mk.stroke(arrowHead(loop[loop.length - 1], endDir(loop), 7), { color: 'green', w: 2.4, speed: 500, rough: 0.1, layer: 'mark' }));
    lines.forEach((t, i) => note.push(mk.text(t, spot.x + 40, spot.y + 24 + i * 26, { size: 21, weight: 600, color: i ? 'blue' : 'green', speed: 600 })));
    note.forEach((it) => it.type === 'text' && (it.layer = 'mark'));
    halo.setState('idle');
    const back = g.mark;
    back.save();
    back.fillStyle = 'rgba(11, 15, 14, 0.94)';
    back.beginPath();
    back.roundRect(spot.x - 3, spot.y - 3, w + 6, h + 6, 11);
    back.fill();
    back.restore();
    takePen('green');
    await play(note);
    dropPen();
    // heal: Halo rubs the crack away and the step lights up again
    halo.gesture('wipe', 1e7);
    const path = resample(cracks[0].raw, 4);
    const { cum, len } = measure(path);
    let prev = path[0];
    let j = 0;
    await fly(path[0].x, path[0].y, 300);
    await tween(Math.max(700, len * 7), (k) => {
      const p = pointAt(path, cum, k * len, j);
      j = p.i;
      eraseLine(prev, p, 26, [g.mark]);
      free.x = p.x;
      free.y = p.y + Math.sin(clock * 40) * 3;
      prev = p;
    }, linear);
    for (const c of cracks.slice(1)) for (let i = 1; i < c.raw.length; i++) eraseLine(c.raw[i - 1], c.raw[i], 16, [g.mark]);
    halo.gesture('none', 0);
    endGlitch(true);
    await fly(at.x, at.y, 300);
    halo.setState('happy', { holdMs: 2400 });
    anchor = { x: b.cx, top: b.y - ex, bottom: b.y + b.h + ex };
    const next = await ask(br.say, [
      { k: 'break', l: T.breakAnother, main: true },
      { k: 'cta', l: opts.ctaLabel || T.wantOne },
    ]);
    await scaleTo(1, 200);
    phase = 'ran';
    return next;
  }

  async function skip() {
    if (phase !== 'drafting') return;
    begin('drafting');
    dropPen();
    halo.setState('happy', { holdMs: 1500 });
    if (ink) ghost(snapshot());
    clearChalk();
    instant(plan.c.items);
    instant([plan.c.tick]);
    skipBtn.hidden = true;
    const p = perch();
    await fly(p.x, p.y, 420);
    await ignite();
    finish();
    startGuide('offer');
  }

  async function run() {
    if (!['ready', 'ran', 'pitching'].includes(phase)) return;
    const my = begin('running');
    const path = wf.run;
    const onPath = new Set(path);
    tipEl.hidden = true;
    halo.setState('curious');
    // dim what the item won't touch
    for (const gr of light.groups.values()) {
      const e = edgeOf(gr.id);
      gr.dim = e ? (onPath.has(e.from) && onPath.has(e.to) ? 0 : 1) : onPath.has(gr.id) ? 0 : 1;
    }
    veils.innerHTML = wf.nodes
      .filter((n) => !onPath.has(n.id))
      .map((n) => {
        const b = L.nodes.get(n.id);
        return `<span class="cb-veil" style="left:${b.x - 22}px;top:${b.y - 26}px;width:${b.w + 34}px;height:${b.h + 44}px"></span>`;
      })
      .concat(L.edges.filter((e) => e.label && !(onPath.has(e.from) && onPath.has(e.to))).map((e) => `<span class="cb-veil" style="left:${e.lx - 22}px;top:${e.ly - 14}px;width:44px;height:28px"></span>`))
      .join('');
    // the inspector under the board
    const steps = $('.cb-steps');
    steps.innerHTML = path.map((id, i) => `<li data-id="${id}"><span class="cb-n">${i + 1}</span>${esc(byId.get(id).label)}</li>`).join('');
    inspect.hidden = false;
    $('.cb-card').classList.remove('is-in');
    race(0);
    const packet = light.packet;
    const legs = Math.max(1, path.length - 1);
    for (let k = 0; k < path.length; k++) {
      if (my !== token) return;
      const id = path[k];
      const b = L.nodes.get(id);
      if (k === 0) {
        packet.on = true;
        await tween(520, (q) => {
          packet.x = b.cx;
          packet.y = b.cy - 130 * (1 - q);
          packet.dx = 0;
          packet.dy = 1;
        });
        race(0);
      } else {
        packet.on = true;
        const a = L.nodes.get(path[k - 1]);
        const ei = L.edges.findIndex((e) => e.from === path[k - 1] && e.to === id);
        const route = resample([P(a.cx, a.cy), ...(ei >= 0 ? L.edges[ei].pts : []), P(b.cx, b.cy)], 3);
        const { cum, len } = measure(route);
        const ge = light.group(`e${ei}`);
        let j = 0;
        await tween(Math.max(700, len * 3.6), (q) => {
          const p = pointAt(route, cum, q * len, j);
          j = p.i;
          packet.x = p.x;
          packet.y = p.y;
          if (p.dx || p.dy) {
            packet.dx = p.dx;
            packet.dy = p.dy;
          }
          if (ge) ge.flare = 1;
          race((k - 1 + q) / legs);
        });
      }
      packet.on = false;
      const gn = light.group(id);
      if (gn) gn.flare = 1;
      light.burst(id, 110);
      showStep(k);
      if (L.vertical) follow(b);
      await pause(2300);
    }
    packet.on = false;
    path.forEach((id, i) => setTimeout(() => {
      const gn = light.group(id);
      if (gn) gn.flare = 1;
      light.burst(id, 50);
    }, i * 70));
    race(1, true);
    halo.setState('happy', { holdMs: 2200 });
    await pause(600);
    phase = 'ran';
  }

  // ---------- before / after: the same item, by hand ----------
  const clockOf = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  let handGot = 0; // how far "you, by hand" got, 0…1 of the whole job
  function race(k, done = false) {
    const auto = roi.autoSeconds;
    const manual = roi.minutesPerItem * 60;
    const t = auto * k;
    handGot = t / manual;
    const lanes = root.querySelectorAll('.cb-lane');
    lanes[0].querySelector('i').style.width = `${k * 100}%`;
    lanes[0].querySelector('.cb-time').textContent = done ? T.doneIn(clockOf(auto)) : clockOf(t);
    lanes[1].querySelector('i').style.width = `${Math.max(0.6, handGot * 100)}%`;
    lanes[1].querySelector('.cb-time').textContent = `${clockOf(t)} / ${clockOf(manual)}`;
    const first = byId.get(wf.run[0]);
    const note = root.querySelector('.cb-race-note');
    note.textContent = done ? T.raceNote(auto, wf.language === 'ar' ? first.label : first.label.toLowerCase()) : '';
  }

  /** On a tall (phone) board, keep the step the item is on in view, above the data card. */
  function follow(b) {
    const r = boardEl.getBoundingClientRect();
    const top = r.top + b.y - 20;
    const bottom = r.top + b.y + b.h + 20;
    const room = window.innerHeight - (inspect.offsetHeight + 24);
    const by = bottom > room ? bottom - room + 40 : top < 60 ? top - 80 : 0;
    if (by) window.scrollBy({ top: by, behavior: reduced ? 'auto' : 'smooth' });
  }

  function showStep(k) {
    const id = wf.run[k];
    const n = byId.get(id);
    root.querySelectorAll('.cb-steps li').forEach((li, i) => {
      li.classList.toggle('is-done', i < k);
      li.classList.toggle('is-now', i === k);
    });
    const card = $('.cb-card');
    card.classList.remove('is-in');
    void card.offsetWidth;
    $('.cb-card-title').innerHTML = `<span>${T.step(k + 1)} · ${esc(n.label)}</span><span class="cb-chip cb-${n.kind}">${esc(n.tool)}</span>`;
    card.querySelector('dl').innerHTML = n.sample
      ? `<div class="cb-sub">${esc(n.sample.title)}</div>${n.sample.rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}`
      : `<div class="cb-sub">${esc(n.detail || '')}</div>`;
    card.classList.add('is-in');
  }

  // ---------- loop ----------
  let raf = 0;
  let last = 0;
  let frames = 0;
  let fpsAt = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    const t0 = performance.now();
    for (const tw of [...tweens]) tw(now);
    pen.side += (pen.hand - pen.side) * Math.min(1, dt * 9);
    if (pen.holding) {
      hold = Math.min(1, hold + dt * 4.5);
      const k = easeInOut(hold);
      const o = { x: pen.side * (0.36 * S + 8), y: 0.12 * S + 10 };
      pos.x = free.x + (pen.x - o.x - free.x) * k;
      pos.y = free.y + (pen.y - o.y - free.y) * k;
      halo.look(pen.side * 0.8, 0.55, 250);
    } else {
      pos.x = free.x;
      pos.y = free.y;
      if (phase === 'running' && light.packet.on) {
        const dx = light.packet.x - pos.x;
        const dy = light.packet.y - pos.y;
        const d = Math.hypot(dx, dy) || 1;
        halo.look(dx / d, dy / d, 250);
      }
    }
    haloEl.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, -50%) scale(${pos.s})`;
    if (bubble.classList.contains('is-on') && anchor) {
      let by = anchor.top - 12;
      if (by - bubbleSize.h < -16) by = anchor.bottom + 12 + bubbleSize.h;
      const bx = clamp(anchor.x, bubbleSize.w / 2 + 6, W - bubbleSize.w / 2 - 6);
      bubble.style.translate = `${bx}px ${by}px`;
    } else if (bubble.classList.contains('is-on')) {
      let by = pos.y - S * 0.46;
      const below = by - bubbleSize.h < -30;
      if (below) by = pos.y + S * 0.5 + bubbleSize.h;
      const bx = clamp(pos.x, bubbleSize.w / 2 + 6, W - bubbleSize.w / 2 - 6);
      bubble.style.translate = `${bx}px ${by}px`;
    }
    if (pen.writing && Math.random() < 0.45) dustSpeck(pen.x, pen.y, false);
    if (pen.writing && Math.random() < 0.004) halo.smudge(CHALK[pen.color] || CHALK.white, { r: 0.03 }); // it rubs off on Halo
    if (glitchId) {
      const gr = light.group(glitchId);
      if (gr) {
        gr.dim = Math.random() < 0.35 ? 0.95 : 0;
        if (Math.random() < 0.06) light.burst(glitchId, 14);
      }
    }
    drawFx(dt);
    if (phase === 'running' && wf.run.length > 1) drawGhost();
    if (light.groups.size || light.count) {
      const a = performance.now();
      light.update(dt, clock);
      light.draw();
      stats.light = stats.light * 0.9 + (performance.now() - a) * 0.1;
    }
    stats.frame = stats.frame * 0.9 + (performance.now() - t0) * 0.1;
    frames++;
    if (now - fpsAt > 1000) {
      stats.fps = frames;
      frames = 0;
      fpsAt = now;
    }
  }

  // ---------- events ----------
  skipBtn.addEventListener('click', () => guarded(skip)());

  // ---------- the visitor's own numbers ----------
  const vol = tune.querySelector('[name="vol"]');
  const mins = tune.querySelector('[name="min"]');
  vol.value = roi.volumePerWeek;
  mins.value = roi.minutesPerItem;
  tune.querySelector('[data-unit]').textContent = roi.unit;
  const showTune = () => {
    tune.querySelector('[data-v="vol"]').textContent = vol.value;
    tune.querySelector('[data-v="min"]').textContent = mins.value;
  };
  showTune();
  tune.addEventListener('input', showTune);
  let tuneTimer = 0;
  tune.addEventListener('change', () => {
    roi.volumePerWeek = +vol.value;
    roi.minutesPerItem = +mins.value;
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(() => guarded(retune)(), 350);
  });
  let retuning = false;
  let retuneAgain = false;
  /** Halo wipes the payoff and writes it again with the visitor's numbers. */
  async function retune() {
    if (!pitched || !pitchArea) return;
    if (retuning || !['ran', 'ready'].includes(phase)) {
      retuneAgain = true;
      return;
    }
    retuning = true;
    bubble.classList.add('is-busy');
    try {
      do {
        retuneAgain = false;
        const home = { x: free.x, y: free.y };
        const a = pitchArea;
        const r = 30;
        const rows = Math.max(2, Math.ceil(a.h / (r * 1.3)));
        const zig = [];
        for (let i = 0; i < rows; i++) {
          const y = a.y + r * 0.6 + (i * (a.h - r * 1.2)) / (rows - 1);
          zig.push(P(i % 2 ? a.x + a.w : a.x, y), P(i % 2 ? a.x : a.x + a.w, y));
        }
        const path = resample(zig, 4);
        const { cum, len } = measure(path);
        await fly(path[0].x, path[0].y, 320);
        halo.gesture('wipe', 1e7);
        let prev = path[0];
        let j = 0;
        await tween((len / 1500) * 1000, (k) => {
          const p = pointAt(path, cum, k * len, j);
          j = p.i;
          eraseLine(prev, p, r, [g.text]);
          free.x = p.x;
          free.y = p.y + Math.sin(clock * 40) * 3;
          if (Math.random() < 0.5) dustSpeck(p.x, p.y, true, CHALK.white);
          prev = p;
        }, linear);
        halo.gesture('none', 0);
        plan.p = draftPitch(makers(rng(19)));
        takePen('yellow');
        await play(plan.p.items, true);
        dropPen();
        setColor('');
        halo.setState('happy', { holdMs: 1400 });
        await fly(home.x, home.y, 360);
      } while (retuneAgain);
      // the closing line follows the new numbers
      const say = bubble.querySelector('.cb-say');
      if (say && bubble.classList.contains('is-on')) say.textContent = pitchLine();
    } finally {
      retuning = false;
      bubble.classList.remove('is-busy');
    }
  }

  $('.cb-n8n').addEventListener('click', () => downloadN8n(wf, L.nodes));

  async function wideDrawing() {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:1120px;visibility:hidden;pointer-events:none;';
    document.body.append(host);
    const other = createChalkBoard(host, wf, {});
    try {
      return await other.drawing();
    } finally {
      other.destroy();
      host.remove();
    }
  }

  // The design as a picture to keep or to post.
  const saveBtn = $('.cb-save');
  saveBtn.addEventListener('click', async () => {
    const label = saveBtn.querySelector('.cb-save-label');
    saveBtn.disabled = true;
    label.textContent = T.saving;
    try {
      const { drawingPicture, saveDrawing } = await import('./saveDrawing.js');
      const week = wf.roiInputs && (roi.volumePerWeek * roi.minutesPerItem * roi.automatedShare) / 60;
      // On a phone the board is one tall column. The picture is always the wide one, so it's laid
      // out again on a board nobody sees.
      const wide = L.vertical ? await wideDrawing() : { items: [...plan.c.items, ...(pitched && plan.p ? plan.p.items : [])], w: W, h: H };
      const canvas = await drawingPicture({
        ...wide,
        rtl: isRtl,
        week: week ? T.savedWeek(week < 10 ? week.toFixed(1) : Math.round(week)) : '',
        by: T.drawnBy,
      });
      const how = await saveDrawing(canvas, wf.title);
      if (how !== 'closed') {
        count('drawing_saved');
        if (!pendingAsk) {
          halo.setState('proud', { holdMs: 2600 });
          say(T.saved, 900, { block: false });
        }
      }
    } catch (err) {
      console.error('Saving the drawing failed', err);
    }
    label.textContent = T.save;
    saveBtn.disabled = false;
  });
  const onMove = (e) => {
    const r = boardEl.getBoundingClientRect();
    light.mouse.x = e.clientX - r.left;
    light.mouse.y = e.clientY - r.top;
  };
  const onLeave = () => {
    light.mouse.x = -1e4;
    light.mouse.y = -1e4;
  };
  boardEl.addEventListener('pointermove', onMove);
  boardEl.addEventListener('pointerleave', onLeave);

  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = boardEl.clientWidth;
    if (!w || Math.abs(w - lastW) < 2) return;
    lastW = w;
    const was = phase;
    begin(was === 'idle' ? 'idle' : 'ready');
    layout();
    if (was === 'idle') return;
    // anything in progress jumps to the finished design on the new layout
    dropPen();
    veils.innerHTML = '';
    inspect.hidden = true;
    instant(plan.c.items);
    instant([plan.c.tick]);
    const p = perch();
    free.x = p.x;
    free.y = p.y;
    pos.s = 1;
    if (pitched && plan.p) instant(plan.p.items);
    ignite(true);
    finish();
    startGuide(pitched ? 'close' : 'offer');
  });
  layout();
  lastW = boardEl.clientWidth;
  ro.observe(boardEl);
  const fontsReady = Promise.all([...['500', '600', '700'].map((w) => document.fonts.load(`${w} 20px ${FONT.split(',')[0]}`)), isRtl && loadArabicChalk()])
    .catch(() => {})
    .then(() => {
      if (phase === 'idle') plan = buildPlan();
    });
  raf = requestAnimationFrame(frame);

  return {
    /** Resolves once the design is on the board and lit (also when skipped). */
    design: () => new Promise((resolve) => {
      onReady = resolve;
      guarded(design)();
    }),
    /** What the finished design is made of, and the size of the board it's laid out on. */
    drawing: async () => {
      await fontsReady;
      return { items: plan.c.items, w: W, h: H };
    },
    run: guarded(run),
    skip: guarded(skip),
    /** Halo thinks out loud (e.g. while a new design is on its way). Not awaited. */
    think(text) {
      halo.setState('thinking', { holdMs: 6000 });
      guarded(say)(text, 2400, { block: true });
    },
    /** Halo says something with a mood: 'happy' | 'sad' | 'surprised' | … */
    say(text, mood = 'idle') {
      halo.setState(mood, { holdMs: 2400 });
      return guarded(say)(text, 1600);
    },
    get phase() {
      return phase;
    },
    stats,
    /** Stop drawing frames while the board is off screen; resume() picks up where it was. */
    pause() {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
      halo.stop?.();
    },
    resume() {
      if (raf) return;
      last = 0;
      halo.start?.();
      raf = requestAnimationFrame(frame);
    },
    destroy() {
      token++;
      cancelAnimationFrame(raf);
      ro.disconnect();
      boardEl.removeEventListener('pointermove', onMove);
      boardEl.removeEventListener('pointerleave', onLeave);
      halo.destroy();
      light.destroy();
    },
  };
}
