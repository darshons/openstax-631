// ELEC 631 integrated system: one server for the shared graph, learner model and all activities.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import cookieParser from "cookie-parser";
import express from "express";
import { createProxyMiddleware, fixRequestBody } from "http-proxy-middleware";
import { buildModel, pickItem, recommend } from "./model.mjs";
import { PROVIDERS, askTutor, tutorSystem } from "./tutor.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const PORT = Number(process.env.PORT || 8640);
const BASE = (process.env.BASE_PATH || "").replace(/\/$/, ""); // e.g. "/631" behind the reverse proxy
const PASSWORD = process.env.CLASS_PASSWORD;
const G1_URL = process.env.G1_URL || "http://127.0.0.1:8631";
if (!PASSWORD) throw new Error("Set CLASS_PASSWORD");

const readJson = (name, fallback) => {
  const file = path.join(DATA, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
};
const graph = readJson("graph.json");
const reading = readJson("reading.json");
const facts = readJson("facts.json", []);
const practice = readJson("practice.json", []);
const practiceById = new Map(practice.map((q) => [q.id, q]));
// data/activities.d/<name>.json: {"concepts":[...], ...} written by each activity's importer.
const activities = () => {
  const out = { practice: { concepts: graph.concepts.map((c) => c.id) } };
  const dir = path.join(DATA, "activities.d");
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    out[path.basename(f, ".json")] = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  }
  return out;
};
const conceptIds = new Set(graph.concepts.map((c) => c.id));

