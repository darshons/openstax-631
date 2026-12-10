import * as THREE from 'three';
import { V, pol, D2R, clamp, lerp, sstep, lerpAngle, pulse } from './util.js';
import { makeClaude, makeKid } from './chars.js';
import { buildEnv, buildStations, THETA, SUN_AZ, SUN_EL } from './world.js';

const W = 960, H = 1080;
let renderer, scene, camera, env, S, claude, kid, plan, sun, fill;
const UP = V(0, 1, 0);

// ---------------------------------------------------------------- path graph
const nodes = {}, edges = [];
function addEdge(a, b, pts) { const p = pts || [nodes[a], nodes[b]]; let L = 0; for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]); edges.push({ a, b, p, L }); }
function buildGraph() {
  const RA = [15, 90, 125, 165, 240, 270, 300], HA = [15, 90, 165, 240, 270, 300];
  RA.forEach(a => nodes['r' + a] = pol(17, a)); HA.forEach(a => nodes['h' + a] = pol(4.9, a));
  nodes.gate = V(0, 0, 27); nodes.gateIn = V(0, 0, 21.5); nodes.outro = V(0, 0, -12.5);
  const arc = (r, a0, a1) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 4)); return Array.from({ length: n + 1 }, (_, i) => pol(r, lerp(a0, a1, i / n))); };
  RA.forEach((a, i) => { const b = RA[(i + 1) % RA.length]; addEdge('r' + a, 'r' + b, arc(17, a, b < a ? b + 360 : b)); });
  HA.forEach((a, i) => { const b = HA[(i + 1) % HA.length]; addEdge('h' + a, 'h' + b, arc(4.9, a, b < a ? b + 360 : b)); });
  for (const a of [15, 90, 165, 240, 300]) addEdge('r' + a, 'h' + a);
  addEdge('h270', 'outro'); addEdge('outro', 'r270'); addEdge('gate', 'gateIn'); addEdge('gateIn', 'r90');
}
const stopNode = { gate: 'gate', map: 'r125', g2: 'r165', g6: 'r240', g3: 'r300', g1: 'r15', hub: 'h90', outro: 'outro' };
function route(a, b) {
  const dist = {}, prev = {}, done = new Set(); Object.keys(nodes).forEach(k => dist[k] = Infinity); dist[a] = 0;
  for (; ;) {
    let u = null; for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k; if (u === null || dist[u] === Infinity || u === b) break; done.add(u);
    for (const e of edges) { const v = e.a === u ? e.b : e.b === u ? e.a : null; if (v && dist[u] + e.L < dist[v]) { dist[v] = dist[u] + e.L; prev[v] = { u, e }; } }
  }
  const pts = [nodes[b].clone()]; let c = b;
  while (c !== a) { const { u, e } = prev[c]; const p = e.a === u ? [...e.p].reverse() : e.p; /* p runs c -> u */ for (let i = 1; i < p.length; i++) pts.push(p[i].clone()); c = u; }
  return { pts: pts.reverse(), L: dist[b] };
}
function mkPath(pts) {
  // chaikin smoothing keeping endpoints, then cumulative lengths
  for (let it = 0; it < 2; it++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { o.push(pts[i].clone().lerp(pts[i + 1], 0.25), pts[i].clone().lerp(pts[i + 1], 0.75)); } o.push(pts[pts.length - 1]); pts = o; }
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = cum[cum.length - 1];
  const at = (s) => { s = clamp(s, 0, L); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const d = cum[i] - cum[i - 1] || 1; return pts[i - 1].clone().lerp(pts[i], (s - cum[i - 1]) / d); };
  return { L, at };
}
function trim(pts, d) {
  const cut = (arr) => { let acc = 0; for (let i = 1; i < arr.length; i++) { const l = arr[i].distanceTo(arr[i - 1]); if (acc + l >= d) return [arr[i - 1].clone().lerp(arr[i], (d - acc) / l), ...arr.slice(i)]; acc += l; } return [arr[arr.length - 1]]; };
  let a = cut(pts); a = cut(a.reverse()).reverse(); return a;
}
const ease = (x, a = 0.18, d = 0.22) => { x = clamp(x); const vm = 1 / (1 - a / 2 - d / 2); if (x < a) return vm * x * x / (2 * a); if (x < 1 - d) return vm * (x - a / 2); return 1 - vm * (1 - x) * (1 - x) / (2 * d); };

