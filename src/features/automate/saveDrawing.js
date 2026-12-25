/**
 * "Save my drawing": the finished design as a picture, drawn again at a higher resolution (not a
 * screenshot), with Halo standing by it, what it gives back, and where it came from.
 *
 * drawingPicture({ items, w, h, rtl, week, by }) → canvas      saveDrawing(canvas, name) → how
 */
import { CHALK, chalkSeg, chalkText } from './chalk.js';
import { createHaloAvatar } from '../halo/HaloAvatar.js';

function layer(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  return [c, g];
}

/** Halo as he looks after drawing: proud, with some of the chalk still on him. */
async function portrait() {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:512px;height:512px;pointer-events:none;';
  document.body.append(host);
  const halo = createHaloAvatar(host, { strands: 1400 });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (const c of ['yellow', 'pink', 'blue', 'green', 'violet']) halo.smudge(CHALK[c]);
  const pic = halo.snapshot('proud', 1024);
  halo.destroy();
  host.remove();
  return pic;
}

export async function drawingPicture({ items, w, h, rtl, week, by }) {
  const scale = Math.min(3, (w > h ? 1640 : 1080) / w);
  const [shape, gs] = layer(w, h, scale);
  const [text, gt] = layer(w, h, scale);
  for (const it of items) {
    if (it.type === 'stroke') for (let i = 1; i < it.pts.length; i++) chalkSeg(gs, it.pts[i - 1], it.pts[i], it.w, CHALK[it.color]);
    else if (it.type === 'text') {
      const t = chalkText(it.str, it.size, CHALK[it.color], it.weight, scale);
      gt.drawImage(t.cv, it.x, it.y, t.w, t.h);
    } else {
      gs.save();
      gs.globalCompositeOperation = 'destination-out';
      gs.beginPath();
      gs.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      gs.fill();
      gs.restore();
    }
  }
  const pad = Math.round(shape.width * 0.03);
  const foot = Math.round(Math.max(190, shape.width * 0.13));
  const c = document.createElement('canvas');
  c.width = shape.width + pad * 2;
  c.height = shape.height + pad * 2 + foot;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  // the board
  g.save();
  g.beginPath();
  g.roundRect(pad, pad, shape.width, shape.height, pad * 0.7);
  g.clip();
  const slate = g.createRadialGradient(c.width / 2, shape.height * 0.4, 0, c.width / 2, shape.height * 0.4, shape.width * 0.75);
  slate.addColorStop(0, '#16201d');
  slate.addColorStop(0.55, '#0e1412');
  slate.addColorStop(1, '#090c0b');
  g.fillStyle = slate;
  g.fillRect(pad, pad, shape.width, shape.height);
  // chalk that glows: once with a halo of light around it, once sharp
  for (const l of [shape, text]) {
    g.shadowColor = 'rgba(235,240,255,0.5)';
    g.shadowBlur = 16 * (scale / 1.5);
    g.drawImage(l, pad, pad);
    g.shadowBlur = 0;
    g.drawImage(l, pad, pad);
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(pad, pad, shape.width, shape.height, pad * 0.7);
  g.stroke();
  // Halo stands by it, a little over the edge
  const me = await portrait();
  const s = foot * 1.75;
  const hx = rtl ? pad * 0.2 : c.width - s - pad * 0.2;
  g.drawImage(me, hx, c.height - s * 0.97, s, s);
  // and signs it
  const k = foot / 190;
  const edge = rtl ? c.width - pad * 1.3 : pad * 1.3;
  const top = c.height - foot - pad * 0.15;
  const put = (str, size, rgb, weight, y) => {
    const t = chalkText(str, size * k, rgb, weight, 1);
    g.drawImage(t.cv, rtl ? edge - t.w : edge, y);
    return t.h;
  };
  let y = top;
  if (week) y += put(week, rtl ? 54 : 62, CHALK.yellow, 700, y) * 0.92;
  else y += 26 * k;
  put(`${by} · nehalalaa.com`, rtl ? 34 : 38, CHALK.white, 600, y);
  return c;
}

/** Into the phone's share sheet when there is one, otherwise a download. */
export async function saveDrawing(canvas, title) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const name = `halo-${title.toLowerCase().replace(/[^a-z0-9\u0621-\u064a]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'drawing'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'closed';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  return 'saved';
}