const db = new Database(process.env.DB_PATH || path.join(ROOT, "learners.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS learners (id TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, learner TEXT NOT NULL, created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, learner TEXT NOT NULL, ts TEXT NOT NULL,
    activity TEXT NOT NULL, source TEXT, item TEXT, concepts TEXT NOT NULL,
    correct INTEGER, support INTEGER, difficulty INTEGER, misconception TEXT, detail TEXT);
  CREATE INDEX IF NOT EXISTS events_learner ON events(learner, id);
`);
const q = {
  learnerByName: db.prepare("SELECT * FROM learners WHERE lower(name) = lower(?)"),
  addLearner: db.prepare("INSERT INTO learners (id, name, created) VALUES (?, ?, ?)"),
  addSession: db.prepare("INSERT INTO sessions (token, learner, created) VALUES (?, ?, ?)"),
  dropSession: db.prepare("DELETE FROM sessions WHERE token = ?"),
  session: db.prepare("SELECT l.* FROM sessions s JOIN learners l ON l.id = s.learner WHERE s.token = ?"),
  events: db.prepare("SELECT * FROM events WHERE learner = ? ORDER BY id"),
  allEvents: db.prepare("SELECT * FROM events ORDER BY id"),
  learners: db.prepare("SELECT * FROM learners"),
  addEvent: db.prepare(`INSERT INTO events (learner, ts, activity, source, item, concepts, correct, support, difficulty, misconception, detail)
    VALUES (@learner, @ts, @activity, @source, @item, @concepts, @correct, @support, @difficulty, @misconception, @detail)`),
};
const rowToEvent = (r) => ({
  ...r,
  concepts: JSON.parse(r.concepts),
  correct: r.correct === null ? null : !!r.correct,
  detail: r.detail ? JSON.parse(r.detail) : null,
});
const eventsFor = (learner) => q.events.all(learner).map(rowToEvent);

const ACTIVITIES = new Set(["read", "practice", "critique", "experiment", "game"]);
function record(learner, e) {
  const concepts = (e.concepts || []).filter((id) => conceptIds.has(id));
  if (!ACTIVITIES.has(e.activity)) throw Object.assign(new Error("unknown activity"), { status: 400 });
  q.addEvent.run({
    learner,
    ts: new Date().toISOString(),
    activity: e.activity,
    source: e.source ? String(e.source).slice(0, 40) : null,
    item: e.item ? String(e.item).slice(0, 120) : null,
    concepts: JSON.stringify(concepts),
    correct: e.correct === null || e.correct === undefined ? null : e.correct ? 1 : 0,
    support: [1, 2, 3].includes(e.support) ? e.support : 3,
    difficulty: Number.isInteger(e.difficulty) && e.difficulty >= 1 && e.difficulty <= 5 ? e.difficulty : null,
    misconception: e.misconception ? String(e.misconception).slice(0, 200) : null,
    detail: e.detail ? JSON.stringify(e.detail).slice(0, 4000) : null,
  });
}
function me(learner) {
  const events = eventsFor(learner.id);
  const model = buildModel(events, graph);
  return {
    learner: { id: learner.id, name: learner.name },
    ...model,
    next: recommend(model, graph, activities()),
    recent: events.slice(-12).reverse().map(({ ts, activity, source, item, concepts, correct }) => ({ ts, activity, source, item, concepts, correct })),
  };
}

const app = express();
const r = express.Router();
app.disable("x-powered-by");
r.use(express.json({ limit: "200kb" }));
r.use(cookieParser());

const sameSecret = (a, b) => {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};
r.post("/api/login", (req, res) => {
  const name = String(req.body?.name || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!sameSecret(req.body?.password || "", PASSWORD)) return res.status(401).json({ error: "Wrong class password." });
  if (name.length < 2) return res.status(400).json({ error: "Enter your name." });
  let learner = q.learnerByName.get(name);
  if (!learner) {
    learner = { id: crypto.randomUUID(), name, created: new Date().toISOString() };
    q.addLearner.run(learner.id, learner.name, learner.created);
  }
  const token = crypto.randomBytes(24).toString("hex");
  q.addSession.run(token, learner.id, new Date().toISOString());
  res.cookie("s631", token, { httpOnly: true, sameSite: "lax", secure: req.secure || req.get("x-forwarded-proto") === "https", maxAge: 30 * 864e5, path: BASE || "/" });
  res.json(me(learner));
});
r.post("/api/logout", (req, res) => {
  if (req.cookies?.s631) q.dropSession.run(req.cookies.s631);
  res.clearCookie("s631", { path: BASE || "/" });
  res.json({ ok: true });
});

// Everything below needs a signed-in learner, including the embedded group apps.
const PUBLIC = /^\/($|index\.html$|assets\/|favicon)/;
r.use((req, res, next) => {
  const learner = req.cookies?.s631 ? q.session.get(req.cookies.s631) : null;
  if (learner) {
    req.learner = learner;
    return next();
  }
  if (PUBLIC.test(req.path) && req.method === "GET") return next();
  if (req.path.startsWith("/api/") || req.path.startsWith("/g1/") || req.path.startsWith("/embed/") || req.path.startsWith("/figures/")) {
    return res.status(401).json({ error: "Sign in first." });
  }
  next(); // SPA routes: the client shows the sign-in screen
});

r.get("/api/graph", (req, res) => res.json({ ...graph, activities: activities() }));
r.get("/api/me", (req, res) => res.json(me(req.learner)));
r.get("/api/concepts/:id", (req, res) => {
  const concept = graph.concepts.find((c) => c.id === req.params.id);
  if (!concept) return res.status(404).json({ error: "No such concept." });
  const chunks = reading.chunks.filter((c) => c.concepts.includes(concept.id));
  const figs = [...new Set(chunks.flatMap((c) => c.figures))].map((id) => reading.figures[id]);
  res.json({ concept, passages: chunks, figures: figs, facts: facts.filter((f) => f.concept === concept.id) });
});

// Generic event intake: critique, experiment, game and reading all report here.
r.post("/api/events", (req, res) => {
  const list = Array.isArray(req.body?.events) ? req.body.events : [req.body];
  for (const e of list.slice(0, 50)) record(req.learner.id, e || {});
  res.json(me(req.learner));
});

// Practice is graded on the server so answers never ship to the browser up front.
const publicItem = ({ answer, explanation, optionExplanations, evidence, ...rest }) => rest;
r.get("/api/practice/next", (req, res) => {
  const events = eventsFor(req.learner.id);
  const model = buildModel(events, graph);
  const conceptId = conceptIds.has(req.query.concept) ? req.query.concept : recommend(model, graph, activities()).conceptId || "c01";
  const done = new Set(events.filter((e) => e.activity === "practice").map((e) => e.item));
  const pool = practice.filter((x) => x.concepts.includes(conceptId));
  const fresh = pool.filter((x) => !done.has(x.id));
  const pick = pickItem(fresh.length ? fresh : pool, model.ability.theta);
  if (!pick) return res.status(404).json({ error: "No practice items for this concept." });
  res.json({
    item: publicItem(pick.item),
    figures: pick.item.figures.map((id) => reading.figures[id]),
    predicted: pick.predicted,
    remaining: fresh.length,
    total: pool.length,
    repeat: !fresh.length,
  });
});
r.post("/api/practice/answer", (req, res) => {
  const item = practiceById.get(req.body?.itemId);
  if (!item) return res.status(404).json({ error: "No such item." });
  const option = String(req.body?.option || "");
  if (!item.options.some((o) => o.id === option)) return res.status(400).json({ error: "Not one of the options." });
  const correct = option === item.answer;
  record(req.learner.id, {
    activity: "practice", source: item.source, item: item.id, concepts: item.concepts, correct,
    support: req.body?.usedHint ? 1 : req.body?.usedReference ? 2 : 3,
    difficulty: item.difficulty,
    // Group 2's per-option notes state the correct fact, not a named wrong idea, so they are kept as detail only.
    detail: { option, why: correct ? null : item.optionExplanations?.[option] || null, reasoning: String(req.body?.reasoning || "").slice(0, 1500) },
  });
  res.json({
    correct, answer: item.answer, explanation: item.explanation,
    optionExplanations: item.optionExplanations,
    evidence: item.evidence.map((e) => ({ ...e, page: reading.chunks.find((c) => c.id === e.chunk)?.page })),
    model: me(req.learner),
  });
});
// A hint points at the textbook passage behind the item without giving the answer.
// Live tutor. The key is the learner's own, sent with the request and passed on; it is not stored or logged.
r.post("/api/practice/tutor", async (req, res) => {
  const item = practiceById.get(req.body?.itemId);
  const { provider, key, messages, option, reasoning, model } = req.body || {};
  if (!item) return res.status(404).json({ error: "No such item." });
  if (!PROVIDERS[provider] || typeof key !== "string" || key.length < 10 || key.length > 300) return res.status(400).json({ error: "Add an API key first." });
  if (!Array.isArray(messages) || messages.length === 0) return res.status(400).json({ error: "Ask a question." });
  try {
    const reply = await askTutor({ provider, key, messages, model, system: tutorSystem(item, String(option || "").slice(0, 4), String(reasoning || "").slice(0, 600)) });
    res.json({ reply });
  } catch (e) { res.status(502).json({ error: e.message || "The tutor could not answer." }); }
});
r.get("/api/practice/hint", (req, res) => {
  const item = practiceById.get(req.query.itemId);
  if (!item) return res.status(404).json({ error: "No such item." });
  const chunk = reading.chunks.find((c) => c.id === item.evidence[0]?.chunk);
  res.json({ subsection: chunk?.subsection || null, page: chunk?.page || null, concept: item.primary });
});

// Class view: anonymous, aggregated across everyone who has signed in.
r.get("/api/class", (req, res) => {
  const byLearner = new Map();
  for (const row of q.allEvents.all()) {
    if (!byLearner.has(row.learner)) byLearner.set(row.learner, []);
    byLearner.get(row.learner).push(rowToEvent(row));
  }
  const models = [...byLearner.values()].map((events) => buildModel(events, graph));
  const concepts = graph.concepts.map((c) => {
    const states = models.map((m) => m.concepts[c.id]);
    const started = states.filter((s) => s.attempts > 0);
    return {
      id: c.id, name: c.name, learners: started.length,
      levels: [0, 1, 2, 3].map((lv) => started.filter((s) => s.level === lv).length),
      mastered: started.filter((s) => s.mastered).length,
      accuracy: started.length ? +(started.reduce((a, s) => a + s.correct, 0) / started.reduce((a, s) => a + s.attempts, 0)).toFixed(2) : null,
    };
  });
  const mis = new Map();
  for (const m of models) for (const x of m.misconceptions) {
    const cur = mis.get(x.label) || { label: x.label, learners: 0, count: 0, concepts: x.concepts };
    cur.learners += 1;
    cur.count += x.count;
    mis.set(x.label, cur);
  }
  res.json({
    learners: q.learners.all().length, active: models.length, concepts,
    misconceptions: [...mis.values()].sort((a, b) => b.learners - a.learners || b.count - a.count).slice(0, 25),
  });
});

// Group 1's game server. Only the play endpoints and built game screens are reachable;
// its instructor, library-edit and generation routes are not exposed.
const G1_ALLOWED = [
  /^\/api\/health$/, /^\/api\/games(\/[\w-]+(\/actions|\/passages\/[\w.-]+)?)?$/,
  /^\/api\/library\/games(\/[\w-]+(\/v\/\d+)?)?$/, /^\/api\/library\/engines\/[\w-]+\/v\/\d+(\/overview)?$/,
  /^\/engines\/[\w-]+\/v\/\d+\/[\w./-]+$/,
];
r.use("/g1", (req, res, next) => {
  const ok = G1_ALLOWED.some((re) => re.test(req.path)) && !req.path.includes("..");
  const readOnly = req.method === "GET" || /^\/api\/games(\/[\w-]+\/actions)?$/.test(req.path);
  if (!ok || !readOnly) return res.status(404).json({ error: "Not available here." });
  next();
}, createProxyMiddleware({ target: G1_URL, changeOrigin: true, on: { proxyReq: fixRequestBody } }));

r.use("/figures", express.static(path.join(DATA, "figures"), { maxAge: "1d" }));
r.use("/embed", express.static(path.join(DATA, "embed")));
const dist = path.join(ROOT, "web", "dist");
r.use(express.static(dist));
r.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
r.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.status ? err.message : "Server error." }));

app.set("trust proxy", "loopback");
app.use(BASE || "/", r);
app.listen(PORT, "127.0.0.1", () => console.log(`elec631 integrated on http://127.0.0.1:${PORT}${BASE}`));
