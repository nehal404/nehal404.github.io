import * as THREE from 'three';

/**
 * On top of the cabinet: a small brass plate. Her name and where the work was done, with the
 * logos of the lab and the university, all engraved in the same way.
 */
export function makePlaque(env, { name, line, logos = [] }) {
  const W = 2.16, H = 0.36, K = 850; // K: pixels per unit of the drawing
  const sheet = () => Object.assign(document.createElement('canvas'), { width: W * K, height: H * K });
  const w = W * K, h = H * K;
  const words = (g, dy = 0) => {
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.letterSpacing = '20px';
    g.font = "500 122px 'Geist Variable', system-ui, sans-serif";
    g.fillText(name, w / 2 + 10, h * 0.54 + dy);
    g.letterSpacing = '5px';
    g.font = "500 54px 'Geist Variable', system-ui, sans-serif";
    g.fillText(line, w / 2 + 2, h * 0.79 + dy);
  };

  // the colour: brushed brass, with the letters cut into it
  const c = sheet(), g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, w, h);
  [[0, '#b98a3c'], [0.28, '#e9c67a'], [0.5, '#c79a49'], [0.74, '#f0d38d'], [1, '#a97a30']].forEach(([o, v]) => base.addColorStop(o, v));
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,240,200,.05)' : 'rgba(60,35,5,.06)';
    g.fillRect(rnd() * w - 200, rnd() * h, 200 + rnd() * 700, 1.4);
  }
  g.strokeStyle = 'rgba(66,40,8,.55)';
  g.lineWidth = 4;
  g.strokeRect(20, 20, w - 40, h - 40);
  g.fillStyle = 'rgba(255,240,200,.75)'; // light catches the lower edge of each cut
  words(g, 3);
  g.fillStyle = '#2b1a05';
  words(g);
  // the logos are cut in as well, once they have arrived
  logos.forEach((id, i) => {
    const img = new Image();
    img.onload = () => {
      const k = (h * (id === 'lab' ? 0.7 : 0.62)) / img.height, lw = img.width * k, lh = img.height * k;
      const x = (i ? w - h * 0.72 : h * 0.72) - lw / 2, y = (h - lh) / 2;
      for (const [colour, dy] of [['rgba(255,240,200,.75)', 3], ['#2b1a05', 0]]) {
        const cut = Object.assign(document.createElement('canvas'), { width: Math.ceil(lw), height: Math.ceil(lh) }), q = cut.getContext('2d');
        q.imageSmoothingQuality = 'high';
        q.drawImage(img, 0, 0, lw, lh);
        q.globalCompositeOperation = 'source-in';
        q.fillStyle = colour;
        q.fillRect(0, 0, lw, lh);
        g.drawImage(cut, x, y + dy);
      }
      map.needsUpdate = true;
    };
    img.src = `/cabinet/logos/${id}.webp`;
  });
  for (const x of [50, w - 50]) {
    const s = g.createRadialGradient(x - 4, h / 2 - 4, 2, x, h / 2, 13);
    s.addColorStop(0, '#fff0c4');
    s.addColorStop(1, '#8a6224');
    g.fillStyle = s;
    g.beginPath();
    g.arc(x, h / 2, 12, 0, 7);
    g.fill();
    g.fillStyle = '#4a300c';
    g.fillRect(x - 8, h / 2 - 1.5, 16, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const face = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, metalness: 0.9, roughness: 0.34, envMap: env });
  const side = new THREE.MeshStandardMaterial({ color: 0xa97c34, emissive: 0x3a2508, metalness: 0.9, roughness: 0.4, envMap: env });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.04), [side, side, side, side, face, side]);
  const group = new THREE.Group();
  plate.position.y = H / 2;
  group.add(plate);
  /** k: how lit it is, 0 to 1 */
  const light = (k) => {
    face.emissiveIntensity = 0.62 * k;
    face.envMapIntensity = 0.9 * k;
    side.emissiveIntensity = side.envMapIntensity = k;
  };
  return { group, height: H, light };
}
