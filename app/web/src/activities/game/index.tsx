// Play: Group 1's 12.2 game, "Hex Settlers: Island Crosses", hosted natively.
//
// This page owns the game, as Group 1's own play page does (repos/g1/web/src/pages/EngineGame.tsx):
// it starts or resumes the game through the `g1/` proxy, shows the engine's screen in a sandboxed
// iframe, and speaks the same postMessage bridge (repos/g1/web/engine-host/bridge.ts):
//   page -> screen: {type:"view", view} · {type:"status", busy, error} · {type:"passage", request, passage|error}
//   screen -> page: {type:"ready"} · {type:"act", action} · {type:"passage", request, id}
// Every graded answer is also sent to the shared learner model (grading.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../store";
import type { ActivityProps } from "../types";
import { engineScreen, g1, G1Error, type GameView, type Passage } from "./g1";
import { canonicalMap, gradedEvents, learnEvent } from "./grading";

interface LevelInfo { id: string; name: string; kind: string; region: string; g1: string; concept: string }
interface GameInfo { concepts: string[]; game?: { id: string; name: string }; levels?: LevelInfo[] }
const DEFAULT_GAME = "hex-settlers-island-crosses";
const FRAME_HEIGHT = "clamp(560px, calc(100vh - 110px), 780px)"; // Group 1's --engine-frame-height

// ------------------------------------------------------------------------------------ saved game

/** One game in progress per learner: its id, and the seq of the last answer already sent to the learner model. */
interface Saved { id: string; reported: number }
const gameKey = (learner: string) => `elec631.game.${learner}`;
const howtoKey = (learner: string) => `elec631.game.howto.${learner}`;
function stored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function store(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable; the game still works */ }
}
function saved(learner: string): Saved | null {
  try {
    const s = JSON.parse(stored(gameKey(learner)) || "null");
    return s && typeof s.id === "string" ? { id: s.id, reported: Number(s.reported) || 0 } : null;
  } catch { return null; }
}

// One open request per learner, so a double mount (React StrictMode) does not start two games.
const opening = new Map<string, Promise<GameView>>();
function once(key: string, work: () => Promise<GameView>): Promise<GameView> {
  let p = opening.get(key);
  if (!p) {
    p = work().finally(() => setTimeout(() => opening.delete(key), 0));
    opening.set(key, p);
  }
  return p;
}

/**
 * A new game, starting at `level` when the pack can (Group 1's `start_level`). Not every level can
 * open a game (the test-cross level needs colonies bred in the level before it), so on a refusal
 * this tries the levels before it in the same region, then the full game.
 */
async function startGame(gameDataId: string, levels: LevelInfo[], level?: string): Promise<GameView> {
  const at = level ? levels.findIndex((lv) => lv.id === level) : -1;
  const tries: string[] = [];
  for (let i = at; i > 0 && levels[i].region === levels[at].region; i--) tries.push(levels[i].id);
  for (const id of tries) {
    try { return await g1.newGame(gameDataId, id); }
    catch (e) { if (!(e instanceof G1Error) || e.status !== 400) throw e; }
  }
  return g1.newGame(gameDataId);
}

// ------------------------------------------------------------------------------------- component

