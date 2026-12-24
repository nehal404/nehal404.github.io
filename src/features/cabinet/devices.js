import * as THREE from 'three';
import { gsap } from 'gsap';

/**
 * What each prototype does. Every function adds the live parts to one device (glass, water,
 * light, fans, the print) and returns { open(on), tick(t, lit) }.
 *
 * Blender is z-up; here y is up. B(x, y, z) turns a Blender position into ours, measured
 * from the foot of the device.
 */

export const B = (x, y, z) => new THREE.Vector3(x, z, -y);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp;

// ------------------------------------------------------------------ small helpers
export function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** A dark room with a few bright panels: what the metal and glass reflect. */
export function makeEnv(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x050507);
  const panel = (w, h, p, i, color = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...p);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(9, 0.5, [0, 5, -1], 14, 0xfff2e2);
  panel(3, 4, [-6, 3, 5], 3.2, 0xfff4ea);
  panel(1.4, 5, [7, 2, 4], 2.4, 0xdfeaff);
  panel(12, 0.25, [0, -1.5, 7], 0.8);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return tex;
}

// ------------------------------------------------------------------ OxyGreen: glass, water, light
const NOISE = /* glsl */ `
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }`;

export function addOxygreen(group, parts, { info, px, dot, env }) { // the wooden one
  const { leds, algae } = info;
  const time = { value: 0 };
  const power = { value: 0.55 }; // brighter when it is taken off the shelf
  const shown = { value: 1 }; // fades with the rest while another device is out
  const W = 0.485, TOP = 1.365, BASE = 0.2, WATER = 0.62;

  // LEDs and their glow
  const core = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0135, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9f3 }), leds.length);
  const pos = [];
  leds.forEach(([x, y, z], i) => {
    const p = B(x, y, z);
    core.setMatrixAt(i, new THREE.Matrix4().setPosition(p));
    pos.push(p.x, p.y, p.z + 0.012);
  });
  const glowGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: dot, color: 0xff4fc8, size: 0.17, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  group.add(core, glow);

  // the water: a tinted volume (sides) and a rippling surface
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time, power, shown },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float time;
      void main(){
        vec3 p = position;
        if (p.y > 0.2) p.y += sin(p.x*22. + time*1.7)*.004 + cos(p.z*26. - time*1.3)*.004;
        vP = p; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(p, 1.); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float time, power, shown; ${NOISE}
      void main(){
        float up = clamp(vP.y/.42 + .5, 0., 1.);
        vec2 q = abs(vN.y) > .5 ? vP.xz*14. : vec2((vP.x+vP.z)*12., vP.y*16.);
        float c = n(q + time*.35) * n(q*1.7 - time*.25);
        float back = smoothstep(.5, -.5, vP.z);
        vec3 col = mix(vec3(.20,.06,.30), vec3(.86,.20,.78), up*.55 + back*.35);
        col += vec3(1.,.55,.95) * pow(c, 2.) * 1.1;
        float f = pow(1. - abs(dot(normalize(vN), vV)), 3.);
        float rim = smoothstep(.93, 1., up);
        col += vec3(1.,.75,.97) * (rim*.35 + f*.35);
        gl_FragColor = vec4(col * (.45 + power*.75), (.17 + f*.26 + rim*.24) * shown);
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.BoxGeometry(W * 2 - 0.03, WATER - BASE, W * 1.86, 24, 1, 24), waterMat);
  water.position.set(0, (WATER + BASE) / 2, 0.035);
  water.renderOrder = 2;
  group.add(water);

  // the thin curtain of water running down inside the glass
  const curtainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time, power, shown },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float time, power, shown; ${NOISE}
      void main(){
        float w = n(vec2(vUv.x*9., vUv.y*3. + time*.5))*.5;
        float rib = pow(.5 + .5*sin((vUv.x*34. + w)*6.2831), 5.);
        float run = n(vec2(floor(vUv.x*34.)*3.1, vUv.y*7. + time*2.2));
        float a = rib*(.12 + run*.34) + .025;
        vec3 col = mix(vec3(1.,.72,.95), vec3(1.), run*.6);
        gl_FragColor = vec4(col*(.6 + power*.6), a * smoothstep(1., .93, vUv.y) * shown);
        #include <colorspace_fragment>
      }`,
  });
  const ch = TOP - WATER;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.9, ch), curtainMat);
  front.position.set(0, WATER + ch / 2, 0.4);
  const side = front.clone();
  side.rotation.y = Math.PI / 2;
  side.position.set(0.42, WATER + ch / 2, 0);
  const side2 = side.clone();
  side2.position.x = -0.42;
  [front, side, side2].forEach((m) => (m.renderOrder = 3));
  group.add(front, side, side2);

  // glass walls: almost invisible face-on, bright where they catch the light
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0, envMap: env, envMapIntensity: 9, depthWrite: false });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xcfe9e4, transparent: true, opacity: 0.38, depthWrite: false });
  const gh = TOP - BASE;
  const wall = (w, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, gh, 0.012), glassMat);
    m.position.set(x, BASE + gh / 2, z);
    m.rotation.y = ry;
    m.renderOrder = 4;
    group.add(m);
  };
  wall(W * 2, 0, W, 0);
  wall(W * 1.86, W, 0.035, Math.PI / 2);
  wall(W * 1.86, -W, 0.035, Math.PI / 2);
  for (const x of [-W, W]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.013, gh, 0.013), edgeMat);
    e.position.set(x, BASE + gh / 2, W);
    e.renderOrder = 5;
    group.add(e);
  }

  // Oxygen: algae in the light give it off, so each clump under water sends up its own
  // streams of bubbles. They start tiny, grow and wobble as they rise, and pop at the top.
  const N = 150;
  const bub = Array.from({ length: N }, (_, i) => {
    const [ax, ay, az, r] = algae[i % algae.length];
    const spot = Math.floor(i / algae.length) % 5; // a few fixed spots per clump, like real pearling
    const an = spot * 2.4 + (i % algae.length), rr = r * (0.25 + 0.16 * spot);
    return { p: B(ax + Math.cos(an) * rr, ay + Math.sin(an) * rr, az + r * 0.45), ph: Math.random(), v: 0.75 + Math.random() * 0.6, w: Math.random() * 9, big: 0.6 + Math.random() * 0.8 };
  });
  const bGeo = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    .setAttribute('size', new THREE.BufferAttribute(new Float32Array(N), 1));
  const bubbles = new THREE.Points(
    bGeo,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { shown, power, px },
      vertexShader: 'attribute float size; uniform float px; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = size*px/-mv.z; }',
      fragmentShader: /* glsl */ `
        uniform float shown, power;
        void main(){
          vec2 p = gl_PointCoord*2.-1.; float r = length(p);
          if (r > 1.) discard;
          float rim = smoothstep(.55, .92, r) * smoothstep(1., .93, r);       // a thin bright skin
          float spark = smoothstep(.3, .05, length(p - vec2(-.38, -.42)));     // the light it catches
          float a = rim*.75 + spark + .1;
          gl_FragColor = vec4(mix(vec3(1.,.8,.97), vec3(1.), spark), a * shown * (.6 + power*.4));
          #include <colorspace_fragment>
        }`,
    }),
  );
  bubbles.renderOrder = 3;
  bubbles.frustumCulled = false;
  group.add(bubbles);

  // where they pop, a ring spreads on the surface
  const rings = Array.from({ length: 12 }, () => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffd6f4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2;
    r.position.y = WATER + 0.006;
    r.renderOrder = 3;
    r.userData.age = 9;
    group.add(r);
    return r;
  });
  let nextRing = 0;

  // The fan on top pulls air down into the box; the oxygen leaves by the wooden window.
  const fan = fanBlades(group, 0.3, B(0, 0, 1.468), 'y', 0x17181b);
  const air = airStream(group, dot, [B(0.15, 0.1, 2.1), B(0.04, 0, 1.6), B(0, 0, 1.35), B(0.1, 0.05, 0.95), B(0.02, -0.05, 0.76), B(-0.12, -0.25, 1.0), B(-0.16, -0.52, 1.24), B(-0.24, -0.9, 1.3), B(-0.36, -1.25, 1.5)], 170);
  const o2 = oxygenLeaves(group, [B(-0.14, -0.3, 1.1), B(-0.18, -0.56, 1.25), B(-0.28, -0.95, 1.34), B(-0.38, -1.2, 1.55)]);
  let before = 0;

  return {
    open: (on) => gsap.to(power, { value: on ? 1 : 0.55, duration: 1.4 }),
    tick(t, lit) {
      time.value = t;
      shown.value = lit;
      core.material.color.setRGB(1, 0.7, 0.9).multiplyScalar(lit);
      edgeMat.opacity = 0.38 * lit;
      glassMat.opacity = 0.13 * lit;
            glow.material.opacity = lit * power.value * (0.92 + 0.08 * Math.sin(t * 2.1));
      const a = bGeo.attributes.position.array, z = bGeo.attributes.size.array;
      const dt = Math.min(0.05, Math.max(0, t - before));
      before = t;
      const awake = (power.value - 0.55) / 0.45; // on the shelf it breathes quietly; taken out, it fizzes
      const live = Math.round(N * (0.34 + 0.66 * awake));
      bub.forEach((b, i) => {
        const span = WATER - b.p.y;
        const was = b.k ?? 0;
        b.k = (b.ph + (t * b.v * (0.13 + 0.05 * awake)) / span) % 1;
        const wob = 0.004 + 0.012 * b.k;
        a[i * 3] = b.p.x + Math.sin(t * 5 + b.w) * wob;
        a[i * 3 + 1] = b.p.y + span * b.k * (0.55 + 0.45 * b.k);
        a[i * 3 + 2] = b.p.z + Math.cos(t * 4.3 + b.w) * wob;
        z[i] = i < live ? b.big * (0.006 + 0.019 * b.k) * Math.min(1, b.k * 14) : 0;
        if (b.k < was && i < live && Math.random() < 0.5) {
          const r = rings[nextRing++ % rings.length];
          r.position.x = a[i * 3];
          r.position.z = a[i * 3 + 2];
          r.userData.age = 0;
        }
      });
      bGeo.attributes.position.needsUpdate = bGeo.attributes.size.needsUpdate = true;
      rings.forEach((r) => {
        const g = (r.userData.age += dt);
        r.scale.setScalar(0.012 + g * 0.06);
        r.material.opacity = Math.max(0, 0.5 - g * 0.6) * lit;
      });
      fan(t, 1 + awake * 11, lit);
      air(t, awake * lit);
      o2(t, awake * lit);
    },
  };
}

// ------------------------------------------------------------------ RoboDoc: the scope takes a look
export function addRobodoc(group, parts, { dot }) {
  const hand = parts.robo__hand;
  const home = hand.position.clone();
  const turn = group.rotation.y;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.2, 0.62, 28, 1, true),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 0 } },
      vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying float y; uniform float a; void main(){ gl_FragColor = vec4(.75,.9,1., a*pow(y,1.6)*.55); }',
    }),
  );
  // the lens is on top of the scope, so the light leaves upwards from it
  beam.rotation.x = Math.PI;
  beam.position.y = 0.86;
  const lens = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xcfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  lens.scale.setScalar(0.34);
  lens.position.y = 0.56;
  hand.add(beam, lens);
  const s = { up: 0 };
  return {
    open: (on) => gsap.to(s, { up: on ? 1 : 0, duration: on ? 2 : 0.9, delay: on ? 0.7 : 0, ease: 'power2.inOut' }),
    tick(t) {
      const u = s.up;
      hand.position.set(home.x + 0.1 * u, home.y + (1.12 + Math.sin(t * 1.2) * 0.02) * u, home.z + 0.12 * u);
      hand.rotation.set(0, turn * -0.6 * u, (-1.95 + Math.sin(t * 0.8) * 0.2) * u);
      beam.material.uniforms.a.value = u * (0.85 + 0.15 * Math.sin(t * 5));
      lens.material.opacity = u;
    },
  };
}

// ------------------------------------------------------------------ MNN-Slicer: it prints
// Nehal's slicing algorithm (V15P): one layer of horizontal muscle lines, one of vertical
// muscle lines, then a layer of fat, where every line is cut to a random length. Repeat.
// The outline is the steak from her own slicer figure (ojml.png, panel B).
const STEAK = [[-0.436, 0.327], [-0.449, 0.232], [-0.485, 0.222], [-0.5, 0.173], [-0.449, 0.02], [-0.457, -0.112], [-0.364, -0.352], [-0.308, -0.378], [-0.268, -0.457], [-0.095, -0.461], [-0.013, -0.355], [0.1, -0.287], [0.246, -0.278], [0.43, -0.3], [0.497, -0.117], [0.365, 0.058], [0.335, 0.063], [0.301, 0.141], [0.267, 0.142], [0.188, 0.273], [0.045, 0.335], [0.017, 0.367], [-0.039, 0.374], [-0.16, 0.463], [-0.289, 0.437]];
const MUSCLE = 0, FAT = 1;

function sliceSteak(size) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const poly = STEAK.map(([x, y]) => [x * size, y * size]);
  // where a straight line at v crosses the outline (axis 0: horizontal, 1: vertical)
  const spans = (v, axis) => {
    const c = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const [a0, a1, b0, b1] = axis ? [a[1], a[0], b[1], b[0]] : [a[0], a[1], b[0], b[1]];
      if (a1 > v !== b1 > v) c.push(a0 + ((v - a1) / (b1 - a1)) * (b0 - a0));
    });
    c.sort((m, n) => m - n);
    return c.reduce((o, u, i) => (i % 2 ? [...o.slice(0, -1), [o[o.length - 1], u]] : [...o, u]), []);
  };
  const out = [];
  const layers = [['h', MUSCLE], ['v', MUSCLE], ['v', FAT], ['h', MUSCLE], ['v', MUSCLE], ['h', FAT]];
  layers.forEach(([way, mat], layer) => {
    const axis = way === 'v' ? 1 : 0;
    const step = mat === FAT ? 0.0128 : 0.0098;
    let flip = false;
    for (let v = -size / 2 + step / 2; v < size / 2; v += step) {
      for (const [from, to] of spans(v, axis)) {
        const full = to - from;
        if (full < 0.02) continue;
        let a = from + 0.004, b = to - 0.004;
        if (mat === FAT) {
          a += rnd() * full * 0.8;
          b -= rnd() * full * 0.8;
          if (b - a < 0.014) continue;
        }
        const line = [a, b];
        if (flip) line.reverse();
        flip = !flip;
        // fibres are laid in short lengths so each can have its own shade; fat wanders a little
        const n = Math.max(1, Math.round(Math.abs(b - a) / (mat === FAT ? 0.017 : 0.075)));
        let pu = line[0], pv = v;
        for (let k = 1; k <= n; k++) {
          const u = line[0] + ((line[1] - line[0]) * k) / n;
          const w = mat === FAT ? pv * 0.72 + v * 0.28 + (rnd() - 0.5) * 0.017 : v;
          out.push({ thick: mat === FAT ? 0.45 + rnd() * 0.75 : 1, a: axis ? [pv, pu] : [pu, pv], b: axis ? [w, u] : [u, w], layer, mat, tone: rnd() });
          pu = u;
          pv = w;
        }
      }
    }
  });
  return out;
}

export function addSlicer(group, parts) {
  const bed = parts.mnn__bed;
  const carriage = [parts.mnn__carriage, parts.mnn__carriage_chrome].filter(Boolean);
  const NOZZLE = [-0.16, 0.16]; // red muscle, white fat (Blender x); both at y = -0.11
  const TIP_Y = -0.11, AT = [0, -0.05]; // where the steak sits on the bed
  const segs = sliceSteak(0.36);
  const TOP = 0.2475, RISE = 0.0088;

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, envMapIntensity: 0.9 });
  const shine = { value: 1 }; // goes dark with the rest of the cabinet
  mat.onBeforeCompile = (sh) => {
    // no lamps on this page: let each strand carry a little of its own colour
    sh.uniforms.shine = shine;
    sh.fragmentShader = `uniform float shine;\n${sh.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * .5 * shine;');
  };
  const gel = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0062, 1, 2, 7), mat, segs.length);
  gel.frustumCulled = false;
  bed.add(gel);
  const muscle = [new THREE.Color(0x7c0d16), new THREE.Color(0xc22a2c)], fat = [new THREE.Color(0xd9a792), new THREE.Color(0xf4e0cd)];
  const tone = new THREE.Color();
  segs.forEach((g, i) => gel.setColorAt(i, tone.lerpColors(...(g.mat === FAT ? fat : muscle), g.tone)));

  // Every move the machine makes: head left/right (hx), bed front/back (by). Travel between
  // lines, and the shift from one syringe to the other, are moves too, just faster.
  const head = (g, [x, y]) => [AT[0] + x - NOZZLE[g.mat], TIP_Y - (AT[1] + y)];
  const moves = [];
  let at = [0, 0];
  segs.forEach((g, i) => {
    const from = head(g, g.a), to = head(g, g.b);
    const gap = Math.hypot(from[0] - at[0], from[1] - at[1]);
    if (gap > 0.001) moves.push({ from: at, to: from, len: gap * 0.4, seg: -1, done: i });
    moves.push({ from, to, len: Math.hypot(to[0] - from[0], to[1] - from[1]), seg: i, done: i });
    at = to;
  });
  moves.push({ from: at, to: [0, 0], len: 0.2, seg: -1, done: segs.length });
  let total = 0;
  moves.forEach((mv) => ((mv.start = total), (total += mv.len)));

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), scale = new THREE.Vector3();
  function lay(i, k) {
    const { a, b, layer, thick } = segs[i];
    const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
    dir.copy(B(x - a[0], y - a[1], 0));
    const l = Math.max(dir.length(), 0.0004);
    q.setFromUnitVectors(Y, dir.normalize());
    m.compose(B(AT[0] + (a[0] + x) / 2, AT[1] + (a[1] + y) / 2, TOP + layer * RISE - (1 - thick) * 0.002), q, scale.set(thick, l, thick));
    gel.setMatrixAt(i, m);
  }

  const s = { d: 0, on: 0 };
  let cur = 0, laid = 0, run = null;
  gel.count = 0;
  function reset() {
    s.d = cur = laid = gel.count = 0;
  }
  return {
    clear() {
      run?.kill();
      s.on = 0;
      reset();
    },
    open(on) {
      run?.kill();
      if (on) {
        reset();
        run = gsap.timeline().to(s, { on: 1, duration: 0.6, delay: 0.9 }).to(s, { d: total, duration: reduced ? 0.01 : 42, ease: 'none' }).to(s, { on: 0, duration: 1 });
      } else run = gsap.to(s, { on: 0, duration: 0.8 });
    },
    tick(t, lit = 1) {
      shine.value = lit;
      mat.envMapIntensity = 0.9 * lit;
      while (cur < moves.length - 1 && s.d > moves[cur].start + moves[cur].len) cur++;
      const mv = moves[cur], k = clamp((s.d - mv.start) / mv.len, 0, 1);
      // finish the lines already passed, then draw the one in progress
      while (laid < mv.done) lay(laid++, 1);
      if (mv.seg >= 0 && k > 0) lay(mv.seg, k);
      const count = Math.max(laid, mv.seg >= 0 && k > 0 ? mv.seg + 1 : 0);
      if (count !== gel.count || mv.seg >= 0) gel.instanceMatrix.needsUpdate = true;
      gel.count = count;
      const hx = (mv.from[0] + (mv.to[0] - mv.from[0]) * k) * s.on, by = (mv.from[1] + (mv.to[1] - mv.from[1]) * k) * s.on;
      carriage.forEach((c) => (c.position.x = hx));
      bed.position.z = -by;
    },
  };
}


