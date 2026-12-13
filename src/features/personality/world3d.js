// The Dark Forest of "Halo's lost light" as a real 3D world (Three.js).
//
// The camera flies along a path through a fogged forest of instanced trees, past glowing path
// stones and drifting fireflies, with bloom on everything that glows. Each scene is a station on
// the path with its own set piece:
//   0 the glowing door   1 the firefly party   2 the broken bridge
//   3 the grumpy troll   4 the storm           5 the light comes home
// and every choice plays its own reaction there: react(choice) → Promise.
//
// createWorld3D(canvas, { haloAt, onOrb, reduced, rtl, sfx, setRain }) →
//   { setScene(i) → Promise, react(choice) → Promise, start, stop, destroy }
//   haloAt(): Halo's position in canvas CSS pixels; pieces of light fly there, then onOrb().

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const WARM = new THREE.Color('#ffd79a');
const GOLD = new THREE.Color('#ffbe5c');

// where each scene happens, along the path (the camera stands ~9 units before it)
const STATIONS = [
  { x: 0, z: 0 },
  { x: -4, z: -46 },
  { x: 1, z: -92 },
  { x: -2, z: -140 },
  { x: 2, z: -188 },
  { x: 0, z: -236 },
];
const CAM_BACK = 9;
const CAM_Y = 1.75;

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function glowTexture(inner = 'rgba(255,255,255,1)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function textTexture(ch, color = '#ffe2a8') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 96px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillText(ch, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWorld3D(canvas, { haloAt, onOrb, reduced = false, rtl = false, sfx = () => {}, setRain = () => {} } = {}) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new THREE.Scene();
  const FOG = new THREE.Color('#08101f');
  scene.background = FOG.clone();
  scene.fog = new THREE.FogExp2(FOG.clone(), 0.026);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 600);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1.25, 0.55, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const glowTex = glowTexture();
  const disposables = [glowTex];
  const own = (x) => (disposables.push(x), x);

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight('#4a62a0', '#020304', 0.32);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight('#a9bdff', 0.9);
  moonLight.position.set(30, 50, -40);
  scene.add(moonLight);
  const flash = new THREE.AmbientLight('#dfe8ff', 0);
  scene.add(flash);

  // ---------- sky: stars and moon ----------
  const starGeo = own(new THREE.BufferGeometry());
  {
    const r = rng(5);
    const n = 1400;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = r() * TAU;
      const ph = Math.acos(0.15 + r() * 0.85);
      p[i * 3] = Math.sin(ph) * Math.cos(th) * 400;
      p[i * 3 + 1] = Math.cos(ph) * 400;
      p[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 400;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  }
  const starMat = own(new THREE.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const sprite = (color, size, opacity = 1, fog = false) => {
    const m = own(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog }));
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    return s;
  };
  const moon = sprite('#eef3ff', 14, 1);
  const moonHalo = sprite('#6f86c8', 110, 0.22);
  const sky = new THREE.Group();
  sky.add(moon, moonHalo);
  moon.position.set(60, 90, -250);
  moonHalo.position.copy(moon.position);
  scene.add(sky);

  // ---------- ground, path stones, trees ----------
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(260, 420)), own(new THREE.MeshStandardMaterial({ color: '#070b0a', roughness: 1 })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -130);
  scene.add(ground);

  // the path's centre line x at a given z (smooth between stations)
  const pathCurve = new THREE.CatmullRomCurve3(
    [{ x: 0, z: 30 }, ...STATIONS, { x: 0, z: -300 }].map((s) => new THREE.Vector3(s.x, 0, s.z)),
  );
  const pathPts = pathCurve.getSpacedPoints(400);
  const pathXAt = (z) => {
    let best = pathPts[0];
    for (const p of pathPts) if (Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
    return best.x;
  };

  // glowing stones along both edges of the path
  {
    const g = own(new THREE.SphereGeometry(0.045, 8, 6));
    const m = own(new THREE.MeshBasicMaterial({ color: '#7fd0ff' }));
    const n = 220;
    const inst = new THREE.InstancedMesh(g, m, n);
    const d = new THREE.Object3D();
    const r = rng(9);
    for (let i = 0; i < n; i++) {
      const p = pathCurve.getPointAt(i / n);
      const side = i % 2 ? 1 : -1;
      d.position.set(p.x + side * (1.5 + r() * 0.5), 0.05, p.z + (r() - 0.5));
      d.scale.setScalar(0.6 + r() * 0.9);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
      inst.setColorAt(i, new THREE.Color().setHSL(0.52 + r() * 0.08, 0.9, 0.5 + r() * 0.3));
    }
    scene.add(inst);
  }

  // trees: stacked cones (pines) and blob trees, instanced
  const treeSpots = [];
  {
    const pine = mergeGeometries(
      [0, 1, 2, 3].map((k) => {
        const c = new THREE.ConeGeometry(1.5 - k * 0.3, 2.2, 7);
        c.translate(0, 1.6 + k * 1.15, 0);
        return c;
      }),
    );
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 1.6, 6);
    trunk.translate(0, 0.8, 0);
    const pineGeo = own(mergeGeometries([pine, trunk]));
    const r = rng(21);
    const n = small ? 520 : 1000;
    const pineMat = own(new THREE.MeshStandardMaterial({ color: '#1d3a31', roughness: 0.9 }));
    const trees = new THREE.InstancedMesh(pineGeo, pineMat, n);
    const d = new THREE.Object3D();
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 20; tries++) {
      const z = 25 - r() * 330;
      const x = (r() - 0.5) * 150;
      const px = pathXAt(z);
      if (Math.abs(x - px) < 4 + r() * 2) continue;
      // keep each set piece's clearing open
      if (STATIONS.some((s) => Math.hypot(x - s.x, z - s.z) < 8 || (Math.abs(x - s.x) < 6 && z > s.z && z < s.z + CAM_BACK + 2))) continue;
      const sc = 0.7 + r() * 1.1;
      d.position.set(x, 0, z);
      d.rotation.set((r() - 0.5) * 0.06, r() * TAU, (r() - 0.5) * 0.06);
      d.scale.set(sc, sc * (0.8 + r() * 0.6), sc);
      d.updateMatrix();
      trees.setMatrixAt(placed, d.matrix);
      const tint = 0.6 + r() * 0.6;
      trees.setColorAt(placed, new THREE.Color('#1a3a30').multiplyScalar(tint));
      treeSpots.push(new THREE.Vector3(x, 4 * sc, z));
      placed++;
    }
    trees.count = placed;
    scene.add(trees);
    pine.dispose();
    trunk.dispose();
  }

  // ---------- fireflies everywhere (animated on the GPU) ----------
  const flyMat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTex: { value: glowTex }, uBright: { value: 1 } },
      vertexShader: `
        attribute float aPhase; attribute float aSize;
        uniform float uTime; varying float vA;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.4 + aPhase * 6.0) * 0.8;
          p.y += sin(uTime * 0.7 + aPhase * 9.0) * 0.5;
          p.z += cos(uTime * 0.3 + aPhase * 4.0) * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (220.0 / -mv.z);
          vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.2 + aPhase * 40.0), 3.0);
          vA *= smoothstep(90.0, 20.0, -mv.z);
        }`,
      fragmentShader: `
        uniform sampler2D uTex; uniform float uBright; varying float vA;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * t.a * vA * uBright * 1.6, t.a * vA);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  {
    const n = small ? 500 : 900;
    const r = rng(33);
    const p = new Float32Array(n * 3);
    const ph = new Float32Array(n);
    const sz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const z = 20 - r() * 300;
      p[i * 3] = pathXAt(z) + (r() - 0.5) * 40;
      p[i * 3 + 1] = 0.4 + r() * 5;
      p[i * 3 + 2] = z;
      ph[i] = r();
      sz[i] = 0.5 + r() * 1.1;
    }
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    scene.add(new THREE.Points(g, flyMat));
  }

  // ground mist: big soft sprites drifting low
  const mist = [];
  {
    const r = rng(44);
    for (let i = 0; i < 40; i++) {
      const s = sprite('#6f86b8', 14 + r() * 10, 0.045, true);
      const z = 10 - r() * 290;
      s.position.set(pathXAt(z) + (r() - 0.5) * 24, 0.6 + r(), z);
      s.userData = { x0: s.position.x, ph: r() * TAU };
      scene.add(s);
      mist.push(s);
    }
  }

  // ---------- tiny animation system ----------
  let active = [];
  const anim = (ms, fn, e = ease) =>
    new Promise((res) => {
      if (reduced) ms = Math.min(ms, 1);
      active.push({ t0: performance.now(), ms, fn, e, res });
    });
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
  const lerp = (a, b, k) => a + (b - a) * k;

  // camera: travels between stations; reactions add offsets on top
  const cam = { u: 0, from: 0, to: 0, off: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0 };
  const camPos = (i) => new THREE.Vector3(STATIONS[i].x, CAM_Y, STATIONS[i].z + CAM_BACK);
  const lookShift = rtl ? 0.9 : -0.9; // keep the set piece away from Halo's corner
  const lookAt = (i) => new THREE.Vector3(STATIONS[i].x + lookShift, 1.5, STATIONS[i].z);
  const camCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, CAM_Y, 24), ...STATIONS.map((_, i) => camPos(i))]);
  const camU = (i) => (i + 1) / STATIONS.length;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  function placeCamera(now) {
    const u = clamp01(cam.u);
    const p = camCurve.getPoint(u);
    // look ahead down the path while travelling, and at the set piece near a station
    const f = u * STATIONS.length - 1;
    const near = f < 0 ? 0 : Math.min(STATIONS.length - 1, Math.round(f));
    const w = f < 0 ? 1 : 1 - clamp01((Math.abs(f - Math.round(f)) - 0.05) * 5);
    const ahead = camCurve.getPoint(Math.min(1, u + 0.04));
    ahead.y = 1.5;
    if (u > 0.985) ahead.copy(lookAt(STATIONS.length - 1));
    const look = ahead.lerp(lookAt(near), ease(w));
    camera.position.copy(p).add(cam.off);
    pointer.x += (pointer.tx - pointer.x) * 0.04;
    pointer.y += (pointer.ty - pointer.y) * 0.04;
    camera.position.x += pointer.x * 0.35 + Math.sin(now / 2400) * 0.06;
    camera.position.y += pointer.y * 0.2 + Math.sin(now / 1900) * 0.05;
    if (cam.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * cam.shake;
      camera.position.y += (Math.random() - 0.5) * cam.shake;
      cam.shake *= 0.9;
    }
    camera.lookAt(look.add(cam.look));
  }

  // pieces of light flying to Halo
  const orbs = [];
  function haloWorld(depth = 3) {
    const h = haloAt?.();
    const W = canvas.clientWidth || 1;
    const H = canvas.clientHeight || 1;
    const v = new THREE.Vector3(h ? (h.x / W) * 2 - 1 : -0.7, h ? -(h.y / H) * 2 + 1 : -0.6, 0.5).unproject(camera);
    return camera.position.clone().add(v.sub(camera.position).normalize().multiplyScalar(depth));
  }
  function flyToHalo(from, ms = 1300) {
    const s = sprite('#ffffff', 0.9, 1);
    const g = sprite('#ffd79a', 2.4, 0.6);
    s.add(g);
    g.scale.setScalar(2.6);
    s.position.copy(from);
    scene.add(s);
    sfx('whoosh');
    const start = from.clone();
    return new Promise((res) => {
      orbs.push({ s, start, t0: performance.now(), ms: reduced ? 1 : ms, res });
    });
  }

  // ---------- set pieces ----------
  const sets = [];
  const at = (i, x, y, z) => new THREE.Vector3(STATIONS[i].x + x, y, STATIONS[i].z + z);
  const stdMat = (color, extra = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));

  // 0 — the glowing door
  sets[0] = (() => {
    const g = new THREE.Group();
    g.position.copy(at(0, 0.5, 0, 0));
    const stone = stdMat('#2a2620', { emissive: '#3b2a12', emissiveIntensity: 0.25 });
    const postGeo = own(new THREE.BoxGeometry(0.32, 3, 0.4));
    for (const sx of [-0.95, 0.95]) {
      const post = new THREE.Mesh(postGeo, stone);
      post.position.set(sx, 1.5, 0);
      g.add(post);
    }
    const arch = new THREE.Mesh(own(new THREE.TorusGeometry(0.95, 0.17, 10, 28, Math.PI)), stone);
    arch.position.set(0, 3, 0);
    g.add(arch);
    // the light inside the doorway
    const shape = new THREE.Shape();
    shape.moveTo(-0.8, 0);
    shape.lineTo(-0.8, 3);
    shape.absarc(0, 3, 0.8, Math.PI, 0, true);
    shape.lineTo(0.8, 0);
    const lightMat = own(new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(0.5), side: THREE.DoubleSide }));
    const doorway = new THREE.Mesh(own(new THREE.ShapeGeometry(shape, 20)), lightMat);
    doorway.position.z = -0.12;
    g.add(doorway);
    // the door panel, hinged on its left edge
    const hinge = new THREE.Group();
    hinge.position.set(-0.8, 0, 0.02);
    const pShape = new THREE.Shape();
    pShape.moveTo(0, 0);
    pShape.lineTo(0, 3);
    pShape.absarc(0.8, 3, 0.8, Math.PI, 0, true);
    pShape.lineTo(1.6, 0);
    const panelGeo = own(new THREE.ExtrudeGeometry(pShape, { depth: 0.1, bevelEnabled: false, curveSegments: 16 }));
    const panel = new THREE.Mesh(panelGeo, stdMat('#2b1a0e', { emissive: '#120800' }));
    hinge.add(panel);
    const knob = new THREE.Mesh(own(new THREE.SphereGeometry(0.07, 10, 8)), own(new THREE.MeshBasicMaterial({ color: '#ffcf7a' })));
    knob.position.set(1.35, 1.4, 0.14);
    hinge.add(knob);
    g.add(hinge);
    // carved runes around the frame
    const runeMat = [];
    const runeChars = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ'];
    runeChars.forEach((ch, i) => {
      const tex = own(textTexture(ch));
      const m = own(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
      runeMat.push(m);
      const s = new THREE.Sprite(m);
      s.scale.setScalar(0.34);
      const a = i < 4 ? null : ((i - 4) / 5) * Math.PI;
      if (a === null) s.position.set(i < 2 ? -0.95 : 0.95, 0.7 + (i % 2) * 1.2, 0.24);
      else s.position.set(Math.cos(Math.PI - a) * 0.95, 3 + Math.sin(Math.PI - a) * 0.95, 0.24);
      g.add(s);
    });
    const glow = sprite('#ffd79a', 7, 0.45, true);
    glow.position.set(0, 1.8, -0.4);
    g.add(glow);
    const pl = new THREE.PointLight('#ffcf8a', 6, 14, 1.6);
    pl.position.set(0, 1.6, 1);
    g.add(pl);
    const piece = sprite('#ffffff', 0.8, 0);
    piece.position.set(0, 1.5, -0.3);
    g.add(piece);
    scene.add(g);
    let openK = 0;
    const setOpen = (k) => {
      openK = k;
      hinge.rotation.y = -k * 1.95;
      lightMat.color.copy(WARM).multiplyScalar(0.5 + k * 1.1);
      glow.material.opacity = 0.45 + k * 0.25;
      glow.scale.setScalar(7 + k * 3);
      pl.intensity = 6 + k * 9;
      piece.material.opacity = k;
    };
    return {
      group: g,
      update(t) {
        if (openK < 0.05) lightMat.color.copy(WARM).multiplyScalar(0.5 + Math.sin(t / 600) * 0.12);
        piece.position.y = 1.5 + Math.sin(t / 500) * 0.1;
      },
      reset() {
        setOpen(0);
        runeMat.forEach((m) => (m.opacity = 0.12));
      },
      lightFrom: () => piece.getWorldPosition(new THREE.Vector3()),
      async react(c) {
        if (c === 0) {
          sfx('creak');
          sfx('whoosh', 0.15);
          anim(700, (k) => cam.off.set(0, 0, -k * 2.5), easeOut);
          await anim(650, setOpen, back);
          cam.shake = 0.12;
          await wait(500);
        } else if (c === 1) {
          await anim(1400, (k) => {
            cam.off.set(k * 0.6, -k * 0.3, -k * 4.5);
          });
          for (let i = 0; i < runeMat.length; i++) {
            sfx('rune', 0, i);
            const m = runeMat[i];
            anim(400, (k) => (m.opacity = 0.12 + k * 0.88));
            await wait(260);
          }
          await wait(400);
          sfx('creakLong');
          await anim(2200, setOpen);
          await anim(900, (k) => cam.off.set(0.6 * (1 - k), -0.3 * (1 - k), -4.5 + k * 2));
        } else if (c === 2) {
          // turn away to the old path; the door rolls a light out from under itself
          await anim(1300, (k) => cam.look.set(-k * 5, 0, 0));
          sfx('sigh');
          await anim(900, (k) => (lightMat.color.copy(WARM).multiplyScalar(0.5 + Math.sin(k * Math.PI) * 1.2)));
          piece.position.set(0, 0.25, 0.4);
          piece.material.opacity = 1;
          sfx('chime');
          await anim(1600, (k) => {
            piece.position.set(-k * 3.2, 0.25 + Math.abs(Math.sin(k * 9)) * 0.25 * (1 - k), 0.4 + k * 4);
          });
          await anim(700, (k) => cam.look.set(-5 + k * 3.5, 0, 0));
        } else {
          // Halo hesitates (Quest animates it), then knocks; the door creaks open slowly
          await wait(2200);
          sfx('knock');
          await wait(700);
          sfx('creakLong');
          await anim(2400, (k) => setOpen(k * 0.75));
        }
      },
    };
  })();

  // 1 — the firefly party
  sets[1] = (() => {
    const g = new THREE.Group();
    g.position.copy(at(1, 0.5, 0, 0));
    const r = rng(77);
    // glowing mushrooms in a ring
    const capCols = ['#6ef3ff', '#ff8ad8', '#9dff9a', '#ffd36e'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + r() * 0.3;
      const rad = 2.6 + r() * 1.2;
      const m = new THREE.Group();
      const h = 0.4 + r() * 0.5;
      const stem = new THREE.Mesh(own(new THREE.CylinderGeometry(0.06, 0.09, h, 8)), stdMat('#d9d0c0'));
      stem.position.y = h / 2;
      const col = capCols[i % capCols.length];
      const cap = new THREE.Mesh(own(new THREE.SphereGeometry(0.24 + r() * 0.12, 14, 8, 0, TAU, 0, Math.PI / 2)), own(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4 })));
      cap.position.y = h;
      m.add(stem, cap);
      m.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      g.add(m);
    }
    // the swarm
    const n = small ? 160 : 260;
    const flies = [];
    for (let i = 0; i < n; i++) {
      const s = sprite(i % 5 ? '#ffc86a' : '#fff1c9', 0.28 + r() * 0.2, 1);
      flies.push({ s, a: r() * TAU, rad: 0.6 + r() * 2.6, y: 0.6 + r() * 2.8, v: (0.4 + r() * 0.9) * (r() > 0.5 ? 1 : -1), ph: r() * TAU });
      g.add(s);
    }
    const carrier = sprite('#ffffff', 0.9, 1);
    const carrierGlow = sprite('#ffbe5c', 2.6, 0.7);
    carrier.add(carrierGlow);
    carrierGlow.scale.setScalar(2.4);
    g.add(carrier);
    const pl = new THREE.PointLight('#ffb84d', 10, 16, 1.5);
    pl.position.set(0, 2, 0);
    g.add(pl);
    scene.add(g);
    const st = { spin: 1, radius: 1, bright: 1, center: new THREE.Vector3(), carrier: null };
    return {
      group: g,
      update(t, dt) {
        for (const f of flies) {
          f.a += dt * f.v * st.spin;
          const rad = f.rad * st.radius;
          f.s.position.set(st.center.x + Math.cos(f.a) * rad, f.y + Math.sin(t / 400 + f.ph) * 0.2 + st.center.y, st.center.z + Math.sin(f.a) * rad);
          f.s.material.opacity = st.bright * (0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t / 180 + f.ph * 5), 2));
        }
        if (!st.carrier) {
          const a = t / 900;
          carrier.position.set(Math.sin(a) * 1.8, 2 + Math.sin(a * 2) * 0.5, Math.cos(a) * 0.8);
        }
        pl.intensity = 10 * st.bright;
      },
      reset() {
        Object.assign(st, { spin: 1, radius: 1, bright: 1, carrier: null });
        st.center.set(0, 0, 0);
        carrier.visible = true;
      },
      lightFrom: () => carrier.getWorldPosition(new THREE.Vector3()),
      async react(c) {
        st.carrier = true;
        const p0 = carrier.position.clone();
        if (c === 0) {
          sfx('cheer');
          const toCam = g.worldToLocal(camera.position.clone()).multiplyScalar(0.55);
          await anim(1600, (k) => {
            st.spin = 1 + k * 5;
            st.radius = 1 - k * 0.35;
            st.center.copy(toCam).multiplyScalar(k);
            st.center.y = -0.6 * k;
            carrier.position.lerpVectors(p0, toCam, k);
          });
          sfx('cheer', 0.2);
          await wait(900);
          anim(1500, (k) => {
            st.spin = 6 - k * 5;
            st.radius = 0.65 + k * 0.35;
            st.center.copy(toCam).multiplyScalar(1 - k);
          });
        } else if (c === 1) {
          anim(1200, (k) => (st.bright = 1 - k * 0.7));
          await anim(1600, (k) => cam.off.set(-k * 2.4, -k * 0.4, -k * 3));
          const near = new THREE.Vector3(-2.2, 0.9, 3.4);
          await anim(1800, (k) => carrier.position.lerpVectors(p0, near, k));
          // a tiny bow
          sfx('chime');
          await anim(700, (k) => (carrier.position.y = near.y - Math.sin(k * Math.PI) * 0.35));
          await anim(900, (k) => cam.off.set(-2.4 * (1 - k), -0.4 * (1 - k), -3 * (1 - k)));
          anim(1000, (k) => (st.bright = 0.3 + k * 0.7));
        } else if (c === 2) {
          await anim(2200, (k) => {
            st.bright = 1 - k * 0.6;
            st.spin = 1 - k * 0.8;
          });
          const near = g.worldToLocal(camera.position.clone()).multiplyScalar(0.5);
          await anim(3000, (k) => carrier.position.lerpVectors(p0, near, k), (k) => k * k * (3 - 2 * k));
          anim(1200, (k) => {
            st.bright = 0.4 + k * 0.6;
            st.spin = 0.2 + k * 0.8;
          });
        } else {
          const near = g.worldToLocal(camera.position.clone()).multiplyScalar(0.45);
          sfx('chime');
          await anim(900, (k) => carrier.position.lerpVectors(p0, near, k), easeOut);
          anim(1400, (k) => cam.off.set(0, 0, -k * 2));
        }
        carrier.visible = false;
      },
      fromOverride: () => carrier.getWorldPosition(new THREE.Vector3()),
    };
  })();

  // 2 — the broken bridge, across a ravine on the path
  sets[2] = (() => {
    const g = new THREE.Group();
    const S = STATIONS[2];
    g.position.set(S.x, 0, S.z);
    // the ravine: a black gap with mist rising from it
    const gap = new THREE.Mesh(own(new THREE.PlaneGeometry(60, 9)), own(new THREE.MeshBasicMaterial({ color: '#000000' })));
    gap.rotation.x = -Math.PI / 2;
    gap.position.set(0, 0.02, -4.5);
    g.add(gap);
    for (let i = 0; i < 10; i++) {
      const m = sprite('#7f9cff', 6 + Math.random() * 5, 0.08, true);
      m.position.set((i - 5) * 5, -0.5, -4.5 + (Math.random() - 0.5) * 4);
      g.add(m);
    }
    const wood = stdMat('#5a3d22', { emissive: '#000000' });
    const planks = [];
    const n = 14;
    const missing = new Set([3, 4, 7, 9, 10]);
    const plankGeo = own(new THREE.BoxGeometry(1.7, 0.08, 0.42));
    const sagAt = (k) => -Math.sin(k * Math.PI) * 0.45;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const gone = missing.has(i);
      const m = new THREE.Mesh(plankGeo, gone ? own(new THREE.MeshStandardMaterial({ color: '#ffd79a', emissive: '#ffbe5c', emissiveIntensity: 2, transparent: true, opacity: 0 })) : wood.clone());
      if (!gone) disposables.push(m.material);
      m.position.set(0, 0.1 + sagAt(k), -k * 9);
      m.rotation.z = (Math.random() - 0.5) * 0.06;
      m.userData = { gone, k };
      planks.push(m);
      g.add(m);
    }
    // ropes
    const ropeMat = own(new THREE.LineBasicMaterial({ color: '#b08a5a' }));
    for (const sx of [-0.9, 0.9]) {
      const pts = [];
      for (let i = 0; i <= 20; i++) pts.push(new THREE.Vector3(sx, 0.95 + sagAt(i / 20) * 0.8, -(i / 20) * 9));
      g.add(new THREE.Line(own(new THREE.BufferGeometry().setFromPoints(pts)), ropeMat));
      for (const z of [0, -9]) {
        const post = new THREE.Mesh(own(new THREE.CylinderGeometry(0.07, 0.09, 1.2, 6)), wood);
        post.position.set(sx, 0.6, z);
        g.add(post);
      }
    }
    const piece = sprite('#ffffff', 0.9, 1);
    piece.position.set(0, 1.2, -11);
    const pieceGlow = sprite('#ffd79a', 3, 0.6);
    piece.add(pieceGlow);
    pieceGlow.scale.setScalar(3);
    g.add(piece);
    // the vine swing and the owl (hidden until needed)
    const vineCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-6, 7, 2), new THREE.Vector3(-1, 1, -4), new THREE.Vector3(4, 7, -11));
    const vineGeo = own(new THREE.TubeGeometry(vineCurve, 60, 0.05, 6, false));
    const vine = new THREE.Mesh(vineGeo, own(new THREE.MeshBasicMaterial({ color: '#9dffb0' })));
    vineGeo.setDrawRange(0, 0);
    g.add(vine);
    const owl = new THREE.Group();
    const owlMat = stdMat('#6b5440');
    owl.add(new THREE.Mesh(own(new THREE.SphereGeometry(0.45, 14, 10)), owlMat));
    const eyeM = own(new THREE.MeshBasicMaterial({ color: '#ffe066' }));
    for (const sx of [-0.16, 0.16]) {
      const e = new THREE.Mesh(own(new THREE.SphereGeometry(0.09, 8, 6)), eyeM);
      e.position.set(sx, 0.12, 0.38);
      owl.add(e);
    }
    const wings = [-1, 1].map((sd) => {
      const w = new THREE.Mesh(own(new THREE.BoxGeometry(0.9, 0.05, 0.4)), owlMat);
      w.geometry.translate(sd * 0.45, 0, 0);
      w.position.x = sd * 0.3;
      owl.add(w);
      return w;
    });
    owl.visible = false;
    g.add(owl);
    scene.add(g);
    let flap = 0;
    return {
      group: g,
      update(t) {
        piece.position.y = 1.2 + Math.sin(t / 500) * 0.12;
        if (owl.visible) {
          flap += 0.35;
          wings[0].rotation.z = Math.sin(flap) * 0.7;
          wings[1].rotation.z = -Math.sin(flap) * 0.7;
        }
      },
      reset() {
        planks.forEach((p) => {
          if (p.userData.gone) p.material.opacity = 0;
          else p.material.emissive.set('#000000');
        });
        vineGeo.setDrawRange(0, 0);
        owl.visible = false;
        piece.visible = true;
      },
      lightFrom: () => piece.getWorldPosition(new THREE.Vector3()),
      async react(c) {
        const toLocal = (k, y = CAM_Y) => new THREE.Vector3(0, y, CAM_BACK - k * (CAM_BACK + 10));
        const camAt = (v) => cam.off.copy(g.localToWorld(v.clone()).sub(camPos(2)));
        if (c === 0) {
          for (let i = 0; i < planks.length; i++) {
            const p = planks[i];
            sfx('tap');
            if (p.userData.gone) anim(500, (k) => (p.material.opacity = k));
            else anim(500, (k) => p.material.emissive.setRGB(0.45 * Math.sin(k * Math.PI) + 0.12 * k, 0.28 * Math.sin(k * Math.PI) + 0.07 * k, 0.05 * k));
            anim(330, (k) => camAt(toLocal(((i + k) / planks.length) * 0.85, CAM_Y + Math.abs(Math.sin(k * Math.PI)) * 0.06)));
            await wait(330);
          }
        } else if (c === 1) {
          await anim(500, (k) => camAt(toLocal(k * 0.12, CAM_Y - k * 0.3)));
          sfx('whoosh');
          sfx('boing');
          await anim(1300, (k) => camAt(toLocal(0.12 + k * 0.75, CAM_Y - 0.3 + Math.sin(k * Math.PI) * 3.2)), (k) => k);
          sfx('thud');
          cam.shake = 0.35;
          await wait(600);
        } else if (c === 2) {
          sfx('rustle');
          await anim(1400, (k) => vineGeo.setDrawRange(0, Math.floor(vineGeo.index.count * k)));
          sfx('whee', 0.2);
          await anim(1800, (k) => {
            const p = vineCurve.getPoint(0.25 + k * 0.6);
            camAt(new THREE.Vector3(p.x * 0.6, Math.max(1.2, p.y - 2.4), p.z + 2));
          });
        } else {
          owl.visible = true;
          sfx('hoot');
          sfx('flap', 0.5);
          const o0 = new THREE.Vector3(8, 9, -6);
          const o1 = new THREE.Vector3(0, 3.2, CAM_BACK - 3);
          await anim(1500, (k) => {
            owl.position.lerpVectors(o0, o1, k);
            owl.lookAt(g.localToWorld(new THREE.Vector3(0, 2, CAM_BACK + 4)));
          });
          sfx('flap');
          await anim(2200, (k) => {
            camAt(toLocal(k * 0.85, CAM_Y + Math.sin(k * Math.PI) * 4));
            owl.position.copy(toLocal(k * 0.85, CAM_Y + Math.sin(k * Math.PI) * 4 + 1.4));
          });
          owl.visible = false;
        }
        cam.landed = true;
      },
    };
  })();

  // 3 — the grumpy troll on a pile of light
  sets[3] = (() => {
    const g = new THREE.Group();
    g.position.copy(at(3, 0.6, 0, 0));
    const skin = stdMat('#4b6b52', { roughness: 0.9 });
    const body = new THREE.Mesh(own(new THREE.SphereGeometry(1.3, 24, 18)), skin);
    body.scale.set(1, 1.05, 0.85);
    body.position.y = 1.4;
    const head = new THREE.Group();
    head.position.y = 3.1;
    const skull = new THREE.Mesh(own(new THREE.SphereGeometry(0.8, 24, 18)), skin);
    const nose = new THREE.Mesh(own(new THREE.SphereGeometry(0.2, 12, 10)), skin);
    nose.position.set(0, -0.05, 0.78);
    head.add(skull, nose);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(own(new THREE.ConeGeometry(0.2, 0.6, 8)), skin);
      ear.position.set(sx * 0.82, 0.25, 0);
      ear.rotation.z = -sx * 1.1;
      head.add(ear);
    }
    const eyeMat = own(new THREE.MeshBasicMaterial({ color: '#ffd26a' }));
    const eyes = [-1, 1].map((sx) => {
      const e = new THREE.Mesh(own(new THREE.SphereGeometry(0.1, 12, 10)), eyeMat);
      e.position.set(sx * 0.28, 0.18, 0.72);
      head.add(e);
      return e;
    });
    const browMat = stdMat('#20301f');
    const brows = [-1, 1].map((sx) => {
      const b = new THREE.Mesh(own(new THREE.BoxGeometry(0.34, 0.07, 0.07)), browMat);
      b.position.set(sx * 0.28, 0.36, 0.74);
      b.userData.sx = sx;
      head.add(b);
      return b;
    });
    const mouth = new THREE.Mesh(own(new THREE.TorusGeometry(0.22, 0.035, 8, 20, Math.PI)), own(new THREE.MeshBasicMaterial({ color: '#1a1410' })));
    mouth.position.set(0, -0.32, 0.74);
    head.add(mouth);
    const blush = [-1, 1].map((sx) => {
      const b = sprite('#ff7aa8', 0.5, 0, false);
      b.position.set(sx * 0.48, -0.08, 0.7);
      head.add(b);
      return b;
    });
    const arms = [-1, 1].map((sx) => {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 1.15, 2.1, 0);
      const arm = new THREE.Mesh(own(new THREE.CapsuleGeometry(0.22, 0.9, 6, 10)), skin);
      arm.position.y = -0.55;
      pivot.add(arm);
      pivot.rotation.z = sx * 0.35;
      g.add(pivot);
      return pivot;
    });
    g.add(body, head);
    // the pile of light he sits on
    const pile = [];
    for (let i = 0; i < 14; i++) {
      const s = sprite(i % 3 ? '#ffffff' : '#ffd79a', 0.55 + Math.random() * 0.4, 0.9);
      s.position.set((Math.random() - 0.5) * 2.6, 0.25 + Math.random() * 0.4, 0.6 + Math.random() * 0.6);
      pile.push(s);
      g.add(s);
    }
    const qMarks = [0, 1, 2].map((i) => {
      const m = own(new THREE.SpriteMaterial({ map: own(textTexture('?', '#ffffff')), transparent: true, opacity: 0, depthWrite: false }));
      const s = new THREE.Sprite(m);
      s.scale.setScalar(0.6);
      s.position.set(-0.6 + i * 0.6, 4.4 + i * 0.2, 0);
      g.add(s);
      return s;
    });
    const hearts = [0, 1, 2, 3].map((i) => {
      const m = own(new THREE.SpriteMaterial({ map: own(textTexture('♥', '#ff8ab4')), transparent: true, opacity: 0, depthWrite: false }));
      const s = new THREE.Sprite(m);
      s.scale.setScalar(0.5);
      s.position.set(-0.8 + i * 0.5, 4, 0.4);
      g.add(s);
      return s;
    });
    const sandwich = new THREE.Mesh(own(new THREE.BoxGeometry(0.5, 0.18, 0.4)), stdMat('#e0b46a', { emissive: '#3a2400' }));
    sandwich.visible = false;
    g.add(sandwich);
    const rim = new THREE.PointLight('#9fd6ff', 8, 10, 1.6);
    rim.position.set(-2, 4, 2.5);
    g.add(rim);
    const pl = new THREE.PointLight('#ffd79a', 6, 8, 1.6);
    pl.position.set(0, 0.8, 2);
    g.add(pl);
    scene.add(g);
    const st = { smile: 0, soft: 0, nod: 0, shake: 0, scratch: 0, lean: 0, slump: 0 };
    let blinkAt = 0;
    return {
      group: g,
      update(t) {
        body.scale.y = 1.05 + Math.sin(t / 900) * 0.02;
        // face: frown → smile
        mouth.rotation.z = st.smile > 0.5 ? Math.PI : 0;
        mouth.position.y = st.smile > 0.5 ? -0.2 : -0.32;
        const blink = t > blinkAt && t < blinkAt + 140;
        if (t > blinkAt + 4000) blinkAt = t + Math.random() * 1500;
        eyes.forEach((e) => (e.scale.y = blink ? 0.15 : st.smile > 0.5 ? 0.45 : 1 - st.soft * 0.1));
        brows.forEach((b) => {
          b.rotation.z = b.userData.sx * (0.45 * (1 - st.smile) * (1 - st.soft) - 0.25 * st.soft);
          b.position.y = 0.36 + st.soft * 0.08;
        });
        blush.forEach((b) => (b.material.opacity = st.soft * 0.7));
        head.rotation.x = Math.sin(st.nod * Math.PI * 4) * 0.18 + st.lean * 0.25 + st.slump * 0.2;
        head.rotation.y = Math.sin(st.shake * Math.PI * 6) * 0.35;
        arms[1].rotation.z = 0.35 - st.scratch * 2.6;
        arms[1].rotation.x = -st.scratch * 0.3;
        g.rotation.x = st.lean * 0.18;
        g.scale.y = 1 - st.slump * 0.08;
        pile.forEach((s, i) => (s.material.opacity = (s.visible ? 0.75 : 0) + 0.2 * Math.sin(t / 300 + i)));
      },
      reset() {
        Object.keys(st).forEach((k) => (st[k] = 0));
        pile.forEach((s) => (s.visible = true));
        qMarks.forEach((q) => (q.material.opacity = 0));
        hearts.forEach((h) => (h.material.opacity = 0));
      },
      lightFrom: () => g.localToWorld(new THREE.Vector3(0, 0.6, 1)),
      async react(c) {
        const give = async (count) => {
          for (let i = 0; i < count; i++) pile[i].visible = false;
        };
        if (c === 0) {
          sandwich.visible = true;
          const p0 = g.worldToLocal(camera.position.clone().add(new THREE.Vector3(0, -0.8, -1.5)));
          const p1 = new THREE.Vector3(0, 2.7, 0.9);
          sfx('whoosh');
          await anim(1100, (k) => sandwich.position.lerpVectors(p0, p1, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 1.2, 0)));
          sandwich.visible = false;
          sfx('munch');
          await anim(900, (k) => (st.nod = k * 0.5));
          await wait(300);
          sfx('laughLow');
          await anim(500, (k) => (st.smile = k));
          await give(14);
          await wait(500);
        } else if (c === 1) {
          sfx('grumble');
          await anim(1400, (k) => (st.shake = k));
          sfx('sigh');
          await wait(500);
          sfx('laughLow');
          await anim(500, (k) => (st.smile = k));
          await anim(900, (k) => (st.nod = k));
          await give(7);
        } else if (c === 2) {
          sfx('hmm');
          await anim(700, (k) => (st.scratch = k));
          for (let i = 0; i < 3; i++) {
            const q = qMarks[i];
            anim(500, (k) => (q.material.opacity = k));
            await anim(500, (k) => (st.scratch = 1 - Math.sin(k * Math.PI) * 0.25));
          }
          sfx('womp');
          anim(600, (k) => qMarks.forEach((q) => (q.material.opacity = 1 - k)));
          await anim(800, (k) => {
            st.scratch = 1 - k;
            st.slump = k;
          });
          await give(14);
        } else {
          sfx('warm');
          await anim(1200, (k) => (st.soft = k));
          await anim(900, (k) => (st.lean = Math.sin(k * Math.PI) * 1));
          hearts.forEach((h, i) => anim(1400, (k) => {
            h.material.opacity = Math.sin(k * Math.PI);
            h.position.y = 4 + k * 1.2 + i * 0.1;
          }));
          await anim(600, (k) => (st.smile = k));
          await give(14);
          await wait(800);
        }
      },
    };
  })();

  // 4 — the storm (rain follows the camera)
  sets[4] = (() => {
    const g = new THREE.Group();
    g.position.copy(at(4, 0, 0, 0));
    const n = small ? 900 : 1700;
    const pos = new Float32Array(n * 6);
    const r = rng(55);
    const drops = [];
    for (let i = 0; i < n; i++) drops.push({ x: (r() - 0.5) * 30, y: r() * 16, z: (r() - 0.5) * 30 - 6, v: 14 + r() * 8 });
    const rainGeo = own(new THREE.BufferGeometry());
    rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rainMat = own(new THREE.LineBasicMaterial({ color: '#a9c1ff', transparent: true, opacity: 0, fog: false }));
    const rain = new THREE.LineSegments(rainGeo, rainMat);
    rain.frustumCulled = false;
    scene.add(rain);
    // clouds: dark blobs high above, lit from inside on the happy ending
    const clouds = [];
    for (let i = 0; i < 14; i++) {
      const m = own(new THREE.SpriteMaterial({ map: glowTex, color: '#20242e', transparent: true, opacity: 0, depthWrite: false, fog: false }));
      const s = new THREE.Sprite(m);
      s.scale.set(26 + r() * 18, 12 + r() * 6, 1);
      s.position.set((r() - 0.5) * 60, 14 + r() * 8, -10 - r() * 30);
      s.userData = { x0: s.position.x };
      g.add(s);
      clouds.push(s);
    }
    // a cave for "keep moving"
    const cave = new THREE.Group();
    const dome = new THREE.Mesh(own(new THREE.SphereGeometry(3.4, 24, 16, 0, TAU, 0, Math.PI / 2)), stdMat('#262a2e', { side: THREE.DoubleSide }));
    dome.scale.set(1.2, 0.9, 1.6);
    // the cave mouth: a dark opening with warm light glowing deep inside
    const mouthHole = new THREE.Mesh(own(new THREE.CircleGeometry(1.6, 24, 0, Math.PI)), own(new THREE.MeshBasicMaterial({ color: '#050302' })));
    mouthHole.position.set(0, 0.02, 5.4);
    const caveGlow = sprite('#ffb35c', 4, 0, true);
    caveGlow.position.set(0, 0.9, 5.2);
    cave.add(dome, mouthHole, caveGlow);
    cave.visible = false;
    const caveLight = new THREE.PointLight('#ffb35c', 0, 12, 1.4);
    caveLight.position.set(0, 1.5, 4);
    cave.add(caveLight);
    cave.position.set(-1, 0, -9);
    g.add(cave);
    const bolt = new THREE.Line(own(new THREE.BufferGeometry()), own(new THREE.LineBasicMaterial({ color: '#eaf0ff', transparent: true, opacity: 0, fog: false })));
    g.add(bolt);
    scene.add(g);
    const st = { on: false, rain: 0, clouds: 0, warm: 0, drift: 0, lightning: false, nextBolt: 0 };
    return {
      group: g,
      update(t, dt) {
        rain.visible = st.rain > 0.01;
        if (rain.visible) {
          const cp = camera.position;
          for (let i = 0; i < n; i++) {
            const d = drops[i];
            d.y -= d.v * dt;
            if (d.y < 0) d.y += 16;
            const x = cp.x + d.x - st.drift * 14;
            const z = cp.z + d.z;
            const j = i * 6;
            pos[j] = x;
            pos[j + 1] = d.y;
            pos[j + 2] = z;
            pos[j + 3] = x - 0.12;
            pos[j + 4] = d.y + 0.7;
            pos[j + 5] = z;
          }
          rainGeo.attributes.position.needsUpdate = true;
          rainMat.opacity = 0.45 * st.rain;
        }
        clouds.forEach((c, i) => {
          c.material.opacity = st.clouds * 0.95;
          c.material.color.setRGB(0.13 + st.warm * 0.8, 0.14 + st.warm * 0.6, 0.18 + st.warm * 0.3);
          c.position.x = c.userData.x0 + st.drift * 80 + Math.sin(t / 5000 + i) * 2;
        });
        if (st.lightning && t > st.nextBolt) {
          st.nextBolt = t + 2600 + Math.random() * 2600;
          const pts = [];
          let x = (Math.random() - 0.5) * 16;
          for (let y = 22; y > 0; y -= 2.2) {
            x += (Math.random() - 0.5) * 2.4;
            pts.push(new THREE.Vector3(x, y, -16));
          }
          bolt.geometry.setFromPoints(pts);
          bolt.material.opacity = 1;
          flash.intensity = 3.2;
          sfx('thunder', 0.2 + Math.random() * 0.4);
        }
        bolt.material.opacity *= 0.86;
        flash.intensity *= 0.86;
        // dim the sky during the storm
        starMat.opacity = 0.85 * (1 - st.clouds) + (st.stars || 0) * 0.85;
        moon.material.opacity = 1 - st.clouds * 0.95;
        moonHalo.material.opacity = 0.35 * (1 - st.clouds * 0.9);
      },
      enter() {
        Object.assign(st, { on: true, lightning: !reduced, nextBolt: performance.now() + 1500, warm: 0, drift: 0, stars: 0 });
        anim(2000, (k) => {
          st.rain = k;
          st.clouds = k;
        });
        caveLight.intensity = 0;
      },
      leave() {
        st.lightning = false;
        anim(1500, (k) => {
          st.rain *= 1 - k;
          st.clouds *= 1 - k;
        });
        setRain(0, 1.5);
      },
      reset() {
        caveLight.intensity = 0;
        caveGlow.material.opacity = 0;
        cave.visible = false;
      },
      lightFrom: () => (cave.visible ? caveGlow.getWorldPosition(new THREE.Vector3()) : g.localToWorld(new THREE.Vector3(1.5, 6, -10))),
      async react(c) {
        st.lightning = false;
        if (c === 0) {
          sfx('chime');
          setRain(0, 2);
          await anim(2400, (k) => {
            st.warm = Math.sin(k * Math.PI) * 0.6;
            st.rain = 1 - k;
            st.clouds = 1 - k * 0.9;
          });
        } else if (c === 1) {
          cave.visible = true;
          await anim(3200, (k) => {
            cam.off.set(-k * 1, 0, -k * 9);
            caveLight.intensity = k * 14;
            caveGlow.material.opacity = 0.2 + k * 0.8;
            st.rain = 1 - k * 0.7;
          });
          setRain(0, 1);
          sfx('warm');
          await wait(400);
        } else if (c === 2) {
          sfx('thunder', 0, 0.4);
          setRain(0, 4);
          await anim(4000, (k) => {
            st.rain = 1 - k;
            st.clouds = 1 - k;
            st.stars = k;
          });
          sfx('chime');
        } else {
          await anim(900, (k) => cam.look.set(k * 4, k * 2, 0));
          setRain(0, 2.5);
          await anim(2600, (k) => {
            st.drift = k;
            st.rain = 1 - k;
            st.clouds = 1 - k * 0.8;
          });
          await anim(800, (k) => cam.look.set(4 * (1 - k), 2 * (1 - k), 0));
        }
      },
    };
  })();

  // 5 — the light comes home
  sets[5] = (() => {
    const g = new THREE.Group();
    g.position.copy(at(5, 0, 0, 0));
    // a great old tree in the clearing
    const trunk = new THREE.Mesh(own(new THREE.CylinderGeometry(0.5, 0.9, 5, 10)), stdMat('#2a1d14'));
    trunk.position.set(6, 2.5, -10);
    g.add(trunk);
    const crown = new THREE.Mesh(own(new THREE.IcosahedronGeometry(3.2, 1)), stdMat('#1d4a38', { flatShading: true, emissive: '#06140e' }));
    crown.position.set(6, 6.2, -10);
    g.add(crown);
    // fairy lights on the great tree: they come on as the light comes home
    const fairy = [];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU;
      const y = (Math.random() - 0.3) * 2.6;
      const rr = Math.sqrt(Math.max(0, 3.3 * 3.3 - y * y)) * (0.9 + Math.random() * 0.15);
      const f = sprite(i % 4 ? '#ffd27a' : '#ffffff', 0.35 + Math.random() * 0.25, 0, true);
      f.position.set(6 + Math.cos(a) * rr, 6.2 + y, -10 + Math.sin(a) * rr);
      f.userData.ph = Math.random() * TAU;
      g.add(f);
      fairy.push(f);
    }
    const treeLight = new THREE.PointLight('#ffc773', 0, 18, 1.5);
    treeLight.position.set(6, 4, -6);
    g.add(treeLight);
    // incoming lights (stream to Halo when the scene starts)
    const streams = [];
    for (let i = 0; i < 40; i++) {
      const s = sprite(i % 3 ? '#ffc86a' : '#ffffff', 0.45, 0);
      g.add(s);
      streams.push({ s, from: new THREE.Vector3((Math.random() - 0.5) * 30, 0.5 + Math.random() * 8, -Math.random() * 20), ph: i / 40 });
    }
    // ornaments for "give it away"
    const ornaments = treeSpots
      .filter((p) => Math.abs(p.z - STATIONS[5].z) < 30)
      .slice(0, 40)
      .map((p) => {
        const s = sprite('#ffd79a', 1, 0, true);
        s.position.copy(p);
        scene.add(s);
        return s;
      });
    // fireworks
    const sparks = [];
    const fw = new THREE.Group();
    g.add(fw);
    // the jar
    const jar = new THREE.Group();
    const glass = new THREE.Mesh(own(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 20, 1, true)), own(new THREE.MeshStandardMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.25, roughness: 0.1, side: THREE.DoubleSide })));
    const lid = new THREE.Mesh(own(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 20)), stdMat('#7a5a3a'));
    lid.position.y = 0.46;
    const inJar = sprite('#ffe2a8', 0.9, 1);
    jar.add(glass, lid, inJar);
    jar.visible = false;
    g.add(jar);
    // the new star
    const newStar = sprite('#ffffff', 3, 0);
    g.add(newStar);
    scene.add(g);
    const st = { stream: 0 };
    return {
      group: g,
      update(t, dt) {
        const h = g.worldToLocal(haloWorld(4));
        streams.forEach((p) => {
          const k = ((t / 3500 + p.ph) % 1) * st.stream;
          p.s.position.lerpVectors(p.from, h, easeOut(k));
          p.s.material.opacity = st.stream * (1 - k) * 0.9;
        });
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.v.y -= 2.2 * dt;
          s.v.multiplyScalar(1 - dt * 0.9);
          s.s.position.addScaledVector(s.v, dt);
          s.life -= dt;
          s.s.material.opacity = Math.max(0, s.life / s.max);
          if (s.life <= 0) {
            fw.remove(s.s);
            s.s.material.dispose();
            sparks.splice(i, 1);
          }
        }
        if (jar.visible) inJar.material.opacity = 0.7 + Math.sin(t / 400) * 0.3;
        fairy.forEach((f) => (f.material.opacity = st.stream * (0.55 + 0.45 * Math.sin(t / 350 + f.userData.ph))));
        treeLight.intensity = st.stream * 8;
        newStar.material.rotation = t / 3000;
      },
      enter() {
        anim(2500, (k) => (st.stream = k));
      },
      reset() {
        st.stream = 0;
        jar.visible = false;
        newStar.material.opacity = 0;
        ornaments.forEach((o) => (o.material.opacity = 0));
      },
      lightFrom: () => haloWorld(4),
      async react(c) {
        const h = g.worldToLocal(haloWorld(4));
        if (c === 0) {
          anim(1200, (k) => cam.look.set(0, k * 2.6, 0));
          for (let b = 0; b < 7; b++) {
            const center = new THREE.Vector3(-6 + Math.random() * 10, 5.5 + Math.random() * 4, -10 - Math.random() * 8);
            // HDR colours (> 1) so the bloom catches them
            const col = new THREE.Color().setHSL(Math.random(), 0.85, 0.6).multiplyScalar(1.7);
            sfx('pop', 0.1);
            const flashS = sprite(new THREE.Color(2.2, 2, 1.7), 3.5, 1);
            flashS.position.copy(center);
            fw.add(flashS);
            sparks.push({ s: flashS, v: new THREE.Vector3(), life: 0.35, max: 0.35 });
            for (let i = 0; i < 55; i++) {
              const s = sprite(col, 0.75, 1);
              s.position.copy(center);
              const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 3);
              fw.add(s);
              sparks.push({ s, v: dir, life: 2.2, max: 2.2 });
            }
            await wait(450);
          }
          await wait(1200);
        } else if (c === 1) {
          sfx('warm');
          const flying = ornaments.slice(0, 24).map((o, i) => {
            const s = sprite('#ffd79a', 0.6, 1);
            s.position.copy(h);
            g.add(s);
            const target = g.worldToLocal(o.position.clone());
            anim(1800 + i * 40, (k) => {
              s.position.lerpVectors(h, target, easeOut(k)).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 3, 0));
              if (k >= 1) {
                g.remove(s);
                o.material.opacity = 0.9;
              }
            });
            return s;
          });
          await wait(2400);
          flying.length = 0;
        } else if (c === 2) {
          jar.visible = true;
          jar.position.copy(h).add(new THREE.Vector3(0.9, -0.6, 0));
          sfx('hum');
          await anim(900, (k) => jar.scale.setScalar(back(k)));
          await wait(1200);
        } else {
          const s = sprite('#ffffff', 0.7, 1);
          s.position.copy(h);
          g.add(s);
          const top = new THREE.Vector3(-2.5, 9, -16);
          anim(1500, (k) => cam.look.set(0, k * 3, 0));
          sfx('rise');
          await anim(1800, (k) => s.position.lerpVectors(h, top, easeOut(k)));
          g.remove(s);
          newStar.position.copy(top);
          await anim(800, (k) => {
            newStar.material.opacity = k;
            newStar.scale.setScalar(3 + k * 4);
          });
          await anim(600, (k) => newStar.scale.setScalar(7 - k * 3));
        }
      },
      noOrb: true,
    };
  })();

  // ---------- main loop ----------
  let raf = 0;
  let running = false;
  let current = -1;
  let last = performance.now();
  const t0 = performance.now();

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = now - t0;
    flyMat.uniforms.uTime.value = t / 1000;
    for (let i = active.length - 1; i >= 0; i--) {
      const a = active[i];
      const k = clamp01((now - a.t0) / a.ms);
      a.fn(a.e(k));
      if (k >= 1) {
        active.splice(i, 1);
        a.res();
      }
    }
    mist.forEach((m, i) => (m.position.x = m.userData.x0 + Math.sin(t / 9000 + m.userData.ph) * 3));
    sets.forEach((s) => s.update(t, dt));
    placeCamera(now);
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      const k = clamp01((now - o.t0) / o.ms);
      const target = haloWorld(2.6);
      const mid = o.start.clone().lerp(target, 0.5).add(new THREE.Vector3(0, 2, 0));
      const e = easeOut(k);
      o.s.position.copy(o.start).multiplyScalar((1 - e) * (1 - e)).addScaledVector(mid, 2 * (1 - e) * e).addScaledVector(target, e * e);
      if (k >= 1) {
        scene.remove(o.s);
        orbs.splice(i, 1);
        sfx('collect');
        onOrb?.();
        o.res();
      }
    }
    composer.render();
  }
  const loop = (now) => {
    frame(now);
    raf = requestAnimationFrame(loop);
  };

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    // narrow screens: pull back a little so the set pieces still fit
    camera.fov = w / h < 0.8 ? 68 : 52;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => {
    resize();
    if (!running) frame(performance.now());
  });
  ro.observe(canvas);
  resize();

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.ty = -((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.parentElement?.addEventListener('pointermove', onMove);

  // start before the first station, looking down the path
  cam.u = 0;
  placeCamera(performance.now());
  sets.forEach((s) => s.reset?.());

  return {
    get debug() {
      return { camera, cam, current, active: active.length, scene };
    },
    /** Fly to scene i. Resolves on arrival. */
    async setScene(i) {
      if (current >= 0 && current !== i) sets[current].leave?.();
      // undo the last reaction's camera offsets smoothly while travelling
      const off0 = cam.off.clone();
      const look0 = cam.look.clone();
      const u0 = cam.u;
      const u1 = camU(i);
      current = i;
      sets[i].reset?.();
      sets[i].enter?.();
      const dist = Math.abs(u1 - u0);
      await anim(reduced ? 1 : Math.max(1200, dist * 18000), (k) => {
        cam.u = lerp(u0, u1, k);
        cam.off.copy(off0).multiplyScalar(1 - k);
        cam.look.copy(look0).multiplyScalar(1 - k);
      });
    },
    /** Play what happens after choice c, then send a piece of light to Halo. */
    async react(c) {
      const s = sets[current];
      await s.react(c);
      if (!s.noOrb) await flyToHalo(s.lightFrom());
      else onOrb?.();
    },
    start() {
      if (running) return;
      running = true;
      last = performance.now();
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
      canvas.removeEventListener('pointermove', onMove);
      canvas.parentElement?.removeEventListener('pointermove', onMove);
      active.forEach((a) => a.res());
      active = [];
      scene.traverse((o) => {
        if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
          o.geometry?.dispose?.();
        }
      });
      disposables.forEach((d) => d.dispose?.());
      composer.dispose?.();
      renderer.dispose();
    },
  };
}
