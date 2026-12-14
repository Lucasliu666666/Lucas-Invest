// 行情类数据源：Yahoo Finance（主）→ Nasdaq / 腾讯证券（备）；美国财政部收益率；纽约联储 SOFR
const { getJSON, getText, get } = require('./http');
const { cached, pool } = require('./cache');
const calc = require('./calc');
const N = 'https://api.nasdaq.com/api';
const num = s => { if (s == null) return null; const v = parseFloat(String(s).replace(/[$,%\s]/g, '').replace(/^\((.*)\)$/, '-$1')); return isFinite(v) ? v : null; };
const iso = d => d.toISOString().slice(0, 10);
const etDate = ts => new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

async function yahooHistory(symbol, range = '1y', interval = '1d') {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&events=div,split`, { timeout: 12000 });
  const r = j.chart && j.chart.result && j.chart.result[0]; if (!r || !r.timestamp) throw new Error('yahoo empty');
  const q = r.indicators.quote[0], adj = r.indicators.adjclose && r.indicators.adjclose[0].adjclose;
  const o = { dates: [], o: [], h: [], l: [], c: [], v: [], adj: [] };
  r.timestamp.forEach((t, i) => { if (q.close[i] == null) return; o.dates.push(etDate(t)); o.o.push(q.open[i]); o.h.push(q.high[i]); o.l.push(q.low[i]); o.c.push(q.close[i]); o.v.push(q.volume[i] || 0); o.adj.push(adj ? adj[i] : q.close[i]); });
  const m = r.meta;
  return Object.assign(o, { symbol, name: m.longName || m.shortName || symbol, currency: m.currency, type: m.instrumentType,
    quoteTime: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
    dividends: Object.values((r.events && r.events.dividends) || {}).map(d => ({ date: etDate(d.date), amount: d.amount })).sort((a, b) => a.date < b.date ? -1 : 1),
    splits: Object.values((r.events && r.events.splits) || {}).map(s => ({ date: etDate(s.date), ratio: s.numerator / s.denominator })),
    source: 'Yahoo Finance' });
}
async function nasdaqHistory(symbol) {
  const to = new Date(), from = new Date(Date.now() - 400 * 864e5);
  for (const ac of ['stocks', 'etf']) {
    try {
      const j = await getJSON(`${N}/quote/${symbol}/historical?assetclass=${ac}&fromdate=${iso(from)}&todate=${iso(to)}&limit=9999`);
      const rows = j.data && j.data.tradesTable && j.data.tradesTable.rows; if (!rows || !rows.length) continue;
      const o = { dates: [], o: [], h: [], l: [], c: [], v: [], adj: [] };
      rows.slice().reverse().forEach(r => { const [m, d, y] = r.date.split('/'); o.dates.push(`${y}-${m}-${d}`); o.o.push(num(r.open)); o.h.push(num(r.high)); o.l.push(num(r.low)); o.c.push(num(r.close)); o.v.push(num(r.volume) || 0); o.adj.push(num(r.close)); });
      return Object.assign(o, { symbol, name: symbol, currency: 'USD', dividends: [], splits: [], quoteTime: null, source: 'Nasdaq' });
    } catch (e) { }
  }
  throw new Error('nasdaq history empty');
}
const TX = { '^GSPC': 'usINX', '^DJI': 'usDJI', '^IXIC': 'usIXIC', '^NDX': 'usNDX' };
async function tencentQuote(symbol) {
  const code = TX[symbol] || 'us' + symbol.replace('-', '.');
  const r = await get(`https://qt.gtimg.cn/q=${code}`);
  const t = new TextDecoder('gbk').decode(r.buf), m = t.match(/="([^"]*)"/); if (!m) throw new Error('tencent empty');
  const f = m[1].split('~'); if (f.length < 35 || !num(f[3])) throw new Error('tencent empty');
  return { symbol, name: f[46] || f[1], price: num(f[3]), prev: num(f[4]), chgPct: num(f[32]), dayHigh: num(f[33]), dayLow: num(f[34]), asOf: (f[30] || '').slice(0, 10), source: '腾讯证券' };
}
// 历史行情：Yahoo → Nasdaq
const history = (symbol, range = '1y') => cached(`h:${symbol}:${range}`, range === '1y' ? 60e3 : 30 * 60e3, async () => {
  try { return await yahooHistory(symbol, range, range === '10y' ? '1mo' : '1d'); }
  catch (e) { if (range !== '1y' || /[\^=]/.test(symbol)) throw e; return await nasdaqHistory(symbol); }
});
// 技术快照（含最新价）；全部失败时退到腾讯证券的纯报价
async function snapshot(symbol) {
  try {
    const h = await history(symbol); const t = calc.tech(h); if (!t) throw new Error('no bars');
    return Object.assign({ symbol, name: h.name, source: h.source, quoteTime: h.quoteTime, currency: h.currency }, t);
  } catch (e) {
    try { return await cached('tx:' + symbol, 30e3, () => tencentQuote(symbol)); }
    catch (e2) { return { symbol, error: '暂无可靠数据' }; }
  }
}
const snapshots = symbols => pool(symbols, 8, snapshot);