// ------------------------------------------------------------------ shared by the OxyGreens
function glassWalls(group, env, walls, posts) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0, envMap: env, envMapIntensity: 9, depthWrite: false });
  const edge = new THREE.MeshBasicMaterial({ color: 0xcfe9e4, transparent: true, opacity: 0.34, depthWrite: false });
  const put = (m, order) => ((m.renderOrder = order), group.add(m));
  for (const [w, h, x, y, z, ry] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.01), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    put(m, 4);
  }
  for (const [h, x, y, z] of posts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.011, h, 0.011), edge);
    m.position.set(x, y, z);
    put(m, 5);
  }
  return (lit) => ((mat.opacity = 0.13 * lit), (edge.opacity = 0.34 * lit));
}

export function fanBlades(group, r, pos, axis, color = 0x2a2b30) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, envMapIntensity: 1.4, side: THREE.DoubleSide });
  const shape = new THREE.Shape();
  shape.moveTo(r * 0.3, -r * 0.1);
  shape.quadraticCurveTo(r * 0.75, -r * 0.28, r * 0.97, -r * 0.02);
  shape.quadraticCurveTo(r * 0.8, r * 0.32, r * 0.3, r * 0.2);
  const geo = new THREE.ShapeGeometry(shape, 6);
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(geo, mat);
    b.rotation.order = 'ZXY';
    b.rotation.z = (i / 7) * Math.PI * 2;
    b.rotation.x = 0.3;
    g.add(b);
  }
  const holder = new THREE.Group();
  holder.position.copy(pos);
  if (axis === 'y') holder.rotation.x = -Math.PI / 2;
  if (axis === 'x') holder.rotation.y = Math.PI / 2;
  holder.add(g);
  group.add(holder);
  let a = 0, last = 0;
  return (t, speed, lit) => {
    a += Math.min(0.05, Math.max(0, t - last)) * speed;
    last = t;
    g.rotation.z = a;
    mat.envMapIntensity = 1.4 * lit;
  };
}

