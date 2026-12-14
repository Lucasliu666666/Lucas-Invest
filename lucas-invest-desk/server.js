#!/usr/bin/env node
// Lucas 美股投资工作台 —— 零依赖本地服务（Node.js 18+）
// 启动：node server.js    然后浏览器打开 http://localhost:8787
const http = require('http'), fs = require('fs'), path = require('path');
const market = require('./lib/market'), secLib = require('./lib/sec'), nq = require('./lib/nasdaq'), feeds = require('./lib/feeds');
const { getJSON, getText } = require('./lib/http');
const PORT = process.env.PORT || 8787, PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const symOK = s => /^[A-Za-z0-9.^=\-]{1,12}$/.test(s || '');
const list = s => String(s || '').split(',').map(x => x.trim().toUpperCase()).filter(symOK).slice(0, 40);
const safe = p => p.then(v => v).catch(e => ({ error: String(e.message || e) }));

const routes = {
  '/api/overview': () => market.overview(),
  '/api/snapshots': q => market.snapshots(list(q.symbols)),
  '/api/history': async q => { const h = await market.history(q.symbol.toUpperCase()); return { symbol: h.symbol, name: h.name, dates: h.dates, c: h.c, h: h.h, l: h.l, source: h.source }; },
  '/api/stock': async q => {
    const s = q.symbol.toUpperCase();
    const [snap, fund, prof] = await Promise.all([market.snapshot(s), safe(secLib.fundamentals(s)), safe(nq.profile(s))]);
    return { symbol: s, snap, fund, prof, rates: await safe(market.treasury()) };
  },
  '/api/brief': async q => {
    const s = q.symbol.toUpperCase();
    const [snap, prof, opt, nw] = await Promise.all([market.snapshot(s), safe(nq.profile(s)), safe(nq.options(s)), safe(feeds.news(s))]);
    return { symbol: s, snap, prof, opt, news: nw };
  },
  '/api/fundamentals': q => secLib.fundamentals(q.symbol),
  '/api/filings': q => secLib.filings(q.symbol),
  '/api/profile': q => nq.profile(q.symbol),
  '/api/options': q => nq.options(q.symbol),
  '/api/news': q => feeds.news(q.symbol),
  '/api/calendar': () => nq.calendar(),
  '/api/technews': () => feeds.techNews(),
  '/api/screen': q => feeds.screen(q.id),
  '/api/dividends': q => feeds.dividends(list(q.symbols).slice(0, 16)),
  '/api/watch': async q => {
    const syms = list(q.symbols).slice(0, 20), snaps = await market.snapshots(syms);
    const { pool } = require('./lib/cache');
    const extra = await pool(syms, 4, async s => { const [p, o] = await Promise.all([safe(nq.profile(s)), safe(nq.options(s))]); return { p, o }; });
    return snaps.map((s, i) => Object.assign({}, s, { supports: undefined, resistances: undefined, sup: s.supports && s.supports[0], res: s.resistances && s.resistances[0],
      nextEarnings: extra[i].p && extra[i].p.nextEarnings, nextEarningsDays: extra[i].p && extra[i].p.nextEarningsDays, insider: extra[i].p && extra[i].p.insider && { buys3m: extra[i].p.insider.buys3m, sells3m: extra[i].p.insider.sells3m, net3m: extra[i].p.insider.net3m },
      target: extra[i].p && extra[i].p.target && extra[i].p.target.mean, opt: extra[i].o && !extra[i].o.error ? { pc: extra[i].o.pcVolume, callVolume: extra[i].o.callVolume, putVolume: extra[i].o.putVolume, top: extra[i].o.unusual[0] || null, n: extra[i].o.unusual.length } : null }));
  },
  '/api/health': async () => {
    const t = async (name, use, fn) => { const s = Date.now(); try { await fn(); return { name, use, ok: true, ms: Date.now() - s }; } catch (e) { return { name, use, ok: false, ms: Date.now() - s, err: String(e.message || e) }; } };
    return { checkedAt: new Date().toISOString(), sources: await Promise.all([
      t('Yahoo Finance', '指数、个股、ETF、商品、加密货币行情与历史价格；筛选器；新闻', () => getJSON('https://query1.finance.yahoo.com/v8/finance/chart/SPY?range=1d&interval=1d')),
      t('Nasdaq', '分析师目标价与预期修正、内部人交易、机构持股、期权链、财报与经济日历；行情备用源', () => getJSON(market.N + '/quote/AAPL/info?assetclass=stocks')),
      t('SEC EDGAR', '十年年报财务数据、8-K/10-Q/13G 等公告（美国证监会官方）', () => getJSON('https://data.sec.gov/submissions/CIK0000320193.json', { headers: { 'User-Agent': process.env.SEC_UA || 'LucasInvestDesk/1.0 (personal research; contact: admin@lucas-desk.local)' } })),
      t('美国财政部', '每日国债收益率曲线（官方）', () => market.treasury()),
      t('纽约联储', 'SOFR 隔夜利率（官方）', () => getJSON('https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json')),
      t('腾讯证券', '行情兜底备用源（Yahoo 与 Nasdaq 都不可用时启用）', () => getText('https://qt.gtimg.cn/q=usAAPL')),
      t('Hacker News', '科技圈热帖', () => getJSON('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=1')),
    ]) };
  },
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), q = Object.fromEntries(u.searchParams);
  if (routes[u.pathname]) {
    try {
      if ('symbol' in q && !symOK(q.symbol)) throw new Error('代码格式不正确');
      if (['/api/stock', '/api/brief', '/api/fundamentals', '/api/filings', '/api/profile', '/api/options', '/api/news', '/api/history'].includes(u.pathname) && !q.symbol) throw new Error('缺少股票代码');
      const data = await routes[u.pathname](q);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: String(e.message || e) }));
    }
    return;
  }
  let f = path.normalize(path.join(PUB, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`\n  Lucas 美股投资工作台已启动： http://localhost:${PORT}\n  （保持此窗口开启；按 Ctrl+C 退出）\n`));
