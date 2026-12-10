// Turns one graded answer in a Hex Settlers game into a LearnEvent for the shared learner model.
//
// Group 1 finds graded answers in its server-side event log (repos/g1/core/analytics/attempts.py):
// a graded answer is a student event whose data has a boolean `correct`, and its topic is looked
// up in the pack. The client sees the same events in every game view (`view.events`), and the
// engine's `state.last` describes the move just graded in full (parents, square, chance and the
// right answers), so nothing here needs the server's log.
import type { Concept, LearnEvent } from "../../api";
import type { GameEvent, GameView, LastMove, LevelRef } from "./g1";

/** Group 1 concept id -> canonical concept id (scripts/import.py SPINE). The graph's `sources.g1` wins when loaded. */
const SPINE: Record<string, string> = {
  "genotype-phenotype": "c02",
  "monohybrid-cross": "c03",
  "test-cross": "c04",
  "pedigree-analysis": "c05",
  "incomplete-dominance": "c06",
  "codominance": "c07",
  "multiple-alleles": "c08",
  "haploid-inheritance": "c08",
  "x-linked": "c09",
  "zw-sex-linkage": "c09",
  "recessive-lethal": "c10",
  "dominant-lethal": "c10",
};
export function canonicalMap(concepts: Concept[] | undefined): Record<string, string> {
  const map = { ...SPINE };
  for (const c of concepts ?? []) for (const g of c.sources?.g1 ?? []) map[g] = c.id;
  return map;
}

/** The game's student events that carry a grade (attempts.py `graded_correct`). */
export const gradedEvents = (view: GameView): GameEvent[] =>
  view.events.filter((e) => e.actor === "student" && typeof e.data?.correct === "boolean");

/**
 * The level an answer is evidence for, and so its topic.
 *
 * attempts.py resolves a Hex Settlers answer through the hex or colony it names: the levels that
 * refer to that cell's region, and when a region has several (Ember Hills has three), "the level
 * the game is on". The view gives the same facts more directly, so this follows the engine itself:
 *  - a test cross is always the region's test-cross level;
 *  - a cross that counted toward a level (`counted` is not "practice") belongs to the level the game
 *    was on when it was played: the one it just completed (`level_up`), else the current one;
 *  - a practice cross in another region belongs to the latest breed level reached there
 *    (engine.py `cite_level`, the level whose passage the rival cites for it).
 * One difference from attempts.py, on purpose: the answer that completes a level is credited to
 * that level, not to the next one (their log reads the `level_up` event before the answer).
 */
export function levelOf(view: GameView, last: LastMove): LevelRef | null {
  const { levels, level } = view.state;
  const here = levels.filter((lv) => lv.region === last.region);
  if (last.kind === "test_cross") return here.find((lv) => lv.kind === "test") ?? null;
  if (last.counted && last.counted !== "practice") {
    const played = last.level_up ? levels.find((lv) => lv.name === last.level_up) : levels.find((lv) => lv.id === level?.id);
    if (played && played.region === last.region && played.kind === "breed") return played;
  }
  const reached = level ? level.index : levels.length - 1;
  const breeds = here.filter((lv) => lv.kind === "breed");
  return breeds.filter((lv) => levels.indexOf(lv) <= reached).pop() ?? breeds[0] ?? null;
}

const one = (sex?: string | null) => (sex === "female" ? "a daughter" : sex === "male" ? "a son" : "an offspring");

/**
 * The LearnEvent for the newest graded answer in `view`, or null when the view's last move is not
 * that answer (a pass, or a view fetched later). `event` must be the last of `gradedEvents(view)`.
 */
export function learnEvent(view: GameView, event: GameEvent, map: Record<string, string>): LearnEvent | null {
  const last = view.state.last;
  if (!last || last.kind !== event.kind || typeof last.correct !== "boolean" || last.correct !== event.data.correct) return null;
  const level = levelOf(view, last);
  const concept = level ? map[level.concept] : undefined;
  if (!concept) return null;
  const region = view.state.regions.find((r) => r.id === last.region);
  const game = view.game_data.id;
  let item: string, prompt: string, answer: string, expected: string, misconception: string | undefined;

  if (last.kind === "breed") {
    if (!last.parents || !last.need) return null;
    const sex = last.need.sex || null;
    // The engine's own name for "the same question" (engine.py `breed`: key), so a repeat is recognised across games.
    item = [game, "breed", last.region, ...[...last.parents].sort(), last.need.phenotype, sex ?? "any"].join("|");
    prompt = `Cross ${last.parents.join(" × ")}${region ? ` (${region.gene.name})` : ""}: fill in the Punnett square and give the chance that ${one(sex)} has ${last.need.phenotype}.`;
    answer = `square ${last.boxes?.join(", ")}; chance ${last.chance}`;
    expected = `square ${last.truth_boxes?.join(", ")}; chance ${last.truth}`;
    if (!last.correct) misconception = last.square_right ? "Right Punnett square, wrong offspring probability" : "Punnett square filled in incorrectly";
  } else if (last.kind === "test_cross") {
    // Every test cross in a region is the same question: which partner, and what each hidden genotype would give.
    item = [game, "test", last.region, last.phenotype].join("|");
    const recessive = region?.testers?.[region.testers.length - 1]?.genotype;
    prompt = `Test-cross a ${last.phenotype} colony of unknown genotype: choose its partner and give the chance of ${last.target} offspring if it is homozygous and if it is heterozygous.`;
    answer = `partner ${last.tester}; if homozygous ${last.if_homozygous}; if heterozygous ${last.if_heterozygous}`;
    expected = `partner ${last.right_tester ? last.tester : recessive ?? "homozygous recessive"}; if homozygous ${last.truth_homozygous}; if heterozygous ${last.truth_heterozygous}`;
    if (!last.correct) misconception = last.right_tester ? "Wrong offspring ratios predicted for a test cross" : "Test cross partner was not the homozygous recessive";
  } else {
    return null;
  }

  return {
    activity: "game",
    source: "g1",
    item,
    concepts: [concept],
    correct: last.correct,
    difficulty: 3, // the game grades every cross the same way and exposes no difficulty
    ...(misconception ? { misconception } : {}),
    detail: {
      prompt, answer, expected,
      game, gameId: view.id, seq: event.seq, round: event.round, move: last.kind,
      level: level!.id, g1Concept: level!.concept, counted: last.counted,
      ...(last.kind === "breed" ? { squareRight: last.square_right, chanceRight: last.chance_right } : { rightTester: last.right_tester }),
    },
  };
}
