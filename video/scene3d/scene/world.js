import * as THREE from 'three';
import { M, mesh, grp, G, V, pol, D2R, clamp, lerp, sstep, pulse, hash, rng, hopf, pop, archWallGeo, gableGeo, canvasTex, plaque, glow, glowTex, iconTex, textTex, sprite } from './util.js';

export const COL = {
  stone: '#EAD6B2', stoneD: '#D6BA8E', stoneL: '#F5E9D0', roof: '#BA5638', roofD: '#9C452E', wood: '#A0724A', woodD: '#70492E',
  grass: '#A3BF68', grassD: '#8DAF5C', cyp: '#3F6B4C', cypD: '#345C42', olive: '#93A871', pea: '#6DB457', peaL: '#9FD46E', soil: '#7B5237', gold: '#F3C766',
  g2: '#5AA9F0', g6: '#A98BF5', g3: '#7BD66B', g1: '#FFC24A',
};
const C = COL;
export const SUN_AZ = 65, SUN_EL = 42;

// ------------------------------------------------------------ small props
function cypress(env, parent, x, z, h = 7, y = 0) {
  const g = grp(parent, [x, y, z]);
  mesh(g, G.cyl(0.1, 0.14, 0.8, 6), M(C.woodD), [0, 0.4, 0]);
  const top = grp(g, [0, 0.6, 0]);
  mesh(top, G.cone(h * 0.105, h * 0.8, 7), M(C.cyp), [0, h * 0.4, 0]);
  mesh(top, G.cone(h * 0.075, h * 0.55, 6), M(C.cypD), [0, h * 0.68, 0], [0, 0.5, 0]);
  env.sways.push({ g: top, ph: x * 0.7 + z * 0.3, amp: 0.018 });
  return g;
}
function olive(env, parent, x, z, s = 1) {
  const g = grp(parent, [x, 0, z]); g.scale.setScalar(s);
  mesh(g, G.cyl(0.12, 0.2, 1.3, 6), M(C.woodD), [0, 0.65, 0], [0, 0, 0.08]);
  const top = grp(g, [0, 1.3, 0]);
  mesh(top, G.ico(0.95, 1), M(C.olive), [0, 0.55, 0], 0, [1.2, 0.85, 1.1]);
  mesh(top, G.ico(0.6, 1), M('#A3B67F'), [0.6, 0.9, 0.2]);
  mesh(top, G.ico(0.55, 1), M('#869C66'), [-0.6, 0.75, -0.2]);
  env.sways.push({ g: top, ph: x + z, amp: 0.012 });
  return g;
}
function peaVine(env, parent, x, y, z, h = 2, seed = 1) {
  const g = grp(parent, [x, y, z]); const n = Math.max(3, Math.round(h / 0.38));
  for (let i = 0; i < n; i++) {
    const a = hash(seed * 13 + i) * 6.28, r = 0.1 + 0.12 * hash(seed + i * 3.1), yy = (i + 0.5) / n * h;
    mesh(g, G.ico(0.2 + 0.1 * hash(seed + i), 0), M(i % 2 ? C.pea : C.peaL), [Math.cos(a) * r, yy, Math.sin(a) * r], [a, a * 2, 0], [1, 0.75, 1]);
    if (i % 2 === 0) mesh(g, G.cap(0.035, 0.2), M('#B7E07A', { flat: false }), [Math.cos(a + 2) * 0.24, yy - 0.05, Math.sin(a + 2) * 0.24 + 0.05], [0, 0, 0.5]);
    if (i % 3 === 1) mesh(g, G.ico(0.07, 0), M(hash(seed + i * 7) > 0.5 ? '#F7F2FF' : '#B77BD9'), [Math.cos(a + 4) * 0.27, yy + 0.05, Math.sin(a + 4) * 0.27]);
  }
  env.sways.push({ g, ph: x * 1.3 + z + seed, amp: 0.05 });
  return g;
}
function trellis(env, parent, x0, x1, z, h = 2.2, seed = 1) {
  const n = Math.round((x1 - x0) / 1.5);
  for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); mesh(parent, G.cyl(0.04, 0.05, h, 5), M(C.wood), [x, h / 2, z]); peaVine(env, parent, x, 0.1, z + 0.06, h * 0.92, seed + i * 5); }
  for (const yy of [h * 0.45, h * 0.95]) mesh(parent, G.box(x1 - x0 + 0.2, 0.04, 0.04), M(C.wood), [(x0 + x1) / 2, yy, z]);
}
function lantern(env, parent, x, z, h = 2.3) {
  const g = grp(parent, [x, 0, z]);
  mesh(g, G.cyl(0.07, 0.11, h, 6), M(C.stoneD), [0, h / 2, 0]);
  mesh(g, G.box(0.34, 0.4, 0.34), M('#FFE3A0', { em: '#FFC766', ei: 1.4 }), [0, h + 0.2, 0]);
  mesh(g, G.cone(0.32, 0.26, 4), M(C.roofD), [0, h + 0.53, 0], [0, Math.PI / 4, 0]);
  env.flick.push({ s: glow(g, '#FFC766', 1.5, [0, h + 0.2, 0], 0.5), ph: x + z });
}
function pot(parent, x, z, s = 1, fruit = '#F4C542') {
  const g = grp(parent, [x, 0, z]); g.scale.setScalar(s);
  mesh(g, G.cyl(0.38, 0.27, 0.55, 10), M(C.roof), [0, 0.275, 0]); mesh(g, G.cyl(0.42, 0.42, 0.08, 10), M(C.roofD), [0, 0.55, 0]);
  mesh(g, G.cyl(0.05, 0.05, 0.5, 5), M(C.woodD), [0, 0.8, 0]); mesh(g, G.ico(0.5, 1), M('#6E9E55'), [0, 1.35, 0]);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; mesh(g, G.ico(0.08, 0), M(fruit), [Math.cos(a) * 0.42, 1.25 + 0.2 * Math.sin(i * 2), Math.sin(a) * 0.42]); }
}
function gem(st, color, p) {
  const g = grp(st.g, p); const m = M(color, { own: true, em: color, ei: 1.6, rough: 0.3 });
  mesh(g, new THREE.OctahedronGeometry(0.26, 0), m).castShadow = false; const s = glow(g, color, 1.8, [0, 0, 0], 0.7);
  st.gem = { g, s, p, color, world: null }; g.scale.setScalar(0.001);
}
function gemUpdate(st, t, P, from) {
  const k = sstep(0.86, 0.97, P), q = st.gem;
  q.g.position.set(lerp(from[0], q.p[0], k), lerp(from[1], q.p[1], k) + 0.08 * Math.sin(t * 2), lerp(from[2], q.p[2], k));
  q.g.scale.setScalar(Math.max(0.001, pop(sstep(0.86, 0.93, P)))); q.g.rotation.y = t * 1.2;
}
function burst(parent, n, color) { // little star particles
  const arr = []; for (let i = 0; i < n; i++) arr.push(glow(parent, color, 0.25, [0, 0, 0], 0)); return arr;
}
function burstUpdate(arr, e, p, r = 0.7, dur = 0.7) {
  arr.forEach((s, i) => {
    if (e <= 0 || e >= dur) { s.material.opacity = 0; return; }
    const a = i / arr.length * 6.283 + 0.4, x = e / dur, d = r * (1 - Math.pow(1 - x, 2));
    s.position.set(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d + 0.2 * x, p[2]); s.material.opacity = 1 - x; s.scale.setScalar(0.3 * (1 - 0.5 * x));
  });
}

