// Group 1's game server, reached through the merged app's `g1/` proxy (server/index.mjs).
// Mirrors the calls in repos/g1/web/src/api.ts; every URL is relative to the page.
import { url } from "../../api";

export interface GameEvent {
  seq: number;
  round: number;
  actor: string;
  kind: string;
  data: Record<string, unknown>;
  source?: string;
}
export interface LevelRef { id: string; name: string; concept: string; region: string; kind: "breed" | "test" | string; status: string }
export interface CurrentLevel extends Omit<LevelRef, "status"> {
  index: number;
  task: string;
  streak: number;
  target: number;
  worked_example: boolean;
}
export interface Region {
  id: string;
  name: string;
  concept: string;
  unlocked: boolean;
  gene: { name: string; alleles: string[]; x_linked: boolean; lethal: boolean };
  testers?: { genotype: string; phenotype: string }[];
  test_target?: string;
}
/** `state.last` of the Hex Settlers engine (engine.py: breed / test_cross / pass). */
export interface LastMove {
  kind: "breed" | "test_cross" | "pass" | string;
  region?: string;
  correct?: boolean;
  counted?: string;
  /** Name of the level this answer completed, if it did. */
  level_up?: string | null;
  // breed
  hex?: string;
  need?: { phenotype: string; sex?: string | null };
  parents?: string[];
  boxes?: string[];
  truth_boxes?: string[];
  chance?: string;
  truth?: string;
  square_right?: boolean;
  chance_right?: boolean;
  // test_cross
  colony?: string;
  phenotype?: string;
  tester?: string;
  right_tester?: boolean;
  target?: string;
  if_homozygous?: string;
  if_heterozygous?: string;
  truth_homozygous?: string;
  truth_heterozygous?: string;
}
export interface HexState {
  level: CurrentLevel | null;
  levels: LevelRef[];
  mastered: number;
  regions: Region[];
  last: LastMove | null;
  [k: string]: unknown;
}
/** What POST /api/games, GET /api/games/{id} and POST /api/games/{id}/actions all return (server/app.py `respond`). */
export interface GameView {
  id: string;
  engine: string;
  round: number;
  rounds: number;
  over: boolean;
  winner?: string | null;
  scores: { student: number; opponent: number };
  section: { number: string; title: string };
  license?: { attribution?: string };
  state: HexState;
  events: GameEvent[];
  game_data: { id: string; version: number; title: string; status: string };
  engine_info: { id: string; version: number; name: string; ui: string | null };
  how_to_play?: { title: string; body: string }[];
  start_level?: string | null;
  [k: string]: unknown;
}
export interface Passage { id: string; kind: string; heading_path: string[]; text: string; attribution: string }

export class G1Error extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(url(`g1/${path}`), {
    credentials: "same-origin",
    ...(body === undefined ? {} : {
      method: "POST",
      // A "+json" type on purpose. The merged server's express.json() runs before the proxy and
      // swallows an "application/json" body, so the proxied POST never finishes. A "+json" type is
      // left alone by express.json() and streamed through, and FastAPI still reads it as JSON.
      headers: { "content-type": "application/vnd.elec631+json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    const message = typeof d === "string" ? d : d?.message || data.error || `Request failed (${res.status})`;
    throw new G1Error(message, res.status);
  }
  return data as T;
}

export const g1 = {
  newGame: (gameDataId: string, startLevel?: string) =>
    request<GameView>("api/games", { game_data_id: gameDataId, ...(startLevel ? { start_level: startLevel } : {}) }),
  getGame: (id: string) => request<GameView>(`api/games/${encodeURIComponent(id)}`),
  act: (id: string, action: Record<string, unknown>) => request<GameView>(`api/games/${encodeURIComponent(id)}/actions`, action),
  passage: (gameId: string, id: string) => request<Passage>(`api/games/${encodeURIComponent(gameId)}/passages/${encodeURIComponent(id)}`),
};

// ---------------------------------------------------------------------------------- engine screen

const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
  "connect-src 'none'; form-action 'none'; base-uri 'none'";
const screens = new Map<string, Promise<string>>();

/**
 * The engine's built screen as one self-contained HTML document, for `<iframe sandbox="allow-scripts" srcdoc>`.
 *
 * Group 1's page points the iframe's `src` at the screen. Here that cannot work: the frame is
 * sandboxed without same-origin access, so its own requests for the script and stylesheet carry no
 * session cookie and the merged app answers 401. So this page (which is signed in) fetches the
 * screen and its two assets and inlines them. The frame then needs no network at all, which the
 * meta CSP also enforces (Group 1 serves the screen with `connect-src 'none'` for the same reason).
 * `ui` is the server's root-absolute "/engines/<id>/v/<n>/index.html"; it is re-based onto `g1/`.
 */
export function engineScreen(ui: string): Promise<string> {
  let made = screens.get(ui);
  if (!made) {
    made = build(ui);
    screens.set(ui, made);
    made.catch(() => screens.delete(ui));
  }
  return made;
}

async function text(at: string): Promise<string> {
  const res = await fetch(at, { credentials: "same-origin" });
  if (!res.ok) throw new G1Error(`Could not load the game screen (${res.status})`, res.status);
  return res.text();
}

async function build(ui: string): Promise<string> {
  const root = url("g1/engines/");
  const page = url(`g1/${ui.replace(/^\//, "")}`);
  if (!page.startsWith(root)) throw new G1Error("Unexpected game screen address", 400);
  const doc = new DOMParser().parseFromString(await text(page), "text/html");
  const inside = (ref: string) => {
    const at = new URL(ref, page).toString();
    if (!at.startsWith(root)) throw new G1Error("The game screen loads a file from outside the game", 400);
    return at;
  };
  await Promise.all([
    ...Array.from(doc.querySelectorAll<HTMLScriptElement>("script[src]")).map(async (old) => {
      const code = await text(inside(old.getAttribute("src")!));
      const script = doc.createElement("script");
      if (old.type) script.type = old.type;
      script.textContent = code.replace(/<\/script/gi, "<\\/script");
      old.replaceWith(script);
    }),
    ...Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')).map(async (old) => {
      const css = await text(inside(old.getAttribute("href")!));
      const style = doc.createElement("style");
      style.textContent = css.replace(/<\/style/gi, "<\\/style");
      old.replaceWith(style);
    }),
  ]);
  const meta = doc.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = CSP;
  doc.head.prepend(meta);
  return "<!doctype html>\n" + doc.documentElement.outerHTML;
}
