import * as THREE from 'three';
import { M, mesh, grp, G, clamp, lerp, hash, sstep, glow, V } from './util.js';
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const setArm = (g, dir) => g.quaternion.setFromUnitVectors(DOWN, dir.clone().normalize());
export const blink = (t, seed) => { const p = 3.4, k = Math.floor((t + seed) / p); const ph = (t + seed) - k * p - (0.5 + 2.2 * hash(k + seed * 7)); return (ph > 0 && ph < 0.13) ? 0.12 : 1; };
export const speech = (t) => { const phrase = sstep(-0.4, 0.0, Math.sin(t * 1.15 + 0.4) + 0.35 * Math.sin(t * 0.47)); const syl = 0.5 + 0.5 * Math.sin(t * 13.0 + 2 * Math.sin(t * 3.1)); return phrase * (0.2 + 0.8 * syl); };
function localDir(ch, shoulder, pt) {
  const s = shoulder.clone().multiplyScalar(ch.scale).applyAxisAngle(UP, ch.yaw).add(ch.pos);
  return pt.clone().sub(s).applyAxisAngle(UP, -ch.yaw).normalize();
}

// ---------------- Claude: rounded terracotta presenter with a floating spark ----------------
export function makeClaude() {
  const root = new THREE.Group(), body = grp(root);
  const mb = M('#D97757', { flat: false, rough: 0.55 }), md = M('#BC5F42', { flat: false, rough: 0.6 });
  const eyeM = M('#2A1A14', { flat: false, rough: 0.25 }), wh = M('#ffffff', { flat: false, rough: 0.3, em: '#ffffff', ei: 0.4 });
  mesh(body, G.sph(0.62, 40, 30), mb, [0, 0.95, 0], 0, [1, 1.12, 0.95]);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = mesh(body, G.sph(0.085, 16, 12), eyeM, [s * 0.21, 1.14, 0.53], 0, [0.9, 1.25, 0.45]); eyes.push(e);
    mesh(e, G.sph(0.03, 8, 8), wh, [0.03, 0.035, 0.07], 0, [1, 0.8, 1]);
    mesh(body, G.sph(0.09, 12, 8), M('#F0A083', { flat: false }), [s * 0.37, 0.99, 0.47], [0, s * 0.6, 0], [1.2, 0.7, 0.3]).castShadow = false;
  }
  const mouth = grp(body, [0, 0.96, 0.592]);
  mesh(mouth, new THREE.CircleGeometry(0.11, 20, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: '#4A1C12', roughness: 0.6, side: THREE.DoubleSide })).castShadow = false;
  mesh(mouth, new THREE.CircleGeometry(0.06, 12, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: '#E8736A', roughness: 0.6 }), [0, -0.045, 0.003]).castShadow = false;
  const feet = [-1, 1].map(s => mesh(root, G.sph(0.2, 16, 10), md, [s * 0.25, 0.13, 0.06], 0, [1, 0.62, 1.4]));
  const arms = [-1, 1].map(s => { const a = grp(body, [s * 0.6, 1.0, 0.02]); mesh(a, G.cap(0.1, 0.26), mb, [0, -0.22, 0]); mesh(a, G.sph(0.135, 14, 10), md, [0, -0.46, 0]); return a; });
  // spark: 3D starburst floating over the head
  const spark = grp(body, [0, 2.0, 0]);
  const sm = M('#FFE9C4', { flat: false, rough: 0.4, em: '#FFB85A', ei: 1.1 });
  mesh(spark, G.sph(0.075, 12, 8), sm);
  const ig = G.ico(1, 0).getAttribute('position'); const seen = [];
  for (let i = 0; i < ig.count; i++) { const d = V(ig.getX(i), ig.getY(i), ig.getZ(i)).normalize(); if (seen.some(o => o.distanceTo(d) < 0.01)) continue; seen.push(d); }
  seen.forEach((d, i) => { const len = i % 2 ? 0.2 : 0.11; const r = mesh(spark, G.cap(0.03, len), sm, [d.x * (0.13 + len / 2), d.y * (0.13 + len / 2), d.z * (0.13 + len / 2)]); r.quaternion.setFromUnitVectors(UP, d); r.castShadow = false; });
  const sg = glow(spark, '#FFC27A', 1.3, [0, 0, 0], 0.55);
  const SC = 1.06; root.scale.setScalar(SC);
  const restD = [V(-0.3, -1, 0.08), V(0.3, -1, 0.08)];
  const sh = [V(-0.6, 1.0, 0.02), V(0.6, 1.0, 0.02)];
  const ch = { root, scale: SC, pos: V(0, 0, 0), yaw: 0 };
  ch.apply = (p) => {
    const t = p.t, w = p.walkW ?? 0, ph = p.phase ?? 0, talk = (p.talk ?? 0) * (1 - w);
    ch.pos.copy(p.pos); ch.yaw = p.yaw;
    const hop = p.hop ?? 0;
    root.position.copy(p.pos); root.rotation.y = p.yaw;
    const sp = speech(t) * talk;
    const bob = w * 0.11 * Math.abs(Math.sin(ph)) + (1 - w) * 0.018 * Math.sin(t * 2.3) + hop / SC;
    body.position.y = bob;
    body.rotation.set(w * 0.1 + (p.nod ?? 0) + (1 - w) * 0.035 * Math.sin(t * 3.3 + 1) * talk + (p.lean ?? 0), w * 0.1 * Math.sin(ph), w * 0.07 * Math.sin(ph) + (1 - w) * 0.03 * Math.sin(t * 1.7));
    const sq = 1 + 0.025 * Math.sin(t * 4.9) * talk + w * 0.03 * Math.cos(2 * ph) + hop * 0.12;
    body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    feet.forEach((f, i) => { const a = ph + i * Math.PI; f.position.z = 0.06 + w * 0.3 * Math.sin(a); f.position.y = 0.13 + w * 0.2 * Math.max(0, Math.cos(a)) + hop / SC; f.rotation.x = -w * 0.5 * Math.max(0, Math.cos(a)) * Math.sin(a); });
    // arms
    const g = (p.gest ?? 0) * (1 - w);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const b = Math.sin(t * (i ? 4.3 : 3.7) + i * 2) * (0.4 + 0.6 * sp);
      let d = restD[i].clone().lerp(V(s * 0.6, -0.35 + 0.28 * b, 0.62), g * (0.45 + 0.4 * sp));
      if (p.wave && i === (p.waveArm ?? 1)) d.lerp(V(s * (0.45 + 0.3 * Math.sin(t * 10)), 0.95, 0.2), p.wave);
      for (const q of (p.points || [])) { if (!q || q.w <= 0) continue; const ld = localDir(ch, sh[i], q.pt); const side = q.side ?? (ld.x >= 0 ? 1 : 0); if (side === i) d.lerp(ld.add(V(0, 0.03 * Math.sin(t * 5), 0)), q.w); }
      if (p.cheer) d.lerp(V(s * 0.55, 0.85 + 0.08 * Math.sin(t * 12 + i), 0.1), p.cheer);
      const sw = -s * 0.8 * Math.sin(ph);
      d.lerp(V(s * 0.28, -Math.cos(sw), Math.sin(sw)), w);
      setArm(arms[i], d);
    }
    const bl = blink(t, 0.7); eyes.forEach(e => e.scale.y = 1.25 * bl * (1 - 0.25 * (p.smile ?? 0)));
    mouth.scale.set(1 - 0.18 * sp + 0.1 * w, 0.3 + 1.0 * sp + 0.35 * w + 0.5 * (p.cheer ?? 0), 1);
    spark.position.y = 2.0 + 0.05 * Math.sin(t * 2.1) + w * 0.05 * Math.cos(2 * ph);
    spark.rotation.set(t * 0.31, t * 0.9, 0.2 * Math.sin(t * 0.7));
    const ss = 1 + 0.18 * sp + 0.3 * (p.cheer ?? 0); spark.scale.setScalar(ss); sg.material.opacity = 0.45 + 0.3 * sp + 0.3 * (p.cheer ?? 0);
  };
  return ch;
}