// ------------------------------------------------------------ environment
export function buildEnv(scene) {
  const env = { sways: [], flick: [], clouds: [], birds: [] };
  const R = rng(7);
  // sky dome
  const sky = canvasTex(2048, 1024, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h * 0.56);
    g.addColorStop(0, '#5E8FCB'); g.addColorStop(0.45, '#9CC0E0'); g.addColorStop(0.75, '#F1D9B8'); g.addColorStop(0.9, '#FFD39A'); g.addColorStop(1, '#FFC98C');
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#F7CF9C'; x.fillRect(0, h * 0.56, w, h);
    const u = (((180 - SUN_AZ) / 360) % 1 + 1) % 1, cy = h * (90 - 14) / 180;
    for (const dx of [-w, 0, w]) {
      const cx = u * w + dx; const rg = x.createRadialGradient(cx, cy, 0, cx, cy, h * 0.5);
      rg.addColorStop(0, 'rgba(255,246,214,1)'); rg.addColorStop(0.08, 'rgba(255,226,160,0.85)'); rg.addColorStop(0.3, 'rgba(255,190,120,0.4)'); rg.addColorStop(1, 'rgba(255,180,110,0)');
      x.fillStyle = rg; x.fillRect(0, 0, w, h);
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 24), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, toneMapped: false })); scene.add(dome);
  scene.fog = new THREE.Fog('#F6D2A2', 60, 260);
  // ground
  const gnd = mesh(scene, G.circ(260, 64), M(C.grass, { flat: false, rough: 1 }), [0, 0, 0], [-Math.PI / 2, 0, 0]); gnd.castShadow = false;
  const flat = (geo, col, y) => { const m = mesh(scene, geo, M(col, { flat: false, rough: 0.95 }), [0, y, 0], [-Math.PI / 2, 0, 0]); m.castShadow = false; return m; };
  flat(new THREE.RingGeometry(15.4, 18.6, 96), '#D8BE94', 0.02); flat(new THREE.RingGeometry(15.65, 18.35, 96), '#EFE0C2', 0.03);
  flat(G.circ(8.0, 64), '#D8BE94', 0.02); flat(G.circ(7.75, 64), '#F1E4C8', 0.03);
  flat(new THREE.RingGeometry(5.6, 5.85, 64), '#D9A87C', 0.04); flat(new THREE.RingGeometry(3.3, 3.5, 64), '#D9A87C', 0.04);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; const m = mesh(scene, G.plane(0.1, 2.1), M('#DDB98C', { flat: false }), [Math.cos(a) * 4.55, 0.04, Math.sin(a) * 4.55], [-Math.PI / 2, 0, -a + Math.PI / 2]); m.castShadow = false; }
  const strip = (a, b, w, col = '#EFE0C2', y = 0.025) => { const d = b.clone().sub(a), L = d.length(); const m = mesh(scene, G.plane(w, L), M(col, { flat: false, rough: 0.95 }), [(a.x + b.x) / 2, y, (a.z + b.z) / 2], [-Math.PI / 2, 0, Math.atan2(d.x, d.z) + Math.PI]); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(d.x, d.z), 0); m.castShadow = false; };
  for (const a of [15, 90, 165, 240, 270, 300]) strip(pol(7.7, a), pol(15.7, a), 2.0);
  strip(V(0, 0, 18.3), V(0, 0, 60), 3.2); strip(V(0, 0, -18.3), V(0, 0, -70), 2.8);
  // lawn details: lavender + flower beds (low, inside the ring)
  for (let i = 0; i < 70; i++) {
    const a = R() * 360, r = 9 + R() * 5.6; if ([15, 90, 165, 240, 270, 300].some(s => Math.abs(((a - s + 540) % 360) - 180) < 9)) continue;
    const p = pol(r, a); const c = ['#B08BD8', '#C9A3E8', '#F2E6A0', '#F5F0E6', '#E89A7A'][i % 5];
    mesh(scene, G.ico(0.22 + R() * 0.12, 0), M('#7FA65A'), [p.x, 0.12, p.z], [R(), R(), 0], [1.3, 0.7, 1.3]); mesh(scene, G.ico(0.1, 0), M(c), [p.x + 0.1, 0.3, p.z]); mesh(scene, G.ico(0.08, 0), M(c), [p.x - 0.12, 0.27, p.z + 0.1]);
  }
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, r = 30 + R() * 60; mesh(scene, G.circ(2 + R() * 4, 9), M(i % 2 ? C.grassD : '#B5CB74', { flat: false }), [Math.cos(a) * r, 0.01, Math.sin(a) * r], [-Math.PI / 2, 0, 0]).castShadow = false; }
  // outer trees
  const free = (x, z) => !(Math.abs(x) < 8 && z > 18) && !(Math.abs(x) < 6 && z < -18);
  for (let i = 0; i < 90; i++) {
    const a = R() * 360, r = 33 + R() * 45, p = pol(r, a); if (!free(p.x, p.z)) continue;
    if (R() < 0.6) cypress(env, scene, p.x, p.z, 6 + R() * 4.5); else olive(env, scene, p.x, p.z, 1.2 + R() * 0.9);
  }
  for (const a of [50, 70, 107, 145, 202, 218, 258, 282, 325, 345]) { const p = pol(19.3, a); lantern(env, scene, p.x, p.z); }
  // filler: little workshops, walls and trellises around the outer ring between the stops
  const house = (a, r, w, h, d, rot = 0) => { const p = pol(r, a), g = grp(scene, [p.x, 0, p.z], [0, Math.atan2(-p.x, -p.z) + rot, 0]); mesh(g, G.box(w, h, d), M(R() > 0.5 ? C.stone : C.stoneD), [0, h / 2, 0]); mesh(g, gableGeo(w + 0.5, d + 0.6, 1.3), M(R() > 0.5 ? C.roof : C.roofD), [0, h, 0]); mesh(g, archWallGeo(1.3, 2.1, 0.12, [{ x: 0, w: 0.85, h: 1.8 }]), M(C.stoneL), [-w * 0.2, 0, d / 2 + 0.03]); mesh(g, G.box(0.85, 1.8, 0.06), M(C.woodD), [-w * 0.2, 0.9, d / 2]); mesh(g, G.box(0.7, 0.8, 0.1), M('#5B6C82'), [w * 0.25, h * 0.62, d / 2 + 0.02]); return g; };
  for (const [a, r, w, h, d, rot] of [[48, 27, 5, 3.4, 4, 0.2], [66, 30, 4.2, 4.2, 4, -0.3], [108, 28, 4.4, 3.2, 3.6, 0.3], [146, 29, 5, 3.6, 4, -0.2], [198, 29, 4.6, 3.4, 4, 0.25], [214, 27.5, 4, 4.4, 3.6, -0.2], [336, 28, 5, 3.6, 4, 0.2], [352, 30.5, 4.2, 4.2, 3.8, -0.3], [258, 31, 4, 3.4, 3.6, 0.3], [283, 31, 4.2, 3.6, 3.6, -0.3]]) house(a, r, w, h, d, rot);
  for (const a of [40, 58, 113, 140, 152, 192, 206, 221, 330, 343, 358]) { const p = pol(23 + (a % 7) * 0.5, a); cypress(env, scene, p.x, p.z, 6 + (a % 5) * 0.6); }
  for (const a of [54, 143, 203, 338]) { const p = pol(22, a), g = grp(scene, [p.x, 0, p.z], [0, Math.atan2(-p.x, -p.z), 0]); trellis(env, g, -2.2, 2.2, 0, 1.9, a); mesh(g, G.box(5, 0.14, 0.8), M(C.soil), [0, 0.07, 0]); }
  for (const a of [47, 110, 147, 199, 333]) { const p = pol(21.2, a + 6); olive(env, scene, p.x, p.z, 1.0); }
  // hills + far town
  const hill = (a, r, s, h, col) => mesh(scene, G.sph(1, 20, 12), M(col, { flat: false, rough: 1 }), [pol(r, a).x, -h * 0.25, pol(r, a).z], 0, [s, h, s]);
  const hc = ['#9DB56B', '#8CA868', '#A9BC72', '#7F9F6A', '#B4BE78'];
  for (let i = 0; i < 16; i++) hill(i * 22.5 + R() * 10, 120 + R() * 50, 40 + R() * 30, 14 + R() * 16, hc[i % 5]);
  const town = grp(scene, [-6, 0, -118]);
  mesh(town, G.sph(1, 20, 12), M('#A2B66E', { flat: false }), [0, -5, 0], 0, [46, 17, 30]);
  for (let i = 0; i < 14; i++) { const x = -22 + i * 3.4 + R() * 2, y = 9.5 - Math.abs(x) * 0.22, w = 2.6 + R() * 2, h = 2.5 + R() * 3; mesh(town, G.box(w, h, 3), M(i % 2 ? '#F0DDB8' : '#E8CFA2'), [x, y + h / 2, 6 + R() * 6]); mesh(town, gableGeo(w + 0.4, 3.4, 1.1), M(C.roof), [x, y + h, 6 + 3]); }
  mesh(town, G.box(2.6, 15, 2.6), M('#F0DDB8'), [5, 17, 8]); mesh(town, G.cone(2.4, 3, 4), M(C.roof), [5, 26, 8], [0, Math.PI / 4, 0]);
  mesh(town, G.sph(4.2, 12, 8, 0), M(C.roof, { flat: false }), [-7, 16, 9], 0, [1, 0.9, 1]); mesh(town, G.cyl(4.2, 4.2, 5, 10), M('#F0DDB8'), [-7, 12.5, 9]);
  for (let i = 0; i < 10; i++) cypress(env, town, -24 + i * 5.3 + R() * 2, 14 + R() * 4, 7 + R() * 3, 6.5 - Math.abs(-24 + i * 5.3) * 0.2);
  // north arch (the next archway)
  const na = grp(scene, [0, 0, -23.5]);
  mesh(na, archWallGeo(7, 5.6, 1.0, [{ x: 0, w: 3.4, h: 4.3 }]), M(C.stone)); mesh(na, G.box(7.5, 0.28, 1.4), M(C.stoneL), [0, 5.74, 0]); mesh(na, gableGeo(7.7, 1.8, 0.8), M(C.roof), [0, 5.88, 0]);
  for (const s of [-1, 1]) { mesh(na, G.box(0.7, 5.6, 1.3), M(C.stoneD), [s * 3.1, 2.8, 0]); mesh(na, G.box(7, 1.7, 0.6), M(C.stone), [s * 7, 0.85, 0]); mesh(na, G.box(7.2, 0.16, 0.8), M(C.roof), [s * 7, 1.78, 0]); cypress(env, na, s * 5.2, -1.6, 8); cypress(env, na, s * 8.4, -1.8, 6.5); peaVine(env, na, s * 3.1, 0, 0.7, 3.2, 40 + s); }
  env.northGlow = glow(na, '#FFE2A8', 9, [0, 2.6, -1.5], 0.35);
  for (let i = 0; i < 9; i++) { cypress(env, scene, -3.2, -30 - i * 5, 6 + (i % 3)); cypress(env, scene, 3.2, -32.5 - i * 5, 6 + ((i + 1) % 3)); }
  // clouds
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group(); const n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) { const m = mesh(g, G.ico(5 + R() * 4, 1), new THREE.MeshStandardMaterial({ color: '#FFF3E2', emissive: '#FFC9A0', emissiveIntensity: 0.35, roughness: 1, flatShading: true, fog: false }), [k * 6 - n * 3, R() * 2, R() * 4], 0, [1.2, 0.55, 0.9]); m.castShadow = false; m.receiveShadow = false; }
    scene.add(g); env.clouds.push({ g, a: R() * 6.283, r: 110 + R() * 120, y: 52 + R() * 40, sp: 0.004 + R() * 0.004 });
  }
  // birds
  const bm = new THREE.MeshBasicMaterial({ color: '#5B4636', side: THREE.DoubleSide, fog: false });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.18, 0.9, 0, 0], 3));
    const w1 = new THREE.Mesh(tri, bm), w2 = new THREE.Mesh(tri, bm); w2.scale.x = -1; g.add(w1, w2); scene.add(g);
    env.birds.push({ g, w1, w2, r: 26 + i * 6, y: 17 + i * 2.2, a: i * 1.1, sp: 0.12 + 0.02 * i, ph: i * 2 });
  }
  env.update = (t) => {
    for (const s of env.sways) { s.g.rotation.z = s.amp * Math.sin(t * 1.3 + s.ph) + s.amp * 0.5 * Math.sin(t * 2.9 + s.ph * 2); s.g.rotation.x = s.amp * 0.6 * Math.sin(t * 1.1 + s.ph * 1.7); }
    for (const f of env.flick) f.s.material.opacity = 0.45 + 0.1 * Math.sin(t * 7 + f.ph) + 0.05 * Math.sin(t * 13.3 + f.ph);
    for (const c of env.clouds) { const a = c.a + t * c.sp; c.g.position.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r); c.g.rotation.y = -a; }
    for (const b of env.birds) { const a = b.a + t * b.sp; b.g.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.5 + b.ph), Math.sin(a) * b.r); b.g.rotation.y = -a - Math.PI / 2; const f = 0.5 * Math.sin(t * 7 + b.ph); b.w1.rotation.z = f; b.w2.rotation.z = -f; }
  };
  return env;
}

