// Practice: Group 2's multiple-choice bank and the Rasch team's true/false items in one pool.
// The server picks the next item with Group 6's sampler and grades it.
import { useCallback, useEffect, useState } from "react";
import { api, url, type Model } from "../api";
import { useStore } from "../store";
import type { ActivityProps } from "./types";
import Tutor from "./Tutor";

interface Item {
  id: string;
  source: string;
  type: "mcq" | "tf";
  difficulty: number;
  prompt: string;
  options: { id: string; text: string }[];
}
interface Fig { id: string; label: string; caption: string; file: string }
interface Next { item: Item; figures: Fig[]; predicted: number; remaining: number; total: number; repeat: boolean }
interface Result {
  correct: boolean;
  answer: string;
  explanation: string;
  optionExplanations: Record<string, string>;
  evidence: { quote: string; page?: number }[];
  model: Model;
}
const SOURCE: Record<string, string> = { g2: "AdaptivePath (Group 2)", "g6-rasch": "Rasch item set (Group 6)" };

export default function Practice({ concept }: ActivityProps) {
  const { setModel } = useStore();
  const [next, setNext] = useState<Next | null>(null);
  const [choice, setChoice] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [hint, setHint] = useState<{ subsection: string | null; page: number | null } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [tutored, setTutored] = useState(false);

  const load = useCallback(async () => {
    setResult(null); setChoice(""); setReasoning(""); setHint(null); setError(""); setTutored(false);
    try { setNext(await api.get<Next>(`api/practice/next?concept=${concept.id}`)); }
    catch (e) { setError((e as Error).message); }
  }, [concept.id]);
  useEffect(() => void load(), [load]);

  if (error) return <p className="note bad">{error}</p>;
  if (!next) return <p className="muted">Loading a question…</p>;
  const { item } = next;

  const submit = async () => {
    const r = await api.post<Result>("api/practice/answer", { itemId: item.id, option: choice, reasoning, usedHint: !!hint || tutored });
    setResult(r);
    setModel(r.model);
  };
  const showHint = async () => setHint(await api.get(`api/practice/hint?itemId=${item.id}`));

  return (
    <div className="stack">
      <div className="row between muted small">
        <span>{SOURCE[item.source] || item.source} · difficulty {item.difficulty}/5</span>
        <span>{next.repeat ? "You have seen every item here; repeats do not change mastery" : `${next.remaining} of ${next.total} unseen`}</span>
      </div>
      <h3 className="prompt">{item.prompt}</h3>
      {next.figures.map((f) => (
        <figure key={f.id}><img src={url(`figures/${f.file}`)} alt={f.caption} /><figcaption>{f.label}. {f.caption}</figcaption></figure>
      ))}
      <div className="options">
        {item.options.map((o) => {
          const state = !result ? "" : o.id === result.answer ? "right" : o.id === choice ? "wrong" : "";
          return (
            <label key={o.id} className={`option ${choice === o.id ? "picked" : ""} ${state}`}>
              <input type="radio" name="opt" disabled={!!result} checked={choice === o.id} onChange={() => setChoice(o.id)} />
              <span><b>{o.id}.</b> {o.text}
                {result && result.optionExplanations[o.id] && <em className="why">{result.optionExplanations[o.id]}</em>}
              </span>
            </label>
          );
        })}
      </div>
      {!result && (
        <>
          <textarea placeholder="Optional: why did you pick it?" value={reasoning} onChange={(e) => setReasoning(e.target.value)} rows={2} />
          {hint && <p className="note">Look at “{hint.subsection}”{hint.page ? `, page ${hint.page}` : ""}, in the Read tab. Using a hint counts this answer as “with tutor”.</p>}
          <div className="row">
            <button className="primary" disabled={!choice} onClick={submit}>Check answer</button>
            {!hint && <button onClick={showHint}>Hint</button>}
          </div>
          <Tutor key={item.id} itemId={item.id} option={choice} reasoning={reasoning} onUsed={() => setTutored(true)} />
        </>
      )}
      {result && (
        <div className={`note ${result.correct ? "good" : "bad"}`}>
          <b>{result.correct ? "Correct." : `Not quite. The answer is ${result.answer}.`}</b> {result.explanation}
          {result.evidence.slice(0, 2).map((e, i) => (
            <blockquote key={i}>{e.quote}<cite>Biology 2e{e.page ? `, p. ${e.page}` : ""}</cite></blockquote>
          ))}
          <div className="row"><button className="primary" onClick={load}>Next question</button></div>
        </div>
      )}
    </div>
  );
}
