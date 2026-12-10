// Shared types and API client. All URLs are relative to the page so the app works under any sub-path.
export type Activity = "read" | "practice" | "critique" | "experiment" | "game";

export interface Concept {
  id: string;
  slug: string;
  name: string;
  lo: number;
  objective: string;
  prereqs: string[];
  sources: { g2: string; g1: string[] };
}
export interface Graph {
  book: string;
  section: string;
  title: string;
  learningObjectives: Record<string, string>;
  concepts: Concept[];
  activities: Record<string, { concepts: string[]; [k: string]: unknown }>;
}
export interface ConceptState {
  level: number | null;
  levelName: string;
  stability: number | null;
  mastered: boolean;
  attempts: number;
  correct: number;
  byActivity: Record<string, { attempts: number; correct: number }>;
}
export interface Model {
  learner: { id: string; name: string };
  concepts: Record<string, ConceptState>;
  ability: { theta: number; se: number; n: number };
  misconceptions: { label: string; count: number; concepts: string[]; last?: string }[];
  answered: number;
  next: { done?: boolean; conceptId?: string; activity?: Activity; reason: string };
  recent: { ts: string; activity: Activity; source: string | null; item: string | null; concepts: string[]; correct: boolean | null }[];
}
/** What every activity reports. The server turns these into the one learner model. */
export interface LearnEvent {
  activity: Activity;
  /** Which group's material this came from: "g1", "g2", "g3", "g6", "g6-rasch". */
  source: string;
  /** Stable id of the item, round or task. A repeat of the same id counts as practice, not mastery evidence. */
  item: string;
  /** Canonical concept ids, "c01".."c10". */
  concepts: string[];
  /** true/false for a graded answer; null for something ungraded. */
  correct: boolean | null;
  /** 3 = no help (default), 2 = looked at the textbook, 1 = used a hint or tutor. */
  support?: 1 | 2 | 3;
  /** 1 (easiest) to 5. Feeds the overall ability estimate. */
  difficulty?: number;
  /** Short label of the wrong idea behind a miss, if known. */
  misconception?: string;
  detail?: Record<string, unknown>;
}

export const url = (path: string) => new URL(path.replace(/^\//, ""), document.baseURI).toString();

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url(path), {
    credentials: "same-origin",
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
  return body as T;
}
export const api = {
  get: <T,>(path: string) => call<T>(path),
  post: <T,>(path: string, body: unknown) => call<T>(path, { method: "POST", body: JSON.stringify(body) }),
};
