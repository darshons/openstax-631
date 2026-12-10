import * as THREE from 'three';
export const D2R = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const pulse = (x, a, b, c, d) => sstep(a, b, x) * (1 - sstep(c, d, x));
export const lerpAngle = (a, b, t) => { const P = Math.PI * 2; const d = (((b - a + Math.PI) % P) + P) % P - Math.PI; return a + d * t; };
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const pol = (r, deg, y = 0) => new THREE.Vector3(r * Math.cos(deg * D2R), y, r * Math.sin(deg * D2R));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
// hop: a single parabolic hop of height h lasting d seconds starting at e=0
export const hopf = (e, h = 0.3, d = 0.42) => (e > 0 && e < d) ? h * Math.sin(Math.PI * e / d) : 0;
// pop: overshoot scale-in 0->1
export const pop = (x) => { x = clamp(x); return 1 - Math.pow(1 - x, 3) + 0.22 * Math.sin(Math.PI * x); };

const mats = new Map();
export function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!o.own && mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.88, metalness: o.metal ?? 0, flatShading: o.flat ?? true,
    emissive: o.em ?? '#000000', emissiveIntensity: o.ei ?? 1,
    transparent: !!o.op, opacity: o.op ?? 1, side: o.side ?? THREE.FrontSide,
  });
  if (o.op) m.depthWrite = false;
  if (!o.own) mats.set(key, m);
  return m;
}
export function mesh(parent, geo, mat, p = [0, 0, 0], r = 0, s = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s);
  m.castShadow = !mat.transparent; m.receiveShadow = true;
  parent.add(m); return m;
}
export function grp(parent, p = [0, 0, 0], r = 0) { const g = new THREE.Group(); g.position.set(p[0], p[1], p[2]); if (r) g.rotation.set(r[0], r[1], r[2]); parent.add(g); return g; }
export const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl: (rt, rb, h, n = 16) => new THREE.CylinderGeometry(rt, rb, h, n),
  sph: (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  cone: (r, h, n = 8) => new THREE.ConeGeometry(r, h, n),
  torus: (R, r, a = 8, b = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, a, b, arc),
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12),
  circ: (r, n = 32) => new THREE.CircleGeometry(r, n),
  plane: (w, h) => new THREE.PlaneGeometry(w, h),
};
// wall of size w x h x d (centered on x, base at y=0, centered z) with arched openings [{x,w,h}]
export function archWallGeo(w, h, d, ops = []) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0);
  for (const o of [...ops].sort((a, b) => a.x - b.x)) {
    const r = o.w / 2;
    s.lineTo(o.x - r, 0); s.lineTo(o.x - r, o.h - r); s.absarc(o.x, o.h - r, r, Math.PI, 0, true); s.lineTo(o.x + r, 0);
  }
  s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -d / 2); return g;
}
// gable prism: ridge along x, width w (x), span d (z), height h, base at y=0
export function gableGeo(w, d, h) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g;
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SERIF = 'Sniglet, "DejaVu Sans", sans-serif';
export const SANS = 'Sniglet, "DejaVu Sans", sans-serif';
function rr(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
// carved stone plaque with 1-2 text lines; returns group facing +z
export function plaque(lines, w, h, o = {}) {
  if (typeof lines === 'string') lines = [lines];
  const pw = 1024, ph = Math.round(1024 * h / w);
  const tex = canvasTex(pw, ph, (x) => {
    x.fillStyle = o.bg ?? '#F6EBD3'; x.fillRect(0, 0, pw, ph);
    x.strokeStyle = o.edge ?? '#B8905A'; x.lineWidth = ph * 0.05; rr(x, ph * 0.07, ph * 0.07, pw - ph * 0.14, ph - ph * 0.14, ph * 0.1); x.stroke();
    x.fillStyle = o.fg ?? '#4A2E1C'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const n = lines.length; let fs = ph * (n === 1 ? 0.56 : 0.34);
    x.font = `bold ${fs}px ${SERIF}`;
    const mw = Math.max(...lines.map(l => x.measureText(l).width)); if (mw > pw * 0.84) fs *= pw * 0.84 / mw;
    x.font = `bold ${fs}px ${SERIF}`;
    lines.forEach((l, i) => x.fillText(l, pw / 2, ph / 2 + (i - (n - 1) / 2) * fs * 1.18 + fs * 0.04));
  });
  const g = new THREE.Group();
  mesh(g, G.box(w + 0.14, h + 0.14, 0.1), M('#C9A878'), [0, 0, -0.05]);
  const m = new THREE.Mesh(G.plane(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 }));
  m.position.z = 0.005; m.receiveShadow = true; g.add(m);
  return g;
}
let _glow;
export function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  return _glow;
}
export function glow(parent, color, size, p = [0, 0, 0], op = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false }));
  s.scale.setScalar(size); s.position.set(p[0], p[1], p[2]); parent.add(s); s.userData.size = size; return s;
}
export function iconTex(kind, color) {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = color; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 14; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
    if (kind === 'check') { x.moveTo(38, 66); x.lineTo(56, 84); x.lineTo(90, 44); } else { x.moveTo(42, 42); x.lineTo(86, 86); x.moveTo(86, 42); x.lineTo(42, 86); }
    x.stroke();
  });
}
export function textTex(txt, color = '#fff', bg = null) {
  return canvasTex(128, 128, (x) => {
    if (bg) { x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); }
    x.fillStyle = color; x.font = `800 84px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70);
  });
}
export function sprite(parent, tex, size, p = [0, 0, 0]) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(size); s.position.set(p[0], p[1], p[2]); parent.add(s); return s;
}
