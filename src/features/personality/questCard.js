// The shareable "My Halo" card: 1200×630 (the size social sites preview). It shows the
// visitor's own Halo, the name the AI gave it and the five trait bars. No answers on it.

import { TRAITS, TRAIT_NAMES, TRAIT_ENDS } from './story.js';

const W = 1200;
const H = 630;

export function drawQuestCard({ lang = 'en', scores, title, portrait }) {
  const ar = lang === 'ar';
  const sans = ar ? '"Geist Variable", "Geeza Pro", "Noto Sans Arabic", Tahoma, sans-serif' : '"Geist Variable", system-ui, sans-serif';
  const mono = '"Geist Mono Variable", ui-monospace, monospace';
  const serif = '"Instrument Serif", Georgia, serif';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  let seed = 23;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.08 + rnd() * 0.3})`;
    const s = 0.6 + rnd() * 1.6;
    ctx.fillRect(rnd() * W, rnd() * H, s, s);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.strokeRect(28.5, 28.5, W - 57, H - 57);

  // the visitor's Halo, on the reading-start side
  const px = ar ? W - 80 - 420 : 60;
  if (portrait) ctx.drawImage(portrait, px, 105, 420, 420);

  // text column
  const left = ar ? 80 : 520;
  const right = ar ? W - 540 : W - 80;
  const edge = ar ? right : left;
  ctx.direction = ar ? 'rtl' : 'ltr';
  ctx.textAlign = ar ? 'right' : 'left';

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `400 17px ${ar ? sans : mono}`;
  if (!ar) ctx.letterSpacing = '4px';
  ctx.fillText(ar ? 'الـ HALO بتاعي' : 'MY HALO', edge, 104);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = '#fff';
  ctx.font = ar ? `500 46px ${sans}` : `italic 400 58px ${serif}`;
  let t = String(title || (ar ? 'Halo بتاعي' : 'My Halo'));
  while (ctx.measureText(t).width > right - left && t.length > 4) t = `${t.slice(0, -2)}…`;
  ctx.fillText(t, edge, 170);

  // five bars
  let y = 236;
  for (const k of TRAITS) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `400 19px ${sans}`;
    ctx.textAlign = ar ? 'right' : 'left';
    ctx.fillText(TRAIT_NAMES[lang][k], edge, y);
    const ends = TRAIT_ENDS[lang][k];
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `400 14px ${sans}`;
    ctx.textAlign = ar ? 'left' : 'right';
    ctx.fillText(`${ends[0]} · ${ends[1]}`, ar ? left : right, y);
    // track
    const ty = y + 16;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(left, ty, right - left, 2);
    const v = (scores?.[k] ?? 50) / 100;
    const dx = ar ? right - v * (right - left) : left + v * (right - left);
    const g = ctx.createRadialGradient(dx, ty + 1, 0, dx, ty + 1, 16);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(dx - 16, ty - 15, 32, 32);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(dx, ty + 1, 5, 0, Math.PI * 2);
    ctx.fill();
    y += 62;
  }

  ctx.direction = 'ltr';
  ctx.textAlign = ar ? 'right' : 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `400 15px ${mono}`;
  ctx.letterSpacing = '3px';
  ctx.fillText('HALO’S LOST LIGHT · NEHALALAA.COM', ar ? right : left, H - 62);
  ctx.letterSpacing = '0px';
  return canvas;
}
