import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { gsap, lenis } from '../../app/scroll.js';
import { ROWS, PLAQUE } from './content.js';
import * as D from './devices.js';
import * as E from './devices2.js';
import { makePlaque } from './plaque.js';
import { count } from '../../shared/visits.js';

const { addPoster, makeEnv, reduced, softDot } = D;

/**
 * A cabinet with one shelf per project. Scrolling moves down the cabinet; picking a device
 * floats it off its shelf, where it runs and can be turned by hand.
 *
 * The light and shadows on every solid part were computed once in Blender (build_shelf.py)
 * and arrive as small textures, so nothing here casts light. Each shelf is its own small
 * download, fetched when the visitor gets near it, and only the shelves in view are drawn.
 */

const LIVE = {
  ox1: D.addOxygreen1, ox2: D.addOxygreen2, oxy: D.addOxygreen,
  rd1: D.addRobodoc1,
  rd2: (g, parts, ctx) => {
    const robot = D.addRobodoc2(g, parts, ctx), head = parts.rd2__head, medal = E.addMedal(head);
    return { ...robot, tick: (t, lit) => (robot.tick(t, lit), medal(t, lit, head.rotation.y)) };
  },
  rd3: D.addRobodoc3, rd4: D.addRobodoc4, robo: D.addRobodoc, rd6: D.addRobodoc6, rds: D.addRobodocS,
  mnn: E.addBuildableSlicer, pol: E.addPollibotics, psy: E.addPsychonova, book: E.addBook,
  ori: E.addOrion, cow: E.addCow, tv: E.addTv, cup: E.addTrophy,
};
/** The live part of a device: its own function, or one of the kinds that content.js describes. */
function bring(d, g, parts, ctx) {
  if (d.pictures) return E.addPictures(g, d.pictures.map((p) => ({ ...p, src: media(p.src), poster: p.poster && media(p.poster), back: p.back && media(p.back) })));
  if (d.award) return E.addTurningAward(g, ctx, { ...d.award, photo: d.award.photo && media(d.award.photo), video: d.award.video && media(d.award.video) });
  return LIVE[d.id](g, parts, ctx);
}
function media(f) {
  return `/cabinet/media/${f}`;
}
const url = (row, f) => `/cabinet/models/${row}/${f}`;
const clamp = THREE.MathUtils.clamp;
const EXPOSURE = 1.25; // the bakes are a little dark for a black page
const PLATE = 1.35; // the brass plate is larger on a phone, to stay readable
const MAX = 12; // baked devices on one shelf; things on the wall come after them

