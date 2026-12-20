// Vercel serverless function: AI analyst desk tools 03-09 (risk, earnings, portfolio build, technicals, dividends, sector, patterns).
const { deskPrompt, rsParse, DESK } = require("./_prompts.js");
const { askClaude, addCites } = require("./_claude.js");
const { statsFor } = require("./_stats.js");
module.exports = async (req, res) => {
  const tool = DESK.tools.find(t => t.id === req.query?.tool);
  if (!tool) return res.status(400).json({ error: "Unknown tool" });
  let raw = {}; try { raw = JSON.parse(req.query?.p || "{}"); } catch (e) { return res.status(400).json({ error: "Bad input" }); }
  const v = { _lang: ["en", "gu", "hi"].includes(raw._lang) ? raw._lang : "en" };
  for (const f of tool.fields) v[f.id] = String(raw[f.id] ?? "").slice(0, 600);
  try {
    const stats = await statsFor(tool, v);
    const { text, cites } = await askClaude(deskPrompt(tool, v, stats, v._lang));
    const rep = addCites(rsParse(text), cites); if (stats) rep._stats = stats;
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1200");
    res.status(200).json(rep);
  } catch (e) { res.setHeader("Cache-Control", "no-store"); res.status(e.status || 500).json({ error: e.message || "Failed" }); }
};
