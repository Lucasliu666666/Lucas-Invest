// 纯计算：均线、RSI、ATR、关键价位
const sma = (a, n) => a.length >= n ? a.slice(-n).reduce((x, y) => x + y, 0) / n : null;
function rsi(c, n = 14) {
  if (c.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; d > 0 ? g += d : l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
function atr(h, l, c, n = 14) {
  if (c.length < n + 1) return null;
  const tr = []; for (let i = 1; i < c.length; i++) tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n;
  for (let i = n; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n;
  return a;
}
const pct = (a, b) => (a != null && b) ? (a / b - 1) * 100 : null;
function pivots(h, l, c, look = 120, w = 5) {
  const n = c.length, s = Math.max(w, n - look), hs = [], ls = [];
  for (let i = s; i < n - w; i++) {
    let isH = true, isL = true;
    for (let j = i - w; j <= i + w; j++) { if (h[j] > h[i]) isH = false; if (l[j] < l[i]) isL = false; }
    if (isH) hs.push(h[i]); if (isL) ls.push(l[i]);
  }
  const cluster = arr => { arr = arr.slice().sort((a, b) => a - b); const out = [];
    for (const v of arr) { const last = out[out.length - 1]; if (last && v / last.v - 1 < 0.015) { last.v = (last.v * last.n + v) / (last.n + 1); last.n++; } else out.push({ v, n: 1 }); }
    return out; };
  return { highs: cluster(hs), lows: cluster(ls) };
}
function tech(hist) {
  const { c, h, l, v, dates } = hist, n = c.length; if (n < 2) return null;
  const price = c[n - 1], prev = c[n - 2];
  const yr = Math.min(n, 252), hi52 = Math.max(...h.slice(-yr)), lo52 = Math.min(...l.slice(-yr));
  const ma20 = sma(c, 20), ma50 = sma(c, 50), ma100 = sma(c, 100), ma200 = sma(c, 200), r = rsi(c), a = atr(h, l, c);
  const pv = pivots(h, l, c);
  const levels = [];
  const add = (v, label, kind) => { if (v != null && isFinite(v)) levels.push({ price: v, label, kind }); };
  add(ma20, '20日均线', 'ma'); add(ma50, '50日均线', 'ma'); add(ma200, '200日均线', 'ma');
  add(hi52, '52周高点', 'range'); add(lo52, '52周低点', 'range');
  pv.highs.forEach(x => add(x.v, x.n > 1 ? `近半年多次受阻区（${x.n}次）` : '近半年波段高点', 'pivot'));
  pv.lows.forEach(x => add(x.v, x.n > 1 ? `近半年多次止跌区（${x.n}次）` : '近半年波段低点', 'pivot'));
  const sup = levels.filter(x => x.price < price * 0.998).sort((a, b) => b.price - a.price).slice(0, 4).map(x => Object.assign({}, x, { label: x.label.replace('波段高点', '前高（已突破，转为支撑）').replace('受阻区', '受阻区（已突破，转为支撑）') }));
  const res = levels.filter(x => x.price > price * 1.002).sort((a, b) => a.price - b.price).slice(0, 4).map(x => Object.assign({}, x, { label: x.label.replace('波段低点', '前低（已跌破，转为压力）').replace('止跌区', '止跌区（已跌破，转为压力）') }));
  let label = '需要观察';
  if (ma20 && ma50) {
    if (r != null && r >= 75) label = '短线过热';
    else if (ma200 && price < ma200) label = (r != null && r < 30) ? '超卖区' : (price > ma20 && price > ma50) ? '低位反弹' : '破位风险';
    else if (price > ma20 && ma20 > ma50 && (!ma200 || ma50 > ma200)) label = '继续强势';
    else if (price < ma50 && (!ma200 || price > ma200)) label = '回踩支撑';
    else if (price > ma50) label = '高位震荡';
  }
  const vol20 = sma(v.filter(x => x != null), 20);
  return { price, prev, chgPct: pct(price, prev), d5: n > 5 ? pct(price, c[n - 6]) : null, d21: n > 21 ? pct(price, c[n - 22]) : null,
    ytd: (() => { const y = dates[n - 1].slice(0, 4); const i = dates.findIndex(d => d.startsWith(y)); return i > 0 ? pct(price, c[i - 1]) : null; })(),
    dayHigh: h[n - 1], dayLow: l[n - 1], volume: v[n - 1], volRatio: vol20 ? v[n - 1] / vol20 : null,
    hi52, lo52, drawdown: pct(price, hi52), ma20, ma50, ma100, ma200, rsi: r, atr: a, supports: sup, resistances: res, label, asOf: dates[n - 1], bars: n };
}
module.exports = { sma, rsi, atr, pct, tech };
