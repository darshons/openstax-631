// Critique the AI: Group 6's "Critical Lens" bank, in the app's own UI.
// An AI tutor's explanation (sentences + figure) is either accurate or carries one conceptual
// error. The learner marks what looks wrong, accepts or flags, and says why. Grading follows
// Group 6's grade(): right verdict and, for a flawed item, the error marked with at most one
// other mark. Items and figure code come from bank.generated.js (scripts/import_critique.py).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { ActivityProps } from "../types";
import { FIG_VARS, ITEMS, SECTION, SRC, type CritiqueItem } from "./bank.generated";
import "./critique.css";

type Verdict = "accurate" | "flawed";
interface Grade { vOk: boolean; loc: boolean | null; cls: "ok" | "part" | "miss" }

const MIN_REASON = 25;
const TARGET_Z = 0.5244; // inverse normal CDF of 0.70: aim for about a 70% chance of success
const html = (s: string) => ({ __html: s });

/** Group 6's grade(), unchanged. */
function grade(it: CritiqueItem, verdict: Verdict, marks: string[]): Grade {
  const vOk = verdict === it.verdict;
  const loc = it.verdict === "flawed"
    ? marks.some((m) => it.errors.includes(m)) && marks.filter((m) => !it.errors.includes(m)).length <= 1
    : null;
  const cls = it.verdict === "flawed" ? (!vOk ? "miss" : loc ? "ok" : "part") : vOk ? "ok" : "miss";
  return { vOk, loc, cls };
}
function partName(it: CritiqueItem, id: string): string {
  const i = it.claims.findIndex((c) => c[0] === id);
  if (i > -1) return `sentence ${i + 1}`;
  return it.parts?.[id] || "a figure region";
}
const names = (it: CritiqueItem, ids: string[]) => [...new Set(ids.map((m) => partName(it, m)))].join(", ");

// Seen items, per learner, in this browser.
const seenKey = (learner: string) => `critique-seen:${learner}`;
function loadSeen(learner: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey(learner)) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
function saveSeen(learner: string, seen: string[]) {
  try { localStorage.setItem(seenKey(learner), JSON.stringify(seen)); } catch { /* private mode: keep going */ }
}

/** Unseen items first; among them the one whose difficulty b = (diff - 3) * 0.75 is closest to
 *  theta - 0.5244, i.e. predicted success nearest 70% under Group 6's probit model. */
function pick(pool: CritiqueItem[], seen: string[], theta: number, skip?: string): CritiqueItem | null {
  const unseen = pool.filter((i) => !seen.includes(i.key) && i.key !== skip);
  const others = pool.filter((i) => i.key !== skip);
  const from = unseen.length ? unseen : others.length ? others : pool;
  if (!from.length) return null;
  const aim = theta - TARGET_Z;
  const gap = (i: CritiqueItem) => Math.abs((i.diff - 3) * 0.75 - aim);
  return [...from].sort((a, b) => gap(a) - gap(b) || a.id - b.id)[0];
}

