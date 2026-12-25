/**
 * Halo sticker pack: Halo's best faces, rendered live by the same avatar engine and
 * captured as 512×512 PNG stickers (a dark round badge, so they show on light and dark
 * chats). Visitors download each one, or a single sheet with all of them.
 *
 * openStickerPack() → opens the overlay
 */
import './halo-stickers.css';
import { createHaloAvatar } from './HaloAvatar.js';

const MOODS = [
  ['love', 'Love'],
  ['joy', 'Dying'],
  ['starstruck', 'Obsessed'],
  ['kiss', 'Mwah'],
  ['cool', 'Too cool'],
  ['nerd', 'Actually…'],
  ['goofy', 'Goofy'],
  ['party', 'Party'],
  ['angel', 'Halo'],
  ['devil', 'Oops'],
  ['plead', 'Pleeease'],
  ['sob', 'Sobbing'],
  ['rage', 'I’m telling Nehal'],
  ['mindblown', 'Mind blown'],
  ['cold', 'Freezing'],
  ['sick', 'Yuck'],
  ['shush', 'Shh'],
  ['eyeroll', 'Sure'],
  ['melt', 'Melting'],
  ['asleep', 'Do not disturb'],
];
export const STICKERS = MOODS.length;
const SIZE = 512;

function badge(snap) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const r = SIZE * 0.47;
  g.save();
  g.beginPath();
  g.arc(SIZE / 2, SIZE / 2, r, 0, Math.PI * 2);
  g.fillStyle = '#0b0b0f';
  g.fill();
  g.clip();
  const glow = g.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, r);
  glow.addColorStop(0, 'rgba(255,255,255,0.16)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, SIZE, SIZE);
  // Halo with its whole coat of fur inside the badge
  const s = SIZE * 1.02;
  g.drawImage(snap, (SIZE - s) / 2, (SIZE - s) / 2, s, s);
  g.restore();
  g.beginPath();
  g.arc(SIZE / 2, SIZE / 2, r - 2, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 4;
  g.stroke();
  return c;
}

/** Draws all the stickers with one hidden, temporary Halo. */
async function drawStickers() {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:512px;height:512px;pointer-events:none;';
  document.body.appendChild(host);
  const halo = createHaloAvatar(host, { strands: 1300 });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const out = [];
  for (const [mood, label] of MOODS) {
    out.push({ mood, label, canvas: badge(halo.snapshot(mood, 1024)) });
    await new Promise((r) => setTimeout(r, 0)); // let the page breathe between moods
  }
  halo.destroy();
  host.remove();
  return out;
}

function sheet(stickers) {
  const cols = 4;
  const cell = 300;
  const pad = 40;
  const head = 110;
  const c = document.createElement('canvas');
  c.width = cols * cell + pad * 2;
  c.height = Math.ceil(stickers.length / cols) * (cell + 40) + head + pad;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.font = '500 40px "Geist Variable", system-ui, sans-serif';
  g.fillText('Halo stickers', pad, 76);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.font = '400 18px "Geist Mono Variable", ui-monospace, monospace';
  g.textAlign = 'right';
  g.fillText('NEHALALAA.COM', c.width - pad, 76);
  stickers.forEach((s, i) => {
    const x = pad + (i % cols) * cell;
    const y = head + Math.floor(i / cols) * (cell + 40);
    g.drawImage(s.canvas, x + 15, y, cell - 30, cell - 30);
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(s.label.toUpperCase(), x + cell / 2, y + cell);
  });
  return c;
}

export async function openStickerPack() {
  document.querySelector('.hs-modal')?.remove();
  const modal = document.createElement('div');
  modal.className = 'hs-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', 'Halo sticker pack');
  modal.innerHTML = `
    <div class="hs-backdrop" data-close></div>
    <div class="hs-panel">
      <header class="hs-head">
        <div>
          <p class="label">Free · PNG · 512×512</p>
          <h2>Halo stickers</h2>
        </div>
        <button type="button" class="demo-btn" data-close>Close</button>
      </header>
      <p class="hs-loading label">Drawing Halo’s ${STICKERS} best faces…</p>
      <div class="hs-grid"></div>
      <div class="hs-actions" hidden>
        <a class="demo-btn is-primary hs-all" download="halo-stickers.png">Download the sheet</a>
        <p class="hs-tip">Tap a sticker to save it on its own.</p>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => {
    modal.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

  try {
    await (document.fonts?.ready || Promise.resolve());
    const stickers = await drawStickers();
    if (!modal.isConnected) return;
    const grid = modal.querySelector('.hs-grid');
    grid.innerHTML = stickers
      .map(
        (s) => `<a class="hs-item" href="${s.canvas.toDataURL('image/png')}" download="halo-${s.mood}.png" title="Download ${s.label}">
          <img src="${s.canvas.toDataURL('image/png')}" alt="Halo looking ${s.label.toLowerCase()}" width="256" height="256" />
          <span class="label">${s.label}</span>
        </a>`,
      )
      .join('');
    modal.querySelector('.hs-all').href = sheet(stickers).toDataURL('image/png');
    modal.querySelector('.hs-loading').remove();
    modal.querySelector('.hs-actions').hidden = false;
  } catch (err) {
    console.error('Stickers failed', err);
    modal.querySelector('.hs-loading').textContent = 'Halo couldn’t be drawn in this browser.';
  }
  return { close };
}
