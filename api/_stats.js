// Shared: market statistics computed from Yahoo Finance daily prices (NSE).
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;
const symOk = s => /^[A-Z0-9&-]{2,20}$/.test(s);
async function daily(sym, range = "1y") {
  try {
    const y = sym.startsWith("^") ? sym : sym + ".NS";
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?range=${range}&interval=1d`, { headers: { "User-Agent": UA } });
    if (!r.ok) return null;
    const res = (await r.json())?.chart?.result?.[0]; if (!res) return null;
    const q = res.indicators?.quote?.[0] || {}, out = { t: [], o: [], h: [], l: [], c: [], v: [] };
    (res.timestamp || []).forEach((t, i) => { if (q.close?.[i] == null) return; out.t.push(t); out.o.push(q.open[i]); out.h.push(q.high[i] ?? q.close[i]); out.l.push(q.low[i] ?? q.close[i]); out.c.push(q.close[i]); out.v.push(q.volume?.[i] || 0); });
    return out.c.length > 20 ? out : null;
  } catch (e) { return null; }
}
const sma = (a, n) => a.length >= n ? a.slice(-n).reduce((x, y) => x + y, 0) / n : null;
function emaS(a, n) { const k = 2 / (n + 1), o = []; let e = a[0]; for (const x of a) { e = x * k + e * (1 - k); o.push(e); } return o; }
function rsi(c, n = 14) { if (c.length <= n) return null; let g = 0, l = 0; for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; d > 0 ? g += d : l -= d; } g /= n; l /= n;
  for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); }
const rets = c => c.slice(1).map((x, i) => x / c[i] - 1);
const std = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
function trendOf(closes) { if (closes.length < 11) return "Not enough data"; const m = sma(closes, 10), prev = sma(closes.slice(0, -3), 10), p = closes[closes.length - 1];
  return p > m && m > prev ? "Uptrend (above rising 10-period average)" : p < m && m < prev ? "Downtrend (below falling 10-period average)" : "Sideways"; }
function period(d, key) { const out = []; let cur = null; d.t.forEach((t, i) => { const k = key(new Date((t + 19800) * 1000)); if (k !== cur) { out.push(d.c[i]); cur = k; } else out[out.length - 1] = d.c[i]; }); return out; }
function one(d, nifty) {
  const c = d.c, n = c.length, p = c[n - 1], R = rets(c);
  const e12 = emaS(c, 12), e26 = emaS(c, 26), mac = e12.map((x, i) => x - e26[i]), sig = emaS(mac, 9);
  const m20 = sma(c, 20), sd20 = n >= 20 ? std(c.slice(-20)) : null;
  let peak = c[0], mdd = 0; for (const x of c.slice(-252)) { peak = Math.max(peak, x); mdd = Math.min(mdd, x / peak - 1); }
  let beta = null;
  if (nifty) { const nm = new Map(); nifty.t.forEach((t, i) => nm.set(Math.floor((t + 19800) / 86400), nifty.c[i])); const a = [], b = [];
    for (let i = Math.max(1, n - 252); i < n; i++) { const k0 = Math.floor((d.t[i - 1] + 19800) / 86400), k1 = Math.floor((d.t[i] + 19800) / 86400); if (nm.has(k0) && nm.has(k1)) { a.push(c[i] / c[i - 1] - 1); b.push(nm.get(k1) / nm.get(k0) - 1); } }
    if (a.length > 30) { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let cv = 0, vb = 0; a.forEach((x, i) => { cv += (x - ma) * (b[i] - mb); vb += (b[i] - mb) ** 2; }); beta = cv / vb; } }
  const y1 = c.slice(-252), hi = Math.max(...d.h.slice(-252)), lo = Math.min(...d.l.slice(-252));
  const piv = [], H = d.h, L = d.l; for (let i = Math.max(2, n - 250); i < n - 2; i++) { if (H[i] >= Math.max(H[i - 1], H[i - 2], H[i + 1], H[i + 2])) piv.push(H[i]); if (L[i] <= Math.min(L[i - 1], L[i - 2], L[i + 1], L[i + 2])) piv.push(L[i]); }
  const uniq = arr => arr.filter((x, i) => !arr.slice(0, i).some(y => Math.abs(y / x - 1) < 0.01));
  const sup = uniq(piv.filter(x => x < p).sort((a, b) => b - a)).slice(0, 3), res = uniq(piv.filter(x => x > p).sort((a, b) => a - b)).slice(0, 3);
  const adv = sma(c.slice(-20).map((x, i) => x * d.v.slice(-20)[i]), 20);
  return { price: r2(p), vol: r2(std(R.slice(-252)) * Math.sqrt(252) * 100), beta: r2(beta), mdd: r2(mdd * 100), adv: adv ? r2(adv / 1e7) : null,
    rsi: r2(rsi(c.slice(-300))), macd: r2(mac[n - 1]), macdSignal: r2(sig[n - 1]),
    bbUpper: m20 ? r2(m20 + 2 * sd20) : null, bbMid: r2(m20), bbLower: m20 ? r2(m20 - 2 * sd20) : null,
    sma20: r2(sma(c, 20)), sma50: r2(sma(c, 50)), sma100: r2(sma(c, 100)), sma200: r2(sma(c, 200)), hi52: r2(hi), lo52: r2(lo),
    r1y: r2((p / y1[0] - 1) * 100), volRatio: sma(d.v, 100) ? r2(sma(d.v, 20) / sma(d.v, 100)) : null,
    wTrend: trendOf(period(d, dt => { const x = new Date(dt); x.setUTCDate(x.getUTCDate() - x.getUTCDay()); return x.toISOString().slice(0, 10); })),
    mTrend: trendOf(period(d, dt => dt.toISOString().slice(0, 7))),
    fib: [23.6, 38.2, 50, 61.8, 78.6].map(f => [f, r2(hi - (hi - lo) * f / 100)]), supports: sup.map(r2), resistances: res.map(r2) };
}
function corr(series) {
  const keys = Object.keys(series), maps = keys.map(k => { const m = new Map(), d = series[k]; for (let i = 1; i < d.c.length; i++) m.set(Math.floor((d.t[i] + 19800) / 86400), d.c[i] / d.c[i - 1] - 1); return m; });
  return keys.map((_, i) => keys.map((_, j) => { if (i === j) return 1; const a = [], b = []; for (const [k, v] of maps[i]) if (maps[j].has(k)) { a.push(v); b.push(maps[j].get(k)); }
    if (a.length < 30) return null; const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let cv = 0, va = 0, vb = 0;
    a.forEach((x, k) => { cv += (x - ma) * (b[k] - mb); va += (x - ma) ** 2; vb += (b[k] - mb) ** 2; }); return r2(cv / Math.sqrt(va * vb)); }));
}
const MN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], DN = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function season(d, years) {
  const cut = d.t[d.t.length - 1] - years * 365.25 * 86400, idx = d.t.map((t, i) => i).filter(i => d.t[i] >= cut);
  const mc = new Map(); for (const i of idx) { const dt = new Date((d.t[i] + 19800) * 1000); mc.set(dt.getUTCFullYear() * 12 + dt.getUTCMonth(), d.c[i]); }
  const ks = [...mc.keys()].sort((a, b) => a - b), byM = MN.map(() => []);
  for (let i = 1; i < ks.length; i++) if (ks[i] === ks[i - 1] + 1) byM[ks[i] % 12].push((mc.get(ks[i]) / mc.get(ks[i - 1]) - 1) * 100);
  const byD = DN.map(() => []); for (let k = 1; k < idx.length; k++) { const i = idx[k]; byD[new Date((d.t[i] + 19800) * 1000).getUTCDay()].push((d.c[i] / d.c[i - 1] - 1) * 100); }
  const S = a => ({ n: a.length, avg: a.length ? r2(a.reduce((x, y) => x + y, 0) / a.length) : null, win: a.length ? r2(a.filter(x => x > 0).length / a.length * 100) : null });
  return { years, months: byM.map((a, i) => ({ m: MN[i], ...S(a), up: a.filter(x => x > 0).length, best: a.length ? r2(Math.max(...a)) : null, worst: a.length ? r2(Math.min(...a)) : null })),
    dow: [1, 2, 3, 4, 5].map(i => ({ d: DN[i], ...S(byD[i]), avg: byD[i].length ? Math.round(byD[i].reduce((x, y) => x + y, 0) / byD[i].length * 1000) / 1000 : null })) };
}
function parseHold(s) { return String(s || "").split(/\n|;/).map(l => { const m = l.trim().match(/^([A-Za-z0-9&.\- ]+?)[\s,:=]+(\d+(?:\.\d+)?)\s*%?$/); return m ? m[1].trim().toUpperCase() : null; }).filter(x => x && symOk(x)); }
async function statsFor(tool, v) {
  if (!tool.stats) return null;
  if (tool.stats === "multi") {
    const ks = [...new Set(parseHold(v[tool.statsField]))].slice(0, 15); if (!ks.length) return null;
    const [nifty, ...ds] = await Promise.all([daily("^NSEI"), ...ks.map(k => daily(k))]);
    const series = {}, per = {}; ks.forEach((k, i) => { if (ds[i]) { series[k] = ds[i]; per[k] = one(ds[i], nifty); } });
    const tk = Object.keys(series); if (!tk.length) return null;
    return { tickers: tk, per, corr: corr(series) };
  }
  const sym = String(v[tool.statsField] || "").trim().toUpperCase(); if (!symOk(sym)) return null;
  if (tool.stats === "pattern") { const yrs = parseInt(v.period) || 5; const d = await daily(sym, yrs > 5 ? "10y" : yrs > 1 ? "5y" : "1y"); const nifty = await daily("^NSEI"); if (!d) return null;
    return { tickers: [sym], per: { [sym]: one(d, nifty) }, season: season(d, yrs) }; }
  const [d, nifty] = await Promise.all([daily(sym), daily("^NSEI")]); if (!d) return null;
  return { tickers: [sym], per: { [sym]: one(d, nifty) } };
}
async function lastPrice(sym) { const d = await daily(String(sym || "").toUpperCase(), "5d"); return d ? { price: r2(d.c[d.c.length - 1]), date: new Date((d.t[d.t.length - 1] + 19800) * 1000).toISOString().slice(0, 10) } : null; }
module.exports = { statsFor, lastPrice, daily, one, corr, season, symOk };