// ------------------------------------------------------------ stations
function mkStation(scene, id, origin, rotY) {
  const g = new THREE.Group(); g.position.copy(origin); g.rotation.y = rotY; scene.add(g);
  const X = V(Math.cos(rotY), 0, -Math.sin(rotY)), Z = V(Math.sin(rotY), 0, Math.cos(rotY));
  const L = (x, y, z) => origin.clone().addScaledVector(X, x).addScaledVector(Z, z).add(V(0, y, 0));
  return { id, g, L, origin, rotY, fov: 40, drift: { az: 4, r: -0.05, h: 0 }, update() { }, act() { }, init() { }, postCam() { } };
}
const apron = (st, r = 4.6, z = 0.4) => { const m = mesh(st.g, G.circ(r, 40), M('#F1E4C8', { flat: false, rough: 0.95 }), [0, 0.035, z], [-Math.PI / 2, 0, 0]); m.castShadow = false; const e = mesh(st.g, new THREE.RingGeometry(r, r + 0.22, 40), M('#D8BE94', { flat: false }), [0, 0.036, z], [-Math.PI / 2, 0, 0]); e.castShadow = false; };
const wp = (o) => o.getWorldPosition(new THREE.Vector3());

function gate(env, st) {
  const g = st.g;
  mesh(g, archWallGeo(9, 6.6, 1.2, [{ x: 0, w: 4.2, h: 5.0 }]), M(C.stone));
  mesh(g, G.box(9.5, 0.3, 1.6), M(C.stoneL), [0, 6.75, 0]); mesh(g, gableGeo(9.8, 1.9, 0.6), M(C.roof), [0, 6.9, 0]);
  mesh(g, G.torus(2.28, 0.16, 6, 20, Math.PI), M(C.stoneL), [0, 2.9, 0.6]);
  const pq = plaque("OpenStax 631", 3.3, 0.74); pq.position.set(0, 5.85, 0.63); g.add(pq);
  for (const s of [-1, 1]) {
    mesh(g, G.box(0.95, 6.6, 1.5), M(C.stoneD), [s * 3.95, 3.3, 0]); mesh(g, G.box(1.2, 0.5, 1.8), M(C.stoneL), [s * 3.95, 0.25, 0]);
    mesh(g, G.box(0.3, 0.38, 0.3), M('#FFE3A0', { em: '#FFC766', ei: 1.5 }), [s * 3.95, 3.5, 0.92]); env.flick.push({ s: glow(g, '#FFC766', 1.6, [s * 3.95, 3.5, 1.0], 0.5), ph: s });
    peaVine(env, g, s * 3.4, 0.4, 0.82, 2.6, 3 + s); pot(g, s * 5.4, 1.7, 1.15);
  }
  mesh(g, G.box(10, 2.2, 0.7), M(C.stone), [-9.4, 1.1, 0]); mesh(g, G.box(10.2, 0.18, 0.95), M(C.roof), [-9.4, 2.29, 0]);
  mesh(g, G.box(11, 1.4, 0.7), M(C.stone), [9.9, 0.7, 0]); mesh(g, G.box(11.2, 0.16, 0.95), M(C.roof), [9.9, 1.48, 0]);
  for (const x of [-6.6, -9.4, -12.4]) cypress(env, g, x, -2.0, 7.5 + (x % 2));
  cypress(env, g, 17.2, -1.6, 8); cypress(env, g, 19.6, -2.2, 6.5);
  for (let x = 10.4; x < 15; x += 1.5) peaVine(env, g, x, 1.45, 0.1, 0.9, x * 3);
  st.spots = { k: [-0.95, 3.7], c: [1.6, 2.9] }; st.kFace = [1.6, 2.5]; st.focus = [0, 4.5, 0];
  st.cam = [0.7, 2.6, 16.2]; st.tgt = [0.2, 3.3, 0]; st.drift = { az: -3, r: -0.07, h: 0.15 };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const cl = st.L(1.6, 1.9, 2.9), arch = st.L(0, 5.6, 0);
    Cl.wave = 1 - sstep(0.3, 1.0, tp); Cl.waveArm = 0; Cl.hop = hopf(tp + 0.9, 0.16, 0.4) + hopf(tp + 0.4, 0.16, 0.4); Cl.yawTo = st.L(-0.2, 0, 9);
    Cl.points.push({ pt: arch, w: pulse(pp, 0.3, 0.38, 0.55, 0.62), side: 1 });
    K.look = pp < 0.32 ? cl : pp < 0.6 ? arch : pp < 0.86 ? st.L(-0.95, 0.9, 4.2) : cl;
    K.hop = hopf(tp - 0.25, 0.22) + hopf(e(0.66), 0.2); K.wave = pulse(tp, 0.2, 0.5, 1.5, 1.9);
    K.slate = pulse(pp, 0.6, 0.68, 0.86, 0.93); K.tap = 1; K.awe = pulse(pp, 0.34, 0.4, 0.55, 0.6);
    K.yawTo = pp > 0.33 && pp < 0.6 ? st.L(0.4, 0, 0) : st.L(1.6, 0, 3.4);
  };
}

function mapStop(env, st) {
  const g = st.g; apron(st);
  mesh(g, G.cyl(0.5, 0.8, 0.7, 10), M(C.stoneD), [0, 0.35, -0.45]); mesh(g, G.cyl(1.0, 1.1, 0.2, 10), M(C.stoneD), [0, 0.1, -0.4]);
  const tb = grp(g, [0, 1.12, -0.2], [0.38, 0, 0]);
  mesh(tb, G.cyl(1.95, 1.85, 0.2, 40), M(C.stoneL, { flat: false })); mesh(tb, G.cyl(1.72, 1.72, 0.04, 40), M('#2F5F6E', { flat: false, rough: 0.6 }), [0, 0.11, 0]);
  mesh(tb, G.torus(1.74, 0.05, 6, 40), M(C.gold, { flat: false, metal: 0.4, rough: 0.4 }), [0, 0.12, 0], [Math.PI / 2, 0, 0]);
  const N = [[1.3, 0.15], [0.62, 0.75], [0.6, -0.4], [-0.08, 0.15], [0.0, 1.15], [-0.15, -1.0], [-0.8, 0.72], [-0.9, -0.42], [-1.4, 0.15], [0.8, -1.15]];
  const E = [[0, 1], [0, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 6], [3, 7], [5, 7], [6, 8], [7, 8], [4, 6], [2, 9]];
  const nodes = N.map(([x, y], i) => { const m = M('#C9B58A', { own: true, flat: false, rough: 0.4, em: '#FFC95A', ei: 0 }); const o = mesh(tb, G.sph(0.13, 14, 10), m, [x, 0.17, -y], 0, [1, 0.6, 1]); const s = glow(tb, '#FFD27A', 0.9, [x, 0.26, -y], 0); return { o, m, s }; });
  const edges = E.map(([a, b]) => { const A = V(N[a][0], 0.14, -N[a][1]), B = V(N[b][0], 0.14, -N[b][1]), d = B.clone().sub(A); const m = M('#8FA9A6', { own: true, flat: false, em: '#FFD27A', ei: 0 }); const o = mesh(tb, G.box(1, 0.025, 0.055), m, [A.x, 0.14, A.z], [0, -Math.atan2(d.z, d.x), 0]); o.geometry = o.geometry.clone(); o.geometry.translate(0.5, 0, 0); o.castShadow = false; return { o, m, a, b, len: d.length() }; });
  // exedra backdrop
  for (let i = -2; i <= 2; i++) { const a = i * 27 * D2R, w = grp(g, [Math.sin(a) * 7.2, 0, 1.2 - Math.cos(a) * 7.2], [0, -a, 0]); mesh(w, archWallGeo(3.5, 5.4, 0.6, [{ x: 0, w: 2.0, h: 4.0 }]), M(i % 2 ? C.stoneD : C.stone)); mesh(w, G.box(3.7, 0.26, 0.9), M(C.stoneL), [0, 5.5, 0]); mesh(w, G.box(3.8, 0.16, 1.1), M(C.roof), [0, 5.7, 0]); }
  for (const x of [-7.6, -3.4, 3.4, 7.6]) cypress(env, g, x, -8.8 + Math.abs(x) * 0.25, 9 - Math.abs(x) * 0.2);
  olive(env, g, -5.6, -2.6, 1.25); pot(g, 4.6, -2.2, 1.1, '#F28B50'); mesh(g, G.box(2.4, 0.4, 0.7), M(C.stoneD), [0, 0.2, -5.2]);
  st.spots = { k: [2.4, 0.0], c: [-2.2, 0.8] }; st.kFace = [0.2, 0.5]; st.focus = [0, 1.2, -0.2];
  st.cam = [0.2, 4.2, 11.0]; st.tgt = [0, 2.2, -1.2];
  const tk = (k) => 0.2 + k * 0.052;
  st.init = () => { st.nw = nodes.map(n => wp(n.o)); };
  st.update = (t, P) => {
    nodes.forEach((n, k) => { const l = sstep(tk(k), tk(k) + 0.04, P), fl = pulse(P, tk(k), tk(k) + 0.02, tk(k) + 0.05, tk(k) + 0.12); n.m.emissiveIntensity = l * (1.5 + 0.35 * Math.sin(t * 2.2 + k)) + fl * 1.5; n.s.material.opacity = l * 0.55 + fl * 0.4; n.o.scale.set(1 + 0.4 * fl, 0.6 + 0.3 * fl, 1 + 0.4 * fl); });
    edges.forEach((ed) => { const l = sstep(tk(ed.b) - 0.05, tk(ed.b), P); ed.o.scale.x = ed.len; ed.m.emissiveIntensity = l * 1.6; ed.m.color.set(l > 0.5 ? '#FFE2A0' : '#8FA9A6'); });
  };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const cur = clamp(Math.floor((pp - 0.2) / 0.052), 0, 9);
    K.lean = 0.16 * pulse(pp, 0.06, 0.14, 0.26, 0.34); K.points.push({ pt: st.nw[0], w: pulse(pp, 0.1, 0.19, 0.24, 0.32), side: 1 });
    K.look = pp < 0.2 ? st.nw[0] : pp < 0.74 ? st.nw[cur] : pp < 0.86 ? st.L(0, 1.5, -0.2) : st.L(-2.45, 1.7, 0.7);
    K.cheer = pulse(pp, 0.73, 0.77, 0.84, 0.88); K.hop = hopf(e(0.75), 0.26) + hopf(e(0.75) - 0.5, 0.2); K.awe = pulse(pp, 0.22, 0.3, 0.7, 0.75);
    Cl.points.push({ pt: st.L(0, 1.2, -0.2), w: pulse(pp, 0.0, 0.05, 0.16, 0.22) + pulse(pp, 0.42, 0.48, 0.62, 0.68) });
    Cl.hop = hopf(e(0.78), 0.14);
  };
}

