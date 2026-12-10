import { ITEMS } from "/home/darshon/elec631/app/web/src/activities/critique/bank.generated.js";
// Records one clip of live app footage per narration segment, each exactly as long as its narration.
import { chromium } from "playwright";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const V = "/home/darshon/elec631/video", B = "http://127.0.0.1:8640/631/", PW = process.env.CLASS_PASSWORD;
const tl = JSON.parse(fs.readFileSync(V + "/timeline.json")).segments;
const only = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CURSOR = `(() => { const add = () => { if (document.getElementById('__cur')) return; const c = document.createElement('div'); c.id='__cur';
  c.style.cssText='position:fixed;z-index:99999;width:22px;height:22px;border-radius:50%;background:rgba(217,119,87,.55);border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25);pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:left .05s,top .05s';
  document.documentElement.appendChild(c); addEventListener('mousemove', e => { c.style.left=e.clientX+'px'; c.style.top=e.clientY+'px'; }, true); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add(); })()`;
async function click(p, loc) { const l = typeof loc === "string" ? p.locator(loc).first() : loc; await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); if (!b) return; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 }); await sleep(250); await l.click(); }
async function scroll(p, px, ms) { const n = Math.max(1, Math.round(ms / 40)); for (let i = 0; i < n; i++) { await p.mouse.wheel(0, px / n); await sleep(40); } }