/** Air: grey and dusty on the way in, clean and bright on the way out. */
function airStream(group, dot, path, n = 130) {
  const curve = new THREE.CatmullRomCurve3(path);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const seed = Array.from({ length: n }, () => [Math.random(), Math.random() * 6.28, Math.random(), 0.7 + Math.random() * 0.6]);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ map: dot, size: 0.058, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  group.add(pts);
  const p = new THREE.Vector3(), dirty = new THREE.Color(0xb39a7c), clean = new THREE.Color(0xb6ffe0), c = new THREE.Color();
  return (t, amount) => {
    mat.opacity = amount * 0.95;
    pts.visible = amount > 0.01;
    if (!pts.visible) return;
    seed.forEach(([o, a, r, v], i) => {
      const k = (o + t * 0.1 * v) % 1;
      curve.getPointAt(k, p);
      const wide = 0.05 + 0.13 * Math.abs(k - 0.45);
      pos[i * 3] = p.x + Math.cos(a + t * 0.6) * wide * r;
      pos[i * 3 + 1] = p.y + Math.sin(a * 2 + t * 0.5) * wide * r * 0.7;
      pos[i * 3 + 2] = p.z + Math.sin(a + t * 0.6) * wide * r;
      c.lerpColors(dirty, clean, THREE.MathUtils.smoothstep(k, 0.35, 0.62)).multiplyScalar(Math.sin(Math.PI * k));
      c.toArray(col, i * 3);
    });
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
}

/** O₂ drifting out along a path. */
let o2map;
function oxygenLeaves(group, path, n = 5) {
  o2map ??= label(128, 128, (g) => {
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '500 62px "Geist Variable", system-ui, sans-serif';
    g.fillText('O', 50, 62);
    g.font = '500 36px "Geist Variable", system-ui, sans-serif';
    g.fillText('2', 87, 82);
  });
  const curve = new THREE.CatmullRomCurve3(path);
  const all = Array.from({ length: n }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: o2map, color: 0xd9ffe9, transparent: true, opacity: 0, depthWrite: false }));
    sp.renderOrder = 7;
    group.add(sp);
    return sp;
  });
  const p = new THREE.Vector3();
  return (t, amount) =>
    all.forEach((sp, i) => {
      const k = (i / n + t * 0.11) % 1;
      curve.getPointAt(k, p);
      sp.position.copy(p);
      sp.position.y += Math.sin(t * 1.3 + i * 2) * 0.02;
      sp.scale.setScalar(0.1 + 0.05 * k);
      sp.material.opacity = amount * 0.95 * Math.sin(Math.PI * k);
    });
}