function practice(env, st) {
  const g = st.g; apron(st);
  // workshop nook
  mesh(g, archWallGeo(8.4, 6.2, 0.8, [{ x: 0, w: 4.8, h: 4.9 }]), M(C.stone), [0, 0, -3.4]);
  mesh(g, G.box(8.4, 6.2, 0.4), M('#CDAE82'), [0, 3.1, -6.4]); for (const s of [-1, 1]) mesh(g, G.box(0.5, 6.2, 3.2), M(C.stoneD), [s * 3.95, 3.1, -4.9]);
  mesh(g, G.box(9.4, 0.3, 4.6), M(C.roof), [0, 6.6, -4.6], [0.22, 0, 0]); mesh(g, G.box(9.0, 0.3, 0.5), M(C.stoneL), [0, 6.25, -3.2]);
  mesh(g, G.torus(2.5, 0.16, 6, 20, Math.PI), M(C.stoneL), [0, 2.5, -3.0]);
  for (const [y, n] of [[2.2, 6], [3.3, 5]]) { mesh(g, G.box(4.2, 0.1, 0.5), M(C.woodD), [0, y, -6.0]); for (let i = 0; i < n; i++) { const x = -1.8 + i * (3.6 / (n - 1)); const c = ['#B9553A', '#4F7CAC', '#E0B354', '#6E9E55', '#8E6BBE', '#E8DCC0'][(i + (y > 3 ? 2 : 0)) % 6]; if (i % 3 === 1) mesh(g, G.cyl(0.16, 0.2, 0.42, 8), M(c), [x, y + 0.26, -6.0]); else mesh(g, G.box(0.16 + 0.1 * (i % 2), 0.55, 0.36), M(c), [x, y + 0.33, -6.0], [0, 0, i % 2 ? 0.12 : 0]); } }
  mesh(g, G.cyl(0.02, 0.02, 1.0, 4), M(C.woodD), [0, 4.3, -3.6]); mesh(g, G.box(0.34, 0.42, 0.34), M('#FFE3A0', { em: '#FFC766', ei: 1.6 }), [0, 3.65, -3.6]); env.flick.push({ s: glow(g, '#FFC766', 2.4, [0, 3.65, -3.5], 0.5), ph: 3 });
  // bench
  const b = grp(g, [-0.2, 0, -1.5]);
  mesh(b, G.box(3.0, 0.14, 1.05), M(C.wood), [0, 0.92, 0]); for (const [x, z] of [[-1.3, -0.4], [1.3, -0.4], [-1.3, 0.4], [1.3, 0.4]]) mesh(b, G.box(0.14, 0.86, 0.14), M(C.woodD), [x, 0.43, z]);
  mesh(b, G.box(2.7, 0.08, 0.1), M(C.woodD), [0, 0.3, 0.4]);
  mesh(b, G.box(0.5, 0.1, 0.36), M('#4F7CAC'), [-1.0, 1.04, 0]); mesh(b, G.box(0.46, 0.1, 0.34), M('#E0B354'), [-1.0, 1.14, 0.02], [0, 0.2, 0]);
  mesh(b, G.ico(0.2, 0), M('#E3C08E'), [-0.2, 1.17, -0.15], [0.4, 0.3, 0]); mesh(b, G.cyl(0.07, 0.07, 0.6, 8), M(C.stoneL), [0.45, 1.06, 0.15], [0, 0.4, Math.PI / 2]); mesh(b, G.cyl(0.07, 0.07, 0.5, 8), M(C.stoneL), [0.55, 1.06, -0.1], [0, -0.3, Math.PI / 2]);
  mesh(b, G.cyl(0.08, 0.1, 0.14, 8), M('#3A4658'), [1.05, 1.06, -0.1]); mesh(b, G.cone(0.03, 0.45, 4), M('#F5F0E6'), [1.1, 1.3, -0.1], [0, 0, -0.4]);
  const ring1 = mesh(b, G.torus(0.2, 0.015, 5, 16), M(C.gold, { metal: 0.5, rough: 0.4, flat: false }), [0.05, 1.3, 0.2]); const ring2 = mesh(b, G.torus(0.2, 0.015, 5, 16), M(C.gold, { metal: 0.5, rough: 0.4, flat: false }), [0.05, 1.3, 0.2], [Math.PI / 2, 0, 0]); mesh(b, G.cyl(0.02, 0.06, 0.3, 6), M(C.woodD), [0.05, 1.1, 0.2]);
  mesh(g, G.cyl(0.26, 0.22, 0.5, 8), M(C.woodD), [2.2, 0.25, -0.9]);
  cypress(env, g, -5.6, -5, 8.5); cypress(env, g, 5.7, -5.4, 7.5); trellis(env, g, 4.6, 7.0, -2.2, 2.0, 21); pot(g, -4.9, -2.4, 1.1);
  const pq = plaque('Practice', 1.5, 0.48); pq.position.set(0, 5.62, -2.98); g.add(pq);
  for (const s of [-1, 1]) { mesh(g, G.box(0.5, 6.2, 0.95), M(C.stoneD), [s * 4.0, 3.1, -3.35]); mesh(g, archWallGeo(1.0, 1.5, 0.1, [{ x: 0, w: 0.62, h: 1.25 }]), M(C.stoneL), [s * 3.2, 4.3, -2.97]); mesh(g, G.box(0.62, 1.2, 0.05), M('#5B6C82'), [s * 3.2, 4.9, -2.99]); }
  peaVine(env, g, 3.2, 0, -2.9, 2.6, 77);
  // answer sparks
  const kx = 1.05, kz = 0.75, RES = [1, 1, 0, 1, 1], TA = [0.16, 0.3, 0.44, 0.58, 0.72];
  const ck = iconTex('check', '#3DBE6B'), xx = iconTex('x', '#E8564A');
  const sp = RES.map((r, i) => ({ s: sprite(g, r ? ck : xx, 0.7), b: burst(g, 7, r ? '#9CFFB0' : '#FF9A8C'), r }));
  const pips = RES.map((r, i) => mesh(g, G.sph(0.09, 10, 8), M(r ? '#3DBE6B' : '#E8564A', { own: true, flat: false, em: r ? '#3DBE6B' : '#E8564A', ei: 0.8 }), [-0.8 + i * 0.26, 1.12, -1.05]));
  gem(st, C.g2, [0, 3.9, -0.6]);
  st.spots = { k: [kx, kz], c: [-1.75, 0.85] }; st.kFace = [-0.8, 7]; st.focus = [0.6, 1.2, 0.6];
  st.cam = [0.1, 3.0, 11.0]; st.tgt = [-0.1, 2.8, -1.5];
  st.update = (t, P, D) => {
    ring1.rotation.y = t * 0.8; ring2.rotation.z = t * 0.6;
    sp.forEach((q, i) => {
      const e = (P - TA[i]) * D, x = e / 1.3; const on = e > 0 && x < 1 && P < 1;
      q.s.material.opacity = on ? (1 - sstep(0.6, 1, x)) : 0; q.s.position.set(kx - 0.1 + 0.25 * Math.sin(i * 2.2), 1.35 + 1.1 * (1 - Math.pow(1 - clamp(x), 2)), kz + 0.4); q.s.scale.setScalar(0.72 * pop(e / 0.25));
      burstUpdate(q.b, P < 1 ? e : 0, [kx - 0.1, 1.45, kz + 0.42], q.r ? 0.75 : 0.4, 0.7);
      pips[i].scale.setScalar(Math.max(0.001, pop((e - 0.3) / 0.3)));
    });
    gemUpdate(st, t, P, [kx, 1.2, kz + 0.3]);
  };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const slatePt = st.L(kx, 0.9, kz + 0.4), cl = st.L(-1.75, 2.0, 0.85);
    K.slate = pulse(pp, 0.04, 0.1, 0.8, 0.86); K.tap = 1; K.look = slatePt;
    TA.forEach((a, i) => { K.slateFlash = (K.slateFlash || 0) + pulse(e(a), 0, 0.08, 0.2, 0.5); if (RES[i]) K.hop += hopf(e(a) - 0.05, i === 4 ? 0 : 0.08, 0.3); });
    const bad = pulse(pp, 0.44, 0.46, 0.52, 0.56); K.tilt = 0.25 * bad; K.lean = 0.12 * bad;
    if (pp > 0.5 && pp < 0.57) K.look = cl; if (pp > 0.86) K.look = cl;
    K.cheer = pulse(pp, 0.74, 0.77, 0.84, 0.88); K.hop += hopf(e(0.75), 0.28) + hopf(e(0.75) - 0.5, 0.2);
    Cl.points.push({ pt: slatePt, w: pulse(pp, 0.46, 0.5, 0.56, 0.6) + pulse(pp, 0.1, 0.14, 0.2, 0.25) }); Cl.lean = 0.1 * pulse(pp, 0.45, 0.5, 0.56, 0.6);
    Cl.cheer = pulse(pp, 0.76, 0.79, 0.84, 0.88) * 0.8; Cl.hop = hopf(e(0.77), 0.16);
  };
}

