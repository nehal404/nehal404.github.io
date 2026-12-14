// Layered layout for small workflows (≤ 12 nodes, a branch or two).
// Column = longest path from the trigger; row = the first child stays on its parent's row,
// every extra child opens a new row below. Left→right on wide screens, top→bottom on narrow.
//
// layoutWorkflow(wf, { width, vertical }) → { nodes: Map(id → {x, y, w, h, col, row}), edges: [{from,to,label,p0,p1,p2,p3}], width, height }

export function layoutWorkflow(wf, { width, vertical = false }) {
  const kids = new Map(wf.nodes.map((n) => [n.id, []]));
  const indeg = new Map(wf.nodes.map((n) => [n.id, 0]));
  for (const e of wf.edges) {
    kids.get(e.from).push(e.to);
    indeg.set(e.to, indeg.get(e.to) + 1);
  }
  // columns by longest path (Kahn order)
  const col = new Map(wf.nodes.map((n) => [n.id, 0]));
  const queue = wf.nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  const left = new Map(indeg);
  while (queue.length) {
    const id = queue.shift();
    for (const k of kids.get(id)) {
      col.set(k, Math.max(col.get(k), col.get(id) + 1));
      left.set(k, left.get(k) - 1);
      if (left.get(k) === 0) queue.push(k);
    }
  }
  // rows by depth-first walk
  const row = new Map();
  let nextRow = 0;
  const walk = (id, r) => {
    if (row.has(id)) return;
    row.set(id, r);
    kids.get(id).forEach((k, i) => walk(k, i === 0 ? r : ++nextRow));
  };
  wf.nodes.filter((n) => indeg.get(n.id) === 0).forEach((n, i) => walk(n.id, i === 0 ? 0 : ++nextRow));

  const cols = Math.max(...col.values()) + 1;
  const rows = nextRow + 1;
  const out = new Map();
  let W;
  let H;
  if (!vertical) {
    const gap = Math.max(22, Math.min(60, width * 0.026));
    const w = Math.min(220, (width - gap * (cols - 1)) / cols);
    const h = 82;
    const vgap = 54;
    for (const n of wf.nodes) {
      const c = col.get(n.id);
      const r = row.get(n.id);
      out.set(n.id, { x: c * (w + gap), y: r * (h + vgap), w, h, col: c, row: r });
    }
    W = cols * w + (cols - 1) * gap;
    H = rows * h + (rows - 1) * vgap;
  } else {
    const gap = 16;
    const vgap = 46;
    const w = Math.min(300, (width - gap * (rows - 1)) / rows);
    const h = 66;
    for (const n of wf.nodes) {
      const c = col.get(n.id);
      const r = row.get(n.id);
      out.set(n.id, { x: r * (w + gap), y: c * (h + vgap), w, h, col: c, row: r });
    }
    W = rows * w + (rows - 1) * gap;
    H = cols * h + (cols - 1) * vgap;
  }
  const edges = wf.edges.map((e) => {
    const a = out.get(e.from);
    const b = out.get(e.to);
    let p0;
    let p3;
    let p1;
    let p2;
    if (!vertical) {
      p0 = { x: a.x + a.w, y: a.y + a.h / 2 };
      p3 = { x: b.x, y: b.y + b.h / 2 };
      const dx = Math.max(30, (p3.x - p0.x) * 0.5);
      p1 = { x: p0.x + dx, y: p0.y };
      p2 = { x: p3.x - dx, y: p3.y };
    } else {
      p0 = { x: a.x + a.w / 2, y: a.y + a.h };
      p3 = { x: b.x + b.w / 2, y: b.y };
      const dy = Math.max(24, (p3.y - p0.y) * 0.5);
      p1 = { x: p0.x, y: p0.y + dy };
      p2 = { x: p3.x, y: p3.y - dy };
    }
    return { ...e, p0, p1, p2, p3 };
  });
  return { nodes: out, edges, width: W, height: H };
}

/** Point and tangent on a cubic Bézier at t. */
export function bez(e, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  const x = a * e.p0.x + b * e.p1.x + c * e.p2.x + d * e.p3.x;
  const y = a * e.p0.y + b * e.p1.y + c * e.p2.y + d * e.p3.y;
  const tx = 3 * u * u * (e.p1.x - e.p0.x) + 6 * u * t * (e.p2.x - e.p1.x) + 3 * t * t * (e.p3.x - e.p2.x);
  const ty = 3 * u * u * (e.p1.y - e.p0.y) + 6 * u * t * (e.p2.y - e.p1.y) + 3 * t * t * (e.p3.y - e.p2.y);
  const l = Math.hypot(tx, ty) || 1;
  return { x, y, tx: tx / l, ty: ty / l };
}
