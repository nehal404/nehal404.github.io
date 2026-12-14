// LightLayer: the site's light (the hero name's particles) for any set of lines.
//
// Give it groups of points: 'outline' groups shed light outward like the hero letters, 'flow'
// groups stream light along their direction, like data moving. Each group has a level (how lit
// it is, 0…1), a flare (a brief brightening) and a dim. A comet ("packet") can travel anywhere.
// The host owns the animation loop and calls update(dt, t) and draw() every frame.

export const TINT = {
  trigger: [1.0, 0.84, 0.58],
  ai: [0.8, 0.78, 1.0],
  logic: [0.66, 0.9, 1.0],
  app: [1.0, 1.0, 1.0],
  human: [1.0, 0.72, 0.8],
  output: [0.75, 1.0, 0.82],
};

const VS = `
attribute vec2 a_pos;
attribute float a_size;
attribute vec4 a_col;
uniform vec2 u_res;
uniform float u_dpr;
varying vec4 v_col;
void main() {
  vec2 p = a_pos / u_res * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  gl_PointSize = a_size * u_dpr;
  v_col = a_col;
}`;
const FS = `
precision mediump float;
varying vec4 v_col;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  float a = (exp(-r2 * 18.0) + 0.2 * exp(-r2 * 2.6)) * v_col.a;
  gl_FragColor = vec4(v_col.rgb * a, a);
}`;

const rand = (a, b) => a + Math.random() * (b - a);

