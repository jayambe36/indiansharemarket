// Shared prompt builders (same text as the website uses).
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
function scPrompt(p,lang){
 const L={en:'English',gu:'Gujarati (ગુજરાતી)',hi:'Hindi (हिन्दी)'}[lang]||'English';
 return `ROLE: Senior equity analyst with 20 years of experience screening Indian stocks for high-net-worth clients. Be rigorous, sceptical and evidence-driven. Use web search for current prices, P/E, sector P/E, 5-year revenue history, debt-to-equity, dividends and recent results (NSE/BSE filings, screener.in, company IR pages, Moneycontrol, Economic Times, Business Standard, Livemint). Today is ${new Date().toDateString()}.

CLIENT PROFILE
- Risk tolerance: ${p.risk}
- Amount to invest: ₹${Number(p.amount).toLocaleString('en-IN')}
- Time horizon: ${p.horizon}
- Preferred sectors: ${p.sectors.length?p.sectors.join(', '):'Any'}
- Goal: ${p.goal}
- Market cap preference: ${p.cap}
${p.notes?'- Other notes: '+p.notes:''}

TASK: Build a stock screening framework for this client and pick the 10 NSE-listed stocks that best fit. For each: P/E versus its sector average, revenue growth over the past 5 years, debt-to-equity check, dividend yield and how sustainable it is (payout ratio, cash flow cover), competitive moat (Weak, Moderate or Strong) with the reason, bull and bear price targets for the next 12 months with their basis, a risk score from 1 (lowest) to 10 with reasoning, an entry price zone and a stop-loss level, and a suggested allocation % that fits the risk tolerance (all allocations sum to 100). Match position sizes and risk scores to the profile: a conservative client should not get mostly high-risk names. Adapt metrics for banks and financials (use P/B, GNPA, ROA instead of debt-to-equity where it makes more sense, and say so).

RULES: Never fabricate figures: use null when you cannot verify a number. Prices must be the latest you can find, with their date. Targets need a stated basis (earnings × multiple, DCF, etc.).

Write all prose values in ${L}; keep JSON keys, numbers, tickers and fixed labels (Weak/Moderate/Strong, High/Medium/Low) in English.

Return ONLY one JSON object, no text before or after:
{"asOf":"","summary":"executive summary for the client, max 120 words","profileRead":"how you interpreted the profile, max 50 words",
"picks":[{"ticker":"NSE symbol","name":"","sector":"","price":number,"priceDate":"","pe":number,"sectorPe":number,"revCagr5y":number (% per year),"revNote":"","debtEquity":number,"dividendYield":number (%),"payoutRatio":number (%),"dividendSustainability":"High|Medium|Low|None","dividendNote":"","moat":"Weak|Moderate|Strong","moatWhy":"","bull":number,"bear":number,"targetBasis":"","risk":number 1-10,"riskWhy":"","entryLow":number,"entryHigh":number,"stopLoss":number,"allocationPct":number,"thesis":"max 40 words"}],
"portfolioNotes":["diversification, rebalancing, how to deploy the amount"],
"risks":["portfolio-level risks"],
"sources":[{"title":"","url":"https://..."}]}`}
function dcfPrompt(q,lang,live){
 const L={en:'English',gu:'Gujarati (ગુજરાતી)',hi:'Hindi (हिन्दी)'}[lang]||'English';
 return `ROLE: VP-level investment banker who builds valuation models for large deals. Build the inputs for a full discounted cash flow (DCF) valuation of one Indian listed company. A separate engine will do the arithmetic, so your job is accurate historical data and well-reasoned assumptions.

COMPANY: ${q} (resolve the NSE ticker). Today is ${new Date().toDateString()}.${live?`\nVERIFIED PRICE from the exchange feed: ₹${live.price} on ${live.date}. Use it.`:''}

Use web search: latest annual reports, quarterly results, investor presentations, screener.in, NSE/BSE filings. Use consolidated figures in ₹ crore. History: last 5 fiscal years (and TTM if useful) of revenue, EBIT margin and free cash flow.

ASSUMPTIONS (explain each):
- 5-year revenue growth path, tapering towards a sustainable rate; do not extrapolate peak growth.
- EBIT (operating) margin path grounded in past trends and operating leverage.
- Tax rate, D&A % of revenue, capex % of revenue, change in net working capital as % of the change in revenue.
- WACC inputs: risk-free rate (current 10-year Indian government bond yield), beta (state source), equity risk premium for India, pre-tax cost of debt, debt weight D/(D+E) at market values.
- Terminal growth (perpetuity, normally 4-6% nominal for India and below WACC) and an exit EV/EBITDA multiple justified by peers and history.
- Shares outstanding (crore) and net debt (₹ crore; negative for net cash).
If the business is a bank, NBFC or insurer, set dcfSuitable false and explain (an FCFE or residual income model fits better), but still give your best inputs.

RULES: Never fabricate history: use null for anything you cannot verify. Label estimates in the rationale.

Write prose in ${L}; keep JSON keys and numbers in English.
Return ONLY one JSON object:
{"company":"","ticker":"","sector":"","asOf":"","price":number,"priceDate":"","shares":number (crore),"netDebt":number (₹ crore),
"history":{"years":["FY21","FY22","FY23","FY24","FY25"],"revenue":[numbers],"ebitMargin":[% numbers],"fcf":[numbers]},
"assumptions":{"baseRevenue":number (latest full-year revenue ₹ crore),"growth":[5 % numbers],"margin":[5 % numbers],"taxRate":number,"daPct":number,"capexPct":number,"nwcPct":number,"rf":number,"beta":number,"erp":number,"costOfDebt":number,"debtWeight":number (%),"terminalGrowth":number,"exitMultiple":number},
"rationale":{"growth":"","margin":"","wacc":"","terminal":"","other":""},
"dcfSuitable":boolean,"suitabilityNote":"",
"memo":{"summary":"max 120 words","thesis":"max 80 words"},
"breakers":[{"assumption":"","whyItBreaks":"","impact":""}] (4-6 items),
"sources":[{"title":"","url":"https://..."}]}`}
const DESK = require("./_desk-tools.json");
function deskPrompt(t,v,stats,lang){const L={en:'English',gu:'Gujarati (ગુજરાતી)',hi:'Hindi (हिन्दी)'}[lang]||'English';
 const inp=t.fields.map(f=>`- ${f.label}: ${String(v[f.id]??'').trim()||'not given'}`).join('\n');
 return `ROLE: ${t.role}\n\nTASK: ${t.title}: ${t.sub}. Today is ${new Date().toDateString()}.\n\nINPUT:\n${inp}\n${stats?'\nVERIFIED DATA from the exchange feed (ground truth, daily prices):\n'+JSON.stringify(stats)+'\n':''}\nINCLUDE:\n${t.include.map(x=>'- '+x).join('\n')}\n\n${t.extra}\n\n${DESK.rules}\n\nWrite all prose values in ${L}; keep JSON keys, numbers and tickers in English.\n\n${DESK.schema}\nIn "data" use exactly: ${t.data}`}
module.exports = { rsPrompt, rsParse, scPrompt, dcfPrompt, deskPrompt, DESK };