/** A small picture drawn in code: screens, plaques, letters. */
export function label(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const ease = (s, on) => gsap.to(s, { on: on ? 1 : 0, duration: on ? 1.4 : 0.8, delay: on ? 0.6 : 0, ease: 'power2.inOut', overwrite: true });

// ------------------------------------------------------------------ OxyGreen 1 and 2, the real ones
export function addOxygreen1(group, parts, { dot, env }) {
  const s = { on: 0 };
  const glass = glassWalls(group, env, [[0.64, 0.49, 0, 0.62, 0.345, 0], [0.64, 0.49, -0.345, 0.62, 0, Math.PI / 2]], [[0.49, -0.345, 0.62, 0.345]]);
  // in through the fan on the back, past the filters, out through the round window
  const fan = fanBlades(group, 0.18, B(0, 0.392, 0.63), 'z');
  const air = airStream(group, dot, [B(-0.1, 1.15, 0.85), B(0, 0.6, 0.66), B(-0.05, 0.25, 0.62), B(-0.12, 0, 0.6), B(0.1, -0.08, 0.6), B(0.36, 0, 0.63), B(0.75, -0.05, 0.68), B(1.15, -0.15, 0.85)]);
  const o2 = oxygenLeaves(group, [B(0.4, 0, 0.64), B(0.75, -0.08, 0.72), B(1.05, -0.2, 1.0)]);
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      glass(lit);
      fan(t, 1.2 + s.on * 11, lit);
      air(t, s.on * lit);
      o2(t, s.on * lit);
    },
  };
}

