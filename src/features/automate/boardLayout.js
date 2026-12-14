// Where everything sits on the chalkboard: a tidy grid.
//
// Columns are the steps in order (longest path from the trigger), rows are branches. Wide
// boards read left → right; narrow ones (phones) read top → bottom with branches to the right.
// Edges are orthogonal with rounded corners, like a clean flowchart.
//
// boardLayout(wf, W) → { vertical, nodes: Map(id → box), edges: [{…edge, pts, lx, ly}], W, H, top, pad, bottom }

import { layoutWorkflow } from './layout.js';
import { rounded } from './chalk.js';

const P = (x, y) => ({ x, y });
const GAP = 8; // arrows stop just short of the boxes, like a hand would draw them

export function boardLayout(wf, W) {
  const vertical = W < 640;
  const base = layoutWorkflow(wf, { width: 1200 });
  let C = 1;
  let R = 1;
  base.nodes.forEach((b) => {
    C = Math.max(C, b.col + 1);
    R = Math.max(R, b.row + 1);
  });
  const pad = vertical ? 18 : 40;
  const top = vertical ? 112 : 132;
  const bottom = vertical ? 70 : 84;
  const nodes = new Map();
  let H;
  if (!vertical) {
    const gap = Math.max(34, Math.min(64, W * 0.04));
    const w = Math.min(196, (W - pad * 2 - gap * (C - 1)) / C);
    const h = 106;
    const vgap = 82;
    const x0 = (W - (C * w + (C - 1) * gap)) / 2;
    for (const n of wf.nodes) {
      const b = base.nodes.get(n.id);
      nodes.set(n.id, box(n, x0 + b.col * (w + gap), top + b.row * (h + vgap), w, h, b));
    }
    H = top + R * h + (R - 1) * vgap + bottom;
  } else {
    const gapX = 14;
    const gapY = 52;
    const w = Math.min(230, (W - pad * 2 - gapX * (R - 1)) / R);
    const h = 92;
    const x0 = (W - (R * w + (R - 1) * gapX)) / 2;
    for (const n of wf.nodes) {
      const b = base.nodes.get(n.id);
      nodes.set(n.id, box(n, x0 + b.row * (w + gapX), top + b.col * (h + gapY), w, h, b));
    }
    H = top + C * h + (C - 1) * gapY + bottom;
  }
  const onPath = new Set(wf.run || []);
  for (const [id, b] of nodes) b.num = `${b.col + 1}${onPath.size && !onPath.has(id) ? 'b' : ''}`;
  let edges = wf.edges.map((e) => route(e, nodes.get(e.from), nodes.get(e.to), vertical));
  // Arabic reads right to left, so the whole flowchart is mirrored: it starts on the right
  if (wf.language === 'ar') {
    for (const [id, b] of nodes) {
      const m = box(wf.nodes.find((n) => n.id === id), W - b.x - b.w, b.y, b.w, b.h, b);
      m.num = b.num;
      nodes.set(id, m);
    }
    edges = edges.map((e) => ({ ...e, pts: e.pts.map((p) => P(W - p.x, p.y)), lx: W - e.lx }));
  }
  return { vertical, nodes, edges, W, H, top, pad, bottom };
}

function box(n, x, y, w, h, b) {
  const shape = n.kind === 'logic' ? 'diamond' : n.kind === 'trigger' ? 'pill' : 'rect';
  const extra = shape === 'diamond' ? 10 : 0; // a diamond is a little taller than the boxes
  return {
    x, y, w, h,
    cx: x + w / 2,
    cy: y + h / 2,
    col: b.col,
    row: b.row,
    shape,
    left: P(x, y + h / 2),
    right: P(x + w, y + h / 2),
    top: P(x + w / 2, y - extra),
    bottom: P(x + w / 2, y + h + extra),
  };
}

function route(e, a, b, vertical) {
  let pts;
  let lab;
  // "lane" is the row on wide boards and the column of boxes on narrow ones
  const sameLane = a.row === b.row;
  const sameStep = a.col === b.col;
  if (!vertical) {
    if (sameLane) {
      pts = [P(a.right.x + GAP, a.cy), P(b.left.x - GAP, b.cy)];
      lab = P(pts[0].x + Math.min(26, (pts[1].x - pts[0].x) / 2), a.cy - 14);
    } else if (sameStep) {
      const down = b.row > a.row;
      pts = [P(a.cx, (down ? a.bottom.y : a.top.y) + (down ? GAP : -GAP)), P(b.cx, (down ? b.top.y : b.bottom.y) - (down ? GAP : -GAP))];
      lab = P(a.cx + 16, (pts[0].y + pts[1].y) / 2);
    } else if (b.row > a.row) {
      const s = P(a.bottom.x, a.bottom.y + GAP);
      pts = rounded([s, P(s.x, b.cy), P(b.left.x - GAP, b.cy)], 16);
      lab = P(s.x + 16, s.y + Math.min(26, (b.cy - s.y) / 2));
    } else {
      const s = P(a.right.x + GAP, a.cy);
      pts = rounded([s, P(b.cx, a.cy), P(b.cx, b.bottom.y + GAP)], 16);
      lab = P(s.x + 22, a.cy - 14);
    }
  } else if (sameLane) {
    pts = [P(a.cx, a.bottom.y + GAP), P(b.cx, b.top.y - GAP)];
    lab = P(a.cx + 18, pts[0].y + Math.min(20, (pts[1].y - pts[0].y) / 2));
  } else if (sameStep) {
    const right = b.row > a.row;
    pts = [P(right ? a.right.x + GAP : a.left.x - GAP, a.cy), P(right ? b.left.x - GAP : b.right.x + GAP, b.cy)];
    lab = P((pts[0].x + pts[1].x) / 2, a.cy - 13);
  } else if (b.row > a.row) {
    const s = P(a.right.x + GAP, a.cy);
    pts = rounded([s, P(b.cx, a.cy), P(b.cx, b.top.y - GAP)], 14);
    lab = P(s.x + Math.min(22, (b.cx - s.x) / 2), a.cy - 13);
  } else {
    const s = P(a.cx, a.bottom.y + GAP);
    pts = rounded([s, P(s.x, b.cy), P(b.right.x + GAP, b.cy)], 14);
    lab = P(s.x + 18, s.y + 16);
  }
  return { ...e, pts, lx: lab.x, ly: lab.y };
}
