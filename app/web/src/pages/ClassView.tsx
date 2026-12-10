import { useEffect, useState } from "react";
import { api } from "../api";

interface ClassData {
  learners: number; active: number;
  concepts: { id: string; name: string; learners: number; levels: number[]; mastered: number; accuracy: number | null }[];
  misconceptions: { label: string; learners: number; count: number }[];
}
const NAMES = ["Not yet", "With tutor", "With reference", "Independent"];
export default function ClassView() {
  const [d, setD] = useState<ClassData | null>(null);
  useEffect(() => void api.get<ClassData>("api/class").then(setD), []);
  if (!d) return <p className="muted">Loading…</p>;
  return (
    <div className="stack">
      <h1>Class</h1>
      <p className="muted">{d.learners} signed in, {d.active} with at least one answer. No names are shown here.</p>
      <section className="card">
        <table>
          <thead><tr><th>Concept</th><th>Learners</th><th>Where they are</th><th>Mastered</th><th>Accuracy</th></tr></thead>
          <tbody>{d.concepts.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td><td className="num">{c.learners}</td>
              <td style={{ minWidth: 180 }}>
                <div className="split">{c.levels.map((n, i) => n > 0 && <div key={i} className={`lv${i}`} style={{ flex: n }} title={`${NAMES[i]}: ${n}`}>{n}</div>)}</div>
              </td>
              <td className="num">{c.mastered}</td><td className="num">{c.accuracy === null ? "·" : `${Math.round(c.accuracy * 100)}%`}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="small muted legend">{NAMES.map((n, i) => <span key={n}><i className={`lv${i}`} /> {n}</span>)}</p>
      </section>
      <section className="card stack">
        <h3>Most common wrong ideas</h3>
        {d.misconceptions.length === 0 ? <p className="muted">None recorded yet.</p> : (
          <ul className="plain">{d.misconceptions.map((m) => <li key={m.label}><b>{m.learners}</b> learner{m.learners === 1 ? "" : "s"}, {m.count}×: {m.label}</li>)}</ul>
        )}
      </section>
    </div>
  );
}
