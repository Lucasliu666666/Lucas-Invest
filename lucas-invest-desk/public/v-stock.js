// 个股体检（一）：入口、概览、财报健康度
const Stock = {};
// 把接口返回整理成各页共用的指标
Stock.ctx = function (d) {
  const snap = d.snap || {}, fund = d.fund && !d.fund.error ? d.fund : null, prof = d.prof && !d.prof.error ? d.prof : {};
  const L = fund ? fund.latest : null, usd = fund && fund.currency === 'USD', price = snap.price, mcap = prof.marketCap || null;
  const c = { d, snap, fund, prof, L, usd, price, mcap, D: fund ? fund.derived : {} };
  c.stale = L ? (Date.now() - new Date(L.end)) / 864e5 > 500 : false;
  c.pe = usd && !c.stale && mcap && L && L.netIncome > 0 ? mcap / L.netIncome : null;
  c.shares = mcap && price ? mcap / price : null;
  c.fcfYield = usd && !c.stale && mcap && L && ok(L.fcf) ? L.fcf / mcap * 100 : null;
  c.upside = prof.target && price ? (prof.target.mean / price - 1) * 100 : null;
  c.growth = fund ? (ok(c.D.epsCagr5) ? c.D.epsCagr5 : c.D.niCagr5) : null;
  c.growthLabel = fund && ok(c.D.epsCagr5) ? '近5年每股收益年均增速' : '近5年净利润年均增速';
  c.peg = ok(c.pe) && ok(c.growth) && c.growth > 0 ? c.pe / c.growth : null;
  c.y10 = d.rates && !d.rates.error ? d.rates.y10.now : null;
  return c;
};
Stock.check = (pass, title, val, desc) => `<div class="check"><span>${pass == null ? '➖' : pass ? '✅' : '❌'}</span><span class="t">${title}</span><span class="val">${val}</span><span class="d">${desc}</span></div>`;
Stock.fundNote = c => !c.fund ? `<div class="note">美国证监会数据库里没有这只股票的结构化年报（常见于 ETF、刚上市的公司或部分海外公司），与财报有关的检查无法进行。</div>` :
  (c.stale ? `<div class="note">注意：能取到的最新结构化年报截至 ${c.L.end}，已不是最新财年。下面的历史数据仍可参考，但市盈率、现金流估值等需要用最新利润对比现价的指标不再计算，以免用旧利润得出错误结论。</div>` : '') + (!c.usd ? `<div class="note">这家公司的财报以 ${esc(c.fund.currency)} 计价，比率类指标照常计算；市盈率、估值等需要与美元市值对比的指标不计算，以免币种错配。</div>` : '');

App.views.stock = function (app, params) {
  const sym = (params.s || store.get('lastSym', 'AAPL')).toUpperCase();
  app.innerHTML = `<h1>个股体检</h1><p class="lead">输入美股代码，用公司十年年报和最新市场预期，从几个角度回答“这家公司怎么样、现在贵不贵”。</p>
  <div class="form"><input class="sym" id="sym" value="${esc(sym)}" placeholder="如 AAPL"><button class="go" id="symGo">开始体检</button><span class="mut sm">自选：${Watch.get().slice(0, 12).map(s => `<a href="#stock?s=${s}">${s}</a>`).join(' · ')}</span></div>
  <div id="sz"></div>${DISCLAIMER}`;
  const run = () => { const s = $('#sym').value.trim().toUpperCase(); if (s) go('stock', { s }); };
  $('#symGo').onclick = run; $('#sym').onkeydown = e => { if (e.key === 'Enter') run(); };
  if (!/^[A-Z0-9.\-]{1,8}$/.test(sym)) { $('#sz').innerHTML = '<div class="note">代码格式不正确。</div>'; return; }
  store.set('lastSym', sym);
  mount('#sz', async () => {
    const d = await api('/api/stock?symbol=' + sym), c = Stock.ctx(d);
    if (c.snap.error && !c.fund) return `<div class="note">没有找到 ${esc(sym)} 的行情和财报，请确认代码是否正确。</div>`;
    setTimeout(() => tabs($('#stabs'), [
      { id: 'ov', label: '概览', render: b => Stock.overview(b, c) },
      { id: 'fin', label: '财报健康度', render: b => Stock.health(b, c) },
      { id: 'gr', label: '成长性价比', render: b => Stock.growth(b, c) },
      { id: 'val', label: '值多少钱', render: b => Stock.value(b, c) },
      { id: 'news', label: '公告与新闻', render: b => Stock.news(b, c) },
      { id: 'peer', label: '同行对比', render: b => Stock.peers(b, c) },
    ], 'stock'), 0);
    const s = c.snap;
    return `<div class="card"><div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-end">
      <div><div class="mut sm">${esc(c.prof.sector || '')}${c.prof.industry ? ' · ' + esc(c.prof.industry) : ''}</div><div style="font-size:20px;font-weight:700">${esc(s.name || (c.fund && c.fund.name) || sym)} <span class="mut" style="font-weight:400">${sym}</span></div></div>
      <div style="text-align:right"><span style="font-size:26px;font-weight:700">${s.error ? '—' : F.usd(s.price)}</span> <span style="font-size:15px">${F.chg(s.chgPct)}</span><div class="mut sm">${s.error ? '行情暂无可靠数据' : '数据日 ' + esc(s.asOf) + ' · ' + esc(s.source)}</div></div></div></div><div id="stabs"></div>`;
  });
};

