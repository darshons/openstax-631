// Live tutor for Practice. The learner brings their own API key: it comes in with each request,
// goes straight to the provider, and is never stored or logged here.
// The tutor follows Group 2's rule: it can see the question and the learner's pick, it guides, it does not give the answer.
export const PROVIDERS = {
  anthropic: { label: "Anthropic (Claude)", model: "claude-haiku-5-5" },
  openai: { label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  deepseek: { label: "DeepSeek", url: "https://api.deepseek.com/chat/completions", model: "deepseek-v4-flash" },
};

export function tutorSystem(item, option, reasoning) {
  const opts = item.options.map((o) => `${o.id}. ${o.text}`).join("\n");
  const quotes = (item.evidence || []).slice(0, 2).map((e) => `"${e.quote}"`).join("\n");
  return `You are a tutor inside a practice activity on OpenStax Biology 2e, section 12.2 (Characteristics and Traits).
The learner is working on this question and has not submitted yet.

Question: ${item.prompt}
Options:
${opts}
The learner currently has selected: ${option || "nothing yet"}.
Their reasoning so far: ${reasoning || "none written"}.

For your eyes only, never reveal or confirm it: the correct option is ${item.answer}. Why: ${item.explanation}
Textbook passages that answer it:
${quotes || "(none)"}

Rules:
- Never state or confirm which option is correct, and never rule out options one by one until only one is left.
- Guide with one short question or one hint at a time, grounded in the textbook passages. Point to the idea they need.
- If their reasoning has a mistake, name the idea that is off, not the answer.
- Stay on this question and section 12.2. If asked for the answer, say you can't give it and offer the next hint.
- Plain text, at most 90 words.`;
}

export async function askTutor({ provider, key, system, messages, model }) {
  const base = PROVIDERS[provider];
  if (!base) throw new Error("Unknown provider.");
  const p = { ...base, model: /^[\w.:\/-]{2,80}$/.test(model || "") ? model : base.model };
  const turns = messages.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 2000) }));
  const ctl = AbortSignal.timeout(45000);
  let res, text;
  if (provider === "anthropic") {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctl,
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: p.model, max_tokens: 400, system, messages: turns }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d?.error?.message || `The provider answered ${res.status}.`);
    text = (d.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  } else {
    res = await fetch(p.url, { method: "POST", signal: ctl,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: p.model, max_tokens: 400, messages: [{ role: "system", content: system }, ...turns] }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d?.error?.message || `The provider answered ${res.status}.`);
    text = d.choices?.[0]?.message?.content || "";
  }
  if (!text.trim()) throw new Error("The provider sent back an empty reply.");
  return text.trim();
}
