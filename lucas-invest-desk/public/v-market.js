// 今日市场
App.views.market = function (app) {
  app.innerHTML = `<h1>今日市场</h1><p class="lead">最近一个交易日发生了什么、利率是松是紧、钱往哪里去、接下来看什么。</p>
  <div id="mk">${loading()}</div>
  <div class="grid g2"><div class="card"><h2>未来一周：美国重要数据与事件</h2><div id="econ"></div></div><div class="card"><h2>未来几个交易日：重点财报</h2><div id="earn"></div></div></div>
  <div class="card"><h2>我的自选股：趋势、财报日与期权动向</h2><div id="wt"></div></div>
  <div class="card"><h2>科技圈在热议什么</h2><div id="hn"></div></div>${DISCLAIMER}`;
  const by = (arr, s) => arr.find(x => x.symbol === s) || {};
  mount('#mk', async () => {
    const o = await api('/api/overview'), I = o.indices, S = o.sectors.filter(x => !x.error), T = o.styles, R = o.rates;
    const sp = by(I, '^GSPC'), nd = by(I, '^IXIC'), ru = by(I, '^RUT'), vix = by(I, '^VIX'), spy = by(T, 'SPY'), rsp = by(T, 'RSP'), qqq = by(T, 'QQQ'), vtv = by(T, 'VTV'), smh = by(T, 'SMH'), igv = by(T, 'IGV'), iwm = by(T, 'IWM');
    const upN = S.filter(x => x.chgPct > 0).length, tags = [];
    const d = (a, b) => ok(a.chgPct) && ok(b.chgPct) ? a.chgPct - b.chgPct : null;
    if (ok(sp.chgPct)) tags.push(sp.chgPct > 0.3 ? '大盘上涨' : sp.chgPct < -0.3 ? '大盘下跌' : '大盘窄幅震荡');
    if (S.length >= 9) tags.push(upN >= 8 ? '普涨' : upN <= 3 ? '多数板块下跌' : '板块分化');
    if (d(spy, rsp) != null) tags.push(d(spy, rsp) > 0.4 ? '少数权重股拉指数' : d(spy, rsp) < -0.4 ? '上涨在扩散' : '权重与等权同步');
    if (d(qqq, vtv) != null) tags.push(d(qqq, vtv) > 0.4 ? '成长股占优' : d(qqq, vtv) < -0.4 ? '价值股占优' : '成长价值均衡');
    if (d(iwm, spy) != null) tags.push(d(iwm, spy) > 0.3 ? '小盘跑赢' : d(iwm, spy) < -0.3 ? '小盘跑输' : '小盘同步');
    if (d(smh, qqq) != null) tags.push(d(smh, qqq) > 0.5 ? '半导体领涨' : d(smh, qqq) < -0.5 ? '半导体拖累' : '半导体随大盘');
    if (d(igv, smh) != null && d(igv, smh) > 0.8) tags.push('软件强于硬件');
    if (ok(vix.price)) tags.push(vix.price >= 25 ? '恐慌情绪偏高' : vix.price <= 15 ? '情绪平静' : 'VIX 中性区间');
    const best = S.slice().sort((a, b) => b.chgPct - a.chgPct), top = best[0], bot = best[best.length - 1];
    const line = `标普500 ${F.chg(sp.chgPct)}，纳指 ${F.chg(nd.chgPct)}，小盘股 ${F.chg(ru.chgPct)}；11 个板块中 ${upN} 个上涨` + (top ? `，最强是${esc(top.cn)}（${F.chg(top.chgPct)}），最弱是${esc(bot.cn)}（${F.chg(bot.chgPct)}）` : '') + `。VIX 报 ${F.n(vix.price)}（${F.chg(vix.chgPct)}）。`;
    // 利率定性
    let rate = '';
    if (R) {
      const w = R.y10.wBp, env = w >= 10 ? ['偏紧', 'bad', '长端利率一周上行较多，对高估值成长股的估值有压力'] : w <= -10 ? ['偏松', 'ok', '长端利率一周明显回落，对成长股估值是顺风'] : ['中性', '', '利率一周内变化不大，不是当前估值的主要变量'];
      const curve = R.s2s10 < 0 ? '曲线倒挂（短端高于长端）' : R.s2s10 - R.s2s10prev >= 3 ? '曲线在变陡' : R.s2s10 - R.s2s10prev <= -3 ? '曲线在变平' : '曲线形态稳定';
      rate = `<div class="card"><h2>利率环境 <span class="tag ${env[1]}">对成长股：${env[0]}</span></h2>
      ${Math.abs(R.y10.dBp) > 15 ? `<div class="alert">异常信号：10年期美债收益率单日变动 ${R.y10.dBp > 0 ? '+' : ''}${R.y10.dBp} bp，超过 15 bp 的预警线。</div>` : ''}
      <p style="margin:0 0 10px">${env[2]}；${curve}，2年与10年利差 ${R.s2s10} bp。</p>
      <div class="scroll"><table><tr><th>期限</th><th class="n">最新</th><th class="n">日变化</th><th class="n">周变化</th></tr>
      ${[['3个月', R.m3], ['2年', R.y2], ['5年', R.y5], ['10年', R.y10], ['30年', R.y30]].map(([k, v]) => `<tr><td>${k}</td><td class="n b">${F.n(v.now)}%</td><td class="n">${F.bp(v.dBp)}</td><td class="n">${F.bp(v.wBp)}</td></tr>`).join('')}
      <tr><td>10年−2年利差</td><td class="n b">${R.s2s10} bp</td><td class="n">${F.bp(R.s2s10 - R.s2s10prev)}</td><td class="n mut">—</td></tr>
      <tr><td>30年−10年利差</td><td class="n b">${R.s10s30} bp</td><td class="n mut">—</td><td class="n mut">—</td></tr>
      ${o.sofr ? `<tr><td>SOFR 隔夜利率</td><td class="n b">${F.n(o.sofr.rate)}%</td><td class="n mut" colspan="2">${esc(o.sofr.asOf)}</td></tr>` : ''}</table></div>
      <p class="mut sm" style="margin:8px 0 0">松紧判定规则：10年期收益率一周上行 ≥10 bp 记为偏紧，下行 ≥10 bp 记为偏松，其余为中性。</p>
      ${src(R.source + (o.sofr ? '；纽约联储' : ''), R.asOf)}</div>`;
    } else rate = `<div class="card"><h2>利率环境</h2>${NA}</div>`;
    const kpi = x => x.error ? `<div class="card kpi"><span class="k">${esc(x.cn)}</span><span class="v mut">—</span><span class="s mut">暂无可靠数据</span></div>` : `<div class="card kpi"><span class="k">${esc(x.cn)}</span><span class="v">${F.n(x.price)}</span><span class="s">${F.chg(x.chgPct)} <span class="mut">· 近5日 ${F.p(x.d5, 1)}</span></span></div>`;
    const tbl = (rows, bench) => `<div class="scroll"><table><tr><th>名称</th><th>代码</th><th class="n">当日</th><th class="n">近5日</th><th class="n">近1月</th><th class="n">相对标普</th><th>状态</th></tr>${rows.map(x => x.error ? `<tr><td>${esc(x.cn)}</td><td class="mut">${x.symbol}</td><td colspan="5">${NA}</td></tr>` : `<tr><td>${esc(x.cn)}</td><td class="mut">${x.symbol}</td><td class="n">${F.chg(x.chgPct)}</td><td class="n">${F.chg(x.d5, 1)}</td><td class="n">${F.chg(x.d21, 1)}</td><td class="n">${ok(bench) ? F.chg(x.chgPct - bench) : '—'}</td><td><span class="tag">${x.label || '—'}</span></td></tr>`).join('')}</table></div>`;
    const tech = ['SPY', 'QQQ', 'IWM', 'SMH', 'IGV'].map(s => by(T, s)).filter(x => !x.error && x.ma20);
    return `<div class="card"><h2>一句话看盘</h2><p style="margin:0 0 10px;font-size:15.5px">${line}</p><div>${tags.map(t => `<span class="tag acc" style="margin:0 6px 6px 0">${t}</span>`).join('')}</div>${src(sp.source || 'Yahoo Finance', sp.asOf + ' 收盘口径；标签按固定规则由当日涨跌差生成')}</div>
    <div class="grid g4" style="margin-bottom:14px">${I.map(kpi).join('')}</div>
    <div class="grid g2">${rate}<div class="card"><h2>美元、黄金、原油与加密货币</h2><div class="scroll"><table><tr><th>资产</th><th class="n">最新</th><th class="n">当日</th><th class="n">近5日</th><th class="n">近1月</th></tr>${o.assets.map(x => x.error ? `<tr><td>${esc(x.cn)}</td><td colspan="4">${NA}</td></tr>` : `<tr><td>${esc(x.cn)}</td><td class="n b">${F.n(x.price)}</td><td class="n">${F.chg(x.chgPct)}</td><td class="n">${F.chg(x.d5, 1)}</td><td class="n">${F.chg(x.d21, 1)}</td></tr>`).join('')}</table></div>
    <p class="mut sm" style="margin:8px 0 0">读法：美元走强通常压制风险资产；油价上行抬高通胀预期；加密货币可当作风险偏好的温度计。</p>${src('Yahoo Finance', (o.assets.find(x => x.asOf) || {}).asOf)}</div></div>
    <div class="grid g2"><div class="card"><h2>11 个行业板块（按当日涨跌排序）</h2>${tbl(best, spy.chgPct)}${src('Yahoo Finance（板块 ETF）', spy.asOf)}</div>
    <div class="card"><h2>风格与主题</h2>${tbl(T, spy.chgPct)}${src('Yahoo Finance', spy.asOf)}</div></div>
    <div class="card"><h2>主要 ETF 的技术位置</h2><div class="scroll"><table><tr><th>标的</th><th class="n">现价</th><th class="n">20日线</th><th class="n">50日线</th><th class="n">200日线</th><th class="n">RSI(14)</th><th class="n">距52周高点</th><th>最近支撑</th><th>最近压力</th></tr>
    ${tech.map(x => `<tr><td class="b">${x.symbol} <span class="mut" style="font-weight:400">${esc(x.cn)}</span></td><td class="n">${F.n(x.price)}</td><td class="n ${x.price >= x.ma20 ? 'up' : 'down'}">${F.n(x.ma20)}</td><td class="n ${x.price >= x.ma50 ? 'up' : 'down'}">${F.n(x.ma50)}</td><td class="n ${x.price >= x.ma200 ? 'up' : 'down'}">${F.n(x.ma200)}</td><td class="n">${F.n(x.rsi, 0)}${x.rsi >= 70 ? ' <span class="tag warn">超买</span>' : x.rsi <= 30 ? ' <span class="tag warn">超卖</span>' : ''}</td><td class="n">${F.p(x.drawdown, 1)}</td><td>${x.supports[0] ? F.n(x.supports[0].price) + ' <span class="mut sm">' + esc(x.supports[0].label) + '</span>' : '—'}</td><td>${x.resistances[0] ? F.n(x.resistances[0].price) + ' <span class="mut sm">' + esc(x.resistances[0].label) + '</span>' : '—'}</td></tr>`).join('')}</table></div>
    <p class="mut sm" style="margin:8px 0 0">均线数字的颜色表示现价在该均线之上或之下。</p>${src('Yahoo Finance 日线，指标为本地计算', spy.asOf)}</div>`;
  });
  mount('#econ', async () => {
    const c = await api('/api/calendar'); App.cache.cal = c;
    if (!c.econ.length) return '<p class="mut">未来一周暂无已排期的重点数据。</p>';
    const seen = {}, ev = c.econ.filter(e => e.major || e.consensus).sort((a, b) => (a.date + a.event < b.date + b.event ? -1 : 1) || 0).filter(e => { const k = e.date + e.event; if (seen[k]) return false; const same = c.econ.filter(x => x.date + x.event === k); if (same.length > 1 && !e.consensus && same.some(x => x.consensus)) return false; return seen[k] = true; }).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (b.major ? 1 : 0) - (a.major ? 1 : 0));
    if (!ev.length) return '<p class="mut">未来一周暂无已排期的重点数据。</p>';
    return `<div class="scroll"><table><tr><th>日期</th><th>事件</th><th class="n">预期</th><th class="n">前值</th><th class="n">实际</th></tr>${ev.map(e => `<tr><td class="mut">${F.d(e.date)}</td><td>${e.major ? '<span class="tag warn">重点</span> ' : ''}${esc(e.event)}</td><td class="n">${esc(e.consensus) || '—'}</td><td class="n">${esc(e.previous) || '—'}</td><td class="n b">${esc(e.actual) || '—'}</td></tr>`).join('')}</table></div>${src(c.source, F.t(c.fetchedAt) + ' 获取；事件名称保留英文原文。只列重点事件和有市场预期值的数据；同名数据有环比、同比两个口径时保留有预期值的一条')}`;
  });
  mount('#earn', async () => {
    const c = App.cache.cal || await api('/api/calendar'), w = new Set(Watch.get());
    const rows = c.earnings.filter((e, i, a) => w.has(e.symbol) || a.filter(x => x.date === e.date).indexOf(e) < 6);
    if (!rows.length) return '<p class="mut">未来几个交易日暂无已排期财报。</p>';
    return `<div class="scroll"><table><tr><th>日期</th><th>公司</th><th>时段</th><th class="n">市值</th><th class="n">预期EPS</th></tr>${rows.map(e => `<tr class="rowlink" onclick="go('stock',{s:'${esc(e.symbol)}'})"><td class="mut">${F.d(e.date)}</td><td><b>${esc(e.symbol)}</b>${w.has(e.symbol) ? ' <span class="tag acc">自选</span>' : ''} <span class="mut sm">${esc(e.name)}</span></td><td>${e.when}</td><td class="n">${F.big(e.marketCap)}</td><td class="n">${esc(e.epsForecast) || '—'}</td></tr>`).join('')}</table></div><p class="mut sm" style="margin:8px 0 0">每天列出市值最大的 6 家，外加你的自选股。</p>${src(c.source, F.t(c.fetchedAt) + ' 获取')}`;
  });
  mount('#wt', async () => {
    const rows = await api('/api/watch?symbols=' + Watch.get().join(','));
    return `<div class="scroll"><table><tr><th>代码</th><th class="n">现价</th><th class="n">当日</th><th class="n">近1月</th><th>趋势</th><th class="n">支撑 / 压力</th><th>下次财报</th><th class="n">看跌/看涨成交比</th><th>期权异常放量</th></tr>${rows.map(x => x.error ? `<tr><td class="b">${x.symbol}</td><td colspan="8">${NA}</td></tr>` : `<tr class="rowlink" onclick="go('stock',{s:'${x.symbol}'})"><td class="b">${x.symbol}</td><td class="n">${F.n(x.price)}</td><td class="n">${F.chg(x.chgPct)}</td><td class="n">${F.chg(x.d21, 1)}</td><td><span class="tag ${/强势/.test(x.label) ? 'ok' : /破位|过热/.test(x.label) ? 'warn' : ''}">${x.label || '—'}</span></td><td class="n">${x.sup ? F.n(x.sup.price) : '—'} / ${x.res ? F.n(x.res.price) : '—'}</td><td>${x.nextEarnings ? esc(x.nextEarnings) + (ok(x.nextEarningsDays) && x.nextEarningsDays <= 14 && x.nextEarningsDays >= 0 ? ' <span class="tag warn">' + x.nextEarningsDays + '天后</span>' : '') : '<span class="mut">—</span>'}</td><td class="n">${x.opt && ok(x.opt.pc) ? F.n(x.opt.pc) : '—'}</td><td class="sm">${x.opt && x.opt.top ? `${esc(x.opt.top.expiry.replace(/, \d{4}/, ''))} ${F.n(x.opt.top.strike, 0)} ${x.opt.top.side}，成交 ${F.n(x.opt.top.volume, 0)} 张 / 未平仓 ${F.n(x.opt.top.oi, 0)}` : '<span class="mut">无明显异常</span>'}</td></tr>`).join('')}</table></div>
    <p class="mut sm" style="margin:8px 0 0">趋势标签按均线与 RSI 的固定规则生成。期权异常放量 = 单个合约当日成交量达到未平仓量 2 倍以上且不少于 500 张，按权利金金额取最大的一笔；公开数据无法区分买方卖方，只能说明“有人在这里集中交易”。</p>${src('Yahoo Finance 行情；Nasdaq 期权链与财报日（延迟行情）', (rows.find(x => x.asOf) || {}).asOf)}`;
  });
  mount('#hn', async () => {
    const h = await api('/api/technews');
    if (!h.items.length) return `<p class="mut">过去 36 小时没有与 AI、云计算或相关公司有关的高热度帖子。</p>${src(h.source, F.t(h.fetchedAt))}`;
    return `<table>${h.items.map(i => `<tr><td>${i.ipo ? '<span class="tag bad">上市动态</span> ' : ''}<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a></td><td class="n mut sm">${i.points} 分 · <a href="${esc(i.discuss)}" target="_blank" rel="noopener">${i.comments} 评论</a></td></tr>`).join('')}</table>${src(h.source + '，标题保留英文原文', F.t(h.fetchedAt))}`;
  });
};
