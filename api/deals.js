// Vercel serverless function: NSE bulk & block deals (named large trades) and delivery % for F&O stocks.
// Bulk/block files update during and after the session; delivery % comes from the latest full bhavcopy.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const SYMBOLS = new Set("HDFCBANK ICICIBANK SBIN AXISBANK KOTAKBANK INDUSINDBK BANKBARODA PNB CANBK FEDERALBNK IDFCFIRSTB AUBANK BANDHANBNK TCS INFY WIPRO HCLTECH TECHM LTIM MPHASIS COFORGE PERSISTENT OFSS MARUTI M&M BAJAJ-AUTO HEROMOTOCO EICHERMOT TVSMOTOR ASHOKLEY BHARATFORG MOTHERSON RELIANCE ONGC BPCL IOC GAIL NTPC POWERGRID TATAPOWER ADANIGREEN ADANIENT COALINDIA TATASTEEL JSWSTEEL HINDALCO VEDL SAIL NMDC JINDALSTEL NATIONALUM HINDUNILVR ITC NESTLEIND BRITANNIA DABUR MARICO GODREJCP TATACONSUM COLPAL UNITDSPR SUNPHARMA DRREDDY CIPLA DIVISLAB LUPIN AUROPHARMA ZYDUSLIFE APOLLOHOSP BIOCON BAJFINANCE BAJAJFINSV SHRIRAMFIN CHOLAFIN MUTHOOTFIN SBILIFE HDFCLIFE ICICIPRULI LICHSGFIN RECLTD PFC JIOFIN LT BEL HAL SIEMENS ABB BHEL ULTRACEMCO GRASIM AMBUJACEM DLF GODREJPROP ADANIPORTS TITAN ASIANPAINT PIDILITIND TRENT DMART BHARTIARTL IDEA INDIGO ETERNAL PAYTM NAUKRI DIXON POLYCAB HAVELLS VOLTAS".split(" "));
const HOSTS = ["https://nsearchives.nseindia.com", "https://archives.nseindia.com"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const num = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : null; };

function csv(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur.trim()); cur = ""; }
    else if (ch === "\n") { row.push(cur.trim()); rows.push(row); row = []; cur = ""; }
    else if (ch !== "\r") cur += ch;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows.filter(r => r.some(c => c));
}

async function get(path) {
  for (const h of HOSTS) {
    try {
      const r = await fetch(h + path, { headers: { "User-Agent": UA, "Referer": "https://www.nseindia.com/" } });
      if (r.ok) return await r.text();
    } catch (e) { /* next host */ }
  }
  return null;
}

async function deals(kind, errors) {
  const t = await get(`/content/equities/${kind.toLowerCase()}.csv`);
  if (!t) { errors.push(`NSE ${kind} deals: not reachable`); return []; }
  const rows = csv(t); if (rows.length < 2) return [];
  const h = rows[0].map(x => x.toLowerCase());
  const ix = k => h.findIndex(x => x.includes(k));
  const iS = ix("symbol"), iC = ix("client"), iB = ix("buy"), iQ = ix("quantity"), iP = ix("price"), iD = ix("date");
  return rows.slice(1).filter(r => SYMBOLS.has(r[iS])).map(r => ({
    sym: r[iS], client: r[iC], side: r[iB], qty: num(r[iQ]), price: num(r[iP]), date: r[iD], kind
  })).filter(d => d.qty && d.price);
}

async function delivery(errors) {
  const ist = new Date(Date.now() + 19800000);
  let d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  for (let tries = 0; tries < 8; tries++) {
    if (d.getUTCDay() > 0 && d.getUTCDay() < 6) {
      const dd = String(d.getUTCDate()).padStart(2, "0"), mm = String(d.getUTCMonth() + 1).padStart(2, "0");
      const t = await get(`/products/content/sec_bhavdata_full_${dd}${mm}${d.getUTCFullYear()}.csv`);
      if (t) {
        const rows = csv(t), h = rows[0].map(x => x.toUpperCase().trim());
        const iS = h.indexOf("SYMBOL"), iSe = h.indexOf("SERIES"), iD = h.indexOf("DELIV_PER");
        const out = {};
        for (const r of rows.slice(1)) if (SYMBOLS.has(r[iS]) && (r[iSe] || "").trim() === "EQ") { const v = num(r[iD]); if (v != null) out[r[iS]] = { d: v }; }
        return { date: `${dd}-${MON[d.getUTCMonth()]}-${d.getUTCFullYear()}`, out };
      }
    }
    d = new Date(d.getTime() - 86400000);
  }
  errors.push("NSE delivery data: not reachable");
  return { date: "", out: {} };
}

module.exports = async (req, res) => {
  const errors = [];
  const [bulk, block, dl] = await Promise.all([deals("Bulk", errors), deals("Block", errors), delivery(errors)]);
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).json({ asof: Math.floor(Date.now() / 1000), deals: [...block, ...bulk], delivery: dl.out, deliveryDate: dl.date, errors });
};
