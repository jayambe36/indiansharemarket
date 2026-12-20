// Vercel serverless function: FII/DII cash flows + F&O participant-wise open interest from NSE.
// NSE publishes these once a day after market close. Cached on Vercel's CDN for 5 minutes.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const num = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : null; };

async function nseCookies() {
  const r = await fetch("https://www.nseindia.com/reports/fii-dii", { headers: { "User-Agent": UA, "Accept": "text/html" } });
  const list = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [r.headers.get("set-cookie") || ""];
  return list.map(c => c.split(";")[0]).filter(Boolean).join("; ");
}

async function cashFlows(errors) {
  try {
    const cookie = await nseCookies();
    const r = await fetch("https://www.nseindia.com/api/fiidiiTradeReact", {
      headers: { "User-Agent": UA, "Accept": "application/json", "Referer": "https://www.nseindia.com/reports/fii-dii", "Cookie": cookie }
    });
    if (!r.ok) { errors.push("NSE cash flows: HTTP " + r.status); return null; }
    const j = await r.json();
    const rows = Array.isArray(j) ? j : (j.data || []);
    const pick = re => rows.find(x => re.test(String(x.category || "")));
    const f = pick(/FII|FPI/i), d = pick(/DII/i);
    if (!f || !d) { errors.push("NSE cash flows: unexpected format"); return null; }
    const conv = x => ({ buy: num(x.buyValue), sell: num(x.sellValue), net: num(x.netValue) });
    return { date: String(f.date || d.date || ""), fii: conv(f), dii: conv(d) };
  } catch (e) { errors.push("NSE cash flows: " + e.message); return null; }
}

const COLS = { fil: "future index long", fis: "future index short", fsl: "future stock long", fss: "future stock short",
  icl: "option index call long", ipl: "option index put long", ics: "option index call short", ips: "option index put short" };

function parseOI(text) {
  const lines = text.split(/\r?\n/).map(l => l.split(",").map(x => x.trim().replace(/^"|"$/g, "")));
  const hi = lines.findIndex(l => /client type/i.test(l[0] || ""));
  if (hi < 0) return null;
  const head = lines[hi].map(h => h.toLowerCase().replace(/\s+/g, " ").trim());
  const P = {};
  for (const l of lines.slice(hi + 1)) {
    const name = (l[0] || "").trim(); if (!name || /total/i.test(name)) continue;
    const key = /^fii|fpi/i.test(name) ? "FII" : /^dii/i.test(name) ? "DII" : /^pro/i.test(name) ? "Pro" : /^client/i.test(name) ? "Client" : null;
    if (!key) continue;
    const o = {};
    for (const [k, h] of Object.entries(COLS)) { const i = head.indexOf(h); o[k] = i >= 0 ? num(l[i]) : null; }
    P[key] = o;
  }
  return Object.keys(P).length ? P : null;
}

async function oneOI(d) {
  const dd = String(d.getUTCDate()).padStart(2, "0"), mm = String(d.getUTCMonth() + 1).padStart(2, "0"), yy = d.getUTCFullYear();
  const file = `fao_participant_oi_${dd}${mm}${yy}.csv`;
  for (const host of ["https://nsearchives.nseindia.com/content/nsccl/", "https://archives.nseindia.com/content/nsccl/"]) {
    try {
      const r = await fetch(host + file, { headers: { "User-Agent": UA, "Referer": "https://www.nseindia.com/" } });
      if (!r.ok) continue;
      const P = parseOI(await r.text());
      if (P) return { date: `${dd}-${MON[d.getUTCMonth()]}-${yy}`, P };
    } catch (e) { /* try next host */ }
  }
  return null;
}

async function participantOI(want, errors) {
  // walk back over weekdays in IST
  const ist = new Date(Date.now() + 19800000);
  let d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  const days = [];
  while (days.length < want + 8) { const w = d.getUTCDay(); if (w > 0 && w < 6) days.push(new Date(d)); d = new Date(d.getTime() - 86400000); }
  const out = [];
  for (let i = 0; i < days.length && out.length < want; i += 8) {
    const got = await Promise.all(days.slice(i, i + 8).map(oneOI));
    for (const g of got) if (g && out.length < want) out.push(g);
  }
  if (!out.length) errors.push("NSE participant OI: no files reachable");
  return out; // newest first
}

module.exports = async (req, res) => {
  const errors = [];
  const [cash, oi] = await Promise.all([cashFlows(errors), participantOI(20, errors)]);
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).json({ asof: Math.floor(Date.now() / 1000), source: "NSE", cash, oi, errors });
};
