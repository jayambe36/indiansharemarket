// Vercel serverless function: DCF model inputs researched by Claude; the website does the valuation maths.
const { dcfPrompt, rsParse } = require("./_prompts.js");
const { askClaude, addCites } = require("./_claude.js");
const { lastPrice, symOk } = require("./_stats.js");
module.exports = async (req, res) => {
  const q = String(req.query?.q || "").trim().slice(0, 80), lang = ["en", "gu", "hi"].includes(req.query?.lang) ? req.query.lang : "en";
  if (!q) return res.status(400).json({ error: "Add ?q=company" });
  try {
    let live = symOk(q.toUpperCase()) ? await lastPrice(q) : null;
    const { text, cites } = await askClaude(dcfPrompt(q, lang, live));
    const rep = addCites(rsParse(text), cites);
    if (!live && symOk(String(rep.ticker || "").toUpperCase())) live = await lastPrice(rep.ticker);
    if (live) rep._px = live;
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=7200");
    res.status(200).json(rep);
  } catch (e) { res.setHeader("Cache-Control", "no-store"); res.status(e.status || 500).json({ error: e.message || "Failed" }); }
};