// ---------------------------------------------------------------- plan
function spotW(st, who) { const s = st.spots[who]; return st.L(s[0], 0, s[1]); }
function buildPlan(tl) {
  const fps = tl.fps || 30; let t0 = 0; const segs = [];
  tl.segments.forEach((sg, i) => {
    const st = S[sg.stop]; if (!st) throw new Error('unknown stop: ' + sg.stop);
    const prev = i ? segs[i - 1] : null; const o = { i, id: sg.id, stop: sg.stop, st, start: t0, dur: sg.dur, prev: prev ? prev.st : null, swingOverride: sg.swing };
    const stage = spotW(st, 'k').lerp(spotW(st, 'c'), 0.5); o.stage = stage;
    if (!prev) {
      const camW = st.L(...st.cam), d = camW.clone().sub(stage).setY(0).normalize();
      const start = spotW(st, 'k').addScaledVector(d, 9.5); start.x += (stage.x - spotW(st, 'k').x) * 0.3;
      o.pk = mkPath([start, spotW(st, 'k')]); o.pc = null; o.tw = clamp(9.5 / 3.3, 1.5, 0.35 * sg.dur); o.first = true;
    } else if (prev.stop === sg.stop) { o.tw = 0; o.pk = o.pc = null; }
    else {
      const r = route(stopNode[prev.stop], stopNode[sg.stop]); const mid = r.L > 7 ? trim(r.pts, 3) : [];
      o.pk = mkPath([spotW(prev.st, 'k'), ...mid.map(p => p.clone()), spotW(st, 'k')]); o.pc = mkPath([spotW(prev.st, 'c'), ...mid.map(p => p.clone()), spotW(st, 'c')]);
      o.tw = clamp(r.L / 3.4, 1.5, 0.35 * sg.dur);
    }
    o.D = Math.max(0.5, sg.dur - o.tw); segs.push(o); t0 += sg.dur;
  });
  plan = { segs }; segs.forEach(s => { s.swing = (s.prev && s.pk) ? (typeof s.swingOverride === 'number' ? s.swingOverride : pickSwing(s)) : 0; });
  const total = t0, frames = Math.round(total * fps);
  // station progress windows (first visit)
  const win = {}; segs.forEach(s => { if (!win[s.stop]) win[s.stop] = { a: s.start + s.tw, D: s.D }; });
  return { fps, segs, total, frames, win };
}

// ---------------------------------------------------------------- camera
function polar(off) { return { az: Math.atan2(off.z, off.x), r: Math.hypot(off.x, off.z), h: off.y }; }
function camPose(sg, d) { // offsets relative to stage center, with presenting drift d in 0..1
  const st = sg.st, c = polar(st.L(...st.cam).sub(sg.stage)), t = polar(st.L(...st.tgt).sub(sg.stage));
  const dr = st.drift; c.az += dr.az * D2R * d; c.r *= 1 + dr.r * d; c.h += dr.h * d; t.az += dr.az * D2R * d * 0.3;
  return { c, t, fov: st.fov };
}
const mixPolar = (a, b, k) => ({ az: lerpAngle(a.az, b.az, k), r: lerp(a.r, b.r, k), h: lerp(a.h, b.h, k) });
const fromPolar = (o, p) => V(o.x + Math.cos(p.az) * p.r, p.h, o.z + Math.sin(p.az) * p.r);