export default function Game({ concept, report, model }: ActivityProps) {
  const { graph } = useStore();
  const info = graph?.activities?.game as GameInfo | undefined;
  const gameDataId = info?.game?.id ?? DEFAULT_GAME;
  const levels = useMemo(() => info?.levels ?? [], [info]);
  const map = useMemo(() => canonicalMap(graph?.concepts), [graph]);
  const learner = model.learner.id;
  /** The first level that asks about this page's concept, if the game has one. */
  const conceptLevel = levels.find((lv) => lv.concept === concept.id);

  const [view, setView] = useState<GameView | null>(null);
  const [screen, setScreen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(() => !stored(howtoKey(learner)));
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const viewRef = useRef<GameView | null>(null);
  viewRef.current = view;
  const status = useRef<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const latest = useRef({ report, map, graph, levels, conceptLevel, gameDataId });
  latest.current = { report, map, graph, levels, conceptLevel, gameDataId };

  const post = useCallback((message: unknown) => frame.current?.contentWindow?.postMessage(message, "*"), []);
  const say = useCallback((b: boolean, e: string | null) => {
    status.current = { busy: b, error: e };
    setBusy(b);
    setError(e);
    post({ type: "status", busy: b, error: e });
  }, [post]);

  /** Send the newest graded answer to the learner model, once. Also catches up an answer whose report was lost. */
  const record = useCallback((next: GameView) => {
    const was = saved(learner);
    const reported = was?.id === next.id ? was.reported : 0;
    const keep = (seq: number) => store(gameKey(learner), JSON.stringify({ id: next.id, reported: seq } satisfies Saved));
    const fresh = gradedEvents(next).filter((e) => e.seq > reported);
    const newest = fresh[fresh.length - 1];
    if (!newest) return keep(reported);
    const { map, report, graph } = latest.current;
    const event = learnEvent(next, newest, map);
    if (!event) return keep(newest.seq);
    keep(reported);
    report(event).then(
      () => {
        keep(newest.seq);
        const name = graph?.concepts.find((c) => c.id === event.concepts[0])?.name ?? event.concepts[0];
        setNote({ ok: true, text: `Last answer ${event.correct ? "right" : "wrong"}: recorded under ${name}.` });
      },
      () => setNote({ ok: false, text: "Your last answer could not be saved to your progress. It will be sent again when the game reloads." }),
    );
  }, [learner]);

  const run = useCallback(async (work: () => Promise<GameView>) => {
    say(true, null);
    try {
      const next = await work();
      setView(next);
      viewRef.current = next;
      post({ type: "view", view: next });
      say(false, null);
      record(next);
    } catch (e) {
      say(false, e instanceof Error ? e.message : String(e));
    }
  }, [post, say, record]);

  // Resume this learner's game if Group 1's server still has it, else start one (at this concept's level when there is one).
  useEffect(() => {
    let gone = false;
    const { levels, conceptLevel, gameDataId } = latest.current;
    const fresh = () => startGame(gameDataId, levels, conceptLevel?.id);
    const was = saved(learner);
    setView(null);
    setBusy(true);
    once(learner, () => (was ? g1.getGame(was.id).then((g) => (g.game_data?.id === gameDataId ? g : fresh()), fresh) : fresh())).then(
      (g) => {
        if (gone) return;
        setView(g);
        say(false, null);
        record(g);
      },
      (e) => !gone && say(false, e instanceof Error ? e.message : String(e)),
    );
    return () => { gone = true; };
  }, [learner, say, record]);

  // The engine's screen, fetched and inlined by this page (see engineScreen).
  const ui = view?.engine_info.ui ?? null;
  useEffect(() => {
    if (!ui) return;
    let gone = false;
    engineScreen(ui).then((html) => !gone && setScreen(html), (e) => !gone && setError(e instanceof Error ? e.message : String(e)));
    return () => { gone = true; };
  }, [ui]);

  // The bridge: the screen asks this page to act and to look up passages.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const msg = event.data as { type?: string; action?: Record<string, unknown>; request?: number; id?: string } | null;
      const current = viewRef.current;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "ready" && current) {
        post({ type: "view", view: current });
        post({ type: "status", ...status.current });
      } else if (msg.type === "act" && msg.action && current && !status.current.busy) {
        const action = msg.action;
        run(() => g1.act(current.id, action));
      } else if (msg.type === "passage" && current && typeof msg.id === "string") {
        g1.passage(current.id, msg.id).then(
          (passage) => post({ type: "passage", request: msg.request, passage }),
          (e) => post({ type: "passage", request: msg.request, error: String(e?.message ?? e) }),
        );
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [post, run]);

  const newGame = (level?: string) => {
    const v = viewRef.current;
    if (v && !v.over && gradedEvents(v).length > 0 && !window.confirm("Start a new game? This one will be left unfinished.")) return;
    setNote(null);
    run(() => startGame(gameDataId, levels, level));
  };
  const closeHelp = (open: boolean) => {
    setHelp(open);
    if (!open) store(howtoKey(learner), "1");
  };

  const covered = (graph?.concepts ?? []).filter((c) => info?.concepts?.includes(c.id));
  const coverage = (
    <p className="muted small">
      This game covers the whole section, not one concept. Each level asks about one of: {covered.map((c) => c.name).join(", ") || "the section's inheritance patterns"}.{" "}
      {conceptLevel
        ? `“${conceptLevel.name}” is the level on ${concept.name}.`
        : `No level asks about ${concept.name}; your answers count toward the concepts above.`}
    </p>
  );

  if (!view) {
    return (
      <div className="stack">
        {coverage}
        {error ? (
          <div className="note bad">
            <span>{error}</span>
            <div className="row"><button onClick={() => run(() => startGame(gameDataId, levels, conceptLevel?.id))}>Try again</button></div>
          </div>
        ) : <p className="muted">Starting the game…</p>}
      </div>
    );
  }

  const here = view.state.level;
  const mine = view.state.levels.find((lv) => map[lv.concept] === concept.id);
  const onMine = !!here && map[here.concept] === concept.id;
  // Whether this game was already started for this concept (at its level, or at the nearest level before it that can open a game).
  const at = conceptLevel ? levels.indexOf(conceptLevel) : -1;
  const startedHere = at >= 0 && levels.some((lv, i) => lv.id === view.start_level && i <= at && lv.region === conceptLevel!.region);
  const canJump = !!conceptLevel && at > 0 && !onMine && !startedHere && mine?.status !== "mastered";
  const winner = view.winner ?? (view.events.find((e) => e.kind === "game_over")?.data as { winner?: string } | undefined)?.winner;
  const explanations = view.events.filter((e) => e.kind === "explanation").reverse();

  return (
    <div className="stack">
      <div className="row between wrap">
        <div>
          <h3 className="prompt">{view.game_data.title}</h3>
          <span className="muted small">
            {view.engine_info.name} · Biology 2e §{view.section.number} · round {Math.min(view.round, view.rounds)} of {view.rounds} · you {view.scores.student}, rival {view.scores.opponent}
          </span>
        </div>
        <div className="row wrap">
          {canJump && (
            <button disabled={busy} onClick={() => newGame(conceptLevel!.id)} title={`Start a new game at, or just before, the level on ${concept.name}`}>
              New game at “{conceptLevel!.name}”
            </button>
          )}
          <button disabled={busy} onClick={() => newGame()}>New game</button>
        </div>
      </div>
      {coverage}
      {here && (
        <p className="muted small">
          Now on level {here.index + 1} of {view.state.levels.length}, “{here.name}”
          {graph?.concepts.find((c) => c.id === map[here.concept]) ? ` (${graph.concepts.find((c) => c.id === map[here.concept])!.name})` : ""}.
          {mine?.status === "mastered" ? ` You have finished the level on ${concept.name} in this game.` : ""}
          {conceptLevel && !onMine && startedHere ? ` “${conceptLevel.name}” opens after the levels before it in its region.` : ""}
        </p>
      )}

      {!!view.how_to_play?.length && (
        <details className="note" open={help} onToggle={(e) => closeHelp((e.target as HTMLDetailsElement).open)}>
          <summary><b>How to play</b></summary>
          <ol className="facts">
            {view.how_to_play.map((s, i) => <li key={i}><b>{s.title}.</b> {s.body}</li>)}
          </ol>
        </details>
      )}
      {error && (
        <div className="row between note bad" role="alert" style={{ flexDirection: "row" }}>
          <span>{error}</span>
          <button onClick={() => say(busy, null)}>Dismiss</button>
        </div>
      )}
      {view.over && (
        <div className={`note ${winner === "student" ? "good" : ""}`}>
          <b>Game over: {winner === "student" ? "you win!" : winner === "opponent" ? "the rival wins." : "it's a tie."}</b>
          <div className="row"><button className="primary" disabled={busy} onClick={() => newGame()}>New game</button></div>
        </div>
      )}

      {!ui ? (
        <p className="note bad">This game has no screen to show.</p>
      ) : !screen ? (
        <p className="muted">Loading the game screen…</p>
      ) : (
        <iframe
          ref={frame}
          className="embed"
          style={{ height: FRAME_HEIGHT }}
          title={`${view.engine_info.name} game`}
          srcDoc={screen}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
        />
      )}
      {note && <p className={`small ${note.ok ? "muted" : "note bad"}`}>{note.text}</p>}

      <details>
        <summary>Rival's explanations ({explanations.length})</summary>
        {explanations.length === 0 ? (
          <p className="muted">After each answer, the rival explains it and quotes the textbook.</p>
        ) : (
          <ul className="plain">
            {explanations.map((e) => (
              <li key={e.seq} className="note">
                <span><span className="chip">Round {e.round}</span>{String(e.data.text ?? "")}</span>
                <Citations gameId={view.id} ids={Array.isArray(e.data.citations) ? (e.data.citations as string[]) : []} />
              </li>
            ))}
          </ul>
        )}
      </details>
      {view.license?.attribution && <p className="muted small">{view.license.attribution}</p>}
    </div>
  );
}

/** The textbook passages an explanation cites, looked up from the game on demand. */
function Citations({ gameId, ids }: { gameId: string; ids: string[] }) {
  const [open, setOpen] = useState<Record<string, Passage | string>>({});
  if (!ids.length) return null;
  const show = (id: string) =>
    g1.passage(gameId, id).then((p) => setOpen((o) => ({ ...o, [id]: p })), (e) => setOpen((o) => ({ ...o, [id]: String(e?.message ?? e) })));
  return (
    <>
      {ids.map((id) => {
        const p = open[id];
        if (!p) return <div key={id}><button onClick={() => show(id)}>Show the textbook passage</button></div>;
        if (typeof p === "string") return <p key={id} className="muted small">{p}</p>;
        return <blockquote key={id}>{p.text}<cite>{p.heading_path.join(" · ")}</cite></blockquote>;
      })}
    </>
  );
}