export function addOxygreen2(group, parts, { dot, env, px }) {
  const s = { on: 0 };
  const glass = glassWalls(group, env, [[0.62, 0.5, 0, 0.63, 0.275, 0], [0.54, 0.5, 0.325, 0.63, 0, Math.PI / 2]], [[0.5, 0.325, 0.63, 0.275], [0.5, -0.31, 0.63, 0.275]]);
  const fan = fanBlades(group, 0.2, B(0, 0, 1.035), 'y');
  // in through the fan on top, over the wet loofah, out through the white round window
  const air = airStream(group, dot, [B(0.1, 0.05, 1.75), B(0.02, 0, 1.2), B(0, 0, 0.95), B(0.1, 0, 0.68), B(-0.08, 0, 0.6), B(-0.36, 0, 0.63), B(-0.75, -0.05, 0.68), B(-1.15, -0.15, 0.85)]);
  const o2 = oxygenLeaves(group, [B(-0.4, 0, 0.64), B(-0.75, -0.08, 0.72), B(-1.05, -0.2, 1.0)]);
  // teal light: a line around the seam and three lamps on the floor
  const teal = new THREE.MeshBasicMaterial({ color: 0xb9fff0 });
  const add = (w, h, d, p) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), teal);
    m.position.copy(p);
    group.add(m);
  };
  add(0.67, 0.011, 0.006, B(0, -0.294, 0.338));
  add(0.006, 0.011, 0.57, B(-0.341, 0, 0.338));
  add(0.006, 0.011, 0.57, B(0.341, 0, 0.338));
  const spots = [[-0.14, -0.1], [0.05, -0.16], [0.18, 0.02]];
  const glows = [];
  const glow = (p, w, h, a) => {
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0x18ffc4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.scale.set(w, h, 1);
    g.position.copy(p);
    g.userData.a = a;
    g.renderOrder = 3;
    group.add(g);
    glows.push(g);
  };
  spots.forEach(([x, y]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), teal);
    m.position.copy(B(x, y, 0.385));
    group.add(m);
    glow(B(x, y, 0.4), 0.34, 0.34, 0.8);
  });
  glow(B(0, -0.31, 0.338), 0.95, 0.12, 0.6);
  // drops from the little shower head
  const N = 46, pos = new Float32Array(N * 3), size = new Float32Array(N);
  const drops = Array.from({ length: N }, () => [Math.random(), (Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.07, 0.8 + Math.random() * 0.5]);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('size', new THREE.BufferAttribute(size, 1));
  const shown = { value: 1 };
  const rain = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { px, shown },
    vertexShader: 'attribute float size; uniform float px; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = size*px/-mv.z; }',
    fragmentShader: 'uniform float shown; void main(){ vec2 p = gl_PointCoord*2.-1.; p.x *= 2.6; float r = length(p); if (r > 1.) discard; gl_FragColor = vec4(.75,1.,.95, (1.-r)*.9*shown); }',
  }));
  rain.frustumCulled = false;
  rain.renderOrder = 3;
  group.add(rain);
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      glass(lit);
      fan(t, 2 + s.on * 13, lit);
      air(t, s.on * lit);
      o2(t, s.on * lit);
      teal.color.setRGB(0.6, 1, 0.9).multiplyScalar(lit);
      const breathe = 0.72 + 0.12 * Math.sin(t * 1.4) + 0.3 * s.on;
      glows.forEach((g) => (g.material.opacity = Math.min(1, g.userData.a * breathe) * lit));
      shown.value = lit * (0.35 + 0.65 * s.on);
      drops.forEach(([o, dx, dz, v], i) => {
        const k = (o + t * 0.9 * v) % 1;
        const spread = 1 + k * 1.6;
        pos[i * 3] = 0.02 + dx * spread;
        pos[i * 3 + 1] = 0.455 - k * k * 0.085;
        pos[i * 3 + 2] = 0.18 + dz * spread;
        size[i] = 0.016;
      });
      geo.attributes.position.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ awards and poster (they stay on the shelf)
export function plaque(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function engraved(lines) {
  return (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#c3dbe3');
    bg.addColorStop(0.5, '#e9f3f6');
    bg.addColorStop(1, '#a9c8d3');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#21405a';
    for (const [y, size, text, weight = 500, font = 'Geist Variable'] of lines) {
      g.font = `${weight} ${size}px "${font}", system-ui, sans-serif`;
      g.fillText(text, w / 2, h * y);
    }
  };
}

function outline(drop, w, h) {
  const s = new THREE.Shape();
  if (drop) {
    s.moveTo(0, h / 2);
    s.bezierCurveTo(w * 0.1, h * 0.28, w * 0.5, h * 0.2, w * 0.5, -h * 0.14);
    s.bezierCurveTo(w * 0.5, -h * 0.4, w * 0.26, -h * 0.5, 0, -h * 0.5);
    s.bezierCurveTo(-w * 0.26, -h * 0.5, -w * 0.5, -h * 0.4, -w * 0.5, -h * 0.14);
    s.bezierCurveTo(-w * 0.5, h * 0.2, -w * 0.1, h * 0.28, 0, h / 2);
  } else {
    s.moveTo(-w * 0.5, h * 0.46);
    s.quadraticCurveTo(0, h * 0.54, w * 0.5, h * 0.46);
    s.lineTo(w * 0.5, -h * 0.3);
    s.lineTo(w * 0.26, -h * 0.5);
    s.lineTo(-w * 0.26, -h * 0.5);
    s.lineTo(-w * 0.5, -h * 0.3);
    s.closePath();
  }
  return s;
}

const FIRST = [[0.2, 70, '1st Place', 600], [0.275, 36, 'Award'], [0.42, 56, 'OxyGreen', 400, 'Instrument Serif'], [0.53, 32, 'Sustainability Track'], [0.68, 23, '18th Undergraduate Research Forum'], [0.735, 23, 'Nile University'], [0.79, 23, 'August 2024']];
const SECOND = [[0.43, 64, '2nd Place', 600], [0.5, 34, 'Award'], [0.61, 46, 'OxyGreen', 400, 'Instrument Serif'], [0.7, 27, 'Beko Track'], [0.78, 21, '18th UGRF · Nile University'], [0.835, 21, 'August 2024']];

export function addAward(group, env, drop, lines = drop ? SECOND : FIRST) {
  const w = 0.5, h = drop ? 0.76 : 0.78;
  const map = plaque(w, h, engraved(lines));
  const shape = outline(drop, w, h);
  const face = new THREE.ShapeGeometry(shape, 20);
  const p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const print = new THREE.MeshBasicMaterial({ map });
  const glass = new THREE.MeshStandardMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.2, roughness: 0.05, envMap: env, envMapIntensity: 7, depthWrite: false });
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 20 }), glass);
  front.renderOrder = 4;
  g.add(new THREE.Mesh(face, print), front);
  g.position.copy(B(0, 0.355, 0.56));
  g.rotation.x = -0.16;
  group.add(g);
  return { open() {}, tick: (t, lit) => { print.color.setScalar(0.62 * lit); glass.opacity = 0.2 * lit; } };
}

