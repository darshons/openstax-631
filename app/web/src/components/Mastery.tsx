import type { ConceptState } from "../api";

export const LEVEL_CLASS = ["lv0", "lv1", "lv2", "lv3"];
export function MasteryBadge({ s }: { s: ConceptState }) {
  if (s.level === null) return <span className="badge none">Not started</span>;
  return <span className={`badge ${LEVEL_CLASS[s.level]}`}>{s.mastered ? "Mastered" : s.levelName}</span>;
}
export function StabilityBar({ s }: { s: ConceptState }) {
  return (
    <div className="bar" title={s.stability === null ? "No evidence yet" : `Stability ${s.stability}/100`}>
      <div className={s.level === null ? "" : LEVEL_CLASS[s.level]} style={{ width: `${s.stability ?? 0}%` }} />
    </div>
  );
}