let critique = { concept: "c04", item: null };
const g3frame = (p) => p.frames().find((x) => x.url().includes("embed/g3"));
async function fclick(p, f, sel) { const l = f.locator(sel).first(); try { const b = await l.boundingBox(); if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 }); await l.click({ timeout: 700 }); return true; } catch { return false; } }
const scenes = {
  async intro(p) {
    await p.goto(B); await p.waitForSelector("input"); await sleep(1800);
    await click(p, "input:not([type])"); await p.keyboard.type("Maya", { delay: 170 }); await sleep(400);
    await click(p, "input[type=password]"); await p.keyboard.type(PW, { delay: 80 }); await sleep(400);
    await click(p, "button.primary"); await p.waitForSelector(".concept"); await sleep(2500);
    await scroll(p, 600, 3500);
  },
  async map(p) {
    await p.goto(B); await p.waitForSelector(".concept"); await sleep(1500); await scroll(p, 900, 3500); await sleep(600); await scroll(p, -900, 1200);
    await click(p, 'a[href*="concept/c02"]'); await p.waitForSelector(".reading p"); await sleep(1200); await scroll(p, 1300, 5500);
  },
  async g2(p) {
    await p.goto(B + "#/concept/c03/practice"); await p.waitForSelector(".option"); await sleep(2800);
    await click(p, p.locator(".option").nth(1)); await sleep(800); await click(p, "text=Check answer"); await p.waitForSelector(".note.good, .note.bad"); await sleep(500);
    await scroll(p, 420, 1800); await sleep(2800); await click(p, "text=Next question"); await p.waitForSelector(".option"); await scroll(p, -420, 600); await sleep(1500);
    await click(p, p.locator(".option").nth(2)); await sleep(600); await click(p, "text=Check answer"); await sleep(500); await scroll(p, 380, 1500);
  },
  async g6(p) {
    const it = critique.item;
    await p.goto(B + `#/concept/${critique.concept}/critique`); await p.waitForSelector(".cl-text"); await sleep(1800); await scroll(p, 380, 1800); await sleep(900);
    if (it && it.verdict === "flawed") {
      const idx = it.claims.findIndex((c) => c[0] === it.errors[0]);
      await click(p, `.cl-text [aria-label="Sentence ${idx + 1}"]`); await sleep(900);
      await click(p, p.locator(".cl-verdicts button", { hasText: "Flag" }));
    } else await click(p, p.locator(".cl-verdicts button", { hasText: "Accept" }));
    await sleep(400); await click(p, "textarea"); await p.keyboard.type("This sentence does not match what the textbook says.", { delay: 22 }); await sleep(300);
    await click(p, "button.primary"); await sleep(700); await scroll(p, 800, 4200);
  },
  async g3(p) {
    await p.goto(B + "#/concept/c04/experiment"); await p.waitForSelector("iframe"); await sleep(1600); await scroll(p, 200, 700);
    const f = g3frame(p); let grown = 0;
    for (let i = 0; i < 16; i++) {
      const scr = await f.evaluate(() => window.GAME && GAME.screen && GAME.screen()).catch(() => null);
      const V = "section.screen:not([hidden]) ";
      if (scr === "grow") { if (grown < 3 && (await fclick(p, f, "#growBtn:not([disabled])"))) grown++; else await fclick(p, f, "#readyBtn:not([disabled])"); }
      else {
        const groups = await f.locator(V + "[role=radiogroup]").count().catch(() => 0);
        for (let g = 0; g < groups; g++) { const grp = f.locator(V + "[role=radiogroup]").nth(g);
          if (!(await grp.locator("input:checked").count())) { try { const lab = grp.locator("label").nth(scr === "predict" && g === 1 ? 2 : 0); const b = await lab.boundingBox(); if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await lab.click({ timeout: 600 }); await sleep(350); } catch {} } }
        (await fclick(p, f, V + "button.start:not([disabled])")) || (await fclick(p, f, "#rwBtn:visible, #popBtn:visible"));
      }
      await sleep(650);
    }
  },
  async g1(p) {
    await p.goto(B + "#/concept/c03/game"); await p.waitForSelector("iframe", { timeout: 15000 }); await sleep(1800); await scroll(p, 420, 1500); await sleep(600);
    await p.mouse.move(250, 560, { steps: 20 }); await sleep(500); await p.mouse.click(250, 560); await sleep(600); await p.mouse.move(380, 640, { steps: 15 }); await p.mouse.click(380, 640); await sleep(600); await scroll(p, 250, 1200);
  },
  async hub(p) {
    await p.goto(B + "#/progress"); await p.waitForSelector("table"); await sleep(2800); await scroll(p, 650, 4500); await sleep(1200);
    await click(p, 'nav a[href*="class"]'); await p.waitForSelector("table"); await sleep(2200); await scroll(p, 500, 3500);
  },
  async outro(p) {
    await p.goto(B); await p.waitForSelector(".concept"); await sleep(1800); await scroll(p, 700, 3500); await sleep(600);
    await click(p, 'nav a[href*="credits"]'); await p.waitForSelector("table"); await sleep(1200); await scroll(p, 200, 2500);
  },
};
// Before the critique scene: find a concept whose next item is flawed with the error in a sentence.
async function chooseCritique(browser, statePath) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 1080 }, storageState: statePath }); const p = await ctx.newPage();
  for (const c of ["c04", "c02", "c03", "c06", "c07", "c09", "c08", "c10", "c05"]) {
    await p.goto(B + `#/concept/${c}/critique`); await p.waitForSelector(".cl-text"); await sleep(300);
    const prompt = (await p.locator(".prompt").first().innerText()).trim();
    const it = ITEMS.find((x) => x.prompt.trim() === prompt);
    if (it && it.verdict === "flawed" && it.claims.some((cl) => cl[0] === it.errors[0])) { critique = { concept: c, item: it }; break; }
  }
  await ctx.close(); console.log("critique pick:", critique.concept, critique.item && critique.item.id, critique.item && critique.item.title);
}
// Before the progress scene: give the demo learner a realistic spread of practice answers.
async function seed(browser, statePath) {
  const ctx = await browser.newContext({ storageState: statePath }); const r = ctx.request; let n = 0;
  for (const [c, k] of [["c01", 5], ["c02", 6], ["c03", 4], ["c04", 4], ["c06", 3]]) for (let i = 0; i < k; i++) {
    const nx = await (await r.get(B + `api/practice/next?concept=${c}`)).json(); const opts = nx.item.options;
    await r.post(B + "api/practice/answer", { data: { itemId: nx.item.id, option: opts[(i * 7 + n) % opts.length].id } }); n++;
  }
  await ctx.close(); console.log("seeded", n, "practice answers (pseudo-random choices)");
}
const browser = await chromium.launch();
const statePath = V + "/footage/state.json";
for (const seg of tl) {
  if (only && seg.id !== only) continue;
  if (seg.id === "g6") await chooseCritique(browser, statePath);
  if (seg.id === "hub") await seed(browser, statePath);
  const dir = `${V}/footage/raw-${seg.id}`; fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 1080 }, recordVideo: { dir, size: { width: 960, height: 1080 } },
    storageState: seg.id !== "intro" && fs.existsSync(statePath) ? statePath : undefined });
  await ctx.addInitScript(CURSOR);
  const p = await ctx.newPage(); const t0 = Date.now(); let ready = null;
  p.once("load", () => { ready = Date.now(); });
  try { await Promise.race([scenes[seg.id](p), sleep(seg.dur * 1000 + 4000)]); } catch (e) { console.log(seg.id, "scene error:", e.message.split("\n")[0]); }
  const offset = ((ready || t0) - t0) / 1000 + 0.25;
  const need = (offset + seg.dur) * 1000 - (Date.now() - t0); await sleep(Math.max(0, need) + 2500);
  if (seg.id === "intro") await ctx.storageState({ path: statePath });
  await ctx.close();
  const raw = `${dir}/${fs.readdirSync(dir)[0]}`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", offset.toFixed(2), "-i", raw, "-t", String(seg.dur), "-vf", `fps=30,scale=960:1080,tpad=stop_mode=clone:stop_duration=6`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", `${V}/footage/${seg.id}.mp4`]);
  console.log(seg.id, "ok", seg.dur);
}
await browser.close();