/** `cine` is only for filming (lab/film): { wide, light: 0-1 } shows every shelf lit, with the camera in `api.cam`. */
export async function createCabinet(root, { cine = null } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // on a phone everything is small, so it needs to be sharper (keepSmooth lowers this on a slow one)
  renderer.setPixelRatio(Math.min(devicePixelRatio, root.clientWidth < root.clientHeight ? 2 : 1.5));
  renderer.toneMapping = THREE.NoToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const env = makeEnv(renderer);
  scene.environment = env;
  const dot = softDot();
  const px = { value: 1 }; // turns a bubble's real size into pixels
  const dim = { value: 1 }; // the whole cabinet fades while a device is out
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dade, metalness: 1, roughness: 0.2, envMapIntensity: 1.1 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xf0b02c, metalness: 1, roughness: 0.24, emissive: 0x4a2c02 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xfff6ea });
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loader = new THREE.TextureLoader();
  let H = 1.905;

  // ------------------------------------------------------------------ page furniture
  const el = (tag, cls, parent = root) => {
    const e = document.createElement(tag);
    e.className = cls;
    parent.append(e);
    return e;
  };
  const head = el('div', 'cab-head');
  const cardEl = el('div', 'shelf-card');
  const hint = el('p', 'label shelf-hint');
  const rail = el('nav', 'cab-rail');
  rail.setAttribute('aria-label', 'Shelves');

  // ------------------------------------------------------------------ rows
  const rows = ROWS.map((r, i) => {
    const group = new THREE.Group();
    scene.add(group);
    const b = el('button', 'cab-dot', rail);
    b.type = 'button';
    b.innerHTML = `<span>${r.title}</span>`;
    b.addEventListener('click', () => goRow(i));
    return { ...r, i, group, items: [], fixed: [], lift: new Float32Array(MAX), state: 'idle', b, near: { value: 1 } };
  });

  async function tex(row, name) {
    const t = await loader.loadAsync(url(row, `${name}.webp`));
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /** Put a device's baked parts in one group that stands at its place on the shelf. */
  async function place(row, id, info, d = {}) {
    // `at`: the middle of something that hangs on the wall; `drawn`: it has no baked model
    const glb = d.drawn ? null : await gltf.loadAsync(url(row.id, `${id}.glb`));
    const g = new THREE.Group();
    g.position.set(...(d.at ?? [info.bays[id], 0, -(info.depth?.[id] ?? 0)]));
    g.rotation.y = info.turn[id] ?? 0;
    g.scale.setScalar(info.scale?.[id] ?? 1);
    row.group.add(g);
    row.group.updateMatrixWorld(true);
    const parts = {}, mats = [], metal = chrome.clone(), gold = brass.clone(), meshes = [];
    if (!glb) return { id, g, parts, mats, metal, gold, glow: 1 };
    const holder = new THREE.Group(); // the file is measured from the shelf's own middle
    row.group.add(holder);
    holder.add(glb.scene);
    holder.updateMatrixWorld(true);
    glb.scene.traverse((o) => o.isMesh && meshes.push(o));
    await Promise.all(
      meshes.map(async (o) => {
        const name = o.name.replace(/\.\d+$/, '');
        // Compression rescales the mesh node itself, so what moves is a clean pivot around it.
        const pivot = new THREE.Group();
        const at = info.pivots?.[name];
        if (at) pivot.position.set(at[0], at[2], -at[1]);
        g.add(pivot);
        pivot.updateMatrixWorld(true);
        pivot.attach(o);
        parts[name] = pivot;
        if (name.endsWith('_chrome')) o.material = metal;
        else if (name.endsWith('_gold')) o.material = gold;
        else {
          o.material = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: await tex(row.id, name), roughness: 0.48, metalness: 0 });
          mats.push(o.material);
        }
      }),
    );
    holder.removeFromParent();
    return { id, g, parts, mats, metal, gold, glow: 1 };
  }

  async function load(row) {
    if (row.state !== 'idle') return;
    row.state = 'loading';
    const res = await fetch(url(row.id, 'row.json'));
    if (!res.headers.get('content-type')?.includes('json')) return; // this shelf isn't built yet
    const info = await res.json();
    H = info.rowHeight;
    row.group.position.y = -row.i * H;
    const [glb, full, empty] = await Promise.all([gltf.loadAsync(url(row.id, 'shelf.glb')), tex(row.id, 'shelf__set'), tex(row.id, 'shelf__set_empty')]);
    // Two baked pictures of the shelf: with the devices' shadows, and without. Around a
    // device that has left, it blends to the empty one.
    const bays = new Float32Array(MAX).fill(99), wide = new Float32Array(MAX).fill(0.55);
    row.devices.slice(0, MAX).forEach((d, k) => {
      bays[k] = d.at ? (d.drawn ? 99 : d.at[0]) : info.bays[d.id];
      wide[k] = Math.max(0.55, d.size[0] / 2);
    });
    const mat = new THREE.ShaderMaterial({
      uniforms: { a: { value: full }, b: { value: empty }, lift: { value: row.lift }, bays: { value: bays }, wide: { value: wide }, dim, near: row.near },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        uniform sampler2D a, b; uniform float lift[${MAX}], bays[${MAX}], wide[${MAX}], dim, near; varying vec2 vUv; varying vec3 vW;
        void main(){
          float k = 0.;
          for (int i = 0; i < ${MAX}; i++) k += lift[i] * (1. - smoothstep(wide[i], wide[i] + .4, abs(vW.x - bays[i])));
          vec3 c = mix(texture2D(a, vUv).rgb, texture2D(b, vUv).rgb, clamp(k, 0., 1.));
          gl_FragColor = vec4(c * dim * near * ${EXPOSURE.toFixed(2)}, 1.);
          #include <colorspace_fragment>
        }`,
    });
    glb.scene.traverse((o) => o.isMesh && (o.material = mat));
    row.group.add(glb.scene);
    row.strip = stripMat.clone();
    for (const z of [0.55, -0.55]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.012, 0.035), row.strip);
      strip.position.set(0, 1.8, z);
      row.group.add(strip);
    }

    const ctx = { info, px, dot, env };
    const fixed = (row.fixed_ ?? []).map(async (id) => {
      const f = await place(row, id, info);
      f.live = addPoster(f.g, await poster(row.id));
      return f;
    });
    const items = row.devices.map(async (d, k) => {
      const it = { ...d, ...(await place(row, d.id, info, d)), k, row, out: 0, spin: 0, sway: 1 };
      it.live = bring(d, it.g, it.parts, ctx);
      it.base = it.g.position.clone();
      it.turn = it.g.rotation.y;
      // an invisible box, so hovering and clicking is easy and cheap
      it.hit = new THREE.Mesh(new THREE.BoxGeometry(d.size[0], d.size[1], Math.min(d.size[0], 1)), new THREE.MeshBasicMaterial({ visible: false }));
      it.hit.position.y = d.at ? 0 : d.size[1] / 2;
      it.hit.userData.it = it;
      it.g.add(it.hit);
      const b = el('button', d.small ? 'shelf-tag is-small is-off' : 'shelf-tag is-off'); // shown once its shelf is in view
      b.type = 'button';
      b.innerHTML = `<span>${d.tag ?? d.name}</span>`;
      b.setAttribute('aria-label', d.name);
      b.addEventListener('click', () => (did('touch'), open(it)));
      b.addEventListener('pointerenter', () => setHot(it));
      b.addEventListener('pointerleave', () => setHot(null));
      it.tag = b;
      return it;
    });
    row.items = await Promise.all(items);
    row.fixed = await Promise.all(fixed);
    // reflections must be each material's own, so they can fade with it in the dark
    row.group.traverse((o) => [o.material].flat().forEach((m) => m?.isMeshStandardMaterial && !m.envMap && ((m.envMap = env), (m.needsUpdate = true))));
    row.state = 'ready';
    if (active) [...row.items, ...row.fixed].forEach((o) => (o.glow = 0.0015));
  }
  async function poster(row) {
    const t = await loader.loadAsync(url(row, 'poster.webp'));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // the brass plate stands on top of the cabinet
  await document.fonts?.load("500 100px 'Geist Variable'").catch(() => {});
  const plaque = makePlaque(env, PLAQUE);
  scene.add(plaque.group);

  // ------------------------------------------------------------------ state
  let openedAt = 0; // where the page was when a device was picked up
  let active = null, hot = null, w = 1, h = 1, pos = 0, shown = -1;
  const mouse = new THREE.Vector2(), at = new THREE.Vector2(), look = { x: 0, y: 0 };
  const cam = { x: 0, y: 0.9, z: 0, width: 6.7, tall: 2.3, above: 0.35 }; // when nothing is out
  const view = { ...cam };
  const mix = { v: 0 }; // 0: looking at the cabinet, 1: looking at the device
  const narrow = () => !cine?.wide && w / h < 0.95;
  const everything = () => rows.flatMap((r) => [...r.items, ...r.fixed]);

  // Scrolling through the tall page moves down the cabinet, resting a little on each shelf.
  const page = root.closest('[data-cabinet-page]') ?? root;
  function readScroll() {
    const r = page.getBoundingClientRect();
    const k = clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1) * (rows.length - 1);
    const f = Math.floor(k);
    return f + THREE.MathUtils.smoothstep(k - f, 0.22, 0.78);
  }
  function goRow(i) {
    const r = page.getBoundingClientRect();
    const top = scrollY + r.top + ((r.height - innerHeight) * i) / Math.max(1, rows.length - 1);
    if (lenis) lenis.scrollTo(top, { duration: 1.4 });
    else scrollTo({ top });
  }

  /** What the visitor did by hand, so Halo stops explaining it. */
  const did = (what) => dispatchEvent(new CustomEvent('cabinet:did', { detail: what }));

  /** Where something is on the screen, in pixels: its middle and size. */
  const spot = new THREE.Vector3();
  function where(it) {
    it.hit.updateWorldMatrix(true, false);
    spot.setFromMatrixPosition(it.hit.matrixWorld);
    const k = h / (2 * half * camera.position.distanceTo(spot));
    spot.project(camera);
    const r = root.getBoundingClientRect();
    return { id: it.id, small: Boolean(it.small), x: r.left + ((spot.x + 1) / 2) * w, y: r.top + ((1 - spot.y) / 2) * h, w: it.size[0] * k, h: it.size[1] * k };
  }

  /** A small move that says "I'm alive": a look out of the shelf, or half a turn when it's out. */
  function nudge(id) {
    const it = everything().find((i) => i.id === id);
    if (!it || drag || reduced) return;
    const out = active === it;
    if (active && !out) return;
    const from = it.spin;
    const T = { ease: 'power2.inOut', overwrite: 'auto' };
    gsap.to(it, {
      spin: from + (out ? 1.1 : it.small ? 0.35 : 0.5), ...(!out && { out: 0.09, glow: 1.3 }), duration: out ? 1.1 : 0.8, ...T,
      onComplete: () => (out ? active === it && !drag : !active) && gsap.to(it, { spin: from, ...(!out && { out: 0, glow: 1 }), duration: out ? 1.4 : 1, ...T }),
    });
  }

  /** From anywhere on the page: go to the shelf of one thing and pick it up. */
  let going = 0;
  async function show(id) {
    const row = rows.find((r) => r.devices.some((d) => d.id === id));
    const mine = ++going;
    if (active?.id === id) return;
    close();
    goRow(row.i);
    load(row);
    for (let i = 0, last = -1; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 120));
      if (mine !== going) return; // asked for something else meanwhile
      const still = Math.abs(scrollY - last) < 2; // the end of a scroll would put it straight back
      last = scrollY;
      // the page changed length under us (a case study closing): aim again
      if (still && i > 6 && i % 4 === 0 && Math.abs(readScroll() - row.i) > 0.02) goRow(row.i);
      if (!still || row.state !== 'ready' || Math.abs(pos - row.i) > 0.04 || Math.abs(readScroll() - row.i) > 0.02) continue;
      return open(row.items.find((it) => it.id === id));
    }
  }

  function setRow(i) {
    if (i === shown) return;
    if (shown >= 0) did('scroll');
    shown = i;
    const r = rows[i];
    head.innerHTML = `<p class="label">${String(i + 1).padStart(2, '0')} / ${String(rows.length).padStart(2, '0')} · ${r.kind}</p><h3>${r.title}</h3><p>${r.line}</p>`;
    head.classList.toggle('is-top', i === 0); // the brass plate stands beside this title
    head.classList.remove('is-in');
    void head.offsetWidth;
    head.classList.add('is-in');
    rows.forEach((o) => {
      o.b.classList.toggle('is-on', o.i === i);
      o.b.toggleAttribute('aria-current', o.i === i);
    });
    setHint();
  }
  const setHint = () => (hint.textContent = active ? 'Drag to turn it' : narrow() ? 'Scroll to move the light · tap anything' : 'Scroll down the cabinet · pick something up');

  function resize() {
    w = root.clientWidth;
    h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    px.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    root.classList.toggle('is-whole', narrow());
    if (narrow()) {
      // A phone is as tall as the cabinet: all of it fits at once, under the title, and scrolling moves the light.
      const top = 1.88 + plaque.height * PLATE, bottom = -(rows.length - 1) * H - 0.12, under = head.offsetTop + 84, foot = 46;
      cam.width = 6.02;
      cam.tall = ((top - bottom) * h) / Math.max(200, h - under - foot);
      const unit = (2 * half * distance(cam)) / h; // one pixel, in the cabinet's own size
      cam.y = (top + bottom) / 2 + ((under - foot) / 2) * unit;
      cam.above = 0;
    } else Object.assign(cam, { width: 6.7, tall: 2.3, y: 0.9, above: 0.35 });
    const size = narrow() ? PLATE : 0.86;
    plaque.group.scale.setScalar(size);
    plaque.group.position.set(0, 1.9, 0.5);
    setHint();
  }
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = (o) => Math.max(o.width / (2 * half * camera.aspect), o.tall / (2 * half));
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();

  function setHot(it) {
    if (active) it = null;
    if (it === hot) return;
    if (hot) gsap.to(hot, { glow: 1, duration: 0.5, overwrite: 'auto' });
    hot?.tag.classList.remove('is-hot');
    hot = it;
    canvas.style.cursor = it ? 'pointer' : active ? 'grab' : '';
    if (it) gsap.to(it, { glow: 1.22, duration: 0.5, overwrite: 'auto' });
    it?.tag.classList.add('is-hot');
  }

  function open(it, then) {
    if (active || rows[Math.round(pos)] !== it.row) return;
    setHot(null);
    active = it;
    openedAt = scrollY;
    dispatchEvent(new CustomEvent('cabinet:out', { detail: true }));
    count('cabinet_opened', { item: it.name }, { once: true });
    cardEl.innerHTML = `<p class="label">${it.kind}</p><h3>${it.name}</h3><p>${it.text}</p>${it.facts ? `<dl class="shelf-facts">${it.facts.map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}${it.role ? `<p class="shelf-role">${it.role}</p>` : ''}<div class="shelf-actions"></div>`;
    const bar = cardEl.querySelector('.shelf-actions');
    (it.actions ?? []).forEach((a) => {
      const b = el(a.link ? 'a' : 'button', 'shelf-btn', bar);
      b.textContent = a.label;
      a.button = b;
      if (a.link) return Object.assign(b, { href: a.link, target: '_blank', rel: 'noopener' });
      b.type = 'button';
      b.addEventListener('click', () => (did(a.do ?? (a.play ? 'play' : 'open')), act(it, a)));
    });
    const put = el('button', it.actions ? 'shelf-btn is-quiet' : 'shelf-btn', bar);
    put.type = 'button';
    put.textContent = 'Put it back';
    put.addEventListener('click', close);
    root.classList.add('is-open');
    canvas.style.cursor = 'grab';
    setHint();
    const n = narrow(), s = it.see;
    const T = { duration: 1.7, ease: 'power3.inOut', overwrite: 'auto' };
    gsap.killTweensOf(view);
    // on a phone the device sits above the card: look a little below it, less so up close
    const wide = n ? (s.phone?.wide ?? Math.min(1.75, s.wide * 0.55)) : s.wide;
    const drop = n ? Math.min(0.32, 0.12 * Math.max(s.tall * 1.45, (wide * h) / w)) : 0;
    Object.assign(view, { x: it.base.x + (n ? (s.phone?.x ?? 0) : s.x), y: s.y - drop, z: 1.55, width: wide, tall: n ? s.tall * 1.45 : s.tall, above: s.above });
    gsap.to(mix, { v: 1, ...T });
    gsap.to(it, { out: 1, spin: -it.turn * 0.35, glow: 1, ...T });
    if (it.k < MAX) gsap.to(it.row.lift, { [it.k]: 1, duration: 1.1, delay: 0.1 });
    gsap.to(dim, { value: 0.12, ...T });
    everything().forEach((o) => o !== it && gsap.to(o, { glow: 0.0015, ...T }));
    it.live.open(true);
    if (then) act(it, it.actions.find((a) => a.do === then));
    else if (it.lean && !n) gsap.to(view, { ...it.lean, x: it.base.x + it.lean.x, duration: 3, delay: 3.2, ease: 'power2.inOut' });
    setTimeout(() => active === it && cardEl.querySelector('button')?.focus({ preventScroll: true }), 900);
  }

  /** What the buttons on a card do. */
  function act(it, a) {
    if (!a || active !== it) return;
    if (a.do === 'flip') turnOver(it, !it.flipped);
    if (a.do === 'build') build(it);
    if (a.do === 'print') {
      it.live.print?.();
      if (it.lean && !narrow()) look2(it.lean, 2.4);
    }
    if (a.play) play(it, a);
    if (a.open) {
      const next = everything().find((i) => i.id === a.open);
      close();
      setTimeout(() => open(next, a.then), 1500);
    }
  }
  const labels = (it) => (it.actions ?? []).forEach((a) => {
    if (a.do === 'flip') a.button.textContent = it.flipped ? 'Turn it back' : a.label;
    if (a.play) a.button.textContent = film?.a === a ? 'Stop' : a.label;
  });
  const look2 = (o, duration = 1.6) => gsap.to(view, { ...o, x: active.base.x + o.x, duration, ease: 'power2.inOut', overwrite: true });

  function turnOver(it, over) {
    stopFilm();
    it.flipped = over;
    it.live.flip?.(over);
    gsap.to(it, { spin: over ? Math.PI - it.turn : -it.turn * 0.35, duration: 1.8, ease: 'power2.inOut', overwrite: 'auto' });
    if (it.back && !narrow()) look2(over ? it.back : { x: it.see.x, y: it.see.y, width: it.see.wide, tall: it.see.tall, above: it.see.above }, 1.8);
    labels(it);
  }

  function build(it) {
    look2(narrow() ? { x: 0, y: it.see.y - 0.45, width: 2.5, tall: it.see.tall * 1.75, above: 0.7 } : { x: it.see.x + 0.12, y: it.see.y - 0.06, width: it.see.wide * 1.3, tall: it.see.tall * 1.3, above: 0.7 }, 1.8);
    it.live.build(() => active === it && it.lean && !narrow() && look2(it.lean, 3));
  }

  // A film plays on the device's own screen: the player is laid exactly over it, corner by corner.
  // Nothing is asked of YouTube until someone presses the button.
  let film = null;
  function play(it, a) {
    if (film) {
      const same = film.a === a;
      stopFilm();
      if (same) return;
    }
    if (it.live.back && !it.flipped) turnOver(it, true);
    it.live.flip?.(false);
    gsap.to(it, { spin: (it.live.back ? Math.PI : 0) - it.turn, sway: 0, duration: 1.4, ease: 'power2.inOut', overwrite: 'auto' });
    const z = a.zoom;
    if (z) look2(narrow() ? { x: z.mid, y: z.y - 0.12, width: z.phone, tall: 0.1, above: 0 } : z, 1.6);
    count('video_played', { item: it.name }, { once: true });
    const box = document.createElement('div');
    box.className = 'cab-film';
    const f = (film = { it, a, box });
    f.wait = setTimeout(() => {
      box.innerHTML = `<iframe title="${a.title}" src="https://www.youtube-nocookie.com/embed/${a.play}?autoplay=1&playsinline=1&rel=0${a.start ? `&start=${a.start}` : ''}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      root.append(box);
      requestAnimationFrame(() => box.classList.add('is-on'));
    }, reduced ? 0 : 1500);
    dispatchEvent(new CustomEvent('cabinet:film', { detail: true })); // Halo brings popcorn
    labels(it);
  }
  function stopFilm() {
    if (!film) return;
    clearTimeout(film.wait);
    film.box.remove();
    dispatchEvent(new CustomEvent('cabinet:film', { detail: false }));
    gsap.to(film.it, { sway: 1, duration: 0.8 });
    const { it } = film;
    film = null;
    if (it.flipped) it.live.flip?.(true);
    if (active === it) {
      labels(it);
      if (!narrow()) look2(it.flipped && it.back ? it.back : { x: it.see.x, y: it.see.y, width: it.see.wide, tall: it.see.tall, above: it.see.above });
    }
  }
  /** The CSS matrix that lays a w × h box over four points on the page. */
  function over(w, h, [a, b, c, d]) { // top left, top right, bottom right, bottom left
    const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x, dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
    const k = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / k, i = (dx1 * dy3 - dx3 * dy1) / k;
    return `matrix3d(${[(b.x - a.x + g * b.x) / w, (b.y - a.y + g * b.y) / w, 0, g / w, (d.x - a.x + i * d.x) / h, (d.y - a.y + i * d.y) / h, 0, i / h, 0, 0, 1, 0, a.x, a.y, 0, 1].join(',')})`;
  }
  const corners = [0, 1, 2, 3].map(() => new THREE.Vector3());
  function layFilm() {
    if (!film?.box.isConnected) return;
    const { screen } = film.it.live, p = screen.geometry.parameters;
    screen.updateWorldMatrix(true, false);
    corners.forEach((c, i) => {
      c.set((i === 1 || i === 2 ? 0.5 : -0.5) * p.width, (i < 2 ? 0.5 : -0.5) * p.height, 0).applyMatrix4(screen.matrixWorld).project(camera);
      c.set(((c.x + 1) / 2) * w, ((1 - c.y) / 2) * h, 0);
    });
    film.box.style.transform = over(960, 540, corners);
  }

  function close() {
    if (!active) return;
    const it = active;
    stopFilm();
    it.flipped = false;
    active = null;
    dispatchEvent(new CustomEvent('cabinet:out', { detail: false }));
    gsap.killTweensOf(view);
    root.classList.remove('is-open');
    setHint();
    canvas.style.cursor = '';
    const T = { duration: 1.4, ease: 'power3.inOut', overwrite: 'auto' };
    it.spin = (((it.spin + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI; // the short way round
    it.live.open(false);
    gsap.to(mix, { v: 0, ...T });
    gsap.to(it, { out: 0, spin: 0, sway: 1, glow: 1, ...T });
    if (it.k < MAX) gsap.to(it.row.lift, { [it.k]: 0, duration: 0.8, delay: 0.6 });
    gsap.to(dim, { value: 1, ...T });
    everything().forEach((o) => o !== it && gsap.to(o, { glow: 1, ...T }));
    if (cardEl.contains(document.activeElement)) it.tag.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ pointer and keys
  const ray = new THREE.Raycaster();
  let drag = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    at.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (e.pointerType === 'mouse') mouse.copy(at); // the view leans after a mouse, never after a finger
    ray.setFromCamera(at, camera);
    const from = active ? [active] : narrow() ? rows.flatMap((r) => r.items) : (rows[Math.round(pos)]?.items ?? []);
    return ray.intersectObjects(from.map((i) => i.hit), false)[0]?.object.userData.it ?? null;
  }
  let scrolledAt = -1e9;
  const down = (e) => {
    // a finger that lands on a moving page is stopping it, not picking something up
    const stopping = e.pointerType === 'touch' && !active && performance.now() - scrolledAt < 120;
    drag = { x: e.clientX, y: e.clientY, last: e.clientX, moved: stopping ? 99 : 0, at: performance.now() };
    if (active) gsap.killTweensOf(active, 'spin'); // the hand wins over a hint that is turning it
  };
  const move = (e) => {
    const it = e.pointerType === 'mouse' && (e.target === canvas || drag) ? pick(e) : null;
    if (drag) {
      drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
      if (active) {
        active.spin += (e.clientX - drag.last) * 0.0085;
        if (drag.moved > 24 && !drag.told) (drag.told = true), did('turn');
        // whirled around: how far it has turned in the last second or so
        const now = performance.now();
        drag.whirl = Math.max(0, (drag.whirl ?? 0) - (now - (drag.wt ?? now)) * 0.0035) + Math.abs(e.clientX - drag.last) * 0.0085;
        drag.wt = now;
        if (drag.whirl > (e.pointerType === 'touch' ? 2.6 : 3.8)) (drag.whirl = 0), dispatchEvent(new CustomEvent('cabinet:whirl'));
      }
      drag.last = e.clientX;
    } else if (e.pointerType === 'mouse' && e.target === canvas) setHot(it);
  };
  const up = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    // what is out turns freely under a finger, so only a quick flick up or down puts it back
    const dy = Math.abs(e.clientY - d.y);
    if (active && e.pointerType === 'touch' && dy > 70 && dy > 2 * Math.abs(e.clientX - d.x) && dy / (performance.now() - d.at) > 0.32) return close();
    if (d.moved > (e.pointerType === 'touch' ? 10 : 6)) return;
    let it = pick(e);
    if (!active && narrow()) {
      const row = rows[Math.round(pos)];
      // a finger is wider than some of these: take the nearest thing on the lit shelf
      if (!it) {
        const near = row.items.map((i) => [i, where(i)]).map(([i, b]) => [i, Math.hypot(Math.max(0, Math.abs(b.x - e.clientX) - b.w / 2), Math.max(0, Math.abs(b.y - e.clientY) - b.h / 2))]).sort((a, b) => a[1] - b[1])[0];
        if (near?.[1] < 16) it = near[0];
      }
      // a shelf in the dark: bring the light to it
      const r = canvas.getBoundingClientRect(), y = cam.y - (e.clientY - r.top - h / 2) * ((2 * half * distance(cam)) / h);
      const other = it?.row ?? rows[Math.floor((1.88 - y) / H)];
      if (other && other !== row && e.target === canvas) return it ? (did('touch'), show(it.id)) : goRow(other.i);
    }
    if (!active && it) did('touch'), open(it);
    else if (active && it !== active) close();
  };
  const cancel = () => (drag = null);
  const key = (e) => e.key === 'Escape' && close();
  const wheel = () => active && close(); // scrolling on puts it back
  const scrolled = () => (scrolledAt = performance.now()) && active && Math.abs(scrollY - openedAt) > innerHeight * 0.12 && close(); // by touch, keys or a link too
  canvas.addEventListener('pointerdown', down);
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerup', up);
  addEventListener('pointercancel', cancel);
  addEventListener('keydown', key);
  root.addEventListener('wheel', wheel, { passive: true });
  addEventListener('scroll', scrolled, { passive: true });

  // ------------------------------------------------------------------ draw
  const v = new THREE.Vector3(), eyeA = new THREE.Vector3(), eyeB = new THREE.Vector3(), atA = new THREE.Vector3(), atB = new THREE.Vector3();
  let visible = true, raf = 0, last = 0, t = 0;
  // On a slow graphics chip, give up a little sharpness to stay smooth.
  let slow = 0, seen = 0;
  function keepSmooth(ms) {
    if (ms > 200 || document.hidden) return; // a pause, not a slow frame
    seen++;
    slow += ms;
    if (seen < 45) return;
    const ratio = renderer.getPixelRatio();
    if (slow / seen > 26 && ratio > 1) {
      renderer.setPixelRatio(Math.max(1, ratio * 0.8));
      resize();
    }
    seen = slow = 0;
  }
  function frame(now) {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    if (last) keepSmooth(now - last);
    last = now;
    if (!reduced) t += dt;
    if (!active) pos += (readScroll() - pos) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
    const near = Math.round(pos), whole = narrow();
    setRow(near);
    rows.forEach((r) => {
      if (Math.abs(r.i - pos) < 1.7 || (whole && rows[near].state === 'ready')) load(r);
      r.group.visible = r.state === 'ready' && (whole || Math.abs(r.i - pos) < 1.75 || cine?.light > 0);
    });

    const calm = film ? 0 : active ? 0.25 : 1;
    look.x += (mouse.x * calm - look.x) * Math.min(1, dt * 3);
    look.y += (mouse.y * calm - look.y) * Math.min(1, dt * 3);
    // on a phone the cabinet stands still, and only leans a little towards the lit shelf
    const y = whole ? ((rows.length - 1) / 2 - pos) * 0.07 : -pos * H;
    const sway = whole ? 0.1 : 0.55;
    atA.set(0, y + cam.y, 0);
    eyeA.set(look.x * sway, atA.y + cam.above + look.y * 0.18, distance(cam) + 0.6);
    const yb = -near * H;
    atB.set(view.x, yb + view.y, view.z);
    eyeB.set(view.x + look.x * sway, atB.y + view.above + look.y * 0.16, view.z + distance(view));
    camera.position.lerpVectors(eyeA, eyeB, mix.v);
    camera.lookAt(v.lerpVectors(atA, atB, mix.v));

    for (const r of rows) {
      if (!r.group.visible) continue;
      // the shelf in front of you is lit; its neighbours wait in the dark, so the title stays readable
      const near = (r.near.value = Math.max(cine?.light ?? 0, 1 - (whole ? 0.8 : 0.86) * THREE.MathUtils.smoothstep(Math.abs(r.i - pos), 0.15, 0.85)));
      r.strip.color.setRGB(1, 0.965, 0.92).multiplyScalar((0.2 + 0.8 * dim.value) * near);
      for (const o of [...r.items, ...r.fixed]) {
        const glow = o.glow * near;
        o.mats.forEach((m) => {
          m.emissiveIntensity = glow * EXPOSURE;
          m.envMapIntensity = Math.min(1, glow);
        });
        o.metal.envMapIntensity = 1.1 * Math.min(1, glow);
        o.gold.envMapIntensity = 1.7 * Math.min(1, glow);
        o.gold.emissiveIntensity = Math.min(1, glow);
        // on a phone all four shelves are in view: the ones in the dark rest until their light changes
        if (!whole || near > 0.25 || Math.abs(glow - (o.seen ?? 9)) > 0.0005) o.live.tick(t, Math.min(1, (o.seen = glow)));
      }
      for (const it of r.items) {
        const o = it.out;
        const y = THREE.MathUtils.lerp(it.base.y, it.to ?? it.base.y + 0.1, o);
        it.g.position.set(it.base.x, y + Math.sin(t * 1.1) * 0.014 * o * it.sway, THREE.MathUtils.lerp(it.base.z, 1.55, o));
        it.g.rotation.y = it.turn + it.spin + (it === active && !drag ? Math.sin(t * 0.35) * 0.12 * o * it.sway : 0);
      }
    }
    plaque.group.visible = rows[0].group.visible;
    plaque.light(clamp((dim.value - 0.14) / 0.86, 0, 1) * (whole ? 0.9 : (cine ? 1 : 2.3) * rows[0].near.value)); // brighter behind the title's shade
    renderer.render(scene, camera);
    layFilm();

    const still = Math.abs(pos - near) < 0.12;
    for (const r of rows) {
      for (const it of r.items) {
        const on = !active && still && r.i === near && (!whole || !it.small);
        it.tag.classList.toggle('is-off', !on);
        if (!on) continue;
        // under the shelf's edge, or just under something on the wall
        if (it.at) v.set(it.base.x, it.base.y - r.i * H - it.size[1] / 2 - 0.07, it.base.z);
        else v.set(it.base.x, -r.i * H - 0.045, 0.83);
        v.project(camera);
        it.tag.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
      }
    }
  }
  const vis = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting; // several can arrive at once on a fast scroll: the last one is now
    last = 0;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  vis.observe(root);
  await load(rows[Math.round(readScroll())]);
  pos = readScroll();
  requestAnimationFrame(() => root.classList.add('is-ready'));

  return {
    rows, renderer, cam, load, look: look2, goRow, close, show, nudge,
    state() {
      const r = root.getBoundingClientRect(), near = Math.round(pos);
      return { row: near, rows: rows.length, out: active?.id ?? null, narrow: narrow(), still: Math.abs(pos - near) < 0.05 && rows[near].state === 'ready', inView: r.top < h * 0.15 && r.bottom > h * 0.85 };
    },
    /** What can be picked up now, on the lit shelf. */
    things: () => (rows[Math.round(pos)]?.items ?? []).map(where),
    /** What is out now, with the buttons that make it do something. */
    thing: () => active && { ...where(active), actions: (active.actions ?? []).filter((a) => a.do || a.play).map((a) => ({ what: a.do ?? 'play', el: a.button })) },
    do: (what) => active && act(active, active.actions?.find((a) => (a.do ?? (a.play && 'play')) === what)),
    open: (id, then) => open(everything().find((i) => i.id === id), then),
    act: (id, k) => {
      const it = everything().find((i) => i.id === id);
      act(it, it.actions[k]);
    },
    destroy() {
      visible = false;
      cancelAnimationFrame(raf);
      vis.disconnect();
      ro.disconnect();
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cancel);
      removeEventListener('keydown', key);
      removeEventListener('scroll', scrolled);
      renderer.dispose();
      root.replaceChildren();
    },
  };
}
