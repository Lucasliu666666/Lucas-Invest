// 官方财报数据：SEC EDGAR（年报 XBRL 原始数据、公告列表）
const { getJSON } = require('./http');
const { cached } = require('./cache');
const { history } = require('./market');
const SEC_UA = process.env.SEC_UA || 'LucasInvestDesk/1.0 (personal research; contact: admin@lucas-desk.local)';
const sec = url => getJSON(url, { headers: { 'User-Agent': SEC_UA }, timeout: 30000 });

const tickers = () => cached('sec:tickers', 24 * 3600e3, async () => {
  const j = await sec('https://www.sec.gov/files/company_tickers.json'); const m = {};
  Object.values(j).forEach(x => { m[x.ticker.toUpperCase()] = { cik: String(x.cik_str).padStart(10, '0'), name: x.title }; });
  return m;
});
async function cikOf(symbol) {
  const m = await tickers(); const s = symbol.toUpperCase();
  const x = m[s] || m[s.replace('.', '-')];
  if (!x) throw new Error('SEC 未收录该代码');
  return x;
}

const CONCEPTS = {
  revenue: { tags: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'SalesRevenueGoodsNet', 'Revenue'], mode: 'max' },
  netIncome: { tags: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLossAttributableToOwnersOfParent'] },
  grossProfit: { tags: ['GrossProfit'] },
  costOfRevenue: { tags: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold', 'CostOfSales'] },
  ocf: { tags: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations', 'CashFlowsFromUsedInOperatingActivities'] },
  capex: { tags: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets', 'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', 'PaymentsToAcquireOtherPropertyPlantAndEquipment'] },
  dividendsPaid: { tags: ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock', 'PaymentsOfOrdinaryDividends', 'DividendsPaidClassifiedAsFinancingActivities'] },
  buybacks: { tags: ['PaymentsForRepurchaseOfCommonStock', 'PaymentsToAcquireOrRedeemEntitysShares'] },
  epsDiluted: { tags: ['EarningsPerShareDiluted', 'DilutedEarningsLossPerShare'], unit: 'perShare' },
  longTermDebt: { tags: ['LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations', 'NoncurrentPortionOfNoncurrentBorrowings'], instant: true },
  retainedEarnings: { tags: ['RetainedEarningsAccumulatedDeficit', 'RetainedEarnings'], instant: true },
  equity: { tags: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'EquityAttributableToOwnersOfParent', 'Equity'], instant: true },
  assets: { tags: ['Assets'], instant: true },
  liabilities: { tags: ['Liabilities'], instant: true },
};
const ANNUAL = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A']);
function extract(facts, def, currency) {
  const out = {};
  for (const tax of ['us-gaap', 'ifrs-full']) for (const tag of def.tags) {
    const node = facts[tax] && facts[tax][tag]; if (!node) continue;
    const unitKey = def.unit === 'perShare' ? Object.keys(node.units).find(u => u.startsWith(currency + '/')) : (node.units[currency] ? currency : null);
    if (!unitKey) continue;
    const best = {};
    for (const f of node.units[unitKey]) {
      if (!ANNUAL.has(f.form)) continue;
      if (def.instant) { if (f.start) continue; }
      else { if (!f.start) continue; const days = (new Date(f.end) - new Date(f.start)) / 864e5; if (days < 340 || days > 380) continue; }
      if (!best[f.end] || f.filed > best[f.end].filed) best[f.end] = f;
    }
    for (const [end, f] of Object.entries(best)) {
      if (!(end in out)) out[end] = { val: f.val, filed: f.filed };
      else if (def.mode === 'max' && f.val > out[end].val) out[end] = { val: f.val, filed: f.filed };
    }
  }
  return out;
}
const cagr = (a, b, n) => (a > 0 && b > 0 && n > 0) ? (Math.pow(b / a, 1 / n) - 1) * 100 : null;

function fundamentals(symbol) {
  symbol = symbol.toUpperCase();
  return cached('fund:' + symbol, 6 * 3600e3, async () => {
    const { cik, name } = await cikOf(symbol);
    const j = await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
    const facts = j.facts || {};
    const probe = (facts['us-gaap'] && (facts['us-gaap'].NetIncomeLoss || facts['us-gaap'].Assets)) || (facts['ifrs-full'] && (facts['ifrs-full'].ProfitLoss || facts['ifrs-full'].Assets));
    if (!probe) throw new Error('SEC 无结构化年报数据');
    const units = Object.keys(probe.units), currency = units.includes('USD') ? 'USD' : units[0];
    const S = {}; for (const [k, def] of Object.entries(CONCEPTS)) S[k] = extract(facts, def, currency);
    const ends = Object.keys(S.netIncome).sort().slice(-10);
    if (!ends.length) throw new Error('SEC 无年度净利润数据');
    let splits = []; try { splits = (await history(symbol, '10y')).splits; } catch (e) { splits = null; }
    const years = ends.map(end => {
      const g = k => S[k][end] ? S[k][end].val : null;
      const y = { end, fy: (end.slice(5, 7) === '01' && +end.slice(8) <= 7) ? String(+end.slice(0, 4) - 1) : end.slice(0, 4), revenue: g('revenue'), netIncome: g('netIncome'), grossProfit: g('grossProfit'), ocf: g('ocf'), capex: g('capex'), dividendsPaid: g('dividendsPaid'), buybacks: g('buybacks'), longTermDebt: g('longTermDebt'), retainedEarnings: g('retainedEarnings'), equity: g('equity'), assets: g('assets'), liabilities: g('liabilities') };
      if (y.grossProfit == null && y.revenue != null && g('costOfRevenue') != null) y.grossProfit = y.revenue - g('costOfRevenue');
      if (y.liabilities == null && y.assets != null && y.equity != null) y.liabilities = y.assets - y.equity;
      const e = S.epsDiluted[end];
      if (e && splits) { let f = 1; splits.forEach(s => { if (s.date > e.filed) f *= s.ratio; }); y.eps = e.val / f; } else y.eps = e ? e.val : null;
      y.fcf = y.ocf != null && y.capex != null ? y.ocf - y.capex : null;
      const r = (a, b) => (a != null && b) ? a / b * 100 : null;
      y.grossMargin = r(y.grossProfit, y.revenue); y.netMargin = r(y.netIncome, y.revenue); y.roe = y.equity > 0 ? r(y.netIncome, y.equity) : null;
      y.debtRatio = r(y.liabilities, y.assets); y.capexToNI = y.netIncome > 0 ? r(y.capex, y.netIncome) : null; y.ocfToNI = y.netIncome > 0 && y.ocf != null ? y.ocf / y.netIncome : null;
      y.debtYears = y.longTermDebt != null && y.netIncome > 0 ? y.longTermDebt / y.netIncome : null;
      return y;
    });
    const L = years[years.length - 1], n = years.length, at = k => years[Math.max(0, n - 1 - k)];
    const span = k => Math.min(k, n - 1);
    const d = {
      niCagr5: cagr(at(5).netIncome, L.netIncome, span(5)), niCagr10: cagr(years[0].netIncome, L.netIncome, n - 1),
      revCagr5: cagr(at(5).revenue, L.revenue, span(5)), revCagr3: cagr(at(3).revenue, L.revenue, span(3)), revYoY: n > 1 && at(1).revenue ? (L.revenue / at(1).revenue - 1) * 100 : null,
      epsCagr5: cagr(at(5).eps, L.eps, span(5)), epsCagr3: cagr(at(3).eps, L.eps, span(3)), fcfCagr5: cagr(at(5).fcf, L.fcf, span(5)),
      niUpYears: years.slice(1).filter((y, i) => y.netIncome > years[i].netIncome).length, niYears: n - 1,
      epsUpYears5: years.slice(-6).filter((y, i, a) => i > 0 && y.eps != null && a[i - 1].eps != null && y.eps > a[i - 1].eps).length,
      ocfPositive5: years.slice(-5).every(y => y.ocf != null && y.ocf > 0),
      reGrowing: years.slice(-5).every((y, i, a) => i === 0 || (y.retainedEarnings != null && a[i - 1].retainedEarnings != null && y.retainedEarnings >= a[i - 1].retainedEarnings)),
      payout3: (() => { const a = years.slice(-3); const ni = a.reduce((s, y) => s + (y.netIncome || 0), 0), dv = a.reduce((s, y) => s + (y.dividendsPaid || 0), 0), bb = a.reduce((s, y) => s + (y.buybacks || 0), 0); return ni > 0 ? { dividend: dv / ni * 100, buyback: bb / ni * 100 } : null; })(),
    };
    return { symbol, name: j.entityName || name, cik, currency, years, latest: L, derived: d, epsSplitAdjusted: !!splits,
      source: 'SEC EDGAR（公司年报原始数据）', sourceUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-K`, asOf: `最近财年截至 ${L.end}` };
  });
}

const FORM_CN = { '8-K': '重大事件', '10-Q': '季报', '10-K': '年报', 'SC 13G': '大额持股', 'SC 13G/A': '大额持股（修订）', 'SC 13D': '举牌/主动持股', 'SC 13D/A': '举牌（修订）', 'SCHEDULE 13G': '大额持股', 'SCHEDULE 13G/A': '大额持股（修订）', 'SCHEDULE 13D': '举牌/主动持股', 'SCHEDULE 13D/A': '举牌（修订）', '6-K': '海外公司公告', '20-F': '年报（海外）', '40-F': '年报（加拿大）', 'S-1': '招股书', '424B4': '招股书定稿' };
const ITEM_CN = { '1.01': '签订重大协议', '1.02': '终止重大协议', '2.01': '完成收购或处置', '2.02': '公布业绩', '2.03': '新增重大债务', '2.05': '重组/裁员成本', '2.06': '资产减值', '3.01': '退市/不合规通知', '4.01': '更换会计师', '4.02': '此前财报不可依赖', '5.02': '高管/董事变动', '5.07': '股东大会表决', '7.01': '信息披露', '8.01': '其他重要事项', '9.01': '附件' };
function filings(symbol) {
  symbol = symbol.toUpperCase();
  return cached('fil:' + symbol, 15 * 60e3, async () => {
    const { cik } = await cikOf(symbol);
    const j = await sec(`https://data.sec.gov/submissions/CIK${cik}.json`), r = j.filings.recent, out = [];
    for (let i = 0; i < r.form.length && out.length < 14; i++) {
      const f = r.form[i]; if (!FORM_CN[f]) continue;
      const acc = r.accessionNumber[i].replace(/-/g, '');
      out.push({ form: f, formCn: FORM_CN[f], date: r.filingDate[i], items: (r.items[i] || '').split(',').filter(Boolean).map(x => ITEM_CN[x] || x).filter(x => x !== '附件'), url: `https://www.sec.gov/Archives/edgar/data/${parseInt(cik, 10)}/${acc}/${r.primaryDocument[i]}` });
    }
    return { symbol, items: out, source: 'SEC EDGAR', fetchedAt: new Date().toISOString() };
  });
}
module.exports = { fundamentals, filings };
