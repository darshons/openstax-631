import { Link } from "react-router-dom";
import { ACTIVITIES } from "../activities";
import { Icon } from "../components/Brand";
import { MasteryBadge } from "../components/Mastery";
import { useStore } from "../store";

// Sideways offset of each stop, so the ten concepts read as one winding path.
const SWAY = [0, 46, 72, 46, 0, -46, -72, -46];

export default function Home() {
  const { graph, model } = useStore();
  if (!graph || !model) return null;
  const byId = Object.fromEntries(graph.concepts.map((c) => [c.id, c]));
  const next = model.next;
  const nextActivity = ACTIVITIES.find((a) => a.id === next.activity);
  const mastered = graph.concepts.filter((c) => model.concepts[c.id].mastered).length;
  let n = 0;
  return (
    <div className="home">
      <div>
        {Object.entries(graph.learningObjectives).map(([lo, text]) => (
          <section key={lo} className={`u${lo}`}>
            <header className="unit"><p>Objective {lo}</p><h2>{text}</h2></header>
            <div className="path">
              {graph.concepts.filter((c) => String(c.lo) === lo).map((c) => {
                const s = model.concepts[c.id];
                const i = n++;
                const waiting = c.prereqs.filter((p) => model.concepts[p].attempts === 0);
                const state = s.mastered ? "star" : s.attempts === 0 && waiting.length > 0 ? "new" : "";
                return (
                  <Link key={c.id} to={`/concept/${c.id}`} className="concept">
                    <div className="lane">
                      <div className={`stop ${state}`} style={{ "--dx": `${SWAY[i % SWAY.length]}px`, "--p": s.stability ?? 0 } as React.CSSProperties}>
                        {next.conceptId === c.id && <em>{model.answered ? "Next" : "Start"}</em>}
                        <span>{s.mastered ? <Icon name="star" /> : i + 1}</span>
                      </div>
                    </div>
                    <div className="info">
                      <b>{c.name}</b>
                      <MasteryBadge s={s} />
                      <p className="small">
                        {ACTIVITIES.filter((a) => graph.activities[a.id]?.concepts.includes(c.id)).map((a) => (
                          <span key={a.id} className={`chip ${s.byActivity[a.id] ? "done" : ""}`}>{a.label}</span>
                        ))}
                      </p>
                      {waiting.length > 0 && <p className="muted small">Builds on {waiting.map((p) => byId[p].name).join(", ")}</p>}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <aside className="side">
        <section className="card next">
          <p className="eyebrow">Next step</p>
          {next.done ? <h2>You have mastered every concept in 12.2.</h2> : (
            <>
              <h2>{nextActivity?.label}: {byId[next.conceptId!].name}</h2>
              <p className="muted small">{next.reason}</p>
              <Link className="button primary" to={`/concept/${next.conceptId}/${next.activity}`}>Continue</Link>
            </>
          )}
        </section>
        <section className="card stack">
          <div className="statline" style={{ color: "var(--yellow-d)" }}><Icon name="star" /><div><b>{mastered} of {graph.concepts.length}</b><span>concepts mastered</span></div></div>
          <div className="statline" style={{ color: "var(--orange)" }}><Icon name="check" /><div><b>{model.answered}</b><span>answers graded, all activities</span></div></div>
        </section>
        <p className="muted small">Biology 2e, section 12.2: Characteristics and Traits.</p>
      </aside>
    </div>
  );
}