// ---------------------------------------------------------------- frame update
function charWalk(path, u, side) {
  const s = u * path.L, p = path.at(s), a = path.at(s - 0.5), b = path.at(s + 0.5), tan = b.clone().sub(a).setY(0);
  if (tan.lengthSq() < 1e-6) tan.set(0, 0, 1); tan.normalize();
  const lat = Math.sin(Math.PI * u) * 0.5 * side; p.x += tan.z * lat; p.z += -tan.x * lat;
  return { p, yaw: Math.atan2(tan.x, tan.z), s };
}
const LEAD = { k: 0, c: 0.02 }, SIDE = { k: -1, c: 1 }; // kid walks on the camera side so Claude never hides her
function walkState(sg, tau, who) { // only valid while a path exists
  const path = who === 'k' ? sg.pk : sg.pc, span = sg.tw * 0.95, e = tau - sg.tw * LEAD[who];
  let u = ease(e / span, sg.first ? 0.001 : 0.18, 0.24);
  if (who === 'c' && sg.pk) u = clamp(u + Math.min(3.3, path.L * 0.22) / path.L * Math.sin(Math.PI * u)); // Claude catches up so they walk side by side
  const cw = charWalk(path, u, SIDE[who]);
  return { ...cw, e, span };
}
function walkCam(sg, tau, swing) {
  const B = camPose(sg, 0); if (!sg.prev) return { follow: null, pose: B };
  const A = camPose(plan.segs[sg.i - 1], 1), x = tau / sg.tw, k = sstep(0.04, 0.96, x), sw = swing * D2R * Math.sin(Math.PI * sstep(0, 1, x));
  const c = mixPolar(A.c, B.c, k), t = mixPolar(A.t, B.t, k); c.az += sw; t.az += sw;
  return { pose: { c, t, fov: lerp(A.fov, B.fov, k) } };
}
function followAt(sg, tau) { const a = walkState(sg, tau, 'k').p; return sg.pc ? a.lerp(walkState(sg, tau, 'c').p, 0.5).setY(0) : a.lerp(spotW(sg.st, 'c'), 0.5).setY(0); }
function clearance(cp) { // distance from the hub tree (cylinder) and the gate arch (box), whichever is closer
  let c = 1e9;
  if (cp.y < 8.5) c = Math.min(c, Math.hypot(cp.x, cp.z) - 2.8);
  if (cp.y < 7.6) { const d = Math.hypot(Math.max(0, Math.abs(cp.x) - 6.2), Math.max(0, Math.abs(cp.z - 24) - 1.2)); c = Math.min(c, d > 0 ? d : (Math.abs(cp.x) < 2.1 && cp.y < 3.7 ? 2.1 - Math.abs(cp.x) : 0)); }
  return c;
}
function pickSwing(sg) { // rotate the camera rig around the pair mid-walk if the straight blend would fly through something
  let best = 0, bestC = -1; const log = [];
  const hint = plan.segs[sg.i - 1].st.leaveSwing; // e.g. leaving the gate: follow the pair through the arch
  for (const s of [...(hint !== undefined ? [hint] : []), 0, 40, -40, 75, -75, 110, -110, 150, -150]) {
    let clr = 1e9;
    for (let i = 1; i < 40; i++) { const tau = sg.tw * i / 40; clr = Math.min(clr, clearance(fromPolar(followAt(sg, tau), walkCam(sg, tau, s).pose.c))); }
    log.push(s + ':' + clr.toFixed(2));
    if (clr >= (s === hint ? 0.55 : 0.8)) { best = s; bestC = clr; break; } if (clr > bestC) { bestC = clr; best = s; }
  }
  sg.swingLog = log.join(' ');
  return best;
}
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

