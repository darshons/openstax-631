// Experiment: Group 3's "Hypothesis Bench" plots, embedded as they are (data/embed/g3, built by
// scripts/import_experiment.py). The embedded page posts every answer it logs; the graded ones
// become LearnEvents here. A verdict counts as correct when it matches the learner's own evidence
// (Group 3's rule), not when it happens to match the hidden plant.
import { useEffect, useMemo, useRef, useState } from "react";
import { url, type LearnEvent } from "../../api";
import { useStore } from "../../store";
import type { ActivityProps } from "../types";

interface Plot { title: string; blurb?: string; concepts: string[]; events?: Record<string, string[]> }
interface ExperimentMeta { concepts: string[]; plots?: Record<string, Plot>; source?: string }
/** One record from the page's answer log (repos/g3/design/EXPORT.md). */
type Raw = Record<string, unknown> & { session?: string; screen?: string; event?: string };
interface Last { ok: boolean; text: string }

const SAID: Record<string, string> = { RR: "RR", Rr: "Rr", unsure: "can't tell yet" };
const slug = (v: unknown) => String(v ?? "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

function verdictMisconception(said: string, evidence: string): string {
  if (evidence === "unsure") return "Over-claimed from too little evidence";
  if (said === "unsure") return "Under-claimed despite decisive evidence";
  return "Verdict contradicted the evidence";
}

/** Turn one logged answer into a LearnEvent, or null if it is not a graded moment. */
function toLearnEvent(plotId: string, plot: Plot, d: Raw, run: number): { event: LearnEvent; last: Last } | null {
  const kind = String(d.event);
  const concepts = plot.events?.[kind] ?? plot.concepts;
  const base = { activity: "experiment" as const, source: "g3", concepts, detail: { plot: plotId, ...d } };
  if (kind === "verdict" && typeof d.matchesEvidence === "boolean") {
    const said = String(d.said), evidence = String(d.evidencePointsTo), ok = d.matchesEvidence;
    return {
      // Each round has a new hidden plant and new seeds, so each verdict is a new item.
      event: { ...base, item: `g3-${plotId}-${slug(d.session)}-${run}`, correct: ok, difficulty: 3,
        ...(ok ? {} : { misconception: verdictMisconception(said, evidence) }) },
      last: { ok, text: ok
        ? `Verdict “${SAID[said] ?? said}” matched your evidence.`
        : `Verdict “${SAID[said] ?? said}”, but your evidence pointed to “${SAID[evidence] ?? evidence}”.` },
    };
  }
  // The other graded steps ask the same fixed question every time, so the item id is stable:
  // a second try counts as practice, not as new evidence of mastery.
  let correct: boolean | null = null, key = kind, label = kind, misconception: string | undefined;
  if (kind === "prediction" && typeof d.correct === "boolean") {
    correct = d.correct; key = `prediction-${slug(d.partner)}`; label = "Prediction for this cross";
    misconception = "Mis-predicted the offspring of a cross used to test RR against Rr";
  } else if (kind === "build" && typeof d.correct === "boolean") {
    correct = d.correct; key = `build-${slug(d.organism)}-${slug(d.genotype)}`; label = `Appearance of ${String(d.genotype)}`;
    misconception = "Mis-read which appearance a genotype gives";
  } else if (kind === "xray" && typeof d.correct === "boolean") {
    correct = d.correct; label = "RR or Rr from the outside";
    misconception = "Thought RR and Rr can be told apart by appearance";
  } else if (kind === "pollen" && typeof d.correct === "boolean") {
    correct = d.correct; key = `pollen-${slug(d.cell)}`; label = `Pollen from an ${String(d.cell)} cell`;
    misconception = "Mis-predicted which single copy each gamete carries";
  } else if (kind === "grid" && typeof d.wrongBoxes === "number") {
    correct = d.wrongBoxes === 0; label = "Punnett square";
    misconception = "Filled a Punnett square box with the wrong pairing";
  } else if (kind === "share" && typeof d.correct === "boolean") {
    correct = d.correct; label = "Share of wrinkled seeds";
    misconception = "Wrong phenotype share for Rr × Rr";
  }
  if (correct === null) return null;
  return {
    event: { ...base, item: `g3-${plotId}-${key}`, correct, difficulty: 2, ...(correct ? {} : { misconception }) },
    last: { ok: correct, text: `${label}: ${correct ? "right" : "not yet"}.` },
  };
}

export default function Experiment({ concept, report }: ActivityProps) {
  const { graph } = useStore();
  const meta = graph?.activities?.experiment as ExperimentMeta | undefined;
  const plots = useMemo(
    () => Object.entries(meta?.plots ?? {}).filter(([, p]) => p.concepts.includes(concept.id)),
    [meta, concept.id],
  );
  const [picked, setPicked] = useState("");
  const [reload, setReload] = useState(0);
  const [stats, setStats] = useState({ runs: 0, verdicts: 0, matched: 0, checks: 0, right: 0 });
  const [last, setLast] = useState<Last | null>(null);
  const [error, setError] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const runs = useRef(0);
  const reportRef = useRef(report);
  reportRef.current = report;

  const current = plots.find(([id]) => id === picked) ?? plots[0];
  const plotId = current?.[0], plot = current?.[1];

  useEffect(() => {
    if (!plotId || !plot) return;
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== location.origin || ev.source !== frame.current?.contentWindow) return;
      const msg = ev.data as { source?: string; event?: string; data?: Raw } | null;
      if (!msg || msg.source !== "hypothesis-bench" || typeof msg.event !== "string") return;
      const d: Raw = msg.data ?? {};
      if (d.test) return; // Group 3's tester mode fills in answers by itself
      if (msg.event === "plot-done") {
        if (d.finished) setStats((s) => ({ ...s, runs: s.runs + 1 }));
        return;
      }
      const out = toLearnEvent(plotId, plot, { ...d, event: msg.event }, runs.current + 1);
      if (!out) return;
      const isVerdict = msg.event === "verdict";
      if (isVerdict) runs.current += 1;
      setLast(out.last);
      setStats((s) => isVerdict
        ? { ...s, verdicts: s.verdicts + 1, matched: s.matched + (out.event.correct ? 1 : 0) }
        : { ...s, checks: s.checks + 1, right: s.right + (out.event.correct ? 1 : 0) });
      reportRef.current(out.event).then(() => setError(""), (e: Error) => setError(`Could not save that result: ${e.message}`));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [plotId, plot]);

  if (!graph) return <p className="muted">Loading…</p>;
  if (!plotId || !plot) {
    return <p className="muted">Hypothesis Bench has no experiment on {concept.name}. Its plots for this section cover test crosses and what happens inside the pea (genes, genotype and phenotype, Punnett squares).</p>;
  }
  const choose = (id: string) => { setPicked(id); setLast(null); };

  return (
    <div className="stack">
      {plots.length > 1 && (
        <div className="row wrap" role="group" aria-label="Choose an experiment">
          {plots.map(([id, p]) => (
            <button key={id} className={id === plotId ? "primary" : ""} aria-pressed={id === plotId} onClick={() => choose(id)}>{p.title}</button>
          ))}
        </div>
      )}
      <div className="row between wrap">
        <div>
          <h3>{plot.title}</h3>
          {plot.blurb && <p className="muted small">{plot.blurb}</p>}
        </div>
        <button onClick={() => setReload((n) => n + 1)}>Start over</button>
      </div>
      <iframe
        key={`${plotId}-${reload}`}
        ref={frame}
        className="embed"
        title={`Hypothesis Bench: ${plot.title}`}
        src={url(`embed/g3/index.html?plot=${plotId}`)}
        style={{ height: "min(80vh, 760px)", minHeight: 420 }}
      />
      <div className={`note ${last ? (last.ok ? "good" : "bad") : ""}`} aria-live="polite">
        <div className="row wrap small">
          <span><b>{stats.runs}</b> {stats.runs === 1 ? "run" : "runs"} finished</span>
          {stats.verdicts > 0 && <span>· <b>{stats.matched}</b> of {stats.verdicts} {stats.verdicts === 1 ? "verdict" : "verdicts"} matched the evidence</span>}
          {stats.checks > 0 && <span>· <b>{stats.right}</b> of {stats.checks} checks right</span>}
        </div>
        <span>{last ? last.text : "Nothing graded yet. Your answers in the experiment are added to your progress as you go."}</span>
      </div>
      {error && <p className="note bad">{error}</p>}
      <p className="muted small">Hypothesis Bench by Group 3. A verdict is graded on whether it matches the seeds you grew, not on the hidden answer.</p>
    </div>
  );
}
