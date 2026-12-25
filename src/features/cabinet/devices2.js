import * as THREE from 'three';
import { gsap } from 'gsap';
import { addAward, addSlicer, B, FONT, ease, label, lamp, lightBeam, liveScreen, reduced } from './devices.js';

/** The two lower shelves: PolliBotics, Psychonova, the paper, Orion, the Smart Collar, and wall frames. */

const { clamp, smoothstep, lerp } = THREE.MathUtils;

/** Undo the file's compression on one mesh, so a shader can bend it in real units. */
function unpack(pivot) {
  const o = pivot.children[0];
  o.updateMatrix();
  const n = o.geometry.attributes.normal;
  if (n) {
    const m3 = new THREE.Matrix3().getNormalMatrix(o.matrix), w = new THREE.Vector3(), out = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) w.fromBufferAttribute(n, i).applyMatrix3(m3).normalize().toArray(out, i * 3);
    o.geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  }
  const from = o.geometry.attributes.position, v = new THREE.Vector3();
  const to = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) v.fromBufferAttribute(from, i).applyMatrix4(o.matrix).toArray(to, i * 3);
  o.geometry.setAttribute('position', new THREE.BufferAttribute(to, 3));
  o.position.set(0, 0, 0);
  o.quaternion.identity();
  o.scale.setScalar(1);
  o.frustumCulled = false;
  return o;
}