function critique(env, st) {
  const g = st.g; apron(st);
  // observatory
  const ob = grp(g, [2.6, 0, -8.2]);
  mesh(ob, G.cyl(3.3, 3.45, 5.4, 14), M(C.stone)); ob.children[0].position.y = 2.7; mesh(ob, G.cyl(3.55, 3.55, 0.3, 14), M(C.stoneL), [0, 5.5, 0]);
  mesh(ob, new THREE.SphereGeometry(3.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(C.roof), [0, 5.6, 0]);
  for (let i = 0; i < 7; i++) mesh(ob, G.torus(3.33, 0.07, 4, 12, Math.PI / 2), M(C.stoneL), [0, 5.6, 0], [0, i / 7 * 6.283, 0]);
  mesh(ob, G.cyl(0.5, 0.5, 0.7, 8), M(C.stoneL), [0, 9.1, 0]); mesh(ob, G.cone(0.6, 0.7, 8), M(C.roofD), [0, 9.8, 0]);
  mesh(ob, G.cyl(0.26, 0.34, 3.4, 10), M('#C9A24E', { metal: 0.5, rough: 0.4, flat: false }), [-1.9, 7.6, 1.9], [0.6, 0, 0.75]);
  mesh(ob, archWallGeo(2.0, 3.2, 0.3, [{ x: 0, w: 1.3, h: 2.6 }]), M(C.stoneL), [-1.3, 0, 3.15], [0, -0.4, 0]); 
  for (const a of [-1.2, 0.5]) mesh(ob, G.box(0.6, 0.9, 0.2), M('#5B6C82'), [Math.sin(a) * 3.3, 3.6, Math.cos(a) * 3.3], [0, a, 0]);
  const wing = grp(g, [-4.1, 0, -7.4]); mesh(wing, G.box(5.2, 3.8, 4), M(C.stoneD), [0, 1.9, 0]); mesh(wing, gableGeo(5.6, 4.6, 1.5), M(C.roof), [0, 3.8, 0]);
  for (const x of [-1.5, 1.2]) mesh(wing, archWallGeo(1.1, 1.9, 0.12, [{ x: 0, w: 0.75, h: 1.6 }]), M(C.stoneL), [x, 0.8, 2.05]);
  const pq = plaque('Critique', 1.8, 0.54); pq.position.set(0.6, 3.15, 2.06); wing.add(pq);
  cypress(env, g, -7.6, -5.2, 8); cypress(env, g, 7.3, -6.5, 9); cypress(env, g, -1.0, -10.5, 10); olive(env, g, 5.6, -2.6, 1.1);
  // lens on a brass stand
  const brass = M('#D4A84B', { metal: 0.55, rough: 0.35, flat: false });
  const LP = [0.25, 1.5, 0.35], ld = V(-0.75, 0, -0.66).normalize();
  const stand = grp(g, [LP[0], 0, LP[2]]); mesh(stand, G.cyl(0.04, 0.05, 0.75, 8), brass, [0, 0.4, 0]); for (let i = 0; i < 3; i++) mesh(stand, G.cyl(0.03, 0.03, 0.5, 6), brass, [Math.cos(i * 2.09) * 0.2, 0.17, Math.sin(i * 2.09) * 0.2], [Math.sin(i * 2.09) * -0.75, 0, Math.cos(i * 2.09) * 0.75]);
  const lens = grp(g, LP, [0, Math.atan2(ld.x, ld.z), 0]);
  mesh(lens, G.torus(0.72, 0.065, 8, 32), brass); mesh(lens, G.cyl(0.035, 0.035, 0.3, 6), brass, [0, -0.86, 0]);
  const glass = new THREE.Mesh(G.circ(0.7, 32), new THREE.MeshStandardMaterial({ color: '#CFEFFF', transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false, emissive: '#BFE8FF', emissiveIntensity: 0.25 })); lens.add(glass);
  const glint = glow(lens, '#FFFFFF', 0.7, [0.3, 0.32, 0.02], 0.7);
  // panel (Punnett square) on a paddle held by Claude
  const PP = [-1.35, 1.95, -0.75], pn = V(0.72, 0, 0.69).normalize();
  const pan = grp(g, PP, [0, Math.atan2(pn.x, pn.z), 0]);
  mesh(pan, G.box(2.0, 1.6, 0.07), M(C.wood)); mesh(pan, G.cyl(0.045, 0.045, 1.0, 6), M(C.woodD), [-0.55, -1.25, 0]);
  const cell = (txt, bg) => canvasTex(128, 128, (x) => { x.fillStyle = bg; x.fillRect(0, 0, 128, 128); x.fillStyle = '#3A2618'; x.font = 'bold 76px Sniglet, "DejaVu Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68); });
  const ptex = canvasTex(512, 410, (x) => {
    x.fillStyle = '#F6ECD4'; x.fillRect(0, 0, 512, 410); x.strokeStyle = '#6B4A30'; x.lineWidth = 7; x.fillStyle = '#4A2E1C'; x.font = 'bold 54px Sniglet, "DejaVu Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('P', 235, 52); x.fillText('p', 395, 52); x.fillText('P', 100, 150); x.fillText('p', 100, 310);
    x.strokeRect(155, 90, 320, 290); x.beginPath(); x.moveTo(315, 90); x.lineTo(315, 380); x.moveTo(155, 235); x.lineTo(475, 235); x.stroke();
    x.font = 'bold 60px Sniglet, "DejaVu Sans", sans-serif'; x.fillText('PP', 235, 165); x.fillText('Pp', 395, 165); x.fillText('Pp', 235, 310);
  });
  const pm = new THREE.Mesh(G.plane(1.84, 1.47), new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.9, emissive: '#fff', emissiveMap: ptex, emissiveIntensity: 0.25 })); pm.position.z = 0.04; pan.add(pm);
  const cx = (395 / 512 - 0.5) * 1.84, cy = (0.5 - 310 / 410) * 1.47;
  const mk = (tex) => { const m = new THREE.Mesh(G.plane(0.52, 0.47), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.5, transparent: true })); m.position.set(cx, cy, 0.05); pan.add(m); return m; };
  const cN = mk(cell('PP', '#F6ECD4')), cBad = mk(cell('PP', '#F26B5B')), cGood = mk(cell('pp', '#6FD08A'));
  const ringS = glow(pan, '#FF5A4A', 1.6, [cx, cy, 0.08], 0); const fixB = burst(pan, 9, '#B6FFC4');
  // beam lens -> cell
  const beamM = new THREE.MeshBasicMaterial({ color: '#FF7A6A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.6, 1, 16, 1, true), beamM); g.add(beam);
  gem(st, C.g6, [0, 4.1, -0.4]);
  st.spots = { k: [1.75, 1.45], c: [-2.35, 0.05] }; st.kFace = [-1.35, -0.75]; st.focus = [-1.2, 1.8, -0.7];
  st.cam = [0.1, 3.1, 11.3]; st.tgt = [-0.1, 2.9, -1.5];
  const T_RED = 0.36, T_FIX = 0.66;
  st.init = () => { st.cellW = wp(cBad); st.lensW = wp(glass); const a = st.g.worldToLocal(st.cellW.clone()), b = V(...LP), d = a.clone().sub(b); beam.position.copy(a.clone().add(b).multiplyScalar(0.5)); beam.scale.y = d.length(); beam.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); st.cellL = a; };
  st.update = (t, P, D) => {
    const up = pop(sstep(0.02, 0.1, P)) * (1 - sstep(0.985, 1, P));
    pan.scale.setScalar(Math.max(0.001, up)); pan.position.y = PP[1] - 0.5 * (1 - up) + 0.03 * Math.sin(t * 2);
    pan.rotation.z = 0.04 * Math.sin(t * 1.7);
    const red = P >= T_RED && P < T_FIX, fixed = P >= T_FIX;
    cN.visible = !red && !fixed; cBad.visible = red; cGood.visible = fixed;
    const eF = (P - T_FIX) * D; cGood.scale.setScalar(fixed ? pop(eF / 0.35) : 1); cBad.scale.setScalar(red ? 1 + 0.06 * Math.sin(t * 9) : 1);
    ringS.material.opacity = red ? 0.5 + 0.3 * Math.sin(t * 8) : fixed ? 0.5 * (1 - sstep(0, 1.2, eF)) : 0; ringS.material.color.set(fixed ? '#7CFF9A' : '#FF5A4A');
    burstUpdate(fixB, fixed && P < 1 ? eF : 0, [cx, cy, 0.1], 0.8, 0.8);
    const bw = pulse(P, 0.2, 0.3, 0.8, 0.9); beamM.opacity = 0.16 * bw * (0.8 + 0.2 * Math.sin(t * 5)); beamM.color.set(fixed ? '#8CFFAA' : red ? '#FF7A6A' : '#FFF2C8');
    glint.material.opacity = 0.35 + 0.35 * Math.sin(t * 1.7) ** 2;
    gemUpdate(st, t, P, [-0.5, 1.9, 0]);
  };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const cl = st.L(-2.35, 2.0, 0.05);
    K.lean = 0.2 * pulse(pp, 0.14, 0.24, 0.5, 0.58); K.look = st.cellW;
    K.points.push({ pt: st.cellW, w: pulse(pp, T_RED - 0.02, T_RED + 0.03, 0.5, 0.56), side: 0 });
    K.hop = hopf(e(T_RED), 0.16, 0.3) + hopf(e(T_FIX + 0.05), 0.28) + hopf(e(T_FIX + 0.05) - 0.5, 0.2);
    K.slate = pulse(pp, 0.55, 0.6, T_FIX + 0.02, T_FIX + 0.07); K.tap = 1; K.slateFlash = pulse(e(T_FIX), -0.1, 0, 0.2, 0.5);
    K.cheer = pulse(pp, T_FIX + 0.04, T_FIX + 0.07, 0.8, 0.84); if (pp > 0.84) { K.look = cl; K.yawTo = st.L(-2, 0, 3); }
    Cl.points.push({ pt: st.L(PP[0] - 0.35, PP[1] - 1.05, PP[2] - 0.35), w: pulse(pp, 0.02, 0.08, 0.96, 1), side: 1 });
    Cl.yawTo = st.L(1.2, 0, 9); Cl.gest = 0.6; Cl.hop = hopf(e(T_RED + 0.03), 0.14, 0.3) + hopf(e(T_FIX + 0.08), 0.18);
    Cl.nod = 0.1 * pulse(pp, T_FIX, T_FIX + 0.03, 0.78, 0.82) * Math.sin(t * 7);
  };
}

