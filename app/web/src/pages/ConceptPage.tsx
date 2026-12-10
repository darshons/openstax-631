import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { ACTIVITIES } from "../activities";
import { api, url, type Concept } from "../api";
import { Icon } from "../components/Brand";
import { MasteryBadge, StabilityBar } from "../components/Mastery";
import { useStore } from "../store";

interface Detail {
  concept: Concept;
  passages: { id: string; kind: string; page: number; subsection: string; text: string; figures: string[] }[];
  figures: { id: string; label: string; caption: string; file: string; credit?: string }[];
  facts: { id: string; statement: string; quote: string }[];
}

function Read({ id }: { id: string }) {
  const { report } = useStore();
  const [d, setD] = useState<Detail | null>(null);
  useEffect(() => {
    setD(null);
    api.get<Detail>(`api/concepts/${id}`).then((x) => {
      setD(x);
      void report({ activity: "read", source: "openstax", item: `read-${id}`, concepts: [id], correct: null });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!d) return <p className="muted">Loading…</p>;
  const figs = Object.fromEntries(d.figures.map((f) => [f.id, f]));
  return (
    <div className="reading">
      {d.passages.map((p) => p.kind === "heading" ? <h3 key={p.id}>{p.text}</h3> : (
        <div key={p.id}>
          <p className={p.kind === "figure_caption" ? "muted small" : ""}>{p.text} <span className="pg">p. {p.page}</span></p>
          {p.kind === "figure_caption" && p.figures.map((f) => figs[f] && <img key={f} src={url(`figures/${figs[f].file}`)} alt={figs[f].caption} />)}
        </div>
      ))}
      {d.passages.length === 0 && <p className="muted">No passage is tagged to this concept.</p>}
      {d.facts.length > 0 && (
        <>
          <h3>Key facts, each tied to a quote</h3>
          <ul className="facts">{d.facts.map((f) => <li key={f.id}>{f.statement}<q>{f.quote}</q></li>)}</ul>
        </>
      )}
      <p className="muted small">Text and figures from OpenStax Biology 2e, section 12.2 (passages extracted by Group 2, facts by Group 1).</p>
    </div>
  );
}

export default function ConceptPage() {
  const { id = "", activity = "read" } = useParams();
  const { graph, model, report } = useStore();
  if (!graph || !model) return null;
  const concept = graph.concepts.find((c) => c.id === id);
  if (!concept) return <p>No such concept. <Link to="/">Back to the map</Link></p>;
  const s = model.concepts[id];
  const tabs = ACTIVITIES.filter((a) => graph.activities[a.id]?.concepts.includes(id));
  const current = tabs.find((a) => a.id === activity);
  const Active = current?.component;
  return (
    <div className="stack">
      <p><Link className="crumb" to="/">← Back to the map</Link></p>
      <div className="row between wrap">
        <div>
          <p className="eyebrow">Objective {concept.lo} · 12.2</p>
          <h1>{concept.name}</h1>
          <p className="muted">{concept.objective}</p>
        </div>
        <div className="masterybox"><MasteryBadge s={s} /><StabilityBar s={s} /><span className="muted small">{s.correct}/{s.attempts} correct across all activities</span></div>
      </div>
      <nav className="tabs">
        <NavLink to={`/concept/${id}/read`} className={activity === "read" ? "active" : ""}><Icon name="read" />Read</NavLink>
        {tabs.map((a) => (
          <NavLink key={a.id} to={`/concept/${id}/${a.id}`}><Icon name={a.id} />{a.label}{s.byActivity[a.id] && <span className="tick"><Icon name="check" /></span>}</NavLink>
        ))}
      </nav>
      <section className="card">
        {activity === "read" || !Active ? <Read id={id} /> : (
          <>
            <p className="muted small">{current!.blurb} Built by {current!.from}.</p>
            <Suspense fallback={<p className="muted">Loading…</p>}>
              <Active key={`${id}-${activity}`} concept={concept} report={report} model={model} />
            </Suspense>
          </>
        )}
      </section>
    </div>
  );
}
