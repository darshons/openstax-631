#!/usr/bin/env node
// Deterministic renderer: timeline JSON -> silent 960x1080 H.264 video of the 3D walk-through.
//   node render.mjs --timeline sample-timeline.json --out out.mp4 [--workers 6] [--ss 1] [--cpu] [--keep-frames]
//   node render.mjs --timeline sample-timeline.json --preview [dir]      (one still per segment + one mid-walk still)
//   node render.mjs --timeline sample-timeline.json --at 3.5,20 --preview dir   (stills at arbitrary times)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); if (i < 0) return d; const v = argv[i + 1]; return (v === undefined || v.startsWith('--')) ? true : v; };
const tlPath = arg('timeline'); if (!tlPath || tlPath === true) { console.error('usage: node render.mjs --timeline <file.json> --out <out.mp4> | --preview [dir]'); process.exit(2); }
const timeline = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const fps = timeline.fps || 30, SSARG = arg('ss', null);
const FFMPEG = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); const f = path.normalize(path.join(ROOT, u));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/scene/index.html`;

const GPU_ARGS = ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'];
async function openPage(useGpu) {
  const browser = await chromium.launch({ args: [...(useGpu ? GPU_ARGS : []), '--disable-background-timer-throttling', '--force-color-profile=srgb'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('[page error]', e.message)); page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
  await page.goto(URL); await page.waitForFunction('window.sceneReady === true');
  const ss = SSARG ? Number(SSARG) : (useGpu ? 2 : 1); // 2x supersampling on a real GPU, 1x (MSAA only) on software GL
  const info = await page.evaluate(([tl, o]) => window.initScene(tl, o), [timeline, { ss }]); info.ss = ss;
  return { browser, page, info };
}
async function open() { // GPU if it works, otherwise software GL
  if (!arg('cpu', false)) { try { const p = await openPage(true); if (!/swiftshader|llvmpipe/i.test(p.info.gpu)) return p; await p.browser.close(); } catch (e) { } }
  return openPage(false);
}
const save = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));

const T0 = Date.now();
if (arg('preview', false)) {
  const dir = path.resolve(arg('preview') === true ? path.join(ROOT, 'preview') : arg('preview')); fs.mkdirSync(dir, { recursive: true });
  const { browser, page, info } = await open(); console.log('renderer:', info.gpu, 'ss=' + info.ss);
  if (arg('verbose', false)) console.log(info.segs);
  let shots = [];
  if (arg('at', false)) shots = String(arg('at')).split(',').map(Number).map(t => ({ t, name: `at_${t.toFixed(2).padStart(7, '0')}` }));
  else {
    info.segs.forEach((s, i) => shots.push({ t: s.start + s.tw + (s.dur - s.tw) * 0.5, name: `${String(i + 1).padStart(2, '0')}_${s.id}_${s.stop}` }));
    const w = info.segs.filter(s => s.start > 0).sort((a, b) => b.tw - a.tw)[0] || info.segs[0]; shots.push({ t: w.start + w.tw * 0.5, name: `walk_to_${w.stop}` });
  }
  for (const s of shots) { const f = path.join(dir, s.name + '.png'); save(f, await page.evaluate(t => window.renderAt(t, 'image/png'), s.t)); console.log(`t=${s.t.toFixed(2)}s  ${f}`); }
  await browser.close(); server.close(); console.log(`preview done in ${((Date.now() - T0) / 1000).toFixed(1)}s`); process.exit(0);
}

const out = path.resolve(arg('out', 'out.mp4')); const nW = Number(arg('workers', 6));
const tmp = out + '.frames'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
const workers = await Promise.all(Array.from({ length: nW }, () => open()));
const N = workers[0].info.frames; console.log(`renderer: ${workers[0].info.gpu} ss=${workers[0].info.ss}\n${N} frames @ ${fps} fps = ${(N / fps).toFixed(3)} s, ${nW} workers`);
let next = 0, done = 0;
await Promise.all(workers.map(async ({ page }) => {
  for (; ;) { const i = next++; if (i >= N) break; save(path.join(tmp, `f_${String(i).padStart(6, '0')}.jpg`), await page.evaluate(t => window.renderAt(t, 'image/jpeg', 0.96), i / fps)); if (++done % 150 === 0) console.log(`  ${done}/${N} frames  (${((Date.now() - T0) / 1000).toFixed(0)}s)`); }
}));
await Promise.all(workers.map(w => w.browser.close())); server.close();
const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f_%06d.jpg'), '-frames:v', String(N),
  '-vf', 'scale=960:1080:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-r', String(fps),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
const code = await new Promise(r => ff.on('close', r));
if (code !== 0) { console.error('ffmpeg failed'); process.exit(1); }
if (!arg('keep-frames', false)) fs.rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${out}  (${N} frames, ${(N / fps).toFixed(3)} s) in ${((Date.now() - T0) / 1000).toFixed(1)}s`);
