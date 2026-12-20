// Vercel serverless function: AI stock screener (10 picks for an investor profile), prices checked against exchange data.
const { scPrompt, rsParse } = require("./_prompts.js");
const { askClaude, addCites } = require("./_claude.js");
const { lastPrice, symOk } = require("./_stats.js");
module.exports = async (req, res) => {
  const q = req.query || {}, s = (k, n = 120) => String(q[k] ?? "").slice(0, n);
  const p = { risk: s("risk", 20) || "Moderate", amount: Math.max(1000, +q.amount || 100000), horizon: s("horizon", 20) || "1 year", goal: s("goal", 60), cap: s("cap", 40) || "Any",
    notes: s("notes", 200), sectors: s("sectors", 400).split("|").filter(Boolean).slice(0, 15) };
  const lang = ["en", "gu", "hi"].includes(q.lang) ? q.lang : "en";
  try {
    const { text, cites } = await askClaude(scPrompt(p, lang));
    const rep = addCites(rsParse(text), cites);
    await Promise.all((rep.picks || []).slice(0, 10).map(async x => { const t = String(x.ticker || "").toUpperCase(); if (symOk(t)) { const lp = await lastPrice(t); if (lp) x._px = lp; } }));
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1200");
    res.status(200).json(rep);
  } catch (e) { res.setHeader("Cache-Control", "no-store"); res.status(e.status || 500).json({ error: e.message || "Failed" }); }
};
