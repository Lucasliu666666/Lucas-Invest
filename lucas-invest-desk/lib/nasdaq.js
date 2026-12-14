// Nasdaq 数据：分析师预期、内部人、机构持股、空头、期权链、财经日历
const { getJSON } = require('./http');
const { cached, pool } = require('./cache');
const { num, iso, N } = require('./market');
const clean = s => String(s == null ? '' : s).replace(/&nbsp;/g, ' ').replace(/&lt;.*?&gt;/g, ' ').replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function profile(symbol) {
  symbol = symbol.toUpperCase();
  return cached('prof:' + symbol, 10 * 60e3, async () => {
    const q = p => getJSON(N + p).then(j => j.data).catch(() => null);
    const [sum, tp, rat, mom, peg, surp, ed, ins, inst, si] = await Promise.all([
      q(`/quote/${symbol}/summary?assetclass=stocks`), q(`/analyst/${symbol}/targetprice`), q(`/analyst/${symbol}/ratings`), q(`/analyst/${symbol}/estimate-momentum`), q(`/analyst/${symbol}/peg-ratio`),
      q(`/company/${symbol}/earnings-surprise`), q(`/analyst/${symbol}/earnings-date`), q(`/company/${symbol}/insider-trades?limit=100&type=ALL&sortColumn=lastDate&sortOrder=DESC`), q(`/company/${symbol}/institutional-holdings?limit=5&type=TOTAL`), q(`/quote/${symbol}/short-interest?assetclass=stocks`)]);
    const o = { symbol, source: 'Nasdaq（分析师数据由 Zacks 提供）', fetchedAt: new Date().toISOString() };
    const sd = sum && sum.summaryData;
    const v = k => sd && sd[k] && sd[k].value;
    if (sd) Object.assign(o, { sector: v('Sector'), industry: v('Industry'), marketCap: num(v('MarketCap')), dividendYield: num(v('Yield')), annualDividend: num(v('AnnualizedDividend')), exDividend: v('ExDividendDate') });
    const co = tp && tp.consensusOverview;
    if (co && co.priceTarget) o.target = { mean: co.priceTarget, low: co.lowPriceTarget, high: co.highPriceTarget, buy: co.buy, hold: co.hold, sell: co.sell };
    if (rat && rat.meanRatingType) o.rating = { mean: rat.meanRatingType, summary: rat.ratingsSummary };
    if (mom && mom.changeInConsensus) {
      const c = mom.changeInConsensus, e = mom.estimatesChanged || {}, cv = x => x && x.changeValue;
      o.revisions = { qtrNow: c.currentData && c.currentData.qtrMean, qtrMonthAgo: c.monthData && c.monthData.qtrMean, yrNow: c.currentData && c.currentData.yrMean, yrMonthAgo: c.monthData && c.monthData.yrMean, yrUp: cv(e.yearDataUp), yrDown: cv(e.yearDataDown), qtrUp: cv(e.quarterDataUp), qtrDown: cv(e.quarterDataDown), fy: c.fiscalYearEndText, fq: c.fiscalQtrEndText };
    }
    if (peg) {
      o.forwardPeg = peg.pegr && num(peg.pegr.pegValue);
      o.peChart = peg.per && peg.per.peRatioChart;
      o.growthChart = peg.gr && peg.gr.peGrowthChart && peg.gr.peGrowthChart.filter(x => x.z === 'Growth');
    }
    if (surp && surp.earningsSurpriseTable && surp.earningsSurpriseTable.rows) o.surprises = surp.earningsSurpriseTable.rows.map(r => ({ quarter: r.fiscalQtrEnd, date: r.dateReported, eps: r.eps, est: num(r.consensusForecast), pct: num(r.percentageSurprise) }));
    if (ed && ed.announcement) {
      const m = ed.announcement.match(/:\s*(.+)$/); o.nextEarnings = m ? m[1].trim() : null;
      const d = o.nextEarnings && new Date(o.nextEarnings + ' UTC');
      if (d && !isNaN(d)) { o.nextEarningsISO = iso(d); o.nextEarningsDays = Math.round((d - new Date(iso(new Date()))) / 864e5); }
      o.nextEarningsEstimated = /estimated|algorithm/.test(ed.reportText || '');
    }
    if (ins && ins.numberOfTrades && ins.numberOfTrades.rows) {
      const t = ins.numberOfTrades.rows, s = (ins.numberOfSharesTraded && ins.numberOfSharesTraded.rows) || [];
      const f = (rows, key) => rows.find(r => r.insiderTrade.includes(key)) || {};
      const tx = (ins.transactionTable && ins.transactionTable.table && ins.transactionTable.table.rows) || [];
      o.insider = { buys3m: num(f(t, 'Open Market Buys').months3), sells3m: num(f(t, 'Sells').months3), buys12m: num(f(t, 'Open Market Buys').months12), sells12m: num(f(t, 'Sells').months12), net3m: num(f(s, 'Net Activity').months3), net12m: num(f(s, 'Net Activity').months12),
        recent: tx.map(r => ({ name: r.insider, role: r.relation, date: r.lastDate, type: r.transactionType, shares: num(r.sharesTraded), price: num(r.lastPrice) })) };
      // Nasdaq 汇总里的“Open Market Buys”实际包含股权激励等非公开取得，这里用逐笔记录重新统计真正的公开市场买卖
      const cut = Date.now() - 92 * 864e5, when = r => { const m = String(r.date || '').match(/(\d+)\/(\d+)\/(\d+)/); return m ? Date.UTC(+m[3], +m[1] - 1, +m[2]) : NaN; };
      const rec = o.insider.recent, oldest = rec.length ? when(rec[rec.length - 1]) : NaN, covers = rec.length > 0 && (oldest < cut || rec.length < 100);
      o.insider.acq3m = o.insider.buys3m; o.insider.disp3m = o.insider.sells3m;
      if (covers || (o.insider.acq3m === 0 && o.insider.disp3m === 0)) {
        const in3 = rec.filter(r => when(r) >= cut);
        o.insider.buys3m = in3.filter(r => /^Buy$/i.test(r.type)).length; o.insider.sells3m = in3.filter(r => /Sell/i.test(r.type)).length;
      } else { o.insider.buys3m = null; o.insider.sells3m = null; }
    }
    if (inst && inst.ownershipSummary) {
      const a = (inst.activePositions && inst.activePositions.rows) || [];
      const g = k => { const r = a.find(x => x.positions.startsWith(k)); return r ? num(r.shares) : null; };
      o.institutional = { pct: num(inst.ownershipSummary.SharesOutstandingPCT.value), increased: g('Increased'), decreased: g('Decreased') };
    }
    const sr = si && si.shortInterestTable && si.shortInterestTable.rows && si.shortInterestTable.rows[0];
    if (sr) o.short = { date: sr.settlementDate, shares: num(sr.interest), daysToCover: sr.daysToCover };
    return o;
  });
}