export function addPoster(group, map) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.9), new THREE.MeshBasicMaterial({ map }));
  m.position.copy(B(0, 0.645, 0.46));
  m.rotation.x = -0.06;
  group.add(m);
  return { open() {}, tick: (t, lit) => m.material.color.setScalar(0.62 * lit) };
}

// ------------------------------------------------------------------ RoboDoc family
export const FONT = '"Geist Variable", system-ui, sans-serif';

/** A lit screen whose picture is redrawn a few times a second. */
export function liveScreen(group, w, h, pos, tilt, draw, res = 512) {
  const c = document.createElement('canvas');
  c.width = res;
  c.height = Math.round((res * h) / w);
  const g = c.getContext('2d');
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
  m.position.copy(pos);
  m.rotation.x = tilt;
  group.add(m);
  let last = -1;
  return (t, on, lit) => {
    m.material.color.setScalar(lit);
    if (lit < 0.05 || (last >= 0 && t - last < 0.08 && t >= last)) return;
    last = t;
    draw(g, c.width, c.height, t, on);
    map.needsUpdate = true;
  };
}

export function lightBeam(parent, pos, dir, len, r0, r1, color) {
  const col = new THREE.Color(color);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { a: { value: 0 }, c: { value: col } },
    vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying float y; uniform float a; uniform vec3 c; void main(){ gl_FragColor = vec4(c, a*pow(y,1.5)*.5); }',
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 28, 1, true), mat);
  const d = dir.clone().normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
  m.position.copy(pos).addScaledVector(d, len / 2);
  m.renderOrder = 6;
  parent.add(m);
  return (a) => (mat.uniforms.a.value = a);
}

export function lamp(parent, dot, pos, size, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.copy(pos);
  s.scale.setScalar(size);
  s.renderOrder = 6;
  parent.add(s);
  return (a) => (s.material.opacity = a);
}

const pointAt = (g, w, h, k) => [w * (0.5 + 0.3 * Math.cos(k * 6.28)), h * (0.5 + 0.3 * Math.sin(k * 6.28))];

/** Version 1: looks at a wound on the shelf and traces its outline, layer by layer. */
export function addRobodoc1(group, parts, { dot }) {
  const { rd1__arm: arm, rd1__fore: fore } = parts;
  arm.attach(fore);
  const fz = fore.position.clone();
  const s = { on: 0 };
  const beam = lightBeam(fore, B(-0.44, -0.02, -0.14), new THREE.Vector3(-0.17, -1, 0.08), 1.02, 0.012, 0.15, 0x9fffc8);
  // the wound, as her first program drew it: contour lines on a plain patch
  const wound = new THREE.Group();
  wound.position.copy(B(-0.42, -0.12, 0.006));
  group.add(wound);
  const lines = [0.13, 0.095, 0.06, 0.03].map((r, i) => {
    const pts = Array.from({ length: 73 }, (_, k) => {
      const a = (k / 72) * Math.PI * 2, rr = r * (1 + 0.16 * Math.sin(a * 3 + i * 0.4) + 0.1 * Math.cos(a * 2));
      return new THREE.Vector3(Math.cos(a) * rr, 0.002 + i * 0.002, Math.sin(a) * rr * 0.8);
    });
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: i % 2 ? 0x7dffb4 : 0x36ff8a, transparent: true }));
    wound.add(l);
    return l;
  });
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      const u = s.on;
      arm.rotation.z = u * (0.1 + 0.05 * Math.sin(t * 0.8));
      fore.rotation.z = u * (0.06 + 0.06 * Math.sin(t * 0.8 + 1));
      fore.position.copy(fz);
      beam(u * lit * (0.75 + 0.25 * Math.sin(t * 3)));
      const k = (t * 0.22) % 1.3;
      lines.forEach((l, i) => {
        l.geometry.setDrawRange(0, Math.max(0, Math.min(73, Math.round((k * 5 - i) * 73))));
        l.material.opacity = u * lit;
      });
    },
  };
}

/** Version 2: finds the wound with its red eye, then sprays hydrogel from the two syringes. */
export function addRobodoc2(group, parts, { dot }) {
  const head = parts.rd2__head;
  const s = { on: 0 };
  const eye = lamp(head, dot, B(0, -0.12, 1.255), 0.34, 0xff3a4a);
  const look = lightBeam(head, B(0, -0.1, 1.255), new THREE.Vector3(0, -0.85, 0.75), 0.85, 0.02, 0.17, 0xff8a92);
  const N = 70, pos = new Float32Array(N * 3);
  const seed = Array.from({ length: N }, () => [Math.random(), Math.random() * 6.28, Math.random()]);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: dot, color: 0xc9f4ff, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const spray = new THREE.Points(geo, mat);
  spray.frustumCulled = false;
  head.add(spray);
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      const u = s.on, phase = (t * 0.16) % 1; // look around, then spray
      const search = phase < 0.45 ? 1 : 0.15;
      head.rotation.y = Math.sin(t * 0.9) * (0.12 + 0.4 * u * search);
      eye(lit * (0.35 + 0.6 * u) * (0.8 + 0.2 * Math.sin(t * 4)));
      look(u * lit * (phase < 0.5 ? 0.9 : 0.25));
      const going = u * lit * THREE.MathUtils.smoothstep(phase, 0.45, 0.55) * (1 - THREE.MathUtils.smoothstep(phase, 0.9, 1));
      mat.opacity = going;
      if (going > 0.01) {
        seed.forEach(([o, a, r], i) => {
          const k = (o + t * 1.3) % 1, w = 0.01 + 0.13 * k * r;
          pos[i * 3] = Math.cos(a) * w;
          pos[i * 3 + 1] = 1.2 - 0.72 * k * (0.6 + 0.4 * k);
          pos[i * 3 + 2] = 0.12 + 0.56 * k + Math.sin(a) * w;
        });
        geo.attributes.position.needsUpdate = true;
      }
    },
  };
}

