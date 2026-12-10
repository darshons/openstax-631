// One learner model for every activity.
//
// Per-concept mastery uses Group 2's rule set (AdaptivePath "bio-l2-v1"): a level
// 0-3 for how much help the learner needed, plus a 0-100 stability score.
// Overall ability uses Group 6's probit Rasch estimate (Critical Lens / Devan Shan's
// model), fed by every graded answer that carries a 1-5 difficulty.
import "../vendor/adaptive.js";

const CLA = globalThis.CLAdaptive;

export const RULES = Object.freeze({
  version: "bio-l2-v1",
  initialStability: 40,
  supportDeltas: [30, 20, 10],
  counterDelta: 30,
  flipThreshold: 30,
  resetStability: 40,
  advance: { minLevel: 3, minStability: 70 },
});
export const LEVELS = ["Not yet", "With tutor", "With reference", "Independent"];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// support: 1 = used the tutor or a hint, 2 = looked at the textbook, 3 = no help.
export function applyEvidence(prior, { correct, support }) {
  if (!prior) {
    return { level: correct ? support : 0, stability: RULES.initialStability, streak: 0 };
  }
  let effect;
  if (correct) effect = support === prior.level ? "support" : support > prior.level ? "up" : "neutral";
  else effect = support > prior.level ? "support" : "down";
  if (effect === "neutral") return prior;
  if (effect === "support") {
    const delta = RULES.supportDeltas[Math.min(prior.streak, RULES.supportDeltas.length - 1)];
    return { ...prior, stability: Math.min(100, prior.stability + delta), streak: prior.streak + 1 };
  }
  const lowered = prior.stability - RULES.counterDelta;
  if (lowered >= RULES.flipThreshold) return { ...prior, stability: Math.max(0, lowered), streak: 0 };
  return {
    level: clamp(prior.level + (effect === "up" ? 1 : -1), 0, 3),
    stability: RULES.resetStability,
    streak: 0,
  };
}

export const isMastered = (s) =>
  !!s && s.level >= RULES.advance.minLevel && s.stability >= RULES.advance.minStability;

// events: oldest first. Each: {activity, item, concepts[], correct, support, difficulty, misconception, ts}
export function buildModel(events, graph) {
  const concepts = {};
  for (const c of graph.concepts) {
    concepts[c.id] = { state: null, attempts: 0, correct: 0, byActivity: {} };
  }
  const seen = new Set();
  const responses = [];
  const misconceptions = new Map();
  for (const e of events) {
    if (e.correct === null || e.correct === undefined) continue; // ungraded (e.g. reading)
    const key = `${e.activity}:${e.item}`;
    const redo = e.item ? seen.has(key) : false;
    seen.add(key);
    for (const id of e.concepts) {
      const c = concepts[id];
      if (!c) continue;
      c.attempts += 1;
      c.correct += e.correct ? 1 : 0;
      const a = (c.byActivity[e.activity] ||= { attempts: 0, correct: 0 });
      a.attempts += 1;
      a.correct += e.correct ? 1 : 0;
      // A redo follows a seen answer, and a missed multi-concept item has no
      // per-concept attribution: both are practice, not mastery evidence.
      if (redo || (!e.correct && e.concepts.length > 1)) continue;
      c.state = applyEvidence(c.state, { correct: e.correct, support: e.support || 3 });
    }
    if (!redo && e.difficulty) responses.push({ b: CLA.priorB(e.difficulty), y: e.correct ? 1 : 0 });
    if (!e.correct && e.misconception) {
      const m = misconceptions.get(e.misconception) || { label: e.misconception, count: 0, concepts: new Set() };
      m.count += 1;
      m.last = e.ts;
      e.concepts.forEach((id) => m.concepts.add(id));
      misconceptions.set(e.misconception, m);
    }
  }
  const ability = CLA.estimateTheta(responses);
  const out = {};
  for (const [id, c] of Object.entries(concepts)) {
    out[id] = {
      level: c.state?.level ?? null,
      levelName: c.state ? LEVELS[c.state.level] : "Not started",
      stability: c.state?.stability ?? null,
      mastered: isMastered(c.state),
      attempts: c.attempts,
      correct: c.correct,
      byActivity: c.byActivity,
    };
  }
  return {
    concepts: out,
    ability: { theta: +ability.theta.toFixed(3), se: +ability.se.toFixed(3), n: ability.n },
    misconceptions: [...misconceptions.values()]
      .map((m) => ({ ...m, concepts: [...m.concepts] }))
      .sort((a, b) => b.count - a.count),
    answered: events.filter((e) => e.correct !== null && e.correct !== undefined).length,
  };
}

// Group 2's picker: the first concept in prerequisite order that is not yet mastered.
// Then the first activity for that concept the learner has not tried.
export function recommend(model, graph, activities) {
  const target = graph.concepts.find((c) => !model.concepts[c.id].mastered);
  if (!target) return { done: true, reason: "Every concept is at Independent with stable evidence." };
  const tried = model.concepts[target.id].byActivity;
  const order = ["practice", "critique", "experiment", "game"];
  const available = order.filter((a) => (activities[a]?.concepts || []).includes(target.id));
  const activity = available.find((a) => !tried[a]) || "practice";
  const st = model.concepts[target.id];
  return {
    conceptId: target.id,
    activity,
    reason: st.attempts === 0
      ? `${target.name} is the first concept you have not started.`
      : `${target.name} is at "${st.levelName}"; it is the earliest concept not yet at Independent.`,
  };
}

// Choose the next practice item with Group 6's sampler: aim for about 70% predicted success.
export function pickItem(candidates, theta, rng = Math.random) {
  if (!candidates.length) return null;
  const pick = CLA.pickNext(candidates.map((c) => ({ id: c.id, b: CLA.priorB(c.difficulty) })), theta, { rng });
  return { item: candidates.find((c) => c.id === pick.id), predicted: +pick.p.toFixed(2) };
}