function options(symbol) {
  symbol = symbol.toUpperCase();
  return cached('opt:' + symbol, 5 * 60e3, async () => {
    const from = iso(new Date()), to = iso(new Date(Date.now() + 45 * 864e5)); let rows = null, last = '';
    for (const ac of ['stocks', 'etf']) {
      try {
        const j = await getJSON(`${N}/quote/${symbol}/option-chain?assetclass=${ac}&limit=3000&fromdate=${from}&todate=${to}&excode=oprac&callput=callput&money=all&type=all`, { timeout: 20000 });
        if (j.data && j.data.table && j.data.table.rows) { rows = j.data.table.rows; last = j.data.lastTrade || ''; break; }
      } catch (e) { }
    }
    if (!rows) throw new Error('暂无期权数据');
    let cv = 0, pv = 0, coi = 0, poi = 0, group = ''; const list = [];
    for (const r of rows) {
      if (r.expirygroup) { group = r.expirygroup; continue; }
      const strike = num(r.strike); if (strike == null) continue;
      for (const [side, cn] of [['c', '看涨'], ['p', '看跌']]) {
        const v = num(r[side + '_Volume']) || 0, oi = num(r[side + '_Openinterest']) || 0, px = num(r[side + '_Last']);
        if (side === 'c') { cv += v; coi += oi; } else { pv += v; poi += oi; }
        if (v >= 500) list.push({ expiry: group, side: cn, strike, volume: v, oi, last: px, ratio: oi ? v / oi : null, premium: px ? v * px * 100 : null });
      }
    }
    const unusual = list.filter(x => x.ratio == null || x.ratio >= 2).sort((a, b) => (b.premium || 0) - (a.premium || 0)).slice(0, 8);
    return { symbol, callVolume: cv, putVolume: pv, pcVolume: cv ? pv / cv : null, callOI: coi, putOI: poi, pcOI: coi ? poi / coi : null, unusual, note: last.replace('LAST TRADE: ', '标的最新成交 '), window: '未来45天内到期的合约', source: 'Nasdaq 期权链（延迟行情）', fetchedAt: new Date().toISOString() };
  });
}

const nextWeekdays = n => {
  const out = []; const d = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T00:00:00Z');
  while (out.length < n) { if (d.getUTCDay() % 6 !== 0) out.push(iso(d)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
function calendar() {
  return cached('calendar', 20 * 60e3, async () => {
    const days = nextWeekdays(5);
    const KEY = /CPI|PPI|PCE|Nonfarm|Payroll|Unemployment|Jobless|Retail Sales|ISM|PMI|JOLT|Consumer (Confidence|Sentiment)|GDP|Fed |FOMC|Housing Starts|Home Sales|Durable|Auction|Industrial Production|Empire|Philadelphia|Michigan/i;
    const MAJOR = /CPI|PPI|PCE|Nonfarm|Payroll|FOMC|Fed Interest|GDP|Retail Sales|ISM/i;
    const econ = (await pool(days, 3, async d => {
      const j = await getJSON(`${N}/calendar/economicevents?date=${d}`);
      return ((j.data && j.data.rows) || []).filter(r => r.country === 'United States' && KEY.test(r.eventName)).map(r => ({ date: d, timeGMT: r.gmt, event: clean(r.eventName), actual: clean(r.actual), consensus: clean(r.consensus), previous: clean(r.previous), major: MAJOR.test(r.eventName) }));
    })).flatMap(x => Array.isArray(x) ? x : []);
    const earn = (await pool(days.slice(0, 4), 3, async d => {
      const j = await getJSON(`${N}/calendar/earnings?date=${d}`);
      return ((j.data && j.data.rows) || []).map(r => ({ date: d, symbol: r.symbol, name: r.name, marketCap: num(r.marketCap), when: /after/.test(r.time) ? '盘后' : /pre/.test(r.time) ? '盘前' : '时间未定', epsForecast: r.epsForecast || '', lastYearEPS: r.lastYearEPS }));
    })).flatMap(x => Array.isArray(x) ? x : []);
    earn.sort((a, b) => a.date === b.date ? (b.marketCap || 0) - (a.marketCap || 0) : a.date < b.date ? -1 : 1);
    return { econ, earnings: earn, days, source: 'Nasdaq 财经日历', fetchedAt: new Date().toISOString() };
  });
}
module.exports = { profile, options, calendar };