export function createLightLayer(canvas, { max = 14000 } = {}) {
  const MAX = max;
  const px = new Float32Array(MAX);
  const py = new Float32Array(MAX);
  const vx = new Float32Array(MAX);
  const vy = new Float32Array(MAX);
  const age = new Float32Array(MAX);
  const life = new Float32Array(MAX);
  const size = new Float32Array(MAX);
  const bright = new Float32Array(MAX);
  const cr = new Float32Array(MAX);
  const cg = new Float32Array(MAX);
  const cb = new Float32Array(MAX);
  const gpu = new Float32Array(MAX * 7);
  let count = 0;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let density = 1;
  const groups = new Map();
  const packet = { x: 0, y: 0, dx: 1, dy: 0, on: false, acc: 0 };
  const mouse = { x: -1e4, y: -1e4 };
  const stats = { count: 0 };

  function spawn(x, y, vX, vY, lf, sz, br, col) {
    if (count >= MAX) return;
    const i = count++;
    px[i] = x;
    py[i] = y;
    vx[i] = vX;
    vy[i] = vY;
    age[i] = 0;
    life[i] = lf;
    size[i] = sz;
    bright[i] = br;
    cr[i] = col[0];
    cg[i] = col[1];
    cb[i] = col[2];
  }

  // ---------- WebGL (Canvas2D fallback) ----------
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  let prog;
  let buf;
  let loc;
  if (gl) {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    buf = gl.createBuffer();
    loc = {
      pos: gl.getAttribLocation(prog, 'a_pos'),
      size: gl.getAttribLocation(prog, 'a_size'),
      col: gl.getAttribLocation(prog, 'a_col'),
      res: gl.getUniformLocation(prog, 'u_res'),
      dpr: gl.getUniformLocation(prog, 'u_dpr'),
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, gpu.byteLength, gl.DYNAMIC_DRAW);
  }
  const ctx2d = gl ? null : canvas.getContext('2d');

  function resize(w, h, d) {
    W = w;
    H = h;
    dpr = d;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    density = w < 560 ? 0.6 : 1;
  }

  /** groups: [{ id, type: 'outline'|'flow', pts: [{x,y}], tint: [r,g,b] }] */
  function setGroups(list) {
    groups.clear();
    count = 0;
    for (const g of list) {
      const n = g.pts.length;
      if (n < 2) continue;
      const ax = new Float32Array(n);
      const ay = new Float32Array(n);
      const nx = new Float32Array(n);
      const ny = new Float32Array(n);
      let cx = 0;
      let cy = 0;
      g.pts.forEach((p) => {
        cx += p.x / n;
        cy += p.y / n;
      });
      let len = 0;
      for (let i = 0; i < n; i++) {
        const p = g.pts[i];
        ax[i] = p.x;
        ay[i] = p.y;
        const a = g.pts[Math.max(0, i - 1)];
        const b = g.pts[Math.min(n - 1, i + 1)];
        let tx = b.x - a.x;
        let ty = b.y - a.y;
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        if (i) len += Math.hypot(p.x - g.pts[i - 1].x, p.y - g.pts[i - 1].y);
        if (g.type === 'flow') {
          nx[i] = tx;
          ny[i] = ty;
        } else {
          // outward normal
          let ox = -ty;
          let oy = tx;
          if (ox * (p.x - cx) + oy * (p.y - cy) < 0) {
            ox = -ox;
            oy = -oy;
          }
          nx[i] = ox;
          ny[i] = oy;
        }
      }
      groups.set(g.id, { id: g.id, type: g.type, ax, ay, nx, ny, n, len, cx, cy, tint: g.tint || TINT.app, level: 0, target: 0, flare: 0, dim: 0, acc: 0 });
    }
  }

  function burst(id, k = 80) {
    const g = groups.get(id);
    if (!g) return;
    for (let m = 0; m < k; m++) {
      const i = (Math.random() * g.n) | 0;
      const sp = rand(60, 170);
      const ox = g.type === 'flow' ? -g.ny[i] : g.nx[i];
      const oy = g.type === 'flow' ? g.nx[i] : g.ny[i];
      const s = g.type === 'flow' && Math.random() < 0.5 ? -1 : 1;
      spawn(g.ax[i], g.ay[i], ox * sp * s + rand(-20, 20), oy * sp * s + rand(-20, 20), rand(0.4, 0.9), rand(4, 8), 1, g.tint);
    }
  }

  function emit(dt) {
    for (const g of groups.values()) {
      g.level += Math.sign(g.target - g.level) * Math.min(Math.abs(g.target - g.level), dt * 2.2);
      g.flare = Math.max(0, g.flare - dt * 1.4);
      if (g.level <= 0.001) continue;
      const dimK = 1 - g.dim * 0.75;
      const fl = 1 + g.flare;
      if (g.type === 'outline') {
        g.acc += g.len * 1.45 * density * g.level * (1 + g.flare * 2.4) * dt;
        while (g.acc >= 1) {
          g.acc -= 1;
          const i = (Math.random() * g.n) | 0;
          const j = rand(-0.8, 0.8);
          const drift = rand(3, 12) * fl;
          spawn(g.ax[i] + g.nx[i] * j, g.ay[i] + g.ny[i] * j, g.nx[i] * drift + rand(-2, 2), g.ny[i] * drift + rand(-2, 2), rand(0.9, 1.9), rand(4.5, 8.5), rand(0.55, 1) * dimK * g.level * (1 + g.flare * 0.8), g.tint);
        }
      } else {
        g.acc += g.len * 2.8 * density * g.level * (1 + g.flare * 2) * dt;
        while (g.acc >= 1) {
          g.acc -= 1;
          const i = (Math.random() * g.n) | 0;
          const sp = rand(18, 34) * fl;
          spawn(g.ax[i] + rand(-0.8, 0.8), g.ay[i] + rand(-0.8, 0.8), g.nx[i] * sp, g.ny[i] * sp, rand(0.7, 1.3), rand(3.5, 6.5), rand(0.45, 0.85) * dimK * g.level, g.tint);
        }
      }
    }
    if (packet.on) {
      packet.acc += 950 * dt;
      while (packet.acc >= 1) {
        packet.acc -= 1;
        const back = rand(10, 70);
        spawn(packet.x + rand(-3, 3), packet.y + rand(-3, 3), -packet.dx * back + rand(-18, 18), -packet.dy * back + rand(-18, 18), rand(0.35, 0.8), rand(5, 10), rand(0.7, 1.2), [1, 0.95, 0.85]);
      }
    }
  }

  function update(dt, t) {
    emit(dt);
    const mxr = mouse.x;
    const myr = mouse.y;
    let j = 0;
    for (let i = 0; i < count; i++) {
      age[i] += dt;
      if (age[i] >= life[i]) continue;
      vx[i] += Math.sin(py[i] * 0.045 + t * 1.3) * 9 * dt;
      vy[i] += Math.cos(px[i] * 0.04 + t * 1.1) * 9 * dt;
      const dx = mxr - px[i];
      const dy = myr - py[i];
      const d2 = dx * dx + dy * dy;
      if (d2 < 8100) {
        const f = (1 - d2 / 8100) * 260 * dt;
        const d = Math.sqrt(d2) || 1;
        vx[i] += (dx / d) * f;
        vy[i] += (dy / d) * f;
      }
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      if (j !== i) {
        px[j] = px[i];
        py[j] = py[i];
        vx[j] = vx[i];
        vy[j] = vy[i];
        age[j] = age[i];
        life[j] = life[i];
        size[j] = size[i];
        bright[j] = bright[i];
        cr[j] = cr[i];
        cg[j] = cg[i];
        cb[j] = cb[i];
      }
      j++;
    }
    count = j;
    stats.count = count;
  }

  function draw() {
    if (gl) {
      for (let i = 0; i < count; i++) {
        const a = Math.min(1, age[i] * 7) * (1 - age[i] / life[i]) * bright[i];
        const o = i * 7;
        gpu[o] = px[i] * dpr;
        gpu[o + 1] = py[i] * dpr;
        gpu[o + 2] = size[i];
        gpu[o + 3] = cr[i];
        gpu[o + 4] = cg[i];
        gpu[o + 5] = cb[i];
        gpu[o + 6] = a;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!count) return;
      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, gpu.subarray(0, count * 7));
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform1f(loc.dpr, dpr);
      gl.enableVertexAttribArray(loc.pos);
      gl.vertexAttribPointer(loc.pos, 2, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(loc.size);
      gl.vertexAttribPointer(loc.size, 1, gl.FLOAT, false, 28, 8);
      gl.enableVertexAttribArray(loc.col);
      gl.vertexAttribPointer(loc.col, 4, gl.FLOAT, false, 28, 12);
      gl.drawArrays(gl.POINTS, 0, count);
    } else if (ctx2d) {
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, W, H);
      ctx2d.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i += 2) {
        const a = Math.min(1, age[i] * 7) * (1 - age[i] / life[i]) * bright[i];
        ctx2d.fillStyle = `rgba(${(cr[i] * 255) | 0},${(cg[i] * 255) | 0},${(cb[i] * 255) | 0},${a * 0.8})`;
        ctx2d.fillRect(px[i] - 0.8, py[i] - 0.8, 1.6, 1.6);
      }
    }
  }

  return {
    resize,
    setGroups,
    group: (id) => groups.get(id),
    groups,
    burst,
    packet,
    mouse,
    stats,
    get count() {
      return count;
    },
    clear() {
      groups.clear();
      count = 0;
      packet.on = false;
    },
    update,
    draw,
    destroy() {
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
