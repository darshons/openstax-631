// Live tutor for a practice question (Group 2's idea: it guides, it never gives the answer).
// Each tester brings their own API key. It is kept in this browser only and sent with each question.
import { useState, type FormEvent } from "react";
import { api } from "../api";

const PROVIDERS = [
  { id: "anthropic", label: "Anthropic (Claude)" },
  { id: "openai", label: "OpenAI" },
  { id: "deepseek", label: "DeepSeek" },
];
const load = () => { try { return JSON.parse(localStorage.getItem("tutorKey") || "null") as { provider: string; key: string; model?: string } | null; } catch { return null; } };
const save = (v: { provider: string; key: string; model?: string } | null) => { try { v ? localStorage.setItem("tutorKey", JSON.stringify(v)) : localStorage.removeItem("tutorKey"); } catch { /* private window */ } };

export default function Tutor({ itemId, option, reasoning, onUsed }: { itemId: string; option: string; reasoning: string; onUsed: () => void }) {
  const [cfg, setCfg] = useState(load);
  const [provider, setProvider] = useState("anthropic");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [msgs, setMsgs] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const addKey = (e: FormEvent) => {
    e.preventDefault();
    const v = { provider, key: key.trim(), model: model.trim() || undefined };
    save(v); setCfg(v); setKey("");
  };
  const ask = async (q: string) => {
    if (!cfg || !q.trim() || busy) return;
    const next = [...msgs, { role: "user" as const, content: q.trim() }];
    setMsgs(next); setText(""); setBusy(true); setError("");
    try {
      const r = await api.post<{ reply: string }>("api/practice/tutor", { itemId, option, reasoning, messages: next, ...cfg });
      setMsgs([...next, { role: "assistant", content: r.reply }]); onUsed();
    } catch (err) { setError((err as Error).message); setMsgs(msgs); setText(q); }
    setBusy(false);
  };

  if (!cfg) return (
    <details className="tutor">
      <summary>Ask a live tutor (bring your own API key)</summary>
      <form className="stack" onSubmit={addKey}>
        <p className="muted small">The tutor sees this question and your pick, and guides you without giving the answer. Your key stays in this browser. It is sent with each question to this server, which passes it to the provider and does not store it.</p>
        <div className="tutor-row">
          <label>Provider<select id="tutor-provider" value={provider} onChange={(e) => setProvider(e.target.value)}>{PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label>API key<input id="tutor-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste your key" /></label>
          <label>Model (optional)<input id="tutor-model" type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Default" /></label>
        </div>
        <div className="row"><button className="primary" disabled={key.trim().length < 10}>Save key</button></div>
      </form>
    </details>
  );
  return (
    <div className="tutor open">
      <div className="row between wrap">
        <b className="tutor-title">Tutor</b>
        <span className="muted small">{PROVIDERS.find((p) => p.id === cfg.provider)?.label} · <button className="link" onClick={() => { save(null); setCfg(null); setMsgs([]); }}>remove key</button></span>
      </div>
      {msgs.length === 0 && <p className="muted small">Ask anything about this question. Asking counts this answer as "with tutor".</p>}
      {msgs.map((m, i) => <p key={i} className={`bubble ${m.role}`}>{m.content}</p>)}
      {busy && <p className="bubble assistant muted">Thinking…</p>}
      {error && <p className="note bad">{error}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
        <input id="tutor-q" type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask the tutor…" />
        <button disabled={busy || !text.trim()}>Ask</button>
      </form>
      {msgs.length === 0 && <div className="row wrap"><button onClick={() => void ask("Give me a hint to start.")} disabled={busy}>Give me a hint</button><button onClick={() => void ask("Explain the idea this question is testing, without the answer.")} disabled={busy}>Explain the idea</button></div>}
    </div>
  );
}