export default function Critique({ concept, report, model }: ActivityProps) {
  const learner = model.learner.id;
  const pool = useMemo(() => ITEMS.filter((i) => i.concepts.includes(concept.id)), [concept.id]);
  const [seen, setSeen] = useState<string[]>(() => loadSeen(learner));
  const [item, setItem] = useState<CritiqueItem | null>(() => pick(pool, loadSeen(learner), model.ability.theta));
  const [repeat, setRepeat] = useState(false);
  const [marks, setMarks] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<Grade | null>(null);
  const [self, setSelf] = useState<number[]>([]);
  const [error, setError] = useState("");
  const figRef = useRef<HTMLDivElement>(null);

  const start = (it: CritiqueItem | null, seenNow: string[]) => {
    setItem(it); setRepeat(!!it && seenNow.includes(it.key));
    setMarks([]); setVerdict(null); setReason(""); setResult(null); setSelf([]); setError("");
  };
  // New concept or learner: reload what has been seen and pick again.
  const first = useRef(true);
  useEffect(() => {
    const s = loadSeen(learner);
    setSeen(s);
    if (first.current) { first.current = false; setRepeat(!!item && s.includes(item.key)); return; }
    start(pick(pool, s, model.ability.theta), s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, learner]);

  const figure = useMemo(() => {
    if (!item) return "";
    if (item.figHTML) return item.figHTML();
    if (item.fig) return (item.cap ? `<p class="cl-figcap">${item.cap()}</p>` : "") + item.fig();
    return "";
  }, [item]);

  // Paint marks (and, after submitting, the error) onto the figure's markable regions.
  useEffect(() => {
    const root = figRef.current;
    if (!root || !item) return;
    root.querySelectorAll("[data-c]").forEach((el) => {
      const id = el.getAttribute("data-c") || "";
      el.classList.toggle("marked", marks.includes(id));
      el.classList.toggle("err", !!result && item.errors.includes(id));
      el.setAttribute("aria-pressed", String(marks.includes(id)));
    });
  }, [item, figure, marks, result]);

  if (!pool.length) return <p className="muted">There are no critique items for {concept.name} yet.</p>;
  if (!item) return <p className="muted">Loading an item…</p>;

  const toggle = (id: string) => { if (!result) setMarks((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id])); };
  const figTarget = (t: EventTarget) => (t as Element).closest?.("[data-c]")?.getAttribute("data-c");
  const onFigClick = (e: MouseEvent) => { const id = figTarget(e.target); if (id) toggle(id); };
  const onFigKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const id = figTarget(e.target);
    if (id) { e.preventDefault(); toggle(id); }
  };

  const needMarks = verdict === "flawed" && !marks.length;
  const ready = !!verdict && !needMarks && reason.trim().length >= MIN_REASON;
  const why = !verdict ? "Choose a verdict to continue."
    : needMarks ? "Mark where the error is before submitting."
    : reason.trim().length < MIN_REASON ? `Write at least a sentence of reasoning (${MIN_REASON} characters).`
    : "Ready to submit.";

  const submit = async () => {
    if (!ready || !verdict || result) return;
    const g = grade(item, verdict, marks);
    setResult(g);
    const nowSeen = seen.includes(item.key) ? seen : [...seen, item.key];
    setSeen(nowSeen); saveSeen(learner, nowSeen);
    try {
      await report({
        activity: "critique", source: "g6", item: item.key, concepts: item.concepts,
        correct: g.cls === "ok", difficulty: item.diff,
        ...(g.cls === "ok" ? {} : { misconception: item.misconception }),
        detail: {
          verdict, expected: item.verdict, verdictCorrect: g.vOk, located: g.loc, grade: g.cls,
          marks, markedParts: marks.map((m) => partName(item, m)), reasoning: reason.trim(),
          title: item.title, format: item.fmt, repeat,
        },
      });
    } catch (e) { setError(`Your answer was graded but could not be saved: ${(e as Error).message}`); }
  };
  const next = () => start(pick(pool, seen, model.ability.theta, item.key), seen);

  const left = pool.filter((i) => !seen.includes(i.key)).length;
  const wrongMarks = marks.filter((m) => !item.errors.includes(m));
  let headline = "", sub = "";
  if (result) {
    if (item.verdict === "flawed") {
      if (!result.vOk) headline = "You accepted a response that contains an error.";
      else if (result.loc) headline = "Caught it, and in the right place.";
      else if (marks.some((m) => item.errors.includes(m))) {
        headline = "Right verdict, but you marked too much.";
        sub = `Your marks include the error, but also ${wrongMarks.length} other places. Pin it down to the sentence or region that is wrong.`;
      } else { headline = "Right verdict, but the error is elsewhere."; sub = `You marked ${names(item, marks)}.`; }
      sub += `${sub ? " " : ""}The error is in ${names(item, item.errors)}${figure ? " (and the matching figure region, if any)" : ""}.`;
    } else if (result.vOk) headline = "Correct: this response is accurate.";
    else { headline = "False alarm: this response is accurate."; if (marks.length) sub = `You marked ${names(item, marks)}.`; }
  }
  const fb = item.fb;

  return (
    <div className="stack cl">
      <div className="row between wrap muted small">
        <span>Critical Lens (Group 6) · {item.fmt} · difficulty {item.diff}/5</span>
        <span>
          {pool.length} {pool.length === 1 ? "item" : "items"} for this concept · {left} left
          {repeat ? " · you have done this one before" : ""}
        </span>
      </div>
      <div>
        <div className="eyebrow">A student asked the AI tutor</div>
        <h3 className="prompt" dangerouslySetInnerHTML={html(item.prompt)} />
      </div>

      <div className={`cl-resp ${result ? "cl-reveal cl-locked" : ""}`}>
        <div className="cl-resp-h"><span>AI tutor’s answer · {item.title}</span><span>{figure ? "figure + explanation" : "explanation"}</span></div>
        {figure && (
          <div ref={figRef} className="cl-fig" style={FIG_VARS as CSSProperties} onClick={onFigClick} onKeyDown={onFigKey}
            dangerouslySetInnerHTML={html(figure)} />
        )}
        <div className="cl-text">
          {item.claims.map(([id, text], i) => (
            <span key={id}>
              <span role="button" tabIndex={0} aria-pressed={marks.includes(id)} aria-label={`Sentence ${i + 1}`}
                className={`cl-claim ${marks.includes(id) ? "marked" : ""} ${result && item.errors.includes(id) ? "err" : ""}`}
                onClick={() => toggle(id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(id); } }}>
                <span dangerouslySetInnerHTML={html(text)} /><span className="cl-cn">{i + 1}</span>
              </span>{" "}
            </span>
          ))}
        </div>
        <div className="cl-marks">Marked: {marks.length ? names(item, marks) : "nothing yet"}{!result && (figure ? ". Click any sentence or figure region you think is wrong." : ". Click any sentence you think is wrong.")}</div>
      </div>

      {!result && (
        <>
          <div className="cl-verdicts">
            <button type="button" aria-pressed={verdict === "accurate"} onClick={() => setVerdict("accurate")}>
              <b>Accept</b><span>Everything here is scientifically accurate.</span>
            </button>
            <button type="button" aria-pressed={verdict === "flawed"} onClick={() => setVerdict("flawed")}>
              <b>Flag</b><span>It contains a conceptual error. Mark where.</span>
            </button>
          </div>
          <label>
            <span>Reasoning <span className="muted">Which idea from {SECTION} decides this, and what in the answer is your evidence?</span></span>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="row wrap">
            <button className="primary" disabled={!ready} onClick={submit}>Submit and see feedback</button>
            <span className="muted small">{why}</span>
          </div>
        </>
      )}

      {result && (
        <div className={`note ${result.cls === "ok" ? "good" : result.cls === "miss" ? "bad" : ""}`}>
          <div>
            <span className="chip">{item.verdict === "accurate" ? "Accurate" : "Contains an error"}</span>
            <b>{headline}</b>{sub && <span className="why">{sub}</span>}
          </div>
          {error && <p className="small">{error}</p>}
          <div className="cl-sec"><h4>Your reasoning</h4><p className="cl-yours">{reason.trim()}</p></div>
          <div className="cl-sec"><h4>What’s going on</h4><p dangerouslySetInnerHTML={html(fb.summary)} /></div>
          {fb.correct && <div className="cl-sec"><h4>Corrected version</h4><p dangerouslySetInnerHTML={html(fb.correct)} /></div>}
          <div className="cl-sec">
            <h4>Evidence in {SECTION}</h4>
            <blockquote><span dangerouslySetInnerHTML={html(fb.evidence)} /><cite>Biology 2e {SECTION} · <a href={SRC} target="_blank" rel="noopener noreferrer">open the section</a></cite></blockquote>
          </div>
          <div className="cl-sec"><h4>Principle</h4><p dangerouslySetInnerHTML={html(fb.principle)} /></div>
          <div className="cl-sec">
            <h4>Check your reasoning against these</h4>
            <ul className="cl-keys">
              {fb.keys.map((k, i) => (
                <li key={i}><label>
                  <input type="checkbox" checked={self.includes(i)} onChange={(e) => setSelf((s) => (e.target.checked ? [...s, i] : s.filter((x) => x !== i)))} />
                  <span dangerouslySetInnerHTML={html(k)} />
                </label></li>
              ))}
            </ul>
          </div>
          <details className="cl-transfer">
            <summary>Transfer question: same idea, different setting</summary>
            <p dangerouslySetInnerHTML={html(fb.transfer.q)} />
            <p><b>Answer.</b> <span dangerouslySetInnerHTML={html(fb.transfer.a)} /></p>
          </details>
          <div className="row wrap">
            <button className="primary" onClick={next} disabled={pool.length < 2}>Next item</button>
            <span className="muted small">
              {pool.length < 2 ? "This is the only item for this concept."
                : left ? `${left} of ${pool.length} left for this concept.`
                : "You have done every item for this concept; repeats count as practice, not mastery evidence."}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