function experiment(env, st) {
  const g = st.g; apron(st);
  // garden wall + tower
  mesh(g, archWallGeo(14, 2.8, 0.6, [{ x: -1.5, w: 2.2, h: 2.3 }]), M(C.stone), [0, 0, -8]); mesh(g, G.box(14.3, 0.18, 0.9), M(C.roof), [0, 2.89, -8]);
  const tw = grp(g, [4.7, 0, -9.2]); mesh(tw, G.box(2.8, 6.4, 2.8), M(C.stoneD), [0, 3.2, 0]); mesh(tw, G.box(3.1, 0.25, 3.1), M(C.stoneL), [0, 6.5, 0]); mesh(tw, G.cone(2.3, 1.8, 4), M(C.roof), [0, 7.5, 0], [0, Math.PI / 4, 0]);
  mesh(tw, archWallGeo(1.0, 1.5, 0.1, [{ x: 0, w: 0.6, h: 1.2 }]), M(C.stoneL), [0, 4.6, 1.42]);
  const pq = plaque('Experiment', 2.3, 0.6); pq.position.set(0, 3.5, 1.46); tw.add(pq);
  for (const x of [-7.5, -4.6, 0.8, 8.2]) cypress(env, g, x, -10.4, 8.5 + (Math.abs(x) % 2));
  trellis(env, g, -5.6, -2.0, -2.9, 2.0, 5); trellis(env, g, 2.2, 5.2, -2.9, 2.0, 7); trellis(env, g, -5.4, -2.4, -4.8, 2.2, 9); trellis(env, g, 2.6, 5.4, -4.8, 2.2, 11); trellis(env, g, -5.0, -2.6, -6.4, 2.3, 14); trellis(env, g, 2.2, 3.4, -6.4, 2.3, 16);
  for (const z of [-2.9, -4.8, -6.4]) mesh(g, G.box(10.2, 0.16, 0.9), M(C.soil), [-0.3, 0.08, z]);
  // raised planter with seed trays
  const pl = grp(g, [0, 0, -0.55]);
  mesh(pl, G.box(2.7, 0.6, 0.85), M(C.wood), [0, 0.3, 0]); mesh(pl, G.box(2.5, 0.08, 0.66), M(C.soil), [0, 0.6, 0]);
  for (const x of [-0.95, 0.95]) { mesh(pl, G.box(0.6, 0.07, 0.42), M(C.woodD), [x, 0.66, 0.05]); for (let i = 0; i < 6; i++) mesh(pl, G.ico(0.05, 0), M(C.peaL), [x - 0.2 + (i % 3) * 0.2, 0.73, -0.05 + Math.floor(i / 3) * 0.2], 0, [1, 1.4, 1]); }
  mesh(pl, G.cyl(0.03, 0.03, 1.9, 5), M(C.woodD), [0, 1.55, -0.05]);
  const plant = grp(pl, [0, 0.62, 0]); const leaves = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4, yy = 0.18 + i * 0.19; leaves.push(mesh(plant, G.ico(0.17, 0), M(i % 2 ? C.pea : C.peaL), [Math.cos(a) * 0.16, yy, Math.sin(a) * 0.12 + 0.03], [a, a, 0], [1.1, 0.6, 1.1])); }
  const stem = mesh(plant, G.cyl(0.03, 0.045, 1, 6), M('#5E9E4C')); stem.geometry = stem.geometry.clone(); stem.geometry.translate(0, 0.5, 0);
  const podP = [[-0.3, 0.95, 0.18], [0.32, 1.3, 0.15], [-0.05, 1.65, 0.2]];
  const pods = podP.map((p, i) => mesh(plant, G.cap(0.085, 0.4), M('#C8EE7A', { flat: false, em: '#9BD64A', ei: 0.35 }), p, [0, 0, 0.5 - i * 0.5]));
  const flowers = podP.map((p, i) => mesh(plant, G.ico(0.1, 0), M(i === 1 ? '#F7F2FF' : '#B77BD9'), [p[0] * 1.1, p[1] + 0.12, p[2]]));
  // two dishes on stone blocks + counters
  const BW = [[-0.8, 0.62, 0.75], [0.8, 0.62, 0.75]];
  BW.forEach((p, i) => { mesh(g, G.cyl(0.36, 0.42, 0.5, 8), M(C.stoneD), [p[0], 0.25, p[2]]); mesh(g, G.cyl(0.5, 0.36, 0.14, 14), M(C.roof), [p[0], 0.56, p[2]]); mesh(g, G.cyl(0.44, 0.44, 0.02, 14), M('#E9C9A0'), [p[0], 0.625, p[2]]); });
  const digits = Array.from({ length: 10 }, (_, i) => textTex(String(i), '#fff', null));
  const cnt = BW.map((p, i) => { const bg = sprite(g, textTex('', '#fff', i ? '#8E9A55' : '#D9B63C'), 0.62, [p[0], 1.62, p[2]]); const d = sprite(g, digits[0], 0.5, [p[0], 1.62, p[2] + 0.02]); return { bg, d }; });
  const ORD = [0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0]; const seeds = []; const ci = [0, 0];
  ORD.forEach((w, i) => {
    const k = ci[w]++; const a = k * 2.4, r = k === 0 ? 0 : 0.11 + 0.035 * k * (w ? 1.6 : 1);
    const m = w ? mesh(g, G.ico(0.085, 0), M('#A7B45C'), [0, 0, 0], [i, i * 2, 0], [1, 0.8, 0.9]) : mesh(g, G.sph(0.085, 12, 8), M('#E6D85E', { flat: false, rough: 0.5 }));
    seeds.push({ m, w, k, from: podP[i % 3], to: [BW[w][0] + Math.cos(a) * Math.min(r, 0.3), 0.7 + (k > 5 ? 0.1 : 0), BW[w][2] + Math.sin(a) * Math.min(r, 0.3)], t0: 0.5 + i * 0.027 });
  });
  const popB = burst(g, 8, '#EAFF9A');
  gem(st, C.g3, [0, 4.0, -0.5]);
  st.spots = { k: [2.1, -0.1], c: [-2.3, 0.7] }; st.kFace = [0.1, 0.3]; st.focus = [0, 1.6, -0.5];
  st.cam = [0.15, 2.9, 10.0]; st.tgt = [0, 2.05, -1.5];
  st.update = (t, P, D) => {
    const gr = sstep(0.2, 0.44, P); stem.scale.y = Math.max(0.01, gr * 1.85);
    leaves.forEach((l, i) => l.scale.set(...[1.1, 0.6, 1.1].map(s => s * Math.max(0.001, pop((gr * 10 - i) / 1.5)))));
    const sw = sstep(0.4, 0.49, P), open = sstep(0.49, 0.52, P);
    pods.forEach((p, i) => { const s = Math.max(0.001, pop(sstep(0.36 + i * 0.02, 0.42 + i * 0.02, P))) * (1 + 0.35 * sw - 0.3 * open) * (1 + 0.06 * sw * (1 - open) * Math.sin(t * 22 + i)); p.scale.set(s, s, s); });
    flowers.forEach((f, i) => f.scale.setScalar(Math.max(0.001, pop(sstep(0.3 + i * 0.03, 0.36 + i * 0.03, P)) * (1 - sstep(0.4, 0.46, P)))));
    plant.rotation.z = 0.04 * Math.sin(t * 1.4);
    burstUpdate(popB, P < 1 ? (P - 0.495) * D : 0, [0, 1.9, -0.3], 0.9, 0.6);
    const n = [0, 0];
    seeds.forEach((s) => {
      const e = (P - s.t0) * D, x = clamp(e / 0.6); const f = [s.from[0], s.from[1] + 0.62, s.from[2] - 0.55];
      if (e <= 0) { s.m.scale.setScalar(0.001); return; }
      const sc = s.w ? [1, 0.8, 0.9] : [1, 1, 1]; s.m.scale.set(...sc);
      s.m.position.set(lerp(f[0], s.to[0], x), lerp(f[1], s.to[1], x) + 1.0 * Math.sin(Math.PI * x) + (x >= 1 ? 0.05 * Math.max(0, Math.sin((e - 0.6) * 18)) * Math.exp(-(e - 0.6) * 6) : 0), lerp(f[2], s.to[2], x)); s.m.rotation.x = x * 6;
      if (x >= 1) n[s.w]++;
    });
    cnt.forEach((c, i) => { const on = sstep(0.47, 0.5, P); c.bg.material.opacity = on; c.d.material.opacity = on; c.d.material.map = digits[n[i]]; const pu = 1 + 0.25 * Math.max(0, Math.sin(clamp(((P - 0.5) * D - 0.6 - 0) % 1, 0, 1) * 0)); c.bg.scale.setScalar(0.62); c.d.scale.setScalar(0.5); c.bg.position.y = 1.62 + 0.03 * Math.sin(t * 2 + i); c.d.position.y = c.bg.position.y; });
    gemUpdate(st, t, P, [0, 1.6, 0.4]);
  };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const soil = st.L(0.5, 0.7, -0.5), cl = st.L(-2.3, 1.7, 0.7);
    K.lean = 0.42 * pulse(pp, 0.04, 0.1, 0.17, 0.23); K.points.push({ pt: soil, w: pulse(pp, 0.05, 0.1, 0.17, 0.22), side: 1 });
    K.look = pp < 0.22 ? soil : pp < 0.5 ? st.L(0, 0.8 + 2.0 * sstep(0.2, 0.44, pp), -0.5) : pp < 0.86 ? st.L(Math.sin(t * 2.5) > 0 ? -0.8 : 0.8, 0.8, 0.75) : cl;
    K.awe = pulse(pp, 0.24, 0.3, 0.84, 0.88); K.hop = hopf(e(0.495), 0.2, 0.32) + hopf(e(0.86), 0.28) + hopf(e(0.86) - 0.5, 0.2);
    K.cheer = pulse(pp, 0.49, 0.505, 0.53, 0.56) * 0.7 + pulse(pp, 0.85, 0.87, 0.93, 0.96);
    K.points.push({ pt: st.L(0.8, 0.9, 0.75), w: pulse(pp, 0.62, 0.66, 0.8, 0.84), side: 1 });
    Cl.points.push({ pt: st.L(0, 1.9, -0.5), w: pulse(pp, 0.24, 0.29, 0.4, 0.45) }, { pt: st.L(-0.8, 0.9, 0.75), w: pulse(pp, 0.58, 0.63, 0.8, 0.85) });
    Cl.hop = hopf(e(0.5), 0.12, 0.3) + hopf(e(0.88), 0.16);
  };
}

