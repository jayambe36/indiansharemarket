// Vercel serverless function: live 5-minute NSE candles for F&O stocks (no login, no API key).
// Source: Yahoo Finance chart API. Vercel's CDN caches the answer for 30 s, so Yahoo is hit
// at most about twice a minute no matter how many people open the site.
const SYMBOLS = "HDFCBANK ICICIBANK SBIN AXISBANK KOTAKBANK INDUSINDBK BANKBARODA PNB CANBK FEDERALBNK IDFCFIRSTB AUBANK BANDHANBNK TCS INFY WIPRO HCLTECH TECHM LTIM MPHASIS COFORGE PERSISTENT OFSS MARUTI M&M BAJAJ-AUTO HEROMOTOCO EICHERMOT TVSMOTOR ASHOKLEY BHARATFORG MOTHERSON RELIANCE ONGC BPCL IOC GAIL NTPC POWERGRID TATAPOWER ADANIGREEN ADANIENT COALINDIA TATASTEEL JSWSTEEL HINDALCO VEDL SAIL NMDC JINDALSTEL NATIONALUM HINDUNILVR ITC NESTLEIND BRITANNIA DABUR MARICO GODREJCP TATACONSUM COLPAL UNITDSPR SUNPHARMA DRREDDY CIPLA DIVISLAB LUPIN AUROPHARMA ZYDUSLIFE APOLLOHOSP BIOCON BAJFINANCE BAJAJFINSV SHRIRAMFIN CHOLAFIN MUTHOOTFIN SBILIFE HDFCLIFE ICICIPRULI LICHSGFIN RECLTD PFC JIOFIN LT BEL HAL SIEMENS ABB BHEL ULTRACEMCO GRASIM AMBUJACEM DLF GODREJPROP ADANIPORTS TITAN ASIANPAINT PIDILITIND TRENT DMART BHARTIARTL IDEA INDIGO ETERNAL PAYTM NAUKRI DIXON POLYCAB HAVELLS VOLTAS".split(" ");

async function one(sym) {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(sym + ".NS") + "?range=5d&interval=5m";
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!r.ok) return null;
    const j = await r.json();
    const res = j && j.chart && j.chart.result && j.chart.result[0];
    if (!res || !res.timestamp) return null;
    const q = (res.indicators && res.indicators.quote && res.indicators.quote[0]) || {};
    const rd = v => Math.round(v * 100) / 100;
    const rows = [];
    res.timestamp.forEach((t, i) => {
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
      if (o == null || h == null || l == null || c == null) return;
      rows.push([t, rd(o), rd(h), rd(l), rd(c), q.volume?.[i] || 0]);
    });
    return rows.length ? rows : null;
  } catch (e) {
    return null;
  }
}

module.exports = async (req, res) => {
  const data = {};
  const queue = SYMBOLS.slice();
  const worker = async () => {
    while (queue.length) {
      const s = queue.shift();
      const rows = await one(s);
      if (rows) data[s] = rows;
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
  res.status(200).json({ asof: Math.floor(Date.now() / 1000), source: "Yahoo Finance NSE", data });
};
