import { Link } from "react-router-dom";
import { ACTIVITIES } from "../activities";
import { MasteryBadge, StabilityBar } from "../components/Mastery";
import { useStore } from "../store";

export default function Progress() {
  const { graph, model } = useStore();
  if (!graph || !model) return null;
  const name = Object.fromEntries(graph.concepts.map((c) => [c.id, c.name]));
  const label = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a.label]));
  const pct = Math.round(100 * (0.5 * (1 + erf(model.ability.theta / Math.SQRT2))));
  return (
    <div className="stack">
      <h1>My progress</h1>
      <div className="grid three">
        <div className="card stat"><b>{graph.concepts.filter((c) => model.concepts[c.id].mastered).length}/{graph.concepts.length}</b><span>concepts mastered</span></div>
        <div className="card stat"><b>{model.answered}</b><span>graded answers, all activities</span></div>
        <div className="card stat"><b>{model.ability.n ? model.ability.theta.toFixed(2) : "–"}</b><span>{model.ability.n ? `ability estimate (±${model.ability.se.toFixed(2)}); about ${pct}% predicted on a mid-difficulty item` : "ability estimate appears after your first answer"}</span></div>
      </div>
      <section className="card">
        <table>
          <thead><tr><th>Concept</th><th>Mastery</th><th>Stability</th>{ACTIVITIES.map((a) => <th key={a.id}>{a.label}</th>)}</tr></thead>
          <tbody>
            {graph.concepts.map((c) => {
              const s = model.concepts[c.id];
              return (
                <tr key={c.id}>
                  <td><Link to={`/concept/${c.id}`}>{c.name}</Link></td>
                  <td><MasteryBadge s={s} /></td>
                  <td style={{ minWidth: 90 }}><StabilityBar s={s} /></td>
                  {ACTIVITIES.map((a) => <td key={a.id} className="num">{s.byActivity[a.id] ? `${s.byActivity[a.id].correct}/${s.byActivity[a.id].attempts}` : "·"}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="card stack">
        <h3>Ideas that tripped you up</h3>
        {model.misconceptions.length === 0 ? <p className="muted">Nothing yet. Misses from any activity show up here.</p> : (
          <ul className="plain">{model.misconceptions.slice(0, 12).map((m) => (
            <li key={m.label}><b>{m.count}×</b> {m.label} <span className="muted small">({m.concepts.map((c) => name[c]).join(", ")})</span></li>
          ))}</ul>
        )}
      </section>
      <section className="card stack">
        <h3>Recent</h3>
        <ul className="plain">{model.recent.map((r, i) => (
          <li key={i}><span className={`dot ${r.correct === null ? "" : r.correct ? "good" : "bad"}`} /> {label[r.activity] || "Read"} · {r.concepts.map((c) => name[c]).join(", ")} <span className="muted small">{new Date(r.ts).toLocaleString()}</span></li>
        ))}</ul>
      </section>
    </div>
  );
}
// Abramowitz-Stegun erf, enough for a display percentage.
function erf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