function play(env, st) {
  const g = st.g; apron(st);
  // loggia + campanile
  mesh(g, archWallGeo(10.8, 5.4, 0.7, [{ x: -3.4, w: 2.5, h: 4.1 }, { x: 0, w: 2.5, h: 4.1 }, { x: 3.4, w: 2.5, h: 4.1 }]), M(C.stone), [0, 0, -4.8]);
  mesh(g, G.box(10.8, 5.4, 0.4), M('#CDAE82'), [0, 2.7, -8.0]); mesh(g, G.box(11.2, 0.28, 0.9), M(C.stoneL), [0, 5.5, -4.7]);
  mesh(g, G.box(11.6, 0.3, 4.6), M(C.roof), [0, 6.05, -6.2], [0.2, 0, 0]); mesh(g, G.box(11, 0.1, 3.4), M(C.stoneD), [0, 0.06, -6.4]);
  for (const s of [-1, 1]) mesh(g, G.box(0.4, 5.4, 3.2), M(C.stoneD), [s * 5.2, 2.7, -6.4]);
  const ban = [-3.4, 0, 3.4].map((x, i) => { const b = grp(g, [x, 4.0, -4.95]); const m = mesh(b, G.box(1.1, 1.7, 0.04), M([C.g2, C.g1, C.g3][i]), [0, -0.85, 0]); mesh(b, G.cone(0.55, 0.5, 4), M([C.g2, C.g1, C.g3][i]), [0, -1.9, 0], [Math.PI, Math.PI / 4, 0], [1, 1, 0.05]); return b; });
  const tw = grp(g, [-6.2, 0, -10.4]); mesh(tw, G.box(3, 10.5, 3), M(C.stoneD), [0, 5.25, 0]); mesh(tw, G.box(3.3, 0.3, 3.3), M(C.stoneL), [0, 10.6, 0]); mesh(tw, G.cone(2.5, 2.2, 4), M(C.roof), [0, 11.8, 0], [0, Math.PI / 4, 0]); mesh(tw, archWallGeo(1.2, 2, 0.1, [{ x: 0, w: 0.8, h: 1.7 }]), M(C.stoneL), [0, 7.6, 1.52]);
  const pq = plaque('Play', 1.45, 0.52); pq.position.set(0, 4.78, -4.42); g.add(pq);
  cypress(env, g, 6.8, -4.6, 8); cypress(env, g, 8.6, -6.2, 7); olive(env, g, -6.3, -3.0, 1.1); pot(g, 4.4, -2.6, 1.05, '#F28B50'); pot(g, -4.4, -2.6, 1.05);
  // hex game table (tilted toward camera)
  mesh(g, G.cyl(0.75, 1.0, 0.8, 6), M(C.stoneD), [0, 0.4, -0.25]);
  const tb = grp(g, [0, 0.98, -0.25], [0.36, 0, 0]);
  mesh(tb, G.cyl(1.7, 1.6, 0.2, 6), M(C.stoneL), [0, 0, 0], [0, Math.PI / 6, 0]); mesh(tb, G.cyl(1.52, 1.52, 0.03, 6), M('#3E6C8C'), [0, 0.105, 0], [0, Math.PI / 6, 0]);
  const hr = 0.44, d = hr * Math.sqrt(3) * 1.04; const SL = [[0, 0]]; for (let i = 0; i < 6; i++) SL.push([Math.cos(i * Math.PI / 3 + Math.PI / 6) * d, Math.sin(i * Math.PI / 3 + Math.PI / 6) * d]);
  const TC = ['#E9C46A', '#7FB069', '#C8553D', '#8FC1E3', '#B7A58C', '#A8D672', '#E3A85B'];
  const order = [0, 2, 5, 1, 4, 6, 3]; // first three pre-placed
  const TP = [0.14, 0.32, 0.5, 0.68];
  const tiles = order.map((si, n) => { const m = mesh(tb, G.cyl(hr, hr, 0.09, 6), M(TC[si], { own: true, em: TC[si], ei: 0 }), [SL[si][0], 0.165, SL[si][1]]); const s = glow(tb, '#FFF0B0', 1.3, [SL[si][0], 0.3, SL[si][1]], 0); return { m, s, slot: SL[si], n }; });
  const tok = grp(tb, [0, 0.21, 0]); mesh(tok, G.box(0.2, 0.16, 0.2), M('#F5F0E6'), [0, 0.08, 0]); mesh(tok, G.cone(0.19, 0.16, 4), M(C.roof), [0, 0.24, 0], [0, Math.PI / 4, 0]);
  const stack = [0, 1, 2, 3].map(i => mesh(g, G.cyl(hr, hr, 0.09, 6), M(TC[order[6 - i]]), [1.75, 0.5 + i * 0.095, -0.9], [0, i * 0.3, 0])); mesh(g, G.cyl(0.4, 0.45, 0.45, 8), M(C.woodD), [1.75, 0.225, -0.9]);
  gem(st, C.g1, [0, 3.9, -0.4]);
  st.spots = { k: [2.25, -0.1], c: [-2.15, 0.8] }; st.kFace = [0.1, 0.4]; st.focus = [0, 1.2, -0.25];
  st.cam = [0.2, 3.8, 11.0]; st.tgt = [0, 2.5, -1.4];
  st.init = () => { st.hand = tb.worldToLocal(st.L(1.6, 1.25, -0.2)); st.slotW = tiles.map(q => wp(q.m)); };
  st.update = (t, P, D) => {
    ban.forEach((b, i) => { b.rotation.x = 0.08 * Math.sin(t * 1.6 + i); b.rotation.z = 0.04 * Math.sin(t * 1.1 + i * 2); });
    tiles.forEach((q) => {
      const k = q.n - 3; if (k < 0) { q.m.position.set(q.slot[0], 0.165, q.slot[1]); q.m.material.emissiveIntensity = 0.25 * pulse(P, 0.8, 0.84, 0.9, 0.96); return; }
      const e = (P - TP[k]) * D, x = clamp(e / 0.55); stack[3 - k].visible = e <= 0;
      if (e <= 0) { q.m.scale.setScalar(0.001); q.s.material.opacity = 0; return; }
      q.m.scale.setScalar(1); const h = st.hand;
      q.m.position.set(lerp(h.x, q.slot[0], x), lerp(h.y, 0.165, x) + 0.7 * Math.sin(Math.PI * x) + (x >= 1 ? 0.06 * Math.max(0, Math.sin((e - 0.55) * 16)) * Math.exp(-(e - 0.55) * 5) : 0), lerp(h.z, q.slot[1], x)); q.m.rotation.y = (1 - x) * 3;
      const fl = pulse(e, 0.5, 0.58, 0.7, 1.3); q.s.material.opacity = fl * 0.8; q.m.material.emissiveIntensity = fl * 0.7 + 0.25 * pulse(P, 0.8, 0.84, 0.9, 0.96);
    });
    tok.scale.setScalar(Math.max(0.001, pop(sstep(0.78, 0.84, P))));
    gemUpdate(st, t, P, [0, 1.5, 0]);
  };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    let rw = 0, tgt = st.slotW[3];
    TP.forEach((a, k) => { const w = pulse(e(a), -0.45, -0.1, 0.25, 0.6); if (w > rw) { rw = w; tgt = st.slotW[3 + k]; } });
    K.points.push({ pt: tgt, w: rw, side: 1 }); K.lean = 0.14 * rw; K.look = pp > 0.88 ? st.L(-2.4, 1.7, 0.7) : tgt;
    K.cheer = pulse(pp, 0.79, 0.82, 0.88, 0.92); K.hop = hopf(e(0.8), 0.28) + hopf(e(0.8) - 0.5, 0.2);
    Cl.points.push({ pt: st.L(0, 1.2, -0.25), w: pulse(pp, 0.02, 0.07, 0.2, 0.26) }); Cl.cheer = pulse(pp, 0.81, 0.84, 0.88, 0.92) * 0.8; Cl.hop = hopf(e(0.82), 0.18);
  };
}