Stock.overview = function (b, c) {
  const s = c.snap, p = c.prof, t = p.target, r = p.revisions, ins = p.insider;
  const k = (k, v, sub) => `<div class="card kpi"><span class="k">${k}</span><span class="v">${v}</span><span class="s mut">${sub || '&nbsp;'}</span></div>`;
  const rev = r && ok(r.yrNow) && ok(r.yrMonthAgo) && r.yrMonthAgo ? (r.yrNow / r.yrMonthAgo - 1) * 100 : null;
  b.innerHTML = `<div class="grid g4" style="margin-bottom:14px">
    ${k('市值（美元）', F.big(c.mcap), c.pe ? '市盈率 ' + F.n(c.pe, 1) + ' 倍（按最近财年净利润）' : '市盈率不适用')}
    ${k('距52周高点', F.p(s.drawdown, 1), ok(s.hi52) ? `区间 ${F.n(s.lo52)} – ${F.n(s.hi52)}` : '')}
    ${k('分析师平均目标价', t ? F.usd(t.mean) : '—', t ? `较现价 ${F.p(c.upside, 1)}；最低 ${F.n(t.low, 0)} / 最高 ${F.n(t.high, 0)}` : '暂无可靠数据')}
    ${k('下次财报', p.nextEarnings ? esc(p.nextEarnings) : '—', p.nextEarnings ? (ok(p.nextEarningsDays) ? p.nextEarningsDays + ' 天后' : '') + (p.nextEarningsEstimated ? '（预估日期）' : '') : '暂无可靠数据')}</div>
  <div class="grid g2">
    <div class="card"><h2>近一年走势与位置</h2><div id="px">${loading()}</div>
      <table><tr><td>趋势状态</td><td class="n"><span class="tag">${s.label || '—'}</span></td></tr><tr><td>20 / 50 / 200 日均线</td><td class="n">${F.n(s.ma20)} / ${F.n(s.ma50)} / ${F.n(s.ma200)}</td></tr><tr><td>RSI(14)</td><td class="n">${F.n(s.rsi, 0)}</td></tr><tr><td>近5日 / 近1月 / 今年以来</td><td class="n">${F.chg(s.d5, 1)} / ${F.chg(s.d21, 1)} / ${F.chg(s.ytd, 1)}</td></tr></table>${src(s.source, s.asOf)}</div>
    <div class="card"><h2>市场怎么看它</h2><table>
      <tr><td>分析师评级分布</td><td class="n">${t ? `买入 ${t.buy} · 持有 ${t.hold} · 卖出 ${t.sell}` : '—'}</td></tr>
      <tr><td>本财年盈利预期（近一个月）</td><td class="n">${ok(rev) ? (Math.abs(rev) < 0.05 ? '基本不变' : F.chg(rev, 1)) + ` <span class="mut sm">上调 ${r.yrUp || 0} 家 / 下调 ${r.yrDown || 0} 家</span>` : '—'}</td></tr>
      <tr><td>最近四个季度业绩</td><td class="n">${p.surprises && p.surprises.length ? p.surprises.map(x => `<span class="tag ${x.pct > 0 ? 'ok' : x.pct < 0 ? 'bad' : ''}" title="${esc(x.quarter)} 实际 ${x.eps} / 预期 ${x.est}">${x.pct > 0 ? '超' : x.pct < 0 ? '逊' : '平'} ${F.n(Math.abs(x.pct), 1)}%</span>`).reverse().join(' ') : '—'}</td></tr>
      <tr><td>机构持股比例</td><td class="n">${p.institutional ? F.pc(p.institutional.pct) : '—'}</td></tr>
      <tr><td>内部人近3个月</td><td class="n">${ins && ok(ins.buys3m) ? `公开市场买入 ${ins.buys3m} 笔 · 卖出 ${ins.sells3m} 笔` : ins ? '<span class="mut sm">交易笔数过多，未逐笔统计</span>' : '—'}</td></tr>
      <tr><td>空头回补天数</td><td class="n">${p.short ? F.n(p.short.daysToCover, 1) + ' 天 <span class="mut sm">' + esc(p.short.date) + '</span>' : '—'}</td></tr>
      <tr><td>股息率</td><td class="n">${ok(p.dividendYield) ? F.pc(p.dividendYield, 2) : '—'}</td></tr></table>${src(p.source || 'Nasdaq', F.t(p.fetchedAt) + ' 获取')}</div></div>
  ${ins && ins.recent && ins.recent.length ? `<div class="card"><h2>最近的内部人交易</h2><div class="scroll"><table><tr><th>日期</th><th>姓名</th><th>身份</th><th>类型</th><th class="n">股数</th><th class="n">价格</th></tr>${ins.recent.slice(0, 8).map(x => `<tr><td class="mut">${esc(x.date)}</td><td>${esc(x.name)}</td><td>${esc(x.role)}</td><td>${/Buy/i.test(x.type) ? '<span class="tag ok">公开市场买入</span>' : /Automatic Sell/i.test(x.type) ? '<span class="tag">计划内卖出</span>' : /Sell/i.test(x.type) ? '<span class="tag warn">公开市场卖出</span>' : /Acquisition/i.test(x.type) ? '<span class="tag">非公开取得（多为股权激励）</span>' : /Disposition/i.test(x.type) ? '<span class="tag">非公开处置（多为缴税扣股）</span>' : /Option/i.test(x.type) ? '<span class="tag">期权行权</span>' : esc(x.type)}</td><td class="n">${F.n(x.shares, 0)}</td><td class="n">${ok(x.price) && x.price > 0 ? F.usd(x.price) : '—'}</td></tr>`).join('')}</table></div>${src('Nasdaq（源自 SEC Form 4）', '')}</div>` : ''}`;
  mount('#px', async () => { const h = await api('/api/history?symbol=' + c.d.symbol); return spark(h.c, 520, 110).replace('<svg', '<svg style="width:100%;height:auto"'); });
};

