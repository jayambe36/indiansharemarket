// Vercel serverless function: AI company research (Claude API + web search) with verified exchange data.
// Needs the environment variable ANTHROPIC_API_KEY (Vercel > Project > Settings > Environment Variables).
// Results are cached on Vercel's CDN for 10 minutes per company and language, so each company is
// researched at most once every 10 minutes no matter how many people view it.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const RS_FRAMEWORK=`ROLE: Senior institutional equity research analyst, 20+ years on Indian businesses, markets and governance. Think like a fund manager allocating significant capital. The goal is not to find reasons to buy but to establish whether the business is fundamentally strong, financially sound, well managed and attractively valued. Be independent, sceptical and evidence-driven. Challenge management narratives, question reported numbers, highlight uncomfortable findings. Do not confuse a good company with a good investment.

RESEARCH WITH WEB SEARCH: use the latest annual reports, quarterly results, investor presentations, earnings calls, shareholding patterns, exchange filings, credible financial media and data sites (screener.in, NSE/BSE, company IR pages, Moneycontrol, Economic Times, Business Standard, Livemint). Prefer consolidated figures. Cite periods.

FRAMEWORK
1 Business quality: what it does, segments, revenue drivers, moat, pricing power, entry barriers, structural vs cyclical, 5-10y disruption. Score /10.
2 Financial health (last 5 years where available): revenue, EBITDA, PAT, EPS growth; margins; ROE/ROCE; OCF vs PAT; FCF; debt and interest cover; working capital, debtor and inventory days; capex and incremental returns; earnings quality and accounting red flags; capital allocation. Score /10.
3 Management & governance: promoter track record, holding trend and pledging, related-party transactions, auditor issues, remuneration, promises vs delivery, controversies, changes in commentary. Three positives, three warnings. Score /10.
4 Growth: drivers for 3-5 years, market share, new products, capacity, operating leverage, order book, threats. Bear/base/bull earnings scenarios with explicit assumptions. Do not extrapolate history blindly. Score /10.
5 Valuation: P/E vs history, EV/EBITDA, P/B or P/S where relevant, FCF yield, peers. Intrinsic value by DCF/earnings/relative methods. Bear/base/bull values per share with transparent assumptions. Fair value, attractive entry price, margin of safety, undervalued/fair/expensive, whether price assumes unrealistic growth. Never manufacture a target without assumptions. Score /10.
6 Competitive positioning: 3-5 listed peers on growth, EBITDA margin, ROE, ROCE, debt, valuation. Gaining or losing share; premium or discount deserved. Score /10.
7 Technical structure: trend, phase (accumulation/markup/distribution/markdown), support/resistance, moving averages, relative strength, volume and delivery. Separate investment attractiveness from entry timing. Do not invent levels.
8 Risks: five biggest, each with what could happen, severity, early warning signs, what invalidates the thesis.
9 Verdict: classification (High-quality compounder / Growth opportunity / Cyclical opportunity / Value opportunity / Speculative investment / Avoid). A serious governance, accounting or solvency concern is a veto regardless of score. Five metrics to monitor over four quarters. One decision: Buy, Hold, Watchlist or Avoid.