function hub(env, st, stations) {
  const g = st.g;
  mesh(g, G.cyl(1.85, 2.0, 0.5, 12), M(C.stoneD), [0, 0.25, 0]); mesh(g, G.cyl(1.95, 1.95, 0.12, 12), M(C.stoneL), [0, 0.52, 0]);
  const pool = mesh(g, G.cyl(1.6, 1.6, 0.05, 24), M('#FFF1C4', { own: true, flat: false, em: '#FFD98A', ei: 0.6 }), [0, 0.57, 0]); pool.castShadow = false;
  const pq = plaque(['Built by ELEC 631', 'Groups 1, 2, 3 and 6'], 3.0, 0.92); pq.position.set(0, 0.62, 2.45); pq.rotation.x = -0.75; g.add(pq); mesh(g, G.box(3.3, 0.5, 0.7), M(C.stoneD), [0, 0.2, 2.5]);
  const tree = grp(g, [0, 0.58, 0]);
  const lm = M('#FFF6DC', { own: true, flat: false, em: '#FFE2A0', ei: 1.4, rough: 0.4 });
  const trunk = mesh(tree, G.cyl(0.09, 0.24, 1, 8), lm); trunk.geometry = trunk.geometry.clone(); trunk.geometry.translate(0, 0.5, 0); trunk.castShadow = false;
  const cols = [C.g2, C.g6, C.g3, C.g1, '#FFE9B0'];
  const br = [];
  for (let i = 0; i < 14; i++) {
    const h = 1.0 + i * 0.19, a = i * 2.39996, len = 1.55 - i * 0.07, up = 0.5 + i * 0.03;
    const b = grp(tree, [0, h, 0], [0, a, 0]); const dir = V(Math.cos(up), Math.sin(up), 0);
    const s = mesh(b, G.cyl(0.035, 0.055, len, 5), lm, [dir.x * len / 2, dir.y * len / 2, 0], [0, 0, up - Math.PI / 2]); s.castShadow = false;
    const col = cols[i % 5]; const leaf = mesh(b, G.ico(0.24 - i * 0.006, 0), M(col, { own: true, em: col, ei: 1.5, rough: 0.4 }), [dir.x * len, dir.y * len, 0]); leaf.castShadow = false;
    const gl = glow(b, col, 1.5, [dir.x * len, dir.y * len, 0], 0); br.push({ b, gl, th: 0.12 + i * 0.058, leaf });
  }
  const crown = mesh(tree, G.ico(0.34, 1), M('#FFF6DC', { own: true, em: '#FFE9B0', ei: 2 }), [0, 3.9, 0]); crown.castShadow = false;
  const halo = glow(tree, '#FFDFA0', 8, [0, 2.8, 0], 0); const bud = glow(tree, '#FFE9B0', 1.4, [0, 0.5, 0], 0.5);
  const rings = [0, 1].map(i => { const r = mesh(tree, G.torus(2.25 - i * 0.35, 0.03, 6, 48), M(C.gold, { own: true, flat: false, metal: 0.6, rough: 0.3, em: '#FFD27A', ei: 0.8 }), [0, 2.9, 0]); r.castShadow = false; return r; });
  const light = new THREE.PointLight('#FFD9A0', 0, 26, 1.6); light.position.set(0, 3.2, 0); g.add(light);
  st.spots = { k: [3.0, 1.5], c: [-2.9, 2.6] }; st.kFace = [0, 0.9]; st.focus = [0, 3, 0];
  st.cam = [0.7, 4.9, 13.8]; st.tgt = [0, 2.75, 0]; st.fov = 44; st.drift = { az: 14, r: -0.06, h: 0.3 };
  const threads = [];
  st.init = () => {
    ['g2', 'g6', 'g3', 'g1'].forEach((id, k) => {
      const s = stations[id]; const a = s.L(...s.gem.p), dirv = a.clone().setY(0).normalize();
      const curve = new THREE.CatmullRomCurve3([a, a.clone().multiplyScalar(0.74).setY(7.6), a.clone().multiplyScalar(0.36).setY(7.0), dirv.clone().multiplyScalar(1.3).setY(4.4 - k * 0.25), V(0, 2.8 + k * 0.25, 0)]);
      const col = new THREE.Color(s.gem.color);
      const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.055, 6), new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color('#ffffff'), 0.45), fog: false }));
      const hal = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.16, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      scene_add(core); scene_add(hal);
      const orbs = [0, 1, 2, 3].map(() => glow(g, s.gem.color, 1.0, [0, 0, 0], 0)); const head = glow(g, '#ffffff', 1.4, [0, 0, 0], 0);
      threads.push({ curve, core, hal, orbs, head, n: core.geometry.index.count, n2: hal.geometry.index.count, k });
    });
  };
  let scene_add = (o) => g.parent.add(o);
  st.update = (t, P, D) => {
    const G0 = 0.1, grow = G0 + (1 - G0) * sstep(0.3, 0.82, P);
    trunk.scale.set(0.6 + 0.4 * grow, 0.4 + 3.5 * grow, 0.6 + 0.4 * grow);
    br.forEach((q, i) => { const s = pop(sstep(q.th, q.th + 0.1, grow)); q.b.scale.setScalar(Math.max(0.001, s)); q.gl.material.opacity = s * (0.45 + 0.15 * Math.sin(t * 2.3 + i)); q.b.rotation.z = 0.03 * Math.sin(t * 1.2 + i); q.leaf.rotation.y = t + i; });
    const top = pop(sstep(0.9, 1, grow)); crown.scale.setScalar(Math.max(0.001, top)); crown.rotation.y = t * 0.7;
    rings.forEach((r, i) => { r.scale.setScalar(Math.max(0.001, pop(sstep(0.85 + i * 0.05, 0.97 + i * 0.03, grow)))); r.rotation.set(Math.PI / 2 + 0.35 * Math.sin(t * 0.5 + i * 2), 0, t * (0.4 + 0.2 * i) * (i ? -1 : 1) + i); });
    st.haloBase = 0.3 * sstep(0.3, 1, grow) * (0.9 + 0.1 * Math.sin(t * 1.5)); halo.scale.setScalar(4 + 4.5 * grow); bud.material.opacity = 0.45 + 0.1 * Math.sin(t * 2);
    light.intensity = 60 * sstep(0.2, 1, grow); pool.material.emissiveIntensity = 0.5 + 1.2 * grow;
    threads.forEach((th) => {
      const p = sstep(0.03 + th.k * 0.045, 0.3 + th.k * 0.045, P);
      th.core.visible = th.hal.visible = p > 0.001; th.core.geometry.setDrawRange(0, Math.floor(p * 120) * 36); th.hal.geometry.setDrawRange(0, Math.floor(p * 120) * 36);
      th.hal.material.opacity = 0.18 + 0.06 * Math.sin(t * 3 + th.k);
      const hp = th.curve.getPoint(clamp(p, 0, 1)); st.g.worldToLocal(hp); th.head.position.copy(hp); th.head.material.opacity = p > 0.001 && p < 0.999 ? 0.9 : 0;
      th.orbs.forEach((o, i) => { const u = ((t * 0.28 + i / 4 + th.k * 0.13) % 1); const q = th.curve.getPoint(u * p); st.g.worldToLocal(q); o.position.copy(q); o.material.opacity = p > 0.05 ? 0.85 * Math.sin(Math.PI * u) : 0; });
    });
  };
  st.postCam = (cp) => { const d = Math.hypot(cp.x, cp.z, cp.y - 3.4); const f = sstep(4.5, 11, d); halo.material.opacity = st.haloBase * f; br.forEach(q => q.gl.material.opacity *= (0.35 + 0.65 * f)); };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const top = st.L(0, 1.2 + 3.6 * sstep(0.3, 0.82, pp), 0), cl = st.L(-2.9, 1.7, 2.6);
    K.look = pp < 0.12 ? st.L(14, 5, -3) : pp < 0.24 ? st.L(-12, 5, -2) : pp < 0.84 ? top : pp < 0.93 ? cl : top;
    K.awe = pulse(pp, 0.05, 0.1, 0.8, 0.85); K.lean = -0.1 * pulse(pp, 0.4, 0.5, 0.8, 0.86);
    K.points.push({ pt: top, w: pulse(pp, 0.34, 0.39, 0.5, 0.55), side: 0 });
    K.cheer = pulse(pp, 0.66, 0.69, 0.78, 0.82); K.hop = hopf(e(0.67), 0.3) + hopf(e(0.67) - 0.5, 0.26) + hopf(e(0.67) - 1.0, 0.2);
    K.slate = pulse(pp, 0.86, 0.9, 0.97, 1); K.slateFlash = pulse(pp, 0.88, 0.9, 0.94, 0.97) * 0.6;
    Cl.yawTo = st.L(-0.8, 0, 12); Cl.points.push({ pt: st.L(-14, 5, -2), w: pulse(pp, 0.04, 0.09, 0.18, 0.24), side: 0 }, { pt: top, w: pulse(pp, 0.4, 0.46, 0.6, 0.66), side: 1 });
    Cl.hop = hopf(e(0.7), 0.18) + hopf(e(0.7) - 0.5, 0.14); Cl.cheer = pulse(pp, 0.69, 0.72, 0.78, 0.82) * 0.7;
  };
}

function outro(env, st) {
  // viewpoint at the north piazza edge: low balustrade segments + two benches
  const g = st.g;
  for (const s of [-1, 1]) { mesh(g, G.box(2.2, 0.16, 0.4), M(C.stoneL), [s * 2.6, 0.9, -0.6]); for (let i = 0; i < 4; i++) mesh(g, G.cyl(0.09, 0.12, 0.85, 6), M(C.stone), [s * (1.7 + i * 0.6), 0.43, -0.6]); }
  st.spots = { k: [0.85, 0.5], c: [-1.0, 0.8] }; st.kFace = [0.5, -14]; st.focus = [0, 3, -14];
  st.cam = [0.45, 3.6, 8.8]; st.tgt = [0, 0.9, -11]; st.fov = 46; st.drift = { az: -2, r: -0.14, h: 0.8 };
  st.act = ({ t, tp, pp, D, K, C: Cl, e }) => {
    const arch = st.L(0, 3.5, -11), cl = st.L(-1.0, 1.7, 0.8);
    // Claude: starts turned to her/camera, then looks out with her, then follows
    Cl.yawTo = pp < 0.3 ? st.L(2.5, 0, 4) : arch; Cl.yawRate = 1; Cl.points.push({ pt: arch, w: pulse(pp, 0.26, 0.32, 0.46, 0.52), side: 1 });
    K.look = pp < 0.12 ? arch : pp < 0.27 ? cl : arch; K.awe = pulse(pp, 0.3, 0.36, 0.5, 0.54); K.hop = hopf(e(0.47), 0.26, 0.36);
    K.points.push({ pt: arch, w: pulse(pp, 0.36, 0.4, 0.46, 0.5), side: 1 });
    // run north
    const kr = sstep(0.5, 0.84, pp), kd = kr * 10.9; const ks = st.spots.k;
    if (pp > 0.5) {
      const x = lerp(ks[0], 0, sstep(0, 0.35, kr)), z = ks[1] - kd;
      K.pos = st.L(x, 0, z); const mv = pulse(pp, 0.5, 0.53, 0.82, 0.85); K.walkW = mv; K.run = 1; K.phase = kd / 1.5 * 6.283; K.yawTo = pp < 0.86 ? st.L(0, 0, -30) : st.L(-0.9, 0, 0.8);
      K.wave = pulse(pp, 0.87, 0.9, 0.995, 1.01); K.look = cl; K.hop += hopf(e(0.9), 0.2) + hopf(e(0.9) - 0.55, 0.2);
    }
    const cr = sstep(0.6, 1.0, pp) * (2 - sstep(0.6, 1.0, pp)), cd = cr * 5.6; const cs = st.spots.c;
    if (pp > 0.6) { Cl.pos = st.L(lerp(cs[0], -0.3, sstep(0, 0.5, cr)), 0, cs[1] - cd); Cl.walkW = pulse(pp, 0.6, 0.64, 0.97, 1.0); Cl.phase = cd / 1.9 * 6.283; Cl.yawTo = st.L(0, 0, -30); Cl.talk = 0; }
    env.northGlow.material.opacity = 0.35 + 0.25 * sstep(0.3, 0.9, pp);
  };
}

export const THETA = { map: 125, g2: 165, g6: 240, g3: 300, g1: 15 };
export function buildStations(scene, env) {
  const S = {};
  const ring = (id, fn) => { const th = THETA[id]; const st = mkStation(scene, id, pol(19.4, th), Math.atan2(-Math.cos(th * D2R), -Math.sin(th * D2R))); fn(env, st); S[id] = st; };
  S.gate = mkStation(scene, 'gate', V(0, 0, 24), 0); gate(env, S.gate);
  ring('map', mapStop); ring('g2', practice); ring('g6', critique); ring('g3', experiment); ring('g1', play);
  S.hub = mkStation(scene, 'hub', V(0, 0, 0), 0); hub(env, S.hub, S);
  S.outro = mkStation(scene, 'outro', V(0, 0, -12.5), 0); outro(env, S.outro);
  return S;
}