/** Small words next to a part, shown only while the device is out. */
function note(group, text, pos, size = 0.075) {
  const g0 = document.createElement('canvas').getContext('2d');
  g0.font = `500 44px ${FONT}`;
  const w = Math.ceil(g0.measureText(text).width) + 56;
  const map = label(w, 76, (g) => {
    g.fillStyle = 'rgba(8,9,12,.78)';
    g.beginPath();
    g.roundRect(1, 1, w - 2, 74, 37);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 2;
    g.stroke();
    g.font = `500 44px ${FONT}`;
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, 40);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
  s.scale.set((size * w) / 76, size, 1);
  s.position.copy(pos);
  s.renderOrder = 9;
  group.add(s);
  return (a) => (s.material.opacity = a);
}

/** Dots of light running along a path: data on its way. */
function dataLine(group, dot, path, color, n = 9) {
  const curve = new THREE.CatmullRomCurve3(path);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
  const pos = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: dot, color, size: 0.07, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = line.frustumCulled = false;
  pts.renderOrder = line.renderOrder = 6;
  group.add(line, pts);
  const p = new THREE.Vector3();
  return (t, a) => {
    line.material.opacity = a * 0.28;
    mat.opacity = a;
    if (a < 0.01) return;
    for (let i = 0; i < n; i++) curve.getPointAt((i / n + t * 0.28) % 1, p).toArray(pos, i * 3);
    geo.attributes.position.needsUpdate = true;
  };
}

const cell = (g, x, y, w, h, fill, r = 12) => {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

// ------------------------------------------------------------------ PolliBotics: from flower to flower
export function addPollibotics(group, parts, { dot }) {
  const arm = unpack(parts.pol__arm), head = parts.pol__head;
  const home = head.position.clone();
  const D = { value: new THREE.Vector3() }; // how far the wrist has moved; the sleeve follows it
  arm.material.onBeforeCompile = (sh) => {
    sh.uniforms.D = D;
    sh.vertexShader = `uniform vec3 D;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n float q = smoothstep(.1, .8, transformed.y); transformed += D * q;');
  };
  // the brush tip at rest, and the three open flowers (from build_shelf.py)
  const tip = B(0.2, -0.2, 0.75);
  const flowers = [B(0.36, -0.14, 0.72), B(0.52, -0.12, 0.6), B(0.23, -0.16, 0.55)];
  const stops = flowers.map((f) => f.clone().add(B(-0.035, -0.055, 0.01)).sub(tip));
  const led = lamp(head, dot, B(0, -0.12, 0), 0.16, 0xbfe6ff);
  const N = 60, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const seed = Array.from({ length: N }, () => [Math.random(), Math.random() * 6.28, Math.random(), Math.floor(Math.random() * 3)]);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, size: 0.032, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  group.add(dust);
  const glow = flowers.map((f) => lamp(group, dot, f.clone().add(B(0, -0.03, 0)), 0.26, 0xffc94a));
  const gold = new THREE.Color(0xffc04a), STEP = 3.2;
  const s = { on: 0 }, a = new THREE.Vector3(), b = new THREE.Vector3(), zero = new THREE.Vector3();
  let start = null, going = false;
  return {
    open(on) {
      ease(s, on);
      going = on;
      if (on) start = null;
    },
    tick(t, lit) {
      if (going && start === null) start = t + 1.2;
      const time = Math.max(0, t - (start ?? t)) % (STEP * 4);
      const n = Math.floor(time / STEP), k = (time % STEP) / STEP; // three flowers, then a rest
      a.copy(n === 0 ? zero : stops[n - 1]);
      b.copy(n === 3 ? zero : stops[n]);
      D.value.lerpVectors(a, b, smoothstep(k, 0, 0.42));
      D.value.z += Math.sin(Math.PI * clamp(k / 0.42, 0, 1)) * 0.05; // comes away from the plant while it travels
      const dab = n < 3 ? smoothstep(k, 0.42, 0.5) * (1 - smoothstep(k, 0.92, 1)) : 0;
      D.value.x += Math.sin(t * 11) * 0.008 * dab;
      D.value.y += Math.cos(t * 13) * 0.006 * dab;
      D.value.multiplyScalar(s.on);
      head.position.copy(home).add(D.value);
      led(lit * (0.25 + 0.75 * s.on));
      glow.forEach((g, i) => g(s.on * lit * 0.85 * (time > 0 && (i < n || (i === n && k > 0.55)) ? (n === 3 ? 1 - smoothstep(k, 0.6, 1) : 1) : 0)));
      dust.visible = dab * s.on > 0.01;
      if (!dust.visible) return;
      seed.forEach(([o, an, r], i) => {
        const q = (o + t * 0.75) % 1, w = 0.012 + 0.085 * q * r, f = flowers[n];
        pos[i * 3] = f.x + Math.cos(an) * w;
        pos[i * 3 + 1] = f.y + Math.sin(an) * w - q * q * 0.09;
        pos[i * 3 + 2] = f.z + 0.045 + 0.05 * q * r;
        gold.toArray(col, i * 3);
        for (let c = 0; c < 3; c++) col[i * 3 + c] *= Math.sin(Math.PI * q) * dab * s.on * lit;
      });
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ Psychonova: everything talks to the app
export function addPsychonova(group, parts, { dot }) {
  const s = { on: 0 };
  const phone = B(0.46, -0.07, 0.42);
  const VIOLET = 0xb49bff, TEAL = 0x6fe8d8, WARM = 0xffb27a;
  const lines = [
    dataLine(group, dot, [B(-0.17, -0.05, 0.84), B(0.02, -0.12, 0.98), B(0.28, -0.12, 0.86), B(0.42, -0.08, 0.6)], VIOLET),
    dataLine(group, dot, [B(0.2, -0.3, 0.05), B(0.3, -0.3, 0.16), B(0.4, -0.18, 0.24), phone], WARM, 6),
    dataLine(group, dot, [B(0.36, -0.09, 0.44), B(0.18, -0.24, 0.56), B(0.02, -0.28, 0.64), B(-0.13, -0.25, 0.67)], TEAL, 7),
  ];
  const lens = [-0.425, -0.32, -0.215].map((x) => lamp(group, dot, B(x, -0.31, 0.672), 0.13, TEAL));
  const pads = [-0.1, 0, 0.1].map((x) => lamp(group, dot, B(-0.32 + x, -0.185 + Math.abs(x) * 0.35, 0.8), 0.07, VIOLET));
  const board = lamp(group, dot, B(0.12, -0.33, 0.06), 0.12, WARM);
  const notes = [note(group, 'VR headset', B(-0.7, -0.2, 0.56)), note(group, 'Brain-signal headband', B(-0.42, 0, 1.01)), note(group, 'Skin and breathing sensors', B(-0.22, -0.46, -0.04)), note(group, 'The app', B(0.46, 0, 0.75))];
  const wave = (g, x, y, w, h, t, color, f) => {
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 90; i++) g.lineTo(x + (w * i) / 90, y + h / 2 - f(i / 90, t) * h * 0.42);
    g.stroke();
  };
  const ROWS = [
    ['Headband', '#8f74f0', (k, t) => 0.5 * Math.sin(k * 30 + t * 6) + 0.3 * Math.sin(k * 71 - t * 9) + 0.2 * Math.sin(k * 113 + t * 5)],
    ['Skin', '#ef8a4c', (k, t) => 0.75 * Math.sin(k * 4 + t * 0.8) + 0.2 * Math.sin(k * 11 + t)],
    ['Breathing', '#28b5a4', (k, t) => Math.sin(k * 12 + t * 1.6)],
  ];
  const ui = liveScreen(group, 0.243, 0.532, B(0.46, -0.0355, 0.363), -0.2, (g, w, h, t, on) => {
    g.fillStyle = '#f6f3ff';
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#2a2152';
    g.font = `600 ${w * 0.09}px ${FONT}`;
    g.fillText('PsychoNova', w * 0.08, h * 0.075);
    ROWS.forEach(([name, c, f], i) => {
      const y = h * (0.135 + i * 0.185), live = on > 0.3 + i * 0.2;
      cell(g, w * 0.06, y, w * 0.88, h * 0.165, '#fff', 18);
      g.fillStyle = '#4a4468';
      g.font = `500 ${w * 0.055}px ${FONT}`;
      g.fillText(name, w * 0.11, y + h * 0.032);
      g.textAlign = 'right';
      g.fillStyle = live ? '#169a6b' : '#a7a2bd';
      g.fillText(live ? '● connected' : '○ waiting', w * 0.89, y + h * 0.032);
      g.textAlign = 'left';
      wave(g, w * 0.11, y + h * 0.055, w * 0.78, h * 0.095, t, live ? c : '#ddd8ee', live ? f : () => 0);
    });
    cell(g, w * 0.06, h * 0.695, w * 0.88, h * 0.095, '#2a2152', 18);
    g.fillStyle = '#fff';
    g.font = `500 ${w * 0.058}px ${FONT}`;
    g.fillText('VR session', w * 0.11, h * 0.744);
    g.textAlign = 'right';
    g.fillStyle = on > 0.9 ? '#7ff0dd' : '#a79fd6';
    g.fillText(on > 0.9 ? 'running' : 'ready', w * 0.89, h * 0.744);
    g.textAlign = 'center';
    const rec = on > 0.9;
    cell(g, w * 0.2, h * 0.835, w * 0.6, h * 0.08, rec ? '#e5484d' : '#8f74f0', 60);
    g.fillStyle = '#fff';
    g.font = `600 ${w * 0.062}px ${FONT}`;
    g.fillText(rec ? `${t % 1 < 0.6 ? '●' : ' '} Recording` : 'Start', w / 2, h * 0.877);
    g.fillStyle = '#9a94b5';
    g.font = `400 ${w * 0.042}px ${FONT}`;
    g.fillText('sample signals', w / 2, h * 0.955);
  }, 400);
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      const u = s.on * lit;
      ui(t, s.on, lit);
      lines.forEach((l, i) => l(t + i * 0.7, u));
      lens.forEach((l, i) => l(u * (0.45 + 0.25 * Math.sin(t * 2 + i))));
      pads.forEach((l, i) => l(u * (0.6 + 0.4 * Math.sin(t * 7 + i * 2))));
      board(u * (t % 1 < 0.5 ? 1 : 0.35));
      notes.forEach((n) => n(smoothstep(s.on, 0.6, 1) * lit));
    },
  };
}

// ------------------------------------------------------------------ the published paper
function page(kind) {
  return label(560, 800, (g, w, h) => {
    g.fillStyle = '#f7f4ec';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1d22';
    g.textAlign = 'center';
    const text = (y, size, str, font = '"Instrument Serif", Georgia, serif', weight = 400) => {
      g.font = `${weight} ${size}px ${font}`;
      g.fillText(str, w / 2, y);
    };
    if (kind === 'title') {
      g.fillStyle = '#6a6557';
      text(92, 19, 'International Journal for Biotech', FONT);
      text(118, 19, 'Research and Innovations', FONT);
      g.fillRect(w * 0.42, 150, w * 0.16, 2);
      g.fillStyle = '#1b1d22';
      ['The Role of', 'Agentic AI in', 'Revolutionizing', 'Biotechnology'].forEach((l, i) => text(240 + i * 66, 64, l));
      text(520, 34, 'An Overview');
      g.fillStyle = '#6a6557';
      text(660, 27, 'Nehal Alaa', FONT, 600);
      text(694, 20, 'first author · 2025', FONT);
    } else if (kind === 'loop') { // what "agentic" means, as one picture
      text(96, 44, 'An AI that acts');
      const c = [w / 2, 430], r = 165;
      g.strokeStyle = '#1f6f63';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(...c, r, 0, 7);
      g.stroke();
      ['Plan', 'Use tools', 'Check', 'Learn'].forEach((l, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 2, x = c[0] + Math.cos(a) * r, y = c[1] + Math.sin(a) * r;
        cell(g, x - 78, y - 30, 156, 60, '#1f6f63', 30);
        g.fillStyle = '#fff';
        g.font = `500 27px ${FONT}`;
        g.fillText(l, x, y + 9);
      });
      g.fillStyle = '#1b1d22';
      text(440, 34, 'biotech lab');
      g.fillStyle = '#6a6557';
      text(716, 19, 'illustration for this shelf', FONT);
    } else { // blank side of the leaf, and the first left page
      g.fillStyle = '#ded8c9';
      for (let i = 0; i < 22; i++) g.fillRect(70, 110 + i * 27, i % 7 === 6 ? 250 : w - 140, 7);
    }
  });
}

export function addBook(group) {
  const s = { turn: 0 };
  const book = new THREE.Group();
  book.position.copy(B(0, -0.02, 0.2));
  book.rotation.x = 0.95;
  group.add(book);
  const W = 0.255, H = 0.365;
  const mats = [];
  const leaf = (kind, side, y, parent = book) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: page(kind) }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(side * (0.01 + W / 2), y, 0);
    parent.add(m);
    mats.push(m.material);
    return m;
  };
  const halves = [-1, 1].map((d) => {
    const h = new THREE.Group();
    h.rotation.z = d * 0.05;
    h.position.y = 0.001;
    book.add(h);
    return h;
  });
  leaf('lines', -1, 0.0085, halves[0]);
  leaf('loop', 1, 0.0085, halves[1]);
  // the leaf that turns: the title in front, lines on its back
  const flip = new THREE.Group();
  flip.position.y = 0.0125;
  book.add(flip);
  leaf('title', 1, 0.0006, flip);
  const back = leaf('lines', 1, -0.0006, flip);
  back.rotation.x = Math.PI / 2;
  return {
    open: (on) => gsap.to(s, { turn: on ? 1 : 0, duration: on ? 2.2 : 0.9, delay: on ? 4.5 : 0, ease: 'power2.inOut', overwrite: true }),
    tick(t, lit) {
      flip.rotation.z = lerp(0.05, Math.PI - 0.05, s.turn);
      mats.forEach((m) => m.color.setScalar(0.68 * lit));
    },
  };
}

// ------------------------------------------------------------------ Orion: strawberries under a camera
const KINDS = [
  { name: 'ripe', color: 0xc4141c, css: '#3ddc84' },
  { name: 'unripe', color: 0xd8cf8a, css: '#ffd23f' },
  { name: 'rotten', color: 0x4a2a20, css: '#ff5a4f' },
];

function berryShape() {
  const p = [[0, -0.062], [0.009, -0.058], [0.022, -0.036], [0.033, -0.006], [0.037, 0.018], [0.029, 0.034], [0.012, 0.039], [0, 0.038]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(p).getPoints(16), 16);
}

/** Pale skin with seeds in little dents; each berry's own colour is laid over it. */
function seeds() {
  return label(256, 256, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < 9; r++) for (let i = 0; i < 9; i++) {
      const x = ((i + (r % 2) / 2) * w) / 9 + 8, y = ((r + 0.7) * h) / 9.5;
      g.fillStyle = 'rgba(70,20,10,.55)';
      g.beginPath();
      g.ellipse(x, y, 5.5, 8, 0, 0, 7);
      g.fill();
    }
  });
}

/** The green leaves: a small star. */
function leafCap() {
  const cap = new THREE.ConeGeometry(0.036, 0.014, 12, 1, true), p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    if (Math.hypot(x, z) > 0.01 && Math.round((Math.atan2(z, x) / Math.PI) * 6) % 2) p.setXYZ(i, x * 0.4, p.getY(i), z * 0.4);
  }
  cap.translate(0, 0.043, 0);
  return cap;
}

export function addOrion(group, parts, { dot }) {
  const s = { on: 0 };
  const N = 26, FROM = -1.13, TO = 1.2, SEE = [-0.72, -0.12], Y0 = -0.16, TOP = 0.456; // the belt, in build_shelf.py's units
  const glowing = (mat) => {
    const lit = { value: 1 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uLit = lit;
      sh.fragmentShader = `uniform float uLit;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .62 * uLit;');
    };
    return lit;
  };
  const skin = new THREE.MeshStandardMaterial({ map: seeds(), roughness: 0.35, envMapIntensity: 0.8 });
  const green = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x3f8a2c, roughness: 0.7, envMapIntensity: 0.5 });
  const lits = [glowing(skin), glowing(green)];
  const berries = new THREE.InstancedMesh(berryShape(), skin, N);
  const caps = new THREE.InstancedMesh(leafCap(), green, N);
  const shadowMat = new THREE.MeshBasicMaterial({ map: dot, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
  const flat = new THREE.PlaneGeometry(0.13, 0.13);
  flat.rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(flat, shadowMat, N);
  const seamGeo = new THREE.PlaneGeometry(0.006, 0.43);
  seamGeo.rotateX(-Math.PI / 2);
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x5c6268, transparent: true, opacity: 0.55 });
  const seams = new THREE.InstancedMesh(seamGeo, seamMat, 7);
  [berries, caps, shadows, seams].forEach((m) => ((m.frustumCulled = false), group.add(m)));
  shadows.renderOrder = 1;
  caps.renderOrder = berries.renderOrder = 2;

  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const c = new THREE.Color();
  const dress = (b, i) => {
    const r = rnd();
    b.kind = r < 0.74 ? 0 : r < 0.9 ? 1 : 2;
    b.y = Y0 + (rnd() - 0.5) * 0.3;
    b.yaw = rnd() * 6.28;
    b.rot = new THREE.Euler(1.5 + (rnd() - 0.5) * 0.3, b.yaw, 0, 'YXZ'); // lying on its side
    b.size = 0.9 + rnd() * 0.35;
    b.seen = false;
    berries.setColorAt(i, c.set(KINDS[b.kind].color).offsetHSL(0, 0, (rnd() - 0.5) * 0.05));
    if (berries.instanceColor) berries.instanceColor.needsUpdate = true;
  };
  const all = Array.from({ length: N }, (_, i) => {
    const b = { x: FROM + ((i + rnd() * 0.5) / N) * (TO - FROM) };
    dress(b, i);
    b.seen = b.x > (SEE[0] + SEE[1]) / 2;
    return b;
  });

  const beam = lightBeam(group, B(-0.42, Y0, 0.885), new THREE.Vector3(0, -1, 0), 0.43, 0.035, 0.27, 0xbfe6ff);
  const lens = lamp(group, dot, B(-0.42, Y0 - 0.03, 0.88), 0.15, 0xcfeaff);
  const tube = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const dx of [-0.14, 0.14]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.37), tube);
    m.position.copy(B(-0.42 + dx, Y0, 1.012));
    group.add(m);
  }
  const count = [0, 0, 0], history = [];
  const ui = liveScreen(group, 1.08, 0.64, B(0.52, 0.4755, 1.2), 0, (g, w, h, t) => {
    g.fillStyle = '#0b0e13';
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    g.font = `600 ${h * 0.07}px ${FONT}`;
    g.fillText('ORION', w * 0.035, h * 0.075);
    g.fillStyle = t % 1.2 < 0.7 ? '#ff4d4d' : '#702';
    g.beginPath();
    g.arc(w * 0.555, h * 0.075, h * 0.016, 0, 7);
    g.fill();
    g.fillStyle = '#c9d2dc';
    g.font = `500 ${h * 0.045}px ${FONT}`;
    g.fillText('LIVE', w * 0.575, h * 0.078);
    // what the camera sees: the same berries that are on the belt
    const vx = w * 0.035, vy = h * 0.145, vw = w * 0.61, vh = h * 0.8;
    g.save();
    g.beginPath();
    g.roundRect(vx, vy, vw, vh, 10);
    g.clip();
    g.fillStyle = '#dfe4e8';
    g.fillRect(vx, vy, vw, vh);
    const k = vw / (SEE[1] - SEE[0]);
    for (const b of all) {
      if (b.x < SEE[0] - 0.05 || b.x > SEE[1] + 0.05) continue;
      const x = vx + (b.x - SEE[0]) * k, y = vy + vh / 2 - (b.y - Y0) * k * 0.98, r = 0.034 * b.size * k, K = KINDS[b.kind];
      g.save(); // seen from above: the leaves point the way the berry lies
      g.translate(x, y);
      g.rotate(Math.PI - b.yaw);
      g.fillStyle = `#${c.set(K.color).getHexString()}`;
      g.beginPath();
      g.moveTo(0, r * 1.45);
      g.bezierCurveTo(-r * 0.7, r * 1.1, -r * 1.25, -r * 0.2, -r * 0.75, -r * 0.75);
      g.quadraticCurveTo(0, -r * 1.05, r * 0.75, -r * 0.75);
      g.bezierCurveTo(r * 1.25, -r * 0.2, r * 0.7, r * 1.1, 0, r * 1.45);
      g.fill();
      g.fillStyle = '#4c9a36';
      g.beginPath();
      for (let a = 0; a < 10; a++) g.lineTo(Math.cos((a * Math.PI) / 5) * r * (a % 2 ? 0.25 : 0.75), -r * 0.85 + Math.sin((a * Math.PI) / 5) * r * (a % 2 ? 0.12 : 0.36));
      g.fill();
      g.restore();
      if (b.x < SEE[0] + 0.05) continue; // needs to be fully in view first
      g.strokeStyle = K.css;
      g.lineWidth = 5;
      g.strokeRect(x - r * 1.45, y - r * 1.45, r * 2.9, r * 2.9);
      g.font = `600 ${h * 0.042}px ${FONT}`;
      const tw = g.measureText(K.name).width + 14;
      g.fillStyle = K.css;
      g.fillRect(x - r * 1.45 - 2, y - r * 1.45 - h * 0.055, tw, h * 0.055);
      g.fillStyle = '#0b0e13';
      g.fillText(K.name, x - r * 1.45 + 5, y - r * 1.45 - h * 0.026);
    }
    g.restore();
    // counts and a small chart
    const sum = Math.max(1, count[0] + count[1] + count[2]);
    KINDS.forEach((K, i) => {
      const y = h * (0.145 + i * 0.175), x = w * 0.67;
      cell(g, x, y, w * 0.295, h * 0.155, '#171c24', 10);
      g.fillStyle = K.css;
      g.fillRect(x + w * 0.015, y + h * 0.122, w * 0.265 * (count[i] / sum), h * 0.012);
      g.font = `500 ${h * 0.05}px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(K.name, x + w * 0.018, y + h * 0.062);
      g.fillStyle = '#fff';
      g.textAlign = 'right';
      g.font = `600 ${h * 0.085}px ${FONT}`;
      g.fillText(count[i], x + w * 0.277, y + h * 0.066);
      g.textAlign = 'left';
    });
    cell(g, w * 0.67, h * 0.68, w * 0.295, h * 0.265, '#171c24', 10);
    const top = Math.max(6, ...history.flat());
    KINDS.forEach((K, i) => {
      g.strokeStyle = K.css;
      g.lineWidth = 4;
      g.beginPath();
      history.forEach((v, j) => g.lineTo(w * (0.685 + (0.265 * j) / 29), h * (0.925 - 0.22 * (v[i] / top))));
      g.stroke();
    });
  }, 1024);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), z = new THREE.Vector3();
  let before = 0, logged = 0;
  const place = (t) => {
    const dt = clamp(t - before, 0, 0.05);
    before = t;
    all.forEach((b, i) => {
      b.x += dt * 0.13;
      if (!b.seen && b.x > (SEE[0] + SEE[1]) / 2) {
        b.seen = true;
        count[b.kind]++;
      }
      if (b.x > TO + 0.17) {
        b.x -= TO + 0.17 - FROM;
        dress(b, i);
      }
      // off the end of the belt it drops into the crate
      const fall = Math.max(0, b.x - (TO - 0.01)) / 0.17, born = smoothstep(b.x, FROM, FROM + 0.05);
      p.copy(B(b.x, b.y, TOP + 0.032 * b.size - fall * fall * 0.15));
      const k = b.size * born * (1 - smoothstep(fall, 0.9, 1));
      berries.setMatrixAt(i, m.compose(p, q.setFromEuler(b.rot), z.setScalar(Math.max(k, 0.0001))));
      caps.setMatrixAt(i, m);
      p.y = TOP + 0.003;
      shadows.setMatrixAt(i, m.compose(p, q.identity(), z.setScalar(fall > 0 ? 0.0001 : Math.max(0.0001, born * b.size))));
    });
    for (let i = 0; i < 7; i++) {
      const x = -1.14 + ((i * 0.332 + t * 0.13) % 2.32);
      seams.setMatrixAt(i, m.compose(B(x, Y0, TOP + 0.0015), q.identity(), z.setScalar(1)));
    }
    [berries, caps, shadows, seams].forEach((o) => (o.instanceMatrix.needsUpdate = true));
    if (t - logged > 0.9 || t < logged) {
      logged = t;
      history.push([...count]);
      if (history.length > 30) history.shift();
    }
  };
  place(0);
  return {
    open(on) {
      ease(s, on);
      if (on) {
        count.fill(0);
        history.length = 0;
      }
    },
    tick(t, lit) {
      if (lit > 0.05) place(t);
      lits.forEach((l) => (l.value = lit));
      skin.envMapIntensity = 0.8 * lit;
      green.envMapIntensity = 0.5 * lit;
      seamMat.color.setHex(0x5c6268).multiplyScalar(lit);
      ui(t, s.on, lit);
      tube.color.setScalar(lit);
      beam(lit * (0.35 + 0.5 * s.on));
      lens(lit * (0.5 + 0.5 * s.on));
    },
  };
}

// ------------------------------------------------------------------ Smart Collar: the cow, the box, the phone
export function addCow(group, parts, { dot }) {
  const s = { on: 0 };
  const tail = parts.cow__tail;
  const box = B(-0.55, -0.09, 0.63);
  const led = lamp(group, dot, box, 0.14, 0x6dffa8);
  const link = dataLine(group, dot, [box, B(-0.35, -0.42, 0.92), B(0.2, -0.55, 0.88), B(0.64, -0.42, 0.42)], 0x8dffc0, 11);
  const notes = [note(group, 'Motion · temperature · humidity · GPS', B(-0.66, -0.2, 0.47), 0.07), note(group, 'The phone app', B(0.66, -0.36, 0.63), 0.07)];
  const ui = liveScreen(group, 0.198, 0.432, B(0.66, -0.3735, 0.3275), -0.2, (g, w, h, t, on) => {
    const hot = on > 0.5 && t % 14 > 8; // now and then she runs a temperature
    const wob = (a, b) => (a + b * Math.sin(t * 0.7)).toFixed(1);
    g.fillStyle = '#eef6f0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d6b45';
    g.fillRect(0, 0, w, h * 0.115);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    g.font = `600 ${w * 0.074}px ${FONT}`;
    g.fillText('Cow Health Monitor', w * 0.07, h * 0.062);
    const rows = [['Body temperature', `${hot ? wob(40.3, 0.1) : wob(38.6, 0.1)} °C`, hot], ['Air temperature', `${wob(27.4, 0.2)} °C`], ['Humidity', `${Math.round(54 + 2 * Math.sin(t * 0.4))} %`], ['Movement', hot ? 'Low' : 'Normal', hot]];
    rows.forEach(([a, v, bad], i) => {
      const y = h * (0.14 + i * 0.1);
      cell(g, w * 0.05, y, w * 0.9, h * 0.085, bad ? '#ffe1dc' : '#fff', 14);
      g.fillStyle = '#43564b';
      g.font = `500 ${w * 0.055}px ${FONT}`;
      g.textAlign = 'left';
      g.fillText(a, w * 0.1, y + h * 0.044);
      g.fillStyle = bad ? '#c8321f' : '#173a28';
      g.font = `600 ${w * 0.064}px ${FONT}`;
      g.textAlign = 'right';
      g.fillText(v, w * 0.9, y + h * 0.044);
    });
    // where she is
    cell(g, w * 0.05, h * 0.55, w * 0.9, h * 0.18, '#cfe6c8', 14);
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(w * 0.05, h * 0.68);
    g.quadraticCurveTo(w * 0.5, h * 0.58, w * 0.95, h * 0.66);
    g.stroke();
    const x = w * (0.5 + 0.12 * Math.sin(t * 0.25)), y = h * (0.625 + 0.02 * Math.cos(t * 0.3));
    g.fillStyle = 'rgba(29,107,69,.22)';
    g.beginPath();
    g.arc(x, y, w * (0.05 + 0.03 * (t % 1)), 0, 7);
    g.fill();
    g.fillStyle = '#1d6b45';
    g.beginPath();
    g.arc(x, y, w * 0.025, 0, 7);
    g.fill();
    cell(g, w * 0.05, h * 0.75, w * 0.9, h * 0.17, hot ? '#c8321f' : '#1d6b45', 14);
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.font = `600 ${w * 0.062}px ${FONT}`;
    g.fillText(hot ? 'AI: she needs a look' : 'AI: she is doing well', w * 0.1, h * 0.8);
    g.font = `400 ${w * 0.05}px ${FONT}`;
    g.fillText(hot ? 'Fever, and moving less' : 'All readings normal', w * 0.1, h * 0.862);
    g.textAlign = 'center';
    g.fillStyle = '#7d9186';
    g.font = `400 ${w * 0.042}px ${FONT}`;
    g.fillText('sample readings', w / 2, h * 0.96);
  }, 400);
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      const flick = Math.pow(Math.max(0, Math.sin(t * 0.55)), 6);
      tail.rotation.x = Math.sin(t * 1.3) * 0.12 + Math.sin(t * 6) * 0.35 * flick;
      led(lit * (t % 1.6 < 0.35 ? 1 : 0.2));
      link(t, s.on * lit);
      notes.forEach((n) => n(smoothstep(s.on, 0.6, 1) * lit));
      ui(t, s.on, lit);
    },
  };
}

// ------------------------------------------------------------------ pinned to the wall
const WALL = -0.8845; // where the back wall is
let pinShape, blur;

/** A sheet of paper: flat at the pin, curling a little off the wall towards the bottom. */
function sheet(w, h, z = 0, back = false) {
  const g = new THREE.PlaneGeometry(w, h, 1, 10), p = g.attributes.position;
  if (back) g.rotateY(Math.PI);
  for (let i = 0; i < p.count; i++) p.setZ(i, z + 0.05 * h * ((h / 2 - p.getY(i)) / h) ** 2);
  g.computeVertexNormals();
  return g;
}

/** Red push pins and soft shadows. They belong to the wall: a paper leaves, its pin stays. */
function pinUp(group, papers) {
  pinShape ??= new THREE.LatheGeometry([[0, 0.026], [0.017, 0.026], [0.0175, 0.031], [0.0105, 0.036], [0.0085, 0.05], [0.0125, 0.058], [0.0215, 0.061], [0.0225, 0.067], [0.02, 0.071], [0, 0.0725]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  blur ??= label(128, 128, (g) => {
    g.shadowColor = '#000';
    g.shadowBlur = 22;
    g.shadowOffsetX = 200; // only the shadow lands on the canvas
    g.fillRect(-172, 28, 72, 72);
  });
  const wall = new THREE.Group();
  wall.position.copy(group.position);
  group.parent.add(wall);
  const red = new THREE.MeshStandardMaterial({ color: 0xd8141c, emissive: 0xa80c12, roughness: 0.22, envMapIntensity: 1.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9dade, metalness: 1, roughness: 0.25, envMapIntensity: 1 });
  const dark = new THREE.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false });
  const lean = new THREE.Vector3(0.3, 0.45, 1).normalize(), Y = new THREE.Vector3(0, 1, 0);
  const pins = papers.map(({ x = 0, w, h }) => {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.78, h * 1.78), dark);
    shade.position.set(x + 0.008, -0.02, WALL - group.position.z);
    const pin = new THREE.Group();
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0008, 0.034, 8), steel);
    needle.position.y = 0.011;
    pin.add(new THREE.Mesh(pinShape, red), needle);
    pin.quaternion.setFromUnitVectors(Y, lean);
    pin.position.set(x, h / 2 - 0.022, 0);
    wall.add(shade, pin);
    return pin;
  });
  return (lit, out) => {
    const k = lit * (1 - 0.9 * out), pull = 0.11 * Math.sin(Math.PI * out); // out it comes, and back in
    pins.forEach((p) => (p.position.z = pull));
    red.emissiveIntensity = 0.55 * k;
    red.envMapIntensity = 1.5 * k;
    red.color.setHex(0xd8141c).multiplyScalar(k);
    steel.envMapIntensity = k;
    dark.opacity = 0.75 * (1 - out);
  };
}
/** Nobody pins paper perfectly straight. */
const crooked = [-0.03, 0.022, -0.014, 0.034, -0.024, 0.017, 0.028];
let hung = 0;
/** A paper that hangs from its pin, and straightens when it is taken down. */
function hang(group, x, h) {
  const g = new THREE.Group(), tilt = crooked[hung++ % crooked.length];
  group.add(g);
  return {
    g,
    turn(on) {
      const a = tilt * (1 - on), r = h / 2 - 0.022; // it swings around the pin
      g.rotation.z = a;
      g.position.set(x + Math.sin(a) * r, r - Math.cos(a) * r, 0);
    },
  };
}

// ------------------------------------------------------------------ the television
/** Shows a picture from the show with a little static; the episode itself plays on top of `screen`. */
export function addTv(group, parts, { dot }) {
  const s = { on: 0 };
  const img = new Image();
  img.src = '/cabinet/media/genz.webp';
  const at = B(-0.04, -0.1585, 0);
  const pic = liveScreen(group, 0.4, 0.225, at, 0, (g, w, h, t, on) => {
    g.fillStyle = '#07090d';
    g.fillRect(0, 0, w, h);
    if (img.complete && img.naturalWidth) {
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.04, iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      g.globalAlpha = 0.9;
      g.drawImage(img, (w - iw) / 2 + Math.sin(t * 0.4) * w * 0.01, (h - ih) * 0.35, iw, ih);
      g.globalAlpha = 1;
    }
    // a roll of static now and then, scan lines, darker corners
    const roll = ((t * 0.13) % 1.4) * h;
    g.fillStyle = 'rgba(255,255,255,.07)';
    g.fillRect(0, roll, w, h * 0.12);
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 2);
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,.65)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    if (on > 0.05) {
      g.globalAlpha = on;
      cell(g, w * 0.42, h * 0.36, w * 0.16, h * 0.28, 'rgba(255,255,255,.94)', h);
      g.fillStyle = '#0b0c10';
      g.beginPath();
      g.moveTo(w * 0.478, h * 0.43);
      g.lineTo(w * 0.478, h * 0.57);
      g.lineTo(w * 0.538, h * 0.5);
      g.fill();
      g.globalAlpha = 1;
    }
  }, 640);
  const screen = group.children[group.children.length - 1];
  const glow = lamp(group, dot, B(-0.04, -0.2, 0), 0.75, 0x7fa8ff);
  return {
    screen,
    open: (on) => ease(s, on),
    tick(t, lit) {
      pic(t, s.on, lit);
      glow(lit * (0.16 + 0.05 * Math.sin(t * 9) * Math.sin(t * 3.1)));
    },
  };
}

/** A photo, or a short silent clip that only loads when it is asked for. */
function picture(src) {
  if (!src.endsWith('.mp4')) {
    const map = new THREE.TextureLoader().load(src);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { map };
  }
  const el = document.createElement('video');
  Object.assign(el, { muted: true, loop: true, playsInline: true, preload: 'none', src });
  const map = new THREE.VideoTexture(el);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, film: { load: () => el.load(), ready: () => el.readyState > 1, run: (on) => (on && !reduced ? el.play().catch(() => {}) : el.pause()) } };
}

// ------------------------------------------------------------------ the engraved glass awards, as they are
/** Clear glass on two glass steps, frosted letters; the satin of the box shows through. */
function addGlass(group, env, { draw, milky = 0 }) {
  const W = 0.47, H = 0.66;
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, H / 2).lineTo(W / 2, H / 2).lineTo(W / 2, -H * 0.31).lineTo(W * 0.26, -H / 2).lineTo(-W * 0.26, -H / 2).lineTo(-W / 2, -H * 0.31).closePath();
  const face = new THREE.ShapeGeometry(shape), p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  const map = label(564, 792, (g, w, h) => {
    g.fillStyle = `rgba(226,236,255,${0.07 + milky})`;
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    ENGRAVE[draw](g, w, h);
  });
  const print = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const glass = new THREE.MeshStandardMaterial({ color: 0xdfeaff, transparent: true, opacity: 0.13, roughness: 0.04, envMap: env, envMapIntensity: 7, depthWrite: false });
  const rim = new THREE.LineBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0.75 });
  const black = new THREE.MeshBasicMaterial({ color: 0x050608 });
  const g = new THREE.Group();
  g.position.copy(B(0, 0.29, 0.53));
  g.rotation.x = -0.14;
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), glass);
  const letters = new THREE.Mesh(face, print);
  letters.position.z = 0.03;
  slab.renderOrder = 3;
  letters.renderOrder = 4;
  g.add(slab, letters);
  const edge = shape.getPoints().map((q) => new THREE.Vector3(q.x, q.y, 0.03));
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(edge), rim);
  line.renderOrder = 5;
  g.add(line);
  for (const [w, y, m, t, d] of [[0.42, -0.345, glass, 0.024, 0.11], [0.3, -0.37, black, 0.026, 0.07], [0.54, -0.397, glass, 0.028, 0.15]]) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m);
    step.position.set(0, y, 0.02);
    step.renderOrder = 3;
    g.add(step);
    if (m === glass) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(step.geometry), rim);
      e.position.copy(step.position);
      e.renderOrder = 5;
      g.add(e);
    }
  }
  group.add(g);
  return { open() {}, tick(t, lit) {
    print.color.setScalar(0.92 * lit);
    print.opacity = lit;
    glass.opacity = 0.13 * lit;
    rim.opacity = 0.7 * lit;
  } };
}
const ENGRAVE = {
  sole(g, w) { // frosted white on clear glass
    g.fillStyle = 'rgba(232,240,255,.95)';
    [...'SOLE'].forEach((c, i) => {
      const x = w * (0.29 + i * 0.14), y = i % 2 ? 268 : 236;
      g.beginPath();
      g.arc(x, y, 47, 0, 7);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.font = `700 60px ${FONT}`;
      g.fillText(c, x, y + 21);
      g.globalCompositeOperation = 'source-over';
    });
    for (const [y, size, text, weight] of [[362, 26, 'National Biotechnology Competition', 400], [448, 47, 'Second Place Award', 600], [508, 50, 'Entrepreneurship', 600], [572, 36, 'Season Ten', 500], [622, 30, 'February 2024', 500]]) {
      g.font = `${weight} ${size}px ${FONT}`;
      g.fillText(text, w / 2, y);
    }
  },
  msa(g, w) {
    g.fillStyle = '#1f8fc7';
    g.beginPath();
    g.roundRect(w / 2 - 82, 122, 164, 150, 16);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `600 30px ${FONT}`;
    ['Egyptian', 'Startup', 'Olympics'].forEach((l, i) => g.fillText(l, w / 2, 176 + i * 35));
    for (const [y, size, text, color] of [[392, 74, '2nd Place', '#c9303c'], [474, 40, 'MSA Startup Olympics', '#15213f'], [530, 38, 'July 15, 2024', '#15213f']]) {
      g.fillStyle = color;
      g.font = `600 ${size}px ${FONT}`;
      g.fillText(text, w / 2, y);
    }
  },
};

// ------------------------------------------------------------------ the Women in Science trophy
/** The gold is baked shape and live shine; here are its engraved plate and the emblem she holds up. */
export function addTrophy(group) {
  const plate = label(512, 300, (g, w, h) => {
    const m = g.createLinearGradient(0, 0, w, h);
    [[0, '#e9cd7c'], [0.45, '#fbf0c0'], [0.6, '#dcb95e'], [1, '#f3dc94']].forEach((q) => m.addColorStop(...q));
    g.fillStyle = m;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,60,10,.5)';
    g.lineWidth = 4;
    g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#2b2110';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = 'rtl';
    g.font = '400 118px "Diwan Thuluth", "Aref Ruqaa", "Noto Nastaliq Urdu", "Traditional Arabic", serif';
    g.fillText('شكر وتقدير', w / 2, h / 2 + 6, w - 60);
  });
  const emblem = label(512, 512, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#1d68b8';
    g.fillRect(0, 0, w, w);
    g.fillStyle = '#fff';
    g.font = `600 35px ${FONT}`;
    g.textAlign = 'center';
    const words = 'NATIONAL COMMITTEE FOR WOMEN IN SCIENCE  •  ';
    [...words].forEach((l, i) => { // the words run around the ring
      g.save();
      g.translate(c, c);
      g.rotate((i / words.length) * Math.PI * 2 - 2.35);
      g.fillText(l, 0, -199);
      g.restore();
    });
    g.beginPath();
    g.arc(c, c, 172, 0, 7);
    g.fill();
    // a scientist with her flask
    g.fillStyle = '#e08a3c';
    g.beginPath();
    g.ellipse(c - 18, c - 38, 62, 74, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f3cfae';
    g.beginPath();
    g.ellipse(c - 6, c - 36, 39, 49, 0, 0, 7);
    g.fill();
    g.fillStyle = '#e9edf4';
    g.beginPath();
    g.moveTo(c - 112, c + 128);
    g.quadraticCurveTo(c - 96, c + 32, c - 18, c + 32);
    g.quadraticCurveTo(c + 62, c + 34, c + 78, c + 128);
    g.fill();
    g.strokeStyle = '#1d68b8';
    g.lineWidth = 8;
    g.stroke();
    g.fillStyle = '#3aa66a';
    g.beginPath();
    g.moveTo(c + 78, c - 2);
    g.lineTo(c + 98, c - 2);
    g.lineTo(c + 98, c + 34);
    g.lineTo(c + 128, c + 92);
    g.lineTo(c + 48, c + 92);
    g.lineTo(c + 78, c + 34);
    g.fill();
  });
  const mats = [];
  const flat = (geo, map, p) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map }));
    m.position.copy(p);
    group.add(m);
    mats.push(m.material);
  };
  flat(new THREE.PlaneGeometry(0.27, 0.158), plate, B(0, -0.1362, 0.165));
  flat(new THREE.CircleGeometry(0.102, 48), emblem, B(0, -0.0085, 1.055));
  return { open() {}, tick: (t, lit) => mats.forEach((m) => m.color.setScalar(0.86 * lit)) };
}

// ------------------------------------------------------------------ the medal RoboDoc 2 wears
/** A SOLE medal on its ribbon, hung around the robot's neck. */
export function addMedal(neck) {
  const g = new THREE.Group();
  neck.add(g);
  const text = label(1024, 64, (c, w, h) => {
    c.fillStyle = '#14234f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (let x = 0; x < w; x += 6) c.fillRect(x, 0, 2, h);
    c.fillStyle = '#e8edf8';
    c.font = `800 42px ${FONT}`;
    c.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) c.fillText('SOLE 2024', 22 + i * 256, h / 2 + 2);
  });
  const cloth = new THREE.MeshBasicMaterial({ map: text, side: THREE.DoubleSide });
  for (const d of [-1, 1]) { // from behind the head, over the orange ring, down to the medal
    const path = new THREE.CatmullRomCurve3([B(d * 0.03, 0.085, 1.2), B(d * 0.115, 0.05, 1.19), B(d * 0.128, -0.075, 1.1), B(d * 0.108, -0.15, 0.99), B(d * 0.062, -0.17, 0.75), B(d * 0.012, -0.176, 0.485)]);
    const N = 40, pos = [], uv = [], idx = [], p = new THREE.Vector3(), t = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      path.getPointAt(i / N, p);
      path.getTangentAt(i / N, t);
      out.set(p.x, 0, p.z + 0.02).normalize(); // lies flat against the neck
      side.crossVectors(t, out).normalize().multiplyScalar(0.021);
      pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
      uv.push(i / N, 1, i / N, 0);
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(idx);
    g.add(new THREE.Mesh(geo, cloth));
  }
  const face = label(512, 512, (c, w) => {
    const m = w / 2, metal = c.createLinearGradient(0, 0, w, w);
    [[0, '#f4f1e8'], [0.35, '#a7a398'], [0.55, '#efece2'], [1, '#8d897e']].forEach((q) => metal.addColorStop(...q));
    c.fillStyle = metal;
    c.fillRect(0, 0, w, w);
    c.save();
    c.translate(m, m);
    c.strokeStyle = 'rgba(70,66,56,.55)';
    c.lineWidth = 5;
    for (let a = -0.95; a < 0.35; a += 0.07) { // rays, top right
      c.beginPath();
      c.moveTo(Math.sin(a + 0.6) * 158, -Math.cos(a + 0.6) * 158);
      c.lineTo(Math.sin(a + 0.6) * 226, -Math.cos(a + 0.6) * 226);
      c.stroke();
    }
    for (let i = 0; i < 26; i++) { // laurel
      const a = 1.25 + (i / 26) * 4.05;
      c.save();
      c.rotate(a);
      c.translate(0, -(i % 2 ? 206 : 178));
      c.rotate(i % 2 ? 0.9 : 0.5);
      c.fillStyle = i % 2 ? '#fffdf4' : '#d9d5c8';
      c.strokeStyle = 'rgba(80,75,64,.8)';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(0, 0, 9, 25, 0, 0, 7);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.fillStyle = '#cdbf86';
    c.beginPath();
    c.arc(0, 0, 148, 0, 7);
    c.fill();
    c.strokeStyle = '#1a1812';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, 0, 138, 0, 7);
    c.stroke();
    c.textAlign = 'center';
    [...'SOLE'].forEach((l, i) => {
      c.fillStyle = '#1a1812';
      c.beginPath();
      c.arc(-54 + i * 36, -72 + (i % 2) * 8, 20, 0, 7);
      c.fill();
      c.fillStyle = '#cdbf86';
      c.font = `700 25px ${FONT}`;
      c.fillText(l, -54 + i * 36, -63 + (i % 2) * 8);
    });
    c.fillStyle = '#1a1812';
    for (const [y, s, l] of [[-8, 29, 'Second Place'], [27, 29, 'Entrepreneurship'], [62, 27, 'Season Ten']]) {
      c.font = `700 ${s}px ${FONT}`;
      c.fillText(l, 0, y);
    }
    c.restore();
  });
  const silver = new THREE.MeshStandardMaterial({ color: 0xd5d2c8, metalness: 1, roughness: 0.24, envMapIntensity: 1.2 });
  const front = new THREE.MeshBasicMaterial({ map: face });
  const medal = new THREE.Group(), R = 0.092;
  medal.position.copy(B(0, -0.182, 0.375));
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.012, 56), silver);
  disc.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.002, 0.0055, 10, 56), silver);
  const plate = new THREE.Mesh(new THREE.CircleGeometry(R - 0.004, 56), front);
  plate.position.z = 0.0068;
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 8, 20), silver);
  loop.position.y = R + 0.011;
  medal.add(disc, rim, plate, loop);
  g.add(medal);
  return (t, lit, turn) => {
    cloth.color.setScalar(0.8 * lit);
    front.color.setScalar(0.9 * lit);
    silver.envMapIntensity = 1.2 * lit;
    g.rotation.y = -turn * 0.55; // it follows the head, but lazily
    medal.rotation.z = Math.sin(t * 1.6) * 0.05;
    medal.rotation.y = Math.sin(t * 0.9) * 0.12;
  };
}

// ------------------------------------------------------------------ an award that turns over
/** The engraved glass in front; on the back of its case, the moment it was handed over. */
export function addTurningAward(group, { env }, { drop, plaque, glass, video, photo, tall, lines }) {
  const front = glass ? addGlass(group, env, glass) : addAward(group, env, drop, plaque);
  const back = new THREE.Group();
  back.position.copy(B(0, 0.43, 0.56));
  back.rotation.x = -0.16; // the lid leans back
  group.add(back);
  const { map, film } = picture(photo ?? video);
  const put = (m, y) => {
    m.position.set(0, y, -0.0275);
    m.rotation.y = Math.PI;
    back.add(m);
    return m;
  };
  const screen = put(new THREE.Mesh(new THREE.PlaneGeometry(tall ? 0.5 : 0.64, tall ? 0.75 : 0.36), new THREE.MeshBasicMaterial({ map })), tall ? 0.125 : 0.27);
  const words = put(new THREE.Mesh(new THREE.PlaneGeometry(tall ? 0.5 : 0.64, tall ? 0.2 : 0.4), new THREE.MeshBasicMaterial({ map: label(768, tall ? 307 : 480, (g, w) => {
    g.fillStyle = '#f4efe4';
    g.fillRect(0, 0, w, 480); // cut to the label's own height
    g.textAlign = 'center';
    for (const [y, size, text, color, font, weight] of lines) {
      g.fillStyle = color ?? '#1b1d22';
      g.font = `${weight ?? 400} ${size}px ${font ?? FONT}`;
      g.fillText(text, w / 2, y);
    }
  }) })), tall ? -0.375 : -0.15);
  const play = (on) => film?.run(on);
  return {
    screen, // on the back, so a film plays there once it has turned
    back: true,
    flip: play,
    open(on) {
      if (on) film?.load();
      else play(false);
    },
    tick(t, lit) {
      front.tick(t, lit);
      screen.material.color.setScalar(film && !film.ready() ? 0.05 * lit : lit);
      words.material.color.setScalar(0.72 * lit);
    },
  };
}

// ------------------------------------------------------------------ the printer, built from its parts
/** Give every loose piece of a mesh its own place in the build: where it waits, and when it comes. */
function pieces(mesh, all, stage) {
  const pos = mesh.geometry.attributes.position, index = mesh.geometry.index, n = pos.count;
  const root = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  const join = (a, b) => (root[find(a)] = find(b));
  const at = new Map();
  for (let i = 0; i < n; i++) { // the same corner is stored once per face
    const k = `${Math.round(pos.getX(i) * 4000)},${Math.round(pos.getY(i) * 4000)},${Math.round(pos.getZ(i) * 4000)}`;
    if (at.has(k)) join(i, at.get(k));
    else at.set(k, i);
  }
  for (let i = 0; i < index.count; i += 3) {
    join(index.getX(i), index.getX(i + 1));
    join(index.getX(i), index.getX(i + 2));
  }
  const found = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let p = found.get(r);
    if (!p) found.set(r, (p = { mesh, stage, verts: [], box: new THREE.Box3() }));
    p.verts.push(i);
    p.box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
  }
  all.push(...found.values());
}

export function addBuildableSlicer(group, parts) {
  const print = addSlicer(group, parts);
  const time = { value: 0 }, built = { value: 1 }; // 0: in pieces, 1: assembled
  const all = [];
  const STAGE = { mnn__frame: 0, mnn__frame_chrome: 1, mnn__bed: 2, mnn__carriage: 3, mnn__carriage_chrome: 3 };
  for (const [name, pivot] of Object.entries(parts)) pieces(unpack(pivot), all, STAGE[name] ?? 0);
  all.forEach((p) => (p.c = p.box.getCenter(new THREE.Vector3())));
  all.sort((a, b) => a.stage - b.stage || a.c.y - b.c.y || a.c.x - b.c.x);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const TAKES = 0.13; // how long one piece travels, of the whole build
  const data = new Map();
  all.forEach((p, i) => {
    if (!data.has(p.mesh)) {
      const n = p.mesh.geometry.attributes.position.count;
      data.set(p.mesh, { c: new Float32Array(n * 3), d: new Float32Array(n * 4), r: new Float32Array(n * 3) });
    }
    const a = data.get(p.mesh), { c } = p;
    const away = [c.x * 0.9 + (rnd() - 0.5) * 0.35, (c.y - 0.62) * 0.55 + (rnd() - 0.5) * 0.3 + 0.12, c.z * 0.7 + (rnd() - 0.35) * 0.6];
    const spin = [(rnd() - 0.5) * 1.5, (rnd() - 0.5) * 2, (rnd() - 0.5) * 1.5];
    const start = (i / Math.max(1, all.length - 1)) * (1 - TAKES);
    for (const v of p.verts) {
      c.toArray(a.c, v * 3);
      a.d.set([...away, start], v * 4);
      a.r.set(spin, v * 3);
    }
  });
  const done = new Set();
  for (const [mesh, a] of data) {
    mesh.geometry.setAttribute('aC', new THREE.BufferAttribute(a.c, 3));
    mesh.geometry.setAttribute('aD', new THREE.BufferAttribute(a.d, 4));
    mesh.geometry.setAttribute('aR', new THREE.BufferAttribute(a.r, 3));
    if (done.has(mesh.material)) continue;
    done.add(mesh.material);
    mesh.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { built, time });
      sh.vertexShader = `attribute vec3 aC, aR; attribute vec4 aD; uniform float built, time;
        vec3 tilt(vec3 p, vec3 r, float k){ float a = length(r)*k; if (a < .0001) return p; vec3 u = normalize(r);
          return p*cos(a) + cross(u, p)*sin(a) + u*dot(u, p)*(1.-cos(a)); }
        float loose(){ float k = clamp((built - aD.w)/${TAKES}, 0., 1.); k = 1. - k; return k*k*(3.-2.*k); }
        ${sh.vertexShader}`
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = tilt(objectNormal, aR, loose());')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n float e = loose(); transformed = tilt(transformed - aC, aR, e) + aC + (aD.xyz + vec3(0., sin(time*1.3 + aD.w*40.)*.018, 0.))*e;');
    };
  }
  let run = null;
  const stop = () => {
    run?.kill();
    run = null;
  };
  return {
    count: all.length,
    open(on) {
      stop();
      if (!on) gsap.to(built, { value: 1, duration: 0.8 });
      else built.value = 1;
      print.open(on);
    },
    /** Print a fresh steak, from the first line. */
    print() {
      stop();
      built.value = 1;
      print.clear();
      print.open(true);
    },
    /** Come apart, wait, then go back together piece by piece and start printing. */
    build(after) {
      stop();
      print.clear();
      run = gsap.timeline({ onComplete: () => (print.open(true), after?.()) })
        .to(built, { value: 0, duration: reduced ? 0.01 : 3.2, ease: 'power1.inOut', delay: 0.5 })
        .to(built, { value: 1, duration: reduced ? 0.01 : 15, ease: 'none', delay: 1.4 });
    },
    tick(t, lit) {
      time.value = t;
      print.tick(t, lit);
    },
  };
}

// ------------------------------------------------------------------ pictures on the wall
/** Photos pinned side by side. A clip shows its `poster` until it is picked up; `back` is behind it. */
export function addPictures(group, pictures) {
  const mats = [], films = [], prints = [];
  const s = { on: 0 };
  for (const { src, poster, back, x = 0, w, h } of pictures) {
    const W = w + 0.024, H = h + 0.024, print = hang(group, x, H);
    prints.push(print);
    const side = (from, still, d) => {
      if (!from) { // nothing on the back: plain paper
        const blank = new THREE.Mesh(sheet(W, H, -0.0006, true), new THREE.MeshBasicMaterial({ color: 0xe9e4d8 }));
        print.g.add(blank);
        mats.push([blank.material, 0xe9e4d8]);
        return;
      }
      const mount = new THREE.Mesh(sheet(W, H, d * 0.0006, d < 0), new THREE.MeshBasicMaterial({ color: 0xf7f4ee }));
      const first = picture(still ?? from), face = new THREE.Mesh(sheet(w, h, d * 0.0016, d < 0), new THREE.MeshBasicMaterial({ map: first.map }));
      print.g.add(mount, face);
      mats.push([mount.material, 0xf4efe4], [face.material, 0xffffff]);
      if (still) films.push({ ...picture(from), face, still: first.map });
    };
    side(src, poster, 1);
    side(back ?? null, undefined, -1);
  }
  const pins = pinUp(group, pictures.map(({ x, w, h }) => ({ x, w: w + 0.024, h: h + 0.024 })));
  return {
    open(on) {
      ease(s, on);
      films.forEach(({ film }) => (on ? (film.load(), film.run(true)) : film.run(false)));
    },
    tick(t, lit) {
      films.forEach(({ film, face, map, still }) => {
        const want = s.on > 0.5 && film.ready() ? map : still;
        if (face.material.map === want) return;
        face.material.map = want;
        face.material.needsUpdate = true; // video colours are read differently from a photo's
      });
      for (const [m, c] of mats) m.color.setHex(c).multiplyScalar((0.55 + 0.4 * s.on) * lit);
      prints.forEach((p) => p.turn(s.on));
      pins(lit, s.on);
    },
  };
}