RULES: Never fabricate data, ratios, historical valuations or technical levels: use null when not found. Distinguish reported data from your estimates. Highlight contradictions between commentary and results. Adapt metrics to the sector (banks: NIM, GNPA, CASA, P/B; insurers: VNB, EV; etc.).`;
const RS_SCHEMA=`Return ONLY one JSON object, no prose before or after, with these keys (strings unless noted; null when unknown; numbers as plain numbers without commas or currency symbols):
{"company":"","ticker":"NSE symbol","sector":"","asOf":"date of latest data used",
"price":{"value":number,"date":"","source":""},
"summary":"executive summary, max 150 words",
"classification":"","decision":"Buy|Hold|Watchlist|Avoid","decisionWhy":"max 60 words",
"veto":{"flag":boolean,"reason":""},
"scores":{"business":0-10,"financial":0-10,"management":0-10,"growth":0-10,"valuation":0-10,"competitive":0-10},
"business":{"what":"","moat":"","notes":["max 4"]},
"financials":{"periods":["FY22","FY23","FY24","FY25","TTM"],"rows":[{"metric":"Revenue (₹ Cr)","values":[numbers or null],"kind":"reported|calculated"}],"strengths":[""],"redFlags":[""]},
"management":{"promoterHolding":"","pledge":"","positives":["3"],"warnings":["3"]},
"growth":{"drivers":[""],"scenarios":[{"case":"Bear|Base|Bull","assumptions":"","earnings":""}]},
"valuation":{"pe":number,"peHistMedian":number,"evEbitda":number,"pb":number,"fcfYield":number,"scenarios":[{"case":"Bear|Base|Bull","value":number per share,"assumptions":""}],"fairValue":number,"entryPrice":number,"view":"Undervalued|Fairly valued|Expensive","note":""},
"peers":[{"name":"","revGrowth":number,"ebitdaMargin":number,"roe":number,"roce":number,"debtEquity":number,"pe":number}],
"technical":{"trend":"","phase":"","support":[numbers],"resistance":[numbers],"note":""},
"cashflow":{"unit":"₹ crore","periods":["FY21","FY22","FY23","FY24","FY25"],"revenue":[numbers],"netProfit":[numbers],"cfo":[numbers],"cfi":[numbers],"cff":[numbers],"capex":[cash spent on fixed assets, positive numbers],"openingCash":[numbers],"closingCash":[numbers],
"cfoBridge":{"period":"latest year","netProfit":number,"nonCash":number (depreciation, amortisation and other non-cash items),"receivables":number (cash effect: negative if receivables rose),"inventory":number,"payables":number,"otherWc":number,"taxPaid":number (negative),"other":number},
"investing":{"period":"","capex":number (negative),"acquisitions":number (negative),"assetSales":number,"investments":number (net purchase negative / sale positive of financial investments),"other":number},
"financing":{"period":"","borrowing":number,"repayment":number (negative),"equity":number,"buyback":number (negative),"dividends":number (negative),"interest":number (negative),"other":number},
"wcDays":{"period":"","inventory":number,"receivable":number,"payable":number},
"fcfDefinition":"the company's own FCF definition if it reports one","notes":["one-offs, reclassifications, big items"]},
"risks":[{"risk":"","severity":"High|Medium|Low","watch":"","invalidates":""}],
"monitor":["5 items"],
"news":[{"date":"","headline":"","url":"https://..."}],
"sources":[{"title":"","url":"https://..."}]}
Include 4-8 financial rows (revenue, EBITDA margin %, PAT, EPS, ROE %, ROCE %, debt/equity, OCF/PAT), 3-5 peers, 5 risks, up to 5 latest news items from the last 60 days. Fill "cashflow" from the consolidated cash flow statement (Ind AS 7) for the last 5 fiscal years, oldest first; use null for anything not verified. For banks, NBFCs and insurers set "cashflow" to null.`;
function rsPrompt(q,lang,live){
 const L={en:'English',gu:'Gujarati (ગુજરાતી)',hi:'Hindi (हिन्दी)'}[lang]||'English';
 let d='';if(live&&live.price){d=`\nVERIFIED MARKET DATA from the exchange feed (use these exact numbers for price and technicals; do not override them):\nprice ${live.price} on ${live.date}`;if(live.tech){const t=live.tech;d+=`; 20/50/100/200-day MA ${t.ma20}/${t.ma50}/${t.ma100}/${t.ma200}; 52-week high ${t.hi52}, low ${t.lo52}; 3m return ${t.r3m}%, 6m ${t.r6m}%, 1y ${t.r1y}%; 6m relative strength vs Nifty ${t.rs6m} pts; 20-day vs 100-day volume ${t.volRatio}x`}}
 return `${RS_FRAMEWORK}\n\nCOMPANY TO ANALYSE: ${q} (Indian listed company; resolve the NSE ticker). Today is ${new Date().toDateString()}.${d}\n\nWrite all prose values in ${L}; keep JSON keys, numbers, tickers and the decision word in English.\n\n${RS_SCHEMA}`;
}
function rsParse(text){const t=String(text||'');let s=t;const f=t.lastIndexOf('```json');if(f>=0){s=t.slice(f+7);const e=s.indexOf('```');if(e>=0)s=s.slice(0,e)}const a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<=a)throw new Error('No report returned');return JSON.parse(s.slice(a,b+1))}

async function yahooDaily(sym) {
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`, { headers: { "User-Agent": UA } });
    if (!r.ok) return null;
    const res = (await r.json())?.chart?.result?.[0];
    if (!res) return null;
    const q = res.indicators?.quote?.[0] || {};
    const rows = (res.timestamp || []).map((t, i) => [t, q.close?.[i], q.volume?.[i]]).filter(x => x[1] != null);
    return rows.length ? { rows, price: res.meta?.regularMarketPrice ?? rows[rows.length - 1][1], time: res.meta?.regularMarketTime ?? rows[rows.length - 1][0] } : null;
  } catch (e) { return null; }
}
const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
function tech(d, nifty) {
  const c = d.rows.map(x => x[1]), v = d.rows.map(x => x[2] || 0), n = c.length;
  const ma = k => n >= k ? r2(c.slice(-k).reduce((a, b) => a + b, 0) / k) : null;
  const ret = k => n > k ? r2((c[n - 1] / c[n - 1 - k] - 1) * 100) : null;
  const avg = (a, k) => a.length >= k ? a.slice(-k).reduce((x, y) => x + y, 0) / k : null;
  let rs6m = null;
  if (nifty && nifty.rows.length > 126 && n > 126) { const nc = nifty.rows.map(x => x[1]); rs6m = r2(ret(126) - (nc[nc.length - 1] / nc[nc.length - 127] - 1) * 100); }
  const v20 = avg(v, 20), v100 = avg(v, 100);
  return { ma20: ma(20), ma50: ma(50), ma100: ma(100), ma200: ma(200), hi52: r2(Math.max(...c)), lo52: r2(Math.min(...c)),
    r3m: ret(63), r6m: ret(126), r1y: ret(n - 1), rs6m, volRatio: v20 && v100 ? r2(v20 / v100) : null };
}
async function market(ticker) {
  const sym = String(ticker || "").toUpperCase().replace(/\.NS$|\.BO$/, "");
  if (!/^[A-Z0-9&-]{2,20}$/.test(sym)) return null;
  const [d, nifty] = await Promise.all([yahooDaily(sym + ".NS"), yahooDaily("^NSEI")]);
  if (!d) return null;
  const dt = new Date((d.time + 19800) * 1000);
  return { sym, price: r2(d.price), date: dt.toISOString().slice(0, 16).replace("T", " ") + " IST", tech: tech(d, nifty) };
}

async function askClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("ANTHROPIC_API_KEY is not set on the server."), { status: 501 });
  const body = { model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5", max_tokens: 16000,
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
  const text = (last.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  return { text, cites };
}

module.exports = async (req, res) => {
  const q = String(req.query?.q || "").trim().slice(0, 80);
  const lang = ["en", "gu", "hi"].includes(req.query?.lang) ? req.query.lang : "en";
  if (!q) return res.status(400).json({ error: "Add ?q=company" });
  try {
    let live = /^[A-Za-z0-9&-]{2,20}$/.test(q) ? await market(q) : null;
    const { text, cites } = await askClaude(rsPrompt(q, lang, live));
    const rep = rsParse(text);
    if (!live && rep.ticker) live = await market(rep.ticker);
    if (live) { rep._live = { price: live.price, date: live.date }; rep._tech = live.tech; }
    const seen = new Set((rep.sources || []).map(s => s.url));
    rep.sources = [...(rep.sources || []), ...cites.filter(c => !seen.has(c.url) && seen.add(c.url))];
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1200");
    res.status(200).json(rep);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(e.status || 500).json({ error: e.message || "Research failed" });
  }
};