function update(t) {
  t = clamp(t, 0, plan.total - 1e-6);
  let sg = plan.segs[plan.segs.length - 1]; for (const s of plan.segs) if (t < s.start + s.dur) { sg = s; break; }
  const tau = t - sg.start, tw = sg.tw, st = sg.st;
  env.update(t);
  for (const id in S) { const w = plan.win[id]; const P = w ? clamp((t - w.a) / w.D) : 0; S[id].update(t, P, w ? w.D : 10); }
  // ---- camera (needs follow point => compute character ground positions first)
  const tp = tau - tw, pp = clamp(tp / sg.D);
  const K = { t, yawTo: st.L(st.kFace[0], 0, st.kFace[1]), look: st.L(...st.focus), points: [], hop: 0, slate: 0 };
  const Cl = { t, talk: 1, gest: 1, points: [], hop: 0 };
  // camera base pose for this stop (used for Claude's default facing)
  const dEase = sstep(0, 1, pp); const poseB = camPose(sg, tp > 0 ? dEase : 0);
  const camStop = fromPolar(sg.stage, poseB.c);
  Cl.yawTo = camStop.clone().lerp(st.L(...st.focus), 0.22);
  const e = (f) => tp - f * sg.D;
  st.act({ t, tp, pp, D: sg.D, K, C: Cl, e, st });
  // fade scripted pose back to neutral right before leaving (not on the last segment)
  const last = sg.i === plan.segs.length - 1;
  const calm = last ? 1 : 1 - sstep(sg.D - 0.4, sg.D - 0.05, tp);
  for (const P of [K, Cl]) { for (const k of ['lean', 'slate', 'cheer', 'wave', 'awe', 'tilt', 'nod']) if (P[k]) P[k] *= calm; P.points.forEach(q => q.w *= calm); }
  // ---- positions
  const kSpot = spotW(st, 'k'), cSpot = spotW(st, 'c');
  const res = {};
  for (const [who, P, path, lead, spot, side] of [['k', K, sg.pk, 0, kSpot, 1], ['c', Cl, sg.pc, 0.05, cSpot, -1]]) {
    let pos = spot.clone(), wyaw = 0, w = 0, phase = 0;
    const presYaw = yawTo(P.pos || spot, P.yawTo);
    let yaw = presYaw;
    if (path && tau < tw) {
      const cw = walkState(sg, tau, who), span = cw.span, t0 = tw * lead;
      pos = cw.p; phase = cw.s / (who === 'k' ? 1.25 : 1.9) * Math.PI * 2;
      w = (sg.first ? 1 : sstep(0, 0.3, tau - t0)) * (1 - sstep(span - 0.35, span, tau - t0));
      const py = sg.prev ? yawTo(spotW(sg.prev, who), who === 'k' ? sg.prev.L(sg.prev.kFace[0], 0, sg.prev.kFace[1]) : spotW(sg.prev, who).add(V(0, 0, 0)).lerp(sg.prev.L(...sg.prev.cam), 1)) : cw.yaw;
      yaw = lerpAngle(py, cw.yaw, sstep(0, 0.5, tau - t0)); yaw = lerpAngle(yaw, presYaw, sstep(span - 0.35, span + 0.3, tau - t0));
    }
    if (P.pos) { pos = P.pos; w = P.walkW ?? 0; phase = P.phase ?? 0; }
    res[who] = { pos, yaw, w, phase };
  }
  kid.apply({ ...K, pos: res.k.pos, yaw: res.k.yaw, walkW: res.k.w, phase: res.k.phase });
  claude.apply({ ...Cl, pos: res.c.pos, yaw: res.c.yaw, walkW: res.c.w, phase: res.c.phase });
  // ---- camera
  let follow, pose;
  if (tau < tw && sg.pk) {
    const kp = res.k.pos, cp = res.c.pos; follow = kp.clone().lerp(cp, 0.5).setY(0);
    pose = walkCam(sg, tau, sg.swing).pose;
  } else { follow = sg.stage; pose = poseB; }
  const cp = fromPolar(follow, pose.c), ct = fromPolar(follow, pose.t);
  cp.y += 0.03 * Math.sin(t * 0.7); cp.x += 0.03 * Math.sin(t * 0.53 + 1);
  camera.position.copy(cp); camera.fov = pose.fov; camera.updateProjectionMatrix(); camera.lookAt(ct);
  S.hub.postCam(cp);
  fill.position.copy(cp).add(V(0, 2.5, 0)); fill.target.position.copy(ct); fill.target.updateMatrixWorld();
}

// ---------------------------------------------------------------- setup
window.initScene = async (timeline, opts = {}) => {
  try { await Promise.all([document.fonts.load('bold 40px Sniglet'), document.fonts.load('800 40px Sniglet')]); } catch (e) { }
  const ss = opts.ss || 1; window.__ss = ss;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(ss); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.92;
  document.body.appendChild(renderer.domElement); renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px';
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, W / H, 0.5, 900);
  scene.add(new THREE.HemisphereLight('#E6E4F2', '#E8B98A', 1.55));
  sun = new THREE.DirectionalLight('#FFD2A0', 2.7);
  const sd = V(Math.cos(SUN_AZ * D2R) * Math.cos(SUN_EL * D2R), Math.sin(SUN_EL * D2R), Math.sin(SUN_AZ * D2R) * Math.cos(SUN_EL * D2R));
  sun.position.copy(sd.multiplyScalar(90)); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 220 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  fill = new THREE.DirectionalLight('#FFE9D6', 0.55); scene.add(fill, fill.target);
  env = buildEnv(scene); S = buildStations(scene, env);
  claude = makeClaude(); kid = makeKid(); scene.add(claude.root, kid.root);
  scene.updateMatrixWorld(true); for (const id in S) S[id].init();
  buildGraph(); plan = buildPlan(timeline);
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return { frames: plan.frames, fps: plan.fps, total: plan.total, gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', segs: plan.segs.map(s => ({ id: s.id, stop: s.stop, start: s.start, dur: s.dur, tw: s.tw, swing: s.swing, swingLog: s.swingLog })) };
};
let outC = null;
window.renderAt = (t, fmt = 'image/jpeg', q = 0.95) => {
  update(t); renderer.render(scene, camera);
  if (renderer.getPixelRatio() === 1) return renderer.domElement.toDataURL(fmt, q);
  if (!outC) { outC = document.createElement('canvas'); outC.width = W; outC.height = H; }
  const x = outC.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(renderer.domElement, 0, 0, W, H);
  return outC.toDataURL(fmt, q);
};
window.sceneReady = true;
