// Shared: call the Claude API with web search, following pause_turn continuations.
async function askClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("ANTHROPIC_API_KEY is not set on the server."), { status: 501 });
  const body = { model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5", max_tokens: 14000,
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: +(process.env.MAX_SEARCHES || 10) }] };
  let messages = [{ role: "user", content: prompt }], last = null; const cites = [];
  for (let turn = 0; turn < 4; turn++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ ...body, messages }) });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j?.error?.message || "Claude API error " + r.status), { status: 502 });
    last = j;
    for (const b of j.content || []) for (const c of b.citations || []) if (c.url) cites.push({ title: c.title || c.url, url: c.url });
    if (j.stop_reason === "pause_turn") { messages = [...messages, { role: "assistant", content: j.content }]; continue; }
    break;
  }
  return { text: (last.content || []).filter(b => b.type === "text").map(b => b.text).join(""), cites };
}
function addCites(rep, cites) {
  const seen = new Set((rep.sources || []).map(s => s.url));
  rep.sources = [...(rep.sources || []), ...cites.filter(c => !seen.has(c.url) && seen.add(c.url))];
  return rep;
}
module.exports = { askClaude, addCites };
