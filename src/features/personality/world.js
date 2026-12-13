// The Dark Forest of "Halo's lost light", drawn live on a 2D canvas.
//
// One forest (sky, stars, three layers of tree silhouettes, drifting fog, ambient fireflies)
// and a set piece per scene:
//   0 the glowing door   1 the firefly party   2 the broken bridge
//   3 the grumpy troll   4 the storm           5 the light comes home
// resolve() plays the scene's "you did it" beat (the door opens, the planks appear, the
// troll smiles, the storm clears…) and sends a piece of light flying into Halo.
//
// createWorld(canvas, { haloAt, onOrb, reduced }) → { setScene, resolve, start, stop, destroy }
//   haloAt(): where Halo stands, in canvas CSS pixels ({ x, y })
//   onOrb(): called when a piece of light reaches Halo

const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function makeGlow(rgb = '255,255,255') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.25, `rgba(${rgb},0.55)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export function createWorld(canvas, { haloAt, onOrb, reduced = false } = {}) {
  const ctx = canvas.getContext('2d');
  const white = makeGlow();
  const warm = makeGlow('255,214,140');
  const gold = makeGlow('255,190,90');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0;
  let H = 0;
  let layers = [];
  let stars = [];
  let scene = 0;
  let sceneAt = performance.now();
  let resolved = 0; // 0 → 1 after the visitor chooses
  let resolving = false;
  let fade = 1; // black cross-fade between scenes
  let orbs = []; // pieces of light flying to Halo
  let raf = 0;
  let running = false;
  let flash = 0;
  let nextBolt = 0;
  let bolt = null;

  const R = rng(7);
  const ambient = Array.from({ length: 34 }, () => ({ x: R(), y: 0.3 + R() * 0.6, p: R() * TAU, s: 0.6 + R() * 0.8 }));
  const party = Array.from({ length: 70 }, () => ({ a: R() * TAU, r: 0.04 + R() * 0.22, v: (0.3 + R() * 0.8) * (R() > 0.5 ? 1 : -1), y: R() * 0.3, p: R() * TAU }));
  const rain = Array.from({ length: 220 }, () => ({ x: R(), y: R(), v: 0.9 + R() * 0.8, l: 0.02 + R() * 0.03 }));

  // ---- the forest, drawn once per size into three parallax layers ----
  function treeLayer(seed, count, color, base, height, width) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(W * 1.3 * dpr);
    c.height = Math.ceil(H * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const r = rng(seed);
    g.fillStyle = color;
    const LW = W * 1.3;
    for (let i = 0; i < count; i++) {
      const x = (i / count) * LW + (r() - 0.5) * (LW / count);
      const h = H * height * (0.6 + r() * 0.6);
      const w = W * width * (0.6 + r() * 0.6);
      const y = H * base;
      if (r() > 0.35) {
        // a pine: stacked triangles
        for (let k = 0; k < 4; k++) {
          const ty = y - h * (k / 4) * 0.95;
          const tw = w * (1 - k * 0.2);
          g.beginPath();
          g.moveTo(x - tw / 2, ty);
          g.lineTo(x, ty - h * 0.42);
          g.lineTo(x + tw / 2, ty);
          g.fill();
        }
      } else {
        // a round tree: a trunk and a cloud of blobs
        g.fillRect(x - w * 0.05, y - h * 0.5, w * 0.1, h * 0.5);
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.arc(x + (r() - 0.5) * w * 0.7, y - h * (0.55 + r() * 0.35), w * (0.22 + r() * 0.18), 0, TAU);
          g.fill();
        }
      }
    }
    g.fillRect(0, H * base, LW, H * (1 - base));
    return c;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const s = rng(3);
    stars = Array.from({ length: Math.round((W * H) / 2600) }, () => ({ x: s() * W, y: s() * H * 0.6, r: 0.4 + s() * 1.1, p: s() * TAU }));
    layers = [
      { img: treeLayer(11, 22, '#1c2534', 0.66, 0.42, 0.09), speed: 0.15 },
      { img: treeLayer(23, 14, '#111823', 0.74, 0.5, 0.12), speed: 0.35 },
      { img: treeLayer(37, 8, '#05070a', 0.86, 0.62, 0.16), speed: 0.7 },
    ];
  }

  const glow = (img, x, y, r, a = 1) => {
    if (a <= 0.01) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  };
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const GROUND = 0.8;

  // ---- set pieces ----
  function drawDoor(t) {
    const x = W * 0.66;
    const y = H * GROUND;
    const dw = Math.min(W * 0.11, H * 0.15);
    const dh = dw * 2;
    const open = ease(resolved);
    // light rays
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.28 + Math.sin(t / 1800 + i) * 0.04;
      const len = H * (0.35 + 0.15 * Math.sin(t / 900 + i * 2)) * (1 + open * 0.8);
      const g = ctx.createLinearGradient(x, y - dh / 2, x + Math.cos(a) * len, y - dh / 2 + Math.sin(a) * len);
      g.addColorStop(0, `rgba(255,236,190,${0.16 + open * 0.2})`);
      g.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - dw * 0.3, y - dh / 2);
      ctx.lineTo(x + Math.cos(a - 0.08) * len, y - dh / 2 + Math.sin(a - 0.08) * len);
      ctx.lineTo(x + Math.cos(a + 0.08) * len, y - dh / 2 + Math.sin(a + 0.08) * len);
      ctx.lineTo(x + dw * 0.3, y - dh / 2);
      ctx.fill();
    }
    glow(warm, x, y - dh / 2, dh * (1.1 + open * 0.8), 0.55 + open * 0.4);
    // the opening (light pours out)
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(255,246,220,${0.75 + open * 0.25})`;
    ctx.beginPath();
    ctx.roundRect(x - dw / 2, y - dh, dw, dh, [dw / 2, dw / 2, 0, 0]);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // the door panel swings open (gets narrower)
    const pw = dw * (1 - open * 0.85);
    ctx.fillStyle = '#1a140c';
    ctx.beginPath();
    ctx.roundRect(x - dw / 2, y - dh, pw, dh, [dw / 2, open > 0.5 ? 2 : dw / 2, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - dw / 2, y - dh, dw, dh, [dw / 2, dw / 2, 0, 0]);
    ctx.stroke();
    if (open < 0.6) {
      ctx.fillStyle = 'rgba(255,214,140,0.9)';
      ctx.beginPath();
      ctx.arc(x - dw / 2 + pw * 0.8, y - dh * 0.45, 3, 0, TAU);
      ctx.fill();
    }
  }

  function drawParty(t) {
    const cx = W * 0.6;
    const cy = H * 0.64;
    const k = Math.min(W, H * 1.4);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of party) {
      const a = f.a + (t / 1000) * f.v;
      const x = cx + Math.cos(a) * f.r * k + Math.sin(t / 700 + f.p) * 6;
      const y = cy + Math.sin(a * 1.3) * f.r * k * 0.45 + f.y * 30 - 20 + Math.sin(t / 300 + f.p) * 3;
      const blink = 0.5 + 0.5 * Math.sin(t / 220 + f.p * 5);
      glow(gold, x, y, 9 + blink * 5, 0.5 + blink * 0.5);
    }
    // the firefly carrying Halo's light, looping a figure of eight
    if (resolved < 0.05) {
      const a = t / 900;
      const x = cx + Math.sin(a) * k * 0.2;
      const y = cy + Math.sin(a * 2) * k * 0.07;
      glow(white, x, y, 26, 0.95);
      glow(gold, x + 10, y - 8, 12, 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawBridge(t) {
    const y = H * GROUND;
    const L = W * 0.36;
    const Rr = W * 0.7;
    // the ravine
    const g = ctx.createLinearGradient(0, y, 0, H);
    g.addColorStop(0, '#000');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(L, y - 2, Rr - L, H - y + 2);
    ctx.fillStyle = '#05070a';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(L, y);
    ctx.lineTo(L - W * 0.02, H);
    ctx.lineTo(0, H);
    ctx.moveTo(Rr, y);
    ctx.lineTo(W, y);
    ctx.lineTo(W, H);
    ctx.lineTo(Rr + W * 0.02, H);
    ctx.fill();
    // ropes and planks (some missing until resolved)
    const sag = H * 0.05;
    const at = (u) => [L + (Rr - L) * u, y + Math.sin(u * Math.PI) * sag + Math.sin(t / 900) * 2 * Math.sin(u * Math.PI)];
    ctx.strokeStyle = 'rgba(160,130,90,0.7)';
    ctx.lineWidth = 1.5;
    for (const lift of [0, -H * 0.06]) {
      ctx.beginPath();
      for (let u = 0; u <= 1.001; u += 0.05) {
        const [x, yy] = at(u);
        if (u === 0) ctx.moveTo(x, yy + lift);
        else ctx.lineTo(x, yy + lift);
      }
      ctx.stroke();
    }
    const missing = new Set([3, 4, 7, 9, 10]);
    const n = 13;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const [x, yy] = at(u);
      const gone = missing.has(i);
      const a = gone ? ease(resolved * 1.4 - (i % 5) * 0.1) : 1;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = gone ? 'rgba(255,226,170,0.95)' : '#3a2a19';
      ctx.fillRect(x - (Rr - L) / n / 2 + 1, yy - 3, (Rr - L) / n - 2, 6);
      if (gone) {
        ctx.globalCompositeOperation = 'lighter';
        glow(warm, x, yy, 16, a * 0.6);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
    // Halo's light, waiting on the far side
    if (resolved < 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      glow(white, W * 0.84, y - 22 + Math.sin(t / 500) * 4, 30, 0.95);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function drawTroll(t) {
    const x = W * 0.68;
    const y = H * GROUND;
    const s = Math.min(W * 0.2, H * 0.32);
    const happy = ease(resolved);
    // the pile of light he's sitting on
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const ox = (i - 3) * s * 0.16;
      const oy = -Math.abs(i - 3) * -s * 0.02 - (i % 2) * s * 0.08;
      glow(white, x + ox, y - s * 0.06 + oy, s * 0.13, 0.75 + 0.2 * Math.sin(t / 400 + i));
    }
    ctx.globalCompositeOperation = 'source-over';
    // body, head, ears, arms
    const breathe = Math.sin(t / 900) * s * 0.015;
    ctx.fillStyle = '#121a14';
    ctx.strokeStyle = 'rgba(140,170,140,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - s * 0.5 - breathe, s * 0.42, s * 0.42 + breathe, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y - s * 1.02, s * 0.3, s * 0.26, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * s * 0.26, y - s * 1.12);
      ctx.lineTo(x + side * s * 0.46, y - s * 1.28);
      ctx.lineTo(x + side * s * 0.3, y - s * 0.98);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + side * s * 0.42, y - s * 0.38, s * 0.1, s * 0.22, side * 0.5, 0, TAU);
      ctx.fill();
    }
    // eyes: angry slits, then happy arcs
    const blink = (t % 4200) < 140 ? 0.1 : 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const ex = x + side * s * 0.11;
      const ey = y - s * 1.05;
      glow(gold, ex, ey, s * 0.08, 0.8);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,214,120,1)';
    ctx.fillStyle = 'rgba(255,214,120,1)';
    ctx.lineWidth = s * 0.03;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ex = x + side * s * 0.11;
      const ey = y - s * 1.05;
      if (happy > 0.5) {
        ctx.beginPath();
        ctx.arc(ex, ey + s * 0.02, s * 0.045, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(ex, ey, s * 0.045, s * 0.022 * blink, side * -0.35, 0, TAU);
        ctx.fill();
        // a heavy brow
        ctx.beginPath();
        ctx.moveTo(ex - side * s * 0.07, ey - s * 0.07);
        ctx.lineTo(ex + side * s * 0.05, ey - s * 0.035);
        ctx.stroke();
      }
    }
    // mouth: a frown that turns into a smile
    ctx.strokeStyle = 'rgba(200,220,200,0.7)';
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    const my = y - s * 0.92;
    const curve = (happy - 0.5) * 2 * s * 0.06;
    ctx.moveTo(x - s * 0.1, my);
    ctx.quadraticCurveTo(x, my + curve, x + s * 0.1, my);
    ctx.stroke();
  }

  function drawStorm(t) {
    const clear = ease(resolved);
    // clouds
    for (let i = 0; i < 6; i++) {
      const x = ((i * 0.2 + t / 60000 + (i % 2) * 0.1) % 1.2) * W - W * 0.1;
      const y = H * (0.08 + (i % 3) * 0.05) - clear * H * 0.3;
      ctx.fillStyle = `rgba(20,22,28,${0.9 - clear * 0.7})`;
      ctx.beginPath();
      ctx.ellipse(x, y, W * 0.18, H * 0.07, 0, 0, TAU);
      ctx.fill();
    }
    // the moon comes out when it clears
    if (clear > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow(white, W * 0.78, H * 0.18, H * 0.12, clear * 0.9);
      ctx.globalCompositeOperation = 'source-over';
    }
    // rain
    ctx.strokeStyle = `rgba(180,200,230,${0.35 * (1 - clear)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of rain) {
      const y = ((d.y + (t / 1000) * d.v) % 1) * H;
      const x = d.x * W - (y / H) * W * 0.06;
      ctx.moveTo(x, y);
      ctx.lineTo(x - W * 0.01, y + d.l * H);
    }
    ctx.stroke();
    // lightning
    if (!reduced && clear < 0.3 && t > nextBolt) {
      nextBolt = t + 2200 + Math.random() * 2200;
      flash = 1;
      const r = rng(Math.floor(t));
      let x = W * (0.45 + r() * 0.4);
      bolt = [[x, 0]];
      for (let y = 0; y < H * 0.62; y += H * 0.06) {
        x += (r() - 0.5) * W * 0.05;
        bolt.push([x, y]);
      }
    }
    if (flash > 0.02 && bolt) {
      ctx.strokeStyle = `rgba(230,240,255,${flash})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }

  function drawHome(t) {
    // lights rise from the whole forest and stream towards Halo
    const h = haloAt?.() || { x: W * 0.25, y: H * 0.7 };
    const gather = ease(resolved);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const p = ((t / 4000 + i / 40) % 1);
      const sx = (i * 0.137 % 1) * W;
      const sy = H * (0.9 - (i * 0.29 % 0.5));
      const k = p * (0.4 + gather * 0.6);
      const x = sx + (h.x - sx) * k;
      const y = sy + (h.y - sy) * k - Math.sin(p * Math.PI) * H * 0.1;
      glow(i % 3 ? gold : white, x, y, 10, (1 - p) * 0.9);
    }
    if (gather > 0) glow(warm, h.x, h.y, H * (0.3 + gather * 0.4), gather * 0.7);
    ctx.globalCompositeOperation = 'source-over';
  }

  const SETS = [drawDoor, drawParty, drawBridge, drawTroll, drawStorm, drawHome];
  // where each scene's piece of light starts when it flies to Halo
  const ORB_FROM = [
    () => ({ x: W * 0.66, y: H * GROUND - Math.min(W * 0.11, H * 0.15) }),
    () => ({ x: W * 0.6, y: H * 0.64 }),
    () => ({ x: W * 0.84, y: H * GROUND - 22 }),
    () => ({ x: W * 0.68, y: H * GROUND - 20 }),
    () => ({ x: W * 0.78, y: H * 0.18 }),
    () => ({ x: W * 0.5, y: H * 0.2 }),
  ];

  // ---- frame ----
  let last = 0;
  function frame(now) {
    const t = now - sceneAt;
    // time-based, so fades run at the same speed on any frame rate
    const dt = Math.min(0.1, Math.max(0, (now - (last || now)) / 1000));
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, scene === 4 ? '#06070c' : '#0b1222');
    sky.addColorStop(0.7, scene === 4 ? '#030306' : '#060a14');
    sky.addColorStop(1, '#000');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const s of stars) {
      ctx.globalAlpha = (scene === 4 ? 0.15 : 0.5) * (0.5 + 0.5 * Math.sin(now / 900 + s.p));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // moonlight behind the trees
    ctx.globalCompositeOperation = 'lighter';
    glow(white, W * 0.8, H * 0.22, H * 0.55, scene === 4 ? 0.06 : 0.2);
    glow(white, W * 0.8, H * 0.22, H * 0.06, scene === 4 ? 0 : 0.9);
    ctx.globalCompositeOperation = 'source-over';
    // trees, each layer panned a little further per scene, swaying in the storm
    const wind = scene === 4 ? Math.sin(now / 260) * 3 * (1 - resolved) : 0;
    layers.forEach((l, i) => {
      const pan = ((scene * 0.05 + (now / 200000)) * l.speed) % 0.3;
      ctx.drawImage(l.img, -pan * W + wind * (i + 1), 0, W * 1.3, H);
      if (i === 1) {
        // fog between the layers
        for (let k = 0; k < 3; k++) {
          const fx = ((now / (40000 + k * 9000) + k * 0.33) % 1.4) * W - W * 0.2;
          const g = ctx.createRadialGradient(fx, H * (0.68 + k * 0.05), 0, fx, H * (0.68 + k * 0.05), W * 0.35);
          g.addColorStop(0, 'rgba(200,210,230,0.07)');
          g.addColorStop(1, 'rgba(200,210,230,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }
      }
    });
    // the scene's set piece
    SETS[scene]?.(t);
    // ambient fireflies
    ctx.globalCompositeOperation = 'lighter';
    for (const f of ambient) {
      const x = (f.x + Math.sin(now / 4000 + f.p) * 0.03) * W;
      const y = (f.y + Math.cos(now / 3000 + f.p) * 0.03) * H;
      const b = 0.5 + 0.5 * Math.sin(now / 500 + f.p * 4);
      glow(gold, x, y, 5 + b * 4 * f.s, 0.25 + b * 0.5);
    }
    // pieces of light flying to Halo
    const h = haloAt?.();
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      const k = ease((now - o.at) / 1100);
      const x = o.x + ((h?.x ?? o.x) - o.x) * k;
      const y = o.y + ((h?.y ?? o.y) - o.y) * k - Math.sin(k * Math.PI) * H * 0.18;
      glow(white, x, y, 22, 1);
      glow(warm, x, y, 40, 0.5);
      if (k >= 1) {
        orbs.splice(i, 1);
        onOrb?.();
      }
    }
    if (flash > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = flash * 0.35;
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(0, 0, W, H);
      flash = Math.max(0, flash - dt * 3.5);
    }
    ctx.globalCompositeOperation = 'source-over';
    // vignette + scene fade
    ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    if (fade > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, W, H);
      fade = Math.max(0, fade - dt * 2);
    }
    if (resolving) resolved = Math.min(1, resolved + dt * 1.1);
  }

  const loop = (now) => {
    frame(now);
    raf = requestAnimationFrame(loop);
  };
  const ro = new ResizeObserver(() => {
    resize();
    if (!running) frame(performance.now());
  });
  ro.observe(canvas);
  resize();

  return {
    get size() {
      return { W, H };
    },
    setScene(i) {
      scene = i;
      sceneAt = performance.now();
      resolved = 0;
      resolving = false;
      fade = 1;
      orbs = [];
      nextBolt = sceneAt + 900;
      if (!running) frame(performance.now());
    },
    /** Play the scene's "you did it" beat, then send its light to Halo. */
    resolve() {
      resolving = true;
      if (reduced) {
        resolved = 1;
        frame(performance.now());
        onOrb?.();
        return;
      }
      const from = ORB_FROM[scene]();
      setTimeout(() => orbs.push({ ...from, at: performance.now() }), 500);
      if (!running) frame(performance.now());
    },
    start() {
      if (running || reduced) {
        frame(performance.now());
        return;
      }
      running = true;
      raf = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    },
  };
}
