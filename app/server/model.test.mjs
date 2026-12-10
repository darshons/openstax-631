import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyEvidence, buildModel, recommend, pickItem } from "./model.mjs";
const graph = JSON.parse(fs.readFileSync(new URL("../data/graph.json", import.meta.url)));
const ev = (o) => ({ activity: "practice", concepts: ["c01"], correct: true, support: 3, difficulty: 3, ts: "t", ...o });

test("first unaided correct answer starts at Independent, stability 40", () => {
  assert.deepEqual(applyEvidence(null, { correct: true, support: 3 }), { level: 3, stability: 40, streak: 0 });
});
test("support deltas are 30, 20, 10 and mastery needs stability 70", () => {
  const m = buildModel([1, 2, 3].map((i) => ev({ item: "q" + i })), graph);
  assert.equal(m.concepts.c01.stability, 90); // 40 +30 +20
  assert.equal(m.concepts.c01.mastered, true);
});
test("a miss at Independent lowers stability, a second flips the level down", () => {
  let s = applyEvidence(null, { correct: true, support: 3 });
  s = applyEvidence(s, { correct: false, support: 3 });
  assert.deepEqual(s, { level: 2, stability: 40, streak: 0 }); // 40-30=10 < 30 so flip
});
test("redo of the same item does not move mastery", () => {
  const m = buildModel([ev({ item: "q1" }), ev({ item: "q1" })], graph);
  assert.equal(m.concepts.c01.stability, 40);
  assert.equal(m.concepts.c01.attempts, 2);
});
test("events from different activities feed the same concept", () => {
  const m = buildModel([ev({ item: "a" }), ev({ item: "b", activity: "critique" }), ev({ item: "c", activity: "game" })], graph);
  assert.equal(m.concepts.c01.stability, 90);
  assert.deepEqual(Object.keys(m.concepts.c01.byActivity).sort(), ["critique", "game", "practice"]);
});
test("ability rises with correct answers and falls with misses", () => {
  const up = buildModel([1, 2, 3, 4].map((i) => ev({ item: "u" + i, difficulty: 4 })), graph).ability.theta;
  const down = buildModel([1, 2, 3, 4].map((i) => ev({ item: "d" + i, correct: false, difficulty: 2 })), graph).ability.theta;
  assert.ok(up > 0.5 && down < -0.5, `${up} ${down}`);
});
test("recommendation walks prerequisite order and wrong answers log a misconception", () => {
  const m = buildModel([ev({ item: "x", correct: false, misconception: "Dominant means common" })], graph);
  assert.equal(m.misconceptions[0].label, "Dominant means common");
  const acts = { practice: { concepts: ["c01"] }, critique: { concepts: ["c01"] } };
  assert.deepEqual([recommend(m, graph, acts).conceptId, recommend(m, graph, acts).activity], ["c01", "critique"]);
});
test("picker returns an item from the pool", () => {
  const pool = [{ id: "a", difficulty: 1 }, { id: "b", difficulty: 5 }];
  assert.ok(pool.includes(pickItem(pool, 0, () => 0.1).item));
});
