// 新闻、科技热帖、筛选器、分红统计
const { getJSON, getText } = require('./http');
const { cached, pool } = require('./cache');
const { history, iso } = require('./market');
const { fundamentals } = require('./sec');
const clean = s => String(s == null ? '' : s).replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function news(symbol) {
  symbol = symbol.toUpperCase();
  return cached('news:' + symbol, 5 * 60e3, async () => {
    try {
      const x = await getText(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`);
      const items = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
        const g = t => { const r = m[1].match(new RegExp('<' + t + '>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</' + t + '>')); return r ? clean(r[1]) : ''; };
        const d = new Date(g('pubDate'));
        return { title: g('title'), url: g('link'), time: isNaN(d) ? null : d.toISOString(), publisher: 'Yahoo Finance' };
      }).filter(i => i.title);
      if (!items.length) throw new Error('empty');
      return { symbol, items: items.sort((a, b) => (a.time || '') < (b.time || '') ? 1 : -1).slice(0, 12), source: 'Yahoo Finance 新闻聚合' };
    } catch (e) {
      const j = await getJSON(`https://www.nasdaq.com/api/news/topic/articlebysymbol?q=${symbol.toLowerCase()}|STOCKS&offset=0&limit=12&fallback=true`);
      return { symbol, items: j.data.rows.map(r => ({ title: r.title, url: 'https://www.nasdaq.com' + r.url, time: null, ago: r.ago, publisher: r.publisher })), source: 'Nasdaq 新闻' };
    }
  });
}

function techNews() {
  return cached('hn', 10 * 60e3, async () => {
    const since = Math.floor(Date.now() / 1000) - 36 * 3600;
    const j = await getJSON(`https://hn.algolia.com/api/v1/search?tags=story&numericFilters=points%3E200,created_at_i%3E${since}&hitsPerPage=60`);
    const KEY = /\b(AI|A\.I\.|LLMs?|GPT|OpenAI|Anthropic|Claude|Gemini|DeepMind|Nvidia|GPUs?|models?|agents?|neural|transformer|inference|datacenters?|data centers?|cloud|Azure|AWS|Microsoft|Google|Apple|Meta|Tesla|SpaceX|Starlink|Palantir|Coinbase|robots?|chips?|semiconductors?|TSMC|IPO|xAI|Mistral|DeepSeek|Copilot|Cursor)\b/i;
    const items = j.hits.filter(h => KEY.test(h.title)).sort((a, b) => b.points - a.points).slice(0, 12).map(h => ({ title: h.title, points: h.points, comments: h.num_comments, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, discuss: `https://news.ycombinator.com/item?id=${h.objectID}`, time: h.created_at, ipo: /\bIPO\b|go(es|ing)? public|\bS-1\b/i.test(h.title) }));
    return { items, source: 'Hacker News（过去36小时、热度200分以上）', fetchedAt: new Date().toISOString() };
  });
}

const SCREENS = { day_losers: '今日跌幅居前', undervalued_large_caps: '低估值大盘股', undervalued_growth_stocks: '低估值成长股', aggressive_small_caps: '高成长小盘股', small_cap_gainers: '今日活跃小盘股', growth_technology_stocks: '成长型科技股' };
function screen(id) {
  if (!SCREENS[id]) return Promise.reject(new Error('未知筛选'));
  return cached('scr:' + id, 3 * 60e3, async () => {
    const j = await getJSON(`https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${id}&count=60`);
    const r = j.finance.result[0];
    const rows = r.quotes.map(q => ({ symbol: q.symbol, name: q.shortName || q.longName, price: q.regularMarketPrice, chgPct: q.regularMarketChangePercent, marketCap: q.marketCap, pe: q.trailingPE, forwardPE: q.forwardPE, pb: q.priceToBook, hi52: q.fiftyTwoWeekHigh, lo52: q.fiftyTwoWeekLow, fromHigh: q.fiftyTwoWeekHighChangePercent != null ? q.fiftyTwoWeekHighChangePercent * 100 : null, rating: q.averageAnalystRating, epsTTM: q.epsTrailingTwelveMonths, epsFwd: q.epsForward, volRatio: q.averageDailyVolume3Month ? q.regularMarketVolume / q.averageDailyVolume3Month : null, time: q.regularMarketTime ? new Date(q.regularMarketTime * 1000).toISOString() : null }));
    return { id, title: SCREENS[id], rows, source: 'Yahoo Finance 筛选器', fetchedAt: new Date().toISOString() };
  });
}

async function dividendStats(symbol) {
  const h = await history(symbol.toUpperCase(), '10y'); const n = h.c.length; if (n < 24) throw new Error('历史不足');
  const price = h.c[n - 1], yrs = (new Date(h.dates[n - 1]) - new Date(h.dates[0])) / (365.25 * 864e5);
  const byYear = {}; h.dividends.forEach(d => { const y = d.date.slice(0, 4); byYear[y] = (byYear[y] || 0) + d.amount; });
  const now = new Date(), cut = iso(new Date(now - 365 * 864e5)), ttm = h.dividends.filter(d => d.date > cut).reduce((s, d) => s + d.amount, 0);
  const full = Object.keys(byYear).sort().filter(y => +y < now.getUTCFullYear()), yA = full[Math.max(0, full.length - 6)], yB = full[full.length - 1];
  const g5 = yA && yB && yA !== yB && byYear[yA] > 0 ? (Math.pow(byYear[yB] / byYear[yA], 1 / (yB - yA)) - 1) * 100 : null;
  let streak = 0; for (let i = full.length - 1; i > 0; i--) { if (byYear[full[i]] > byYear[full[i - 1]] * 1.0001) streak++; else break; }
  return { symbol: symbol.toUpperCase(), name: h.name, price, yield: ttm / price * 100, ttmDividend: ttm, divGrowth5: g5, raisedYears: streak, windowYears: Math.max(0, full.length - 1), totalReturn: (h.adj[n - 1] / h.adj[0] - 1) * 100, annualized: (Math.pow(h.adj[n - 1] / h.adj[0], 1 / yrs) - 1) * 100, priceReturn: (h.c[n - 1] / h.c[0] - 1) * 100, years: yrs, asOf: h.dates[n - 1], source: h.source };
}
const dividends = symbols => cached('div:' + symbols.join(','), 30 * 60e3, () => pool(symbols, 4, async s => {
  try {
    const d = await dividendStats(s);
    try { const f = await fundamentals(s); const L = f.latest; d.payout = L.dividendsPaid != null && L.netIncome > 0 ? L.dividendsPaid / L.netIncome * 100 : null; d.fcfCover = L.dividendsPaid > 0 && L.fcf != null ? L.fcf / L.dividendsPaid : null; } catch (e) { }
    return d;
  } catch (e) { return { symbol: s, error: '暂无可靠数据' }; }
}));

module.exports = { news, techNews, screen, dividends, SCREENS };