Stock.health = function (b, c) {
  if (!c.fund) { b.innerHTML = Stock.fundNote(c); return; }
  const L = c.L, D = c.D, Y = c.fund.years, ck = Stock.check, cur = c.usd ? '美元' : c.fund.currency;
  const fin = !ok(L.grossMargin) && /Financ|Bank|Insur/i.test((c.prof.sector || '') + (c.prof.industry || ''));
  const rows = [
    ['一、生意稳不稳', [
      ck(D.niYears >= 5 ? D.niUpYears / D.niYears >= 0.7 : null, '利润是“稳步向上的斜坡”而不是“心电图”', `${D.niUpYears}/${D.niYears} 年增长`, '过去十年里净利润同比增长的年数占七成以上才算稳。'),
      ck(ok(D.niCagr10) ? D.niCagr10 > 0 : null, '十年净利润长期增长', ok(D.niCagr10) ? '年均 ' + F.p(D.niCagr10, 1) : '有亏损年份', '首尾年份都盈利时才计算年均增速。')]],
    ['二、会不会赚钱', [
      ck(ok(L.grossMargin) ? L.grossMargin > 40 : null, '毛利率高于 40%', F.pc(L.grossMargin), fin ? '金融类公司没有毛利率口径，这一项不适用。' : '高毛利说明有定价权，不靠打价格战。'),
      ck(ok(L.netMargin) ? L.netMargin > 20 : null, '净利率高于 20%', F.pc(L.netMargin), '每 100 元收入最后留下多少利润。')]],
    ['三、家底厚不厚', [
      ck(ok(L.retainedEarnings) ? D.reGrowing : null, '留存收益逐年增加', F.big(L.retainedEarnings), '近五年留存收益是否持续增长。大量回购的公司留存收益会下降，不一定是坏事。'),
      ck(ok(L.roe) ? L.roe > 15 : null, '净资产收益率高于 15%', F.pc(L.roe), '股东每投入 100 元一年赚多少。净资产很小或为负时这个数会失真。'),
      ck(ok(L.debtYears) ? L.debtYears <= 4 : null, '四年净利润能还清长期负债', ok(L.debtYears) ? F.n(L.debtYears, 1) + ' 年' : '—', `长期负债 ${F.big(L.longTermDebt)} ÷ 年净利润 ${F.big(L.netIncome)}。`)]],
    ['四、赚的是不是真钱', [
      ck(ok(L.ocfToNI) ? L.ocfToNI >= 1 : null, '经营现金流不低于净利润', ok(L.ocfToNI) ? F.n(L.ocfToNI, 2) + ' 倍' : '—', '长期低于 1 说明利润里有不少是应收账款等“纸面富贵”。'),
      ck(ok(L.capexToNI) ? L.capexToNI < 25 : null, '资本开支低于净利润的 25%', F.pc(L.capexToNI, 0), '不需要持续砸重金买设备就能维持盈利的生意更轻松。')]],
    ['五、买贵了没有', [
      ck(ok(c.pe) ? c.pe < 40 : null, '市盈率低于 40 倍', ok(c.pe) ? F.n(c.pe, 1) + ' 倍' : '—', '市值 ÷ 最近财年净利润。再好的公司，价格太高也会透支未来多年的回报。')]],
  ];
  const all = rows.flatMap(r => r[1]), pass = all.filter(x => x.includes('✅')).length, total = all.filter(x => !x.includes('➖')).length;
  b.innerHTML = Stock.fundNote(c) + `<div class="card"><div class="verdict">${total ? `${total} 项可判定指标中通过 ${pass} 项` : '可判定指标不足'}</div><p class="mut" style="margin:0 0 6px">价值投资“看财报五步”的硬指标对照，口径为 ${L.fy} 财年（截至 ${L.end}）。通过项多不等于现在该买，价格是否划算看「值多少钱」。</p>
    ${rows.map(r => `<h3>${r[0]}</h3>${r[1].join('')}`).join('')}${src(c.fund.source + '；市值来自 Nasdaq', c.fund.asOf)}</div>
  <div class="card"><h2>十年净利润（${cur}）</h2>${bars(Y.map(y => ({ label: y.fy, v: y.netIncome })), { fmt: F.big })}
    <div class="scroll" style="margin-top:10px"><table><tr><th>财年</th>${Y.map(y => `<th class="n">${y.fy}</th>`).join('')}</tr>
    ${[['营收', 'revenue', F.big], ['净利润', 'netIncome', F.big], ['毛利率', 'grossMargin', F.pc], ['净利率', 'netMargin', F.pc], ['净资产收益率', 'roe', F.pc], ['经营现金流', 'ocf', F.big], ['自由现金流', 'fcf', F.big], ['每股收益', 'eps', v => F.n(v, 2)]].map(([n, k, f]) => `<tr><td>${n}</td>${Y.map(y => `<td class="n">${f(y[k])}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="mut sm" style="margin:8px 0 0">自由现金流 = 经营现金流 − 资本开支。${c.fund.epsSplitAdjusted ? '每股收益已按拆股调整。' : '未取到拆股记录，早年每股收益可能未调整。'}“—”表示该年年报没有披露这个科目。</p>${src(c.fund.source, c.fund.asOf)}</div>`;
};