async function treasury() {
  return cached('treasury', 15 * 60e3, async () => {
    const load = async y => { const t = await getText(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`, { timeout: 20000 });
      const lines = t.trim().split(/\r?\n/), head = lines[0].split(',').map(s => s.replace(/"/g, '').trim());
      return lines.slice(1).map(l => { const c = l.split(','), o = {}; head.forEach((k, i) => o[k] = c[i]); const [m, d, yy] = o.Date.split('/'); o.date = `${yy}-${m}-${d}`; return o; }); };
    const y = new Date().getUTCFullYear(); let rows = await load(y);
    if (rows.length < 8) rows = rows.concat(await load(y - 1).catch(() => []));
    rows.sort((a, b) => a.date < b.date ? 1 : -1);
    const g = (i, k) => rows[i] ? num(rows[i][k]) : null, tenors = { m3: '3 Mo', y2: '2 Yr', y5: '5 Yr', y10: '10 Yr', y30: '30 Yr' }, out = { asOf: rows[0].date, prevDate: rows[1] && rows[1].date, source: '美国财政部（每日国债收益率曲线）', sourceUrl: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve' };
    for (const [k, col] of Object.entries(tenors)) out[k] = { now: g(0, col), prev: g(1, col), week: g(5, col), dBp: g(0, col) != null && g(1, col) != null ? Math.round((g(0, col) - g(1, col)) * 100) : null, wBp: g(0, col) != null && g(5, col) != null ? Math.round((g(0, col) - g(5, col)) * 100) : null };
    out.s2s10 = Math.round((out.y10.now - out.y2.now) * 100); out.s2s10prev = Math.round((out.y10.prev - out.y2.prev) * 100); out.s10s30 = Math.round((out.y30.now - out.y10.now) * 100);
    out.curve = ['1 Mo', '3 Mo', '6 Mo', '1 Yr', '2 Yr', '3 Yr', '5 Yr', '7 Yr', '10 Yr', '20 Yr', '30 Yr'].map(k => ({ tenor: k, now: g(0, k), week: g(5, k) }));
    out.hist10 = rows.slice(0, 60).reverse().map(r => ({ date: r.date, v: num(r['10 Yr']) }));
    return out;
  });
}
const sofr = () => cached('sofr', 60 * 60e3, async () => { const j = await getJSON('https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json'); const r = j.refRates[0]; return { rate: r.percentRate, asOf: r.effectiveDate, source: '纽约联储' }; });

const GROUPS = {
  indices: [['^DJI', '道琼斯'], ['^GSPC', '标普500'], ['^IXIC', '纳斯达克综合'], ['^NDX', '纳斯达克100'], ['^RUT', '罗素2000（小盘）'], ['^SOX', '费城半导体'], ['^VIX', 'VIX 恐慌指数']],
  assets: [['DX-Y.NYB', '美元指数'], ['GC=F', '黄金'], ['CL=F', 'WTI 原油'], ['BZ=F', '布伦特原油'], ['BTC-USD', '比特币'], ['ETH-USD', '以太坊']],
  sectors: [['XLK', '信息技术'], ['XLC', '通信服务'], ['XLY', '可选消费'], ['XLF', '金融'], ['XLI', '工业'], ['XLV', '医疗保健'], ['XLP', '必需消费'], ['XLE', '能源'], ['XLU', '公用事业'], ['XLB', '材料'], ['XLRE', '房地产']],
  styles: [['SPY', '标普500 ETF'], ['QQQ', '大盘成长'], ['RSP', '等权标普'], ['IWM', '小盘股'], ['IWO', '小盘成长'], ['IWN', '小盘价值'], ['VTV', '大盘价值'], ['SMH', '半导体'], ['IGV', '软件'], ['CIBR', '网络安全'], ['WCLD', '云计算'], ['BOTZ', 'AI / 自动化'], ['TLT', '20年+美债'], ['AGG', '美国综合债']],
};
async function overview() {
  return cached('overview', 45e3, async () => {
    const all = Object.values(GROUPS).flat(), snaps = await snapshots(all.map(x => x[0]));
    const by = {}; all.forEach((x, i) => by[x[0]] = Object.assign({ cn: x[1] }, snaps[i]));
    const out = {}; for (const [g, list] of Object.entries(GROUPS)) out[g] = list.map(x => by[x[0]]);
    const [t, s] = await Promise.all([treasury().catch(() => null), sofr().catch(() => null)]);
    out.rates = t; out.sofr = s; out.fetchedAt = new Date().toISOString();
    return out;
  });
}
module.exports = { history, snapshot, snapshots, treasury, overview, num, iso, N, GROUPS };