/** Version 3: the one that talks. It blinks on the shelf, and says hello when picked up. */
export function addRobodoc3(group) {
  const s = { on: 0, at: 0 };
  const LINES = ['Hello, I’m RoboDoc!', 'Tell me how you feel.', 'أهلاً! حاسس بإيه؟', 'Let me check your temperature.'];
  const face = liveScreen(group, 0.255, 0.185, B(0, -0.0615, 1.47), 0, (g, w, h, t, on) => {
    g.fillStyle = '#06070a';
    g.fillRect(0, 0, w, h);
    const blink = t % 4.2 < 0.14 || (t % 9.7 > 5 && t % 9.7 < 5.12) ? 0.08 : 1;
    const gx = Math.sin(t * 0.7) * w * 0.035;
    g.fillStyle = '#f7fbff';
    for (const x of [0.27, 0.73]) {
      const ew = w * 0.27, eh = h * 0.27 * blink, cy = h * (on > 0.5 ? 0.4 : 0.47);
      g.beginPath();
      if (on > 0.5 && t % 6 > 4.4) { // happy
        g.lineWidth = h * 0.075;
        g.strokeStyle = '#f7fbff';
        g.lineCap = 'round';
        g.arc(w * x + gx, cy + h * 0.08, ew * 0.42, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      } else {
        g.roundRect(w * x - ew / 2 + gx, cy - eh / 2, ew, eh, eh / 2);
        g.fill();
      }
    }
    if (on > 0.5) { // a mouth that moves while it speaks
      const talk = Math.abs(Math.sin(t * 9)) * (t % 3.4 < 2.2 ? 1 : 0);
      g.beginPath();
      g.roundRect(w * 0.42 + gx, h * 0.72 - h * 0.05 * talk, w * 0.16, h * (0.035 + 0.1 * talk), h * 0.05);
      g.fill();
    }
  }, 320);
  // speech bubble
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 170;
  const g = c.getContext('2d');
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false }));
  bubble.scale.set(0.78, 0.207, 1);
  bubble.position.copy(B(0.52, -0.3, 1.68));
  bubble.renderOrder = 8;
  group.add(bubble);
  let said = -1;
  return {
    open(on) {
      ease(s, on);
      if (on) said = -1;
    },
    tick(t, lit) {
      face(t, s.on, lit);
      bubble.material.opacity = s.on * lit;
      const n = Math.floor(t / 3.4) % LINES.length;
      if (s.on > 0.02 && n !== said) {
        said = n;
        g.clearRect(0, 0, 640, 170);
        g.fillStyle = '#fff';
        g.beginPath();
        g.roundRect(6, 6, 628, 126, 40);
        g.fill();
        g.beginPath();
        g.moveTo(86, 126);
        g.lineTo(70, 166);
        g.lineTo(140, 126);
        g.fill();
        g.fillStyle = '#0b0c10';
        g.font = `500 40px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(LINES[n], 320, 71);
        map.needsUpdate = true;
      }
    },
  };
}

/** Version 4: the INVEST check-up on its touch screen, with the camera head following along. */
export function addRobodoc4(group, parts, { dot }) {
  const cam = parts.rd4__cam;
  const s = { on: 0 };
  const CHECKS = ['In-depth', 'Nutrition', 'Vitals', 'Ear & eye', 'Skin & scalp', 'Throat'];
  const beam = lightBeam(cam, B(0, -0.09, 0.395), new THREE.Vector3(0, -0.12, 1), 0.7, 0.02, 0.17, 0xbfe6ff);
  const led = lamp(cam, dot, B(0, -0.09, 0.395), 0.2, 0xcfeaff);
  const ui = liveScreen(group, 0.345, 0.212, B(-0.28, -0.0395, 0.922), 0, (g, w, h, t, on) => {
    g.fillStyle = '#e9f5f8';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#17324a';
    g.font = `600 ${h * 0.12}px ${FONT}`;
    g.fillText('RoboDoc', w / 2, h * 0.17);
    const k = Math.floor(t / 1.6) % 7;
    CHECKS.forEach((c, i) => {
      const x = w * (0.055 + (i % 3) * 0.305), y = h * (0.34 + Math.floor(i / 3) * 0.3);
      const done = on > 0.5 && i < k, now = on > 0.5 && i === k;
      g.fillStyle = now ? '#2c8fd6' : done ? '#bfe8cf' : '#cfe4ee';
      g.beginPath();
      g.roundRect(x, y, w * 0.28, h * 0.22, 10);
      g.fill();
      g.fillStyle = now ? '#fff' : '#1c3f57';
      g.font = `500 ${h * 0.064}px ${FONT}`;
      g.fillText((done ? '✓ ' : '') + c, x + w * 0.14, y + h * 0.115);
    });
  });
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      ui(t, s.on, 0.25 + 0.75 * lit > 0.3 ? lit : 0);
      cam.rotation.y = Math.sin(t * 0.7) * (0.06 + 0.45 * s.on);
      beam(s.on * lit * 0.9);
      led(lit * (0.2 + 0.8 * s.on));
    },
  };
}

/** Version 6: the phone app's Body Scan, the way her recording shows it. */
export function addRobodoc6(group) {
  const s = { on: 0 };
  const PARTS = [['Eyes Check', 'eye'], ['Skin Check', 'skin'], ['Scalp Check', 'scalp'], ['Teeth Check', 'teeth']];
  const ui = liveScreen(group, 0.243, 0.532, B(0, -0.0355, 0.363), -0.2, (g, w, h, t, on) => {
    const run = on > 0.5, step = Math.floor(t / 4) % 4, k = (t % 4) / 4;
    g.fillStyle = '#fbf6ff';
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#1d1b20';
    g.font = `500 ${w * 0.075}px ${FONT}`;
    g.fillText('←   Body Scan', w * 0.07, h * 0.06);
    // the picture being checked
    const px = w * 0.1, py = h * 0.11, pw = w * 0.8, ph = h * 0.29;
    const look = { 0: ['#caa58e', '#6d8f9f'], 1: ['#dcae92', '#c98f76'], 2: ['#5b4334', '#3b2a21'], 3: ['#c96f6f', '#fffaf0'] }[step];
    g.fillStyle = look[0];
    g.beginPath();
    g.roundRect(px, py, pw, ph, 14);
    g.fill();
    g.save();
    g.clip();
    const cx = px + pw / 2, cy = py + ph / 2;
    if (step === 0) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(cx, cy, pw * 0.36, ph * 0.27, 0, 0, 7);
      g.fill();
      for (const [r, c] of [[0.26, look[1]], [0.12, '#10161c']]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(cx, cy, ph * r, 0, 7);
        g.fill();
      }
    } else if (step === 3) {
      g.fillStyle = look[1];
      for (let i = 0; i < 8; i++) for (const j of [0, 1]) {
        g.beginPath();
        g.roundRect(px + pw * (0.09 + i * 0.103), cy - ph * 0.25 + j * ph * 0.27, pw * 0.094, ph * 0.24, 8);
        g.fill();
      }
    } else {
      g.strokeStyle = look[1];
      g.lineWidth = step === 2 ? 5 : 2;
      for (let i = 0; i < 46; i++) {
        g.beginPath();
        g.moveTo(px + (pw * i) / 45, py);
        g.bezierCurveTo(px + (pw * i) / 45 + 24 * Math.sin(i), py + ph * 0.4, px + (pw * i) / 45 - 20 * Math.cos(i), py + ph * 0.7, px + (pw * i) / 45, py + ph);
        g.stroke();
      }
    }
    if (run && k < 0.6) { // the scan passing over it
      const sy = py + ph * (0.5 - 0.5 * Math.cos((k / 0.6) * Math.PI * 2));
      g.fillStyle = 'rgba(90,200,255,.28)';
      g.fillRect(px, sy - 26, pw, 26);
      g.fillStyle = '#58ccff';
      g.fillRect(px, sy, pw, 4);
    }
    g.restore();
    PARTS.forEach(([name], i) => {
      const y = h * (0.47 + i * 0.07);
      g.strokeStyle = i === step ? '#6750a4' : '#49454f';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(w * 0.13, y, w * 0.032, 0, 7);
      g.stroke();
      if (i === step) {
        g.fillStyle = '#6750a4';
        g.beginPath();
        g.arc(w * 0.13, y, w * 0.017, 0, 7);
        g.fill();
      }
      g.fillStyle = '#1d1b20';
      g.font = `400 ${w * 0.06}px ${FONT}`;
      g.fillText(name, w * 0.22, y);
    });
    g.textAlign = 'center';
    g.fillStyle = '#1d1b20';
    g.font = `400 ${w * 0.055}px ${FONT}`;
    g.fillText(run && k < 0.62 ? 'Checking…' : `Diagnosis for ${PARTS[step][1]}:`, w / 2, h * 0.8);
    if (!(run && k < 0.62)) g.fillText('Normal (sample)', w / 2, h * 0.835);
    g.fillStyle = '#1e96fc';
    g.beginPath();
    g.roundRect(w * 0.24, h * 0.88, w * 0.52, h * 0.06, 40);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `500 ${w * 0.054}px ${FONT}`;
    g.fillText('Download Report', w / 2, h * 0.911);
  }, 400);
  return { open: (on) => ease(s, on), tick: (t, lit) => ui(t, s.on, lit) };
}

/** RoboDoc-S: the camera above an operation, colouring tissue and instruments as it sees them. */
export function addRobodocS(group, parts, { dot }) {
  const s = { on: 0 };
  const lights = [[-0.17, 0xfff2e6], [0.125, 0xfff2e6], [0.2, 0xff3020]].map(([x, c]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), new THREE.MeshBasicMaterial({ color: c }));
    m.position.copy(B(x, -0.1715, 0.232));
    group.add(m);
    return [m.material, new THREE.Color(c), lamp(group, dot, B(x, -0.18, 0.232), 0.13, c)];
  });
  const beam = lightBeam(group, B(0.02, -0.18, 0.23), new THREE.Vector3(0, -0.05, 1), 0.7, 0.03, 0.2, 0xdfeaff);
  // what it sees, floating above: shapes recognised and coloured
  const seen = liveScreen(group, 0.62, 0.36, B(0, 0.02, 0.62), 0, (g, w, h, t, on) => {
    g.fillStyle = '#3a0f10';
    g.fillRect(0, 0, w, h);
    const k = Math.min(1, (t % 7) / 2.4);
    const blob = (x, y, r, c, n) => {
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * 6.283, rr = r * (1 + 0.13 * Math.sin(a * n + t * 0.8) + 0.07 * Math.cos(a * 2 - t));
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.72);
      }
      g.fillStyle = c;
      g.fill();
    };
    blob(w * 0.3, h * 0.55, w * 0.25, '#8e2b2a', 3);
    blob(w * 0.62, h * 0.4, w * 0.2, '#a34a35', 4);
    blob(w * 0.58, h * 0.8, w * 0.19, '#7a2430', 5);
    g.save();
    g.globalAlpha = 0.62 * k;
    blob(w * 0.3, h * 0.55, w * 0.25, '#37d6a0', 3);
    blob(w * 0.62, h * 0.4, w * 0.2, '#ffb02e', 4);
    blob(w * 0.58, h * 0.8, w * 0.19, '#8f7bff', 5);
    g.restore();
    const tx = w * (0.62 + 0.05 * Math.sin(t * 1.1)), ty = h * (0.52 + 0.06 * Math.cos(t * 0.9));
    g.lineCap = 'round';
    g.strokeStyle = '#cfd6dc';
    g.lineWidth = h * 0.05;
    g.beginPath();
    g.moveTo(w * 1.02, h * 0.02);
    g.lineTo(tx, ty);
    g.stroke();
    if (k > 0.5) {
      g.strokeStyle = '#46b4ff';
      g.lineWidth = 4;
      g.strokeRect(tx - 14, h * 0.03, w - tx + 6, ty - h * 0.03 + 14);
      g.fillStyle = '#46b4ff';
      g.font = `600 ${h * 0.075}px ${FONT}`;
      g.fillText('instrument', tx - 8, ty + h * 0.12);
    }
  });
  const screen = group.children[group.children.length - 1];
  screen.material.transparent = true;
  return {
    open: (on) => ease(s, on),
    tick(t, lit) {
      lights.forEach(([m, c, l]) => {
        m.color.copy(c).multiplyScalar(lit);
        l(lit * (0.35 + 0.65 * s.on));
      });
      beam(s.on * lit * 0.8);
      screen.visible = s.on > 0.02;
      screen.material.opacity = s.on;
      if (screen.visible) seen(t, s.on, lit);
    },
  };
}