// ---------------- Kid: small learner with a glowing slate ----------------
export function makeKid() {
  const root = new THREE.Group(), body = grp(root);
  const skin = M('#D9A074', { flat: false, rough: 0.7 }), hair = M('#3B2A22', { flat: false, rough: 0.8 });
  const tunic = M('#2E8C8A', { flat: false, rough: 0.8 }), scarf = M('#F2C14E', { flat: false, rough: 0.8 });
  const legM = M('#F1E3C6', { flat: false }), shoe = M('#6A4330', { flat: false });
  const legs = [-1, 1].map(s => { const l = grp(root, [s * 0.11, 0.44, 0]); mesh(l, G.cap(0.065, 0.24), legM, [0, -0.2, 0]); mesh(l, G.sph(0.09, 12, 8), shoe, [0, -0.39, 0.04], 0, [1, 0.7, 1.5]); return l; });
  mesh(body, G.cyl(0.16, 0.31, 0.52, 16), tunic, [0, 0.64, 0]);
  mesh(body, G.sph(0.16, 16, 10), tunic, [0, 0.9, 0], 0, [1, 0.5, 1]);
  mesh(body, G.torus(0.2, 0.035, 8, 20), M('#F1E3C6', { flat: false }), [0, 0.5, 0], [Math.PI / 2, 0, 0], [1.3, 1.3, 1]); // belt
  mesh(body, G.torus(0.13, 0.055, 8, 16), scarf, [0, 0.93, 0.01], [Math.PI / 2, 0, 0]);
  mesh(body, G.box(0.1, 0.22, 0.04), scarf, [0.09, 0.8, 0.15], [0.15, 0, -0.15]);
  const head = grp(body, [0, 0.95, 0]);
  mesh(head, G.sph(0.3, 28, 20), skin, [0, 0.27, 0]);
  const hc = mesh(head, new THREE.SphereGeometry(0.318, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, [0, 0.275, -0.01], [-0.42, 0, 0]);
  for (const s of [-1, 1]) {
    mesh(head, G.sph(0.14, 14, 10), hair, [s * 0.26, 0.56, -0.08]);                // buns
    mesh(head, G.torus(0.075, 0.022, 6, 12), scarf, [s * 0.215, 0.48, -0.06], [Math.PI / 2, 0, s * 0.6]);
    mesh(head, G.sph(0.1, 12, 8), hair, [s * 0.13, 0.5, 0.2], 0, [1.25, 0.55, 0.7]);  // fringe
  }
  const eyeM = M('#2A1A14', { flat: false, rough: 0.25 });
  const eyes = [-1, 1].map(s => { const e = mesh(head, G.sph(0.04, 10, 8), eyeM, [s * 0.115, 0.27, 0.272], 0, [1, 1.3, 0.5]); mesh(e, G.sph(0.013, 6, 6), M('#ffffff', { flat: false, em: '#ffffff', ei: 0.5 }), [0.012, 0.015, 0.03]); mesh(head, G.sph(0.05, 8, 6), M('#E88E78', { flat: false }), [s * 0.19, 0.19, 0.225], [0, s * 0.6, 0], [1.1, 0.6, 0.3]).castShadow = false; return e; });
  const mouth = grp(head, [0, 0.165, 0.288]);
  mesh(mouth, new THREE.CircleGeometry(0.05, 14, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: '#6B2A1E', roughness: 0.6, side: THREE.DoubleSide })).castShadow = false;
  const arms = [-1, 1].map(s => { const a = grp(body, [s * 0.2, 0.86, 0]); mesh(a, G.cap(0.055, 0.24), tunic, [0, -0.17, 0]); mesh(a, G.sph(0.07, 10, 8), skin, [0, -0.37, 0]); return a; });
  // slate
  const slate = grp(body);
  mesh(slate, G.box(0.34, 0.25, 0.03), M('#3A4658', { flat: false, rough: 0.4 }));
  const scr = new THREE.MeshStandardMaterial({ color: '#CFF6FF', emissive: '#8FE3FF', emissiveIntensity: 1.3, roughness: 0.3 });
  mesh(slate, G.box(0.29, 0.2, 0.034), scr).castShadow = false;
  const sgl = glow(slate, '#8FE3FF', 0.9, [0, 0, 0], 0.4);
  const SC = 1.0; root.scale.setScalar(SC);
  const restD = [V(-0.2, -1, 0.05), V(0.2, -1, 0.05)], sh = [V(-0.2, 0.86, 0), V(0.2, 0.86, 0)];
  const ch = { root, scale: SC, pos: V(0, 0, 0), yaw: 0 };
  ch.apply = (p) => {
    const t = p.t, w = p.walkW ?? 0, ph = p.phase ?? 0, run = p.run ?? 0, nw = 1 - w;
    ch.pos.copy(p.pos); ch.yaw = p.yaw;
    const hop = p.hop ?? 0, cheer = (p.cheer ?? 0) * nw, lean = (p.lean ?? 0) * nw, sl = (p.slate ?? 0) * nw;
    root.position.copy(p.pos); root.position.y += hop; root.rotation.y = p.yaw;
    const amp = 0.62 + 0.35 * run;
    legs.forEach((l, i) => { const a = ph + i * Math.PI; l.rotation.x = -w * amp * Math.sin(a) + hop * 0.8 * (i ? 1 : -1) * 0.3; l.position.y = 0.44 + w * 0.05 * Math.max(0, Math.cos(a)); });
    body.position.y = w * (0.035 + 0.03 * run) * Math.abs(Math.sin(ph)) + nw * 0.008 * Math.sin(t * 2.6 + 1) - lean * 0.12;
    body.rotation.set(w * (0.08 + 0.18 * run) + lean, w * 0.12 * Math.sin(ph), nw * 0.025 * Math.sin(t * 1.9 + 2));
    // head look
    let hy = 0, hp = 0;
    if (p.look) { const d = localDir(ch, V(0, 1.2, 0), p.look); hy = clamp(Math.atan2(d.x, d.z), -1.25, 1.25); hp = clamp(Math.asin(clamp(d.y, -1, 1)), -0.55, 0.7); }
    const lw = (p.lookW ?? 1) * nw;
    head.rotation.set(-(hp * lw) - lean * 0.6 + w * 0.05 + 0.04 * Math.sin(t * 1.3) * nw, hy * lw, 0.05 * Math.sin(t * 0.9 + 1) * nw + (p.tilt ?? 0), 'YXZ');
    // slate hip -> held
    slate.position.set(lerp(0.3, 0.0, sl), lerp(0.5, 0.74, sl), lerp(0.02, 0.36, sl));
    slate.rotation.set(lerp(0.0, -0.95, sl), lerp(Math.PI / 2, 0, sl), lerp(0.12, 0, sl));
    scr.emissiveIntensity = 1.0 + 0.9 * sl + 0.25 * Math.sin(t * 3.1) + (p.slateFlash ?? 0) * 1.5; sgl.material.opacity = 0.3 + 0.35 * sl + (p.slateFlash ?? 0) * 0.4;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      let d = restD[i].clone();
      if (sl > 0) d.lerp(V(s * 0.3 + (i === 0 ? 0.12 * Math.sin(t * 9) * (p.tap ?? 0) : 0), -0.42 + (i === 0 ? 0.1 * Math.abs(Math.sin(t * 9)) * (p.tap ?? 0) : 0), 0.85), sl);
      for (const q of (p.points || [])) { if (!q || q.w <= 0) continue; const ld = localDir(ch, sh[i], q.pt); const side = q.side ?? (ld.x >= 0 ? 1 : 0); if (side === i) d.lerp(ld, q.w * nw); }
      if (p.wave && i === 1) d.lerp(V(0.45 + 0.3 * Math.sin(t * 11), 0.9, 0.2), p.wave * nw);
      if (cheer) d.lerp(V(s * 0.5, 0.9 + 0.06 * Math.sin(t * 13 + i), 0.05), cheer);
      const sw = -s * (0.7 + 0.5 * run) * Math.sin(ph);
      d.lerp(V(s * (0.2 + 0.15 * run), -Math.cos(sw), Math.sin(sw)), w);
      setArm(arms[i], d);
    }
    const bl = blink(t, 2.1); eyes.forEach(e => e.scale.y = 1.3 * bl);
    mouth.scale.set(1, 0.5 + 0.9 * cheer + 0.5 * (p.awe ?? 0) + 0.3 * run * w, 1);
  };
  return ch;
}
