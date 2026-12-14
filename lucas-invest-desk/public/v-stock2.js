// 个股体检（二）：成长性价比、值多少钱、公告与新闻、同行对比
Stock.kind = function (c) {
  const D = c.D, Y = c.fund.years, losses = Y.slice(-5).filter(y => y.netIncome < 0).length, g = c.growth, sec = (c.prof.sector || '') + ' ' + (c.prof.industry || '');
  if (c.L.netIncome < 0 || losses >= 2) return ['尚未稳定盈利 / 困境反转型', '重点看现金够不够烧、亏损是否在收窄，市盈率和 PEG 暂不适用。'];
  if (/Energy|Basic|Material|Auto|Steel|Chemical|Airline|Semiconductor|Mining|Metals/i.test(sec) && D.niYears >= 5 && D.niUpYears / D.niYears < 0.7) return ['周期型', '利润随行业景气大起大落。市盈率最低时往往是景气顶点，要看库存与供需，而不是 PEG。'];
  if (ok(g) && g >= 20) return ['快速增长型', '最看重 PEG（市盈率 ÷ 增速）不超过 1，以及增长能否复制下去。'];
  if (ok(g) && g >= 8) return ['稳健增长型', '看重净资产收益率和价格是否合理，赚 30%–50% 可以考虑换股。'];
  return ['缓慢增长型', '增长有限，主要看股息是否稳定、能否持续提高。'];
};
Stock.growth = function (b, c) {
  if (!c.fund) { b.innerHTML = Stock.fundNote(c); return; }
  const D = c.D, L = c.L, p = c.prof, r = p.revisions, Y = c.fund.years, kind = Stock.kind(c), ck = Stock.check;
  const rev = r && ok(r.yrNow) && r.yrMonthAgo ? (r.yrNow / r.yrMonthAgo - 1) * 100 : null;
  const pegTag = !ok(c.peg) ? ['无法计算', ''] : c.peg <= 1 ? ['价格相对增速便宜', 'ok'] : c.peg <= 1.5 ? ['大致合理', ''] : ['相对增速偏贵', 'bad'];
  const an = p.target ? p.target.buy + p.target.hold + p.target.sell : null;
  const heat = an == null ? null : an <= 5 && p.institutional && p.institutional.pct < 30 ? '冷门：很少有人覆盖' : an <= 12 ? '开始被关注' : '华尔街广泛覆盖';
  const lastS = p.surprises && p.surprises[0];
  const fwdG = p.growthChart && p.growthChart[0];
  const revFloor = ok(D.revCagr3) ? Math.max(5, Math.round(D.revCagr3 / 2)) : 5, nmFloor = ok(L.netMargin) ? Math.round(L.netMargin - 5) : null;
  b.innerHTML = Stock.fundNote(c) + `<div class="card"><div class="verdict">${kind[0]} <span class="tag ${pegTag[1]}" style="vertical-align:3px">${pegTag[0]}</span></div><p style="margin:0 0 8px">${kind[1]}</p>
    <div class="grid g4" style="margin:10px 0">
      <div class="kpi"><span class="k">市盈率</span><span class="v">${ok(c.pe) ? F.n(c.pe, 1) : '—'}</span><span class="s mut">按最近财年净利润</span></div>
      <div class="kpi"><span class="k">${c.growthLabel}</span><span class="v">${ok(c.growth) ? F.pc(c.growth) : '—'}</span><span class="s mut">${ok(c.growth) ? '' : '期间有亏损年份'}</span></div>
      <div class="kpi"><span class="k">PEG（历史增速口径）</span><span class="v">${ok(c.peg) ? F.n(c.peg, 2) : '—'}</span><span class="s mut">≤1 便宜，&gt;1.5 偏贵</span></div>
      <div class="kpi"><span class="k">PEG（分析师预期口径）</span><span class="v">${ok(p.forwardPeg) && p.forwardPeg > 0 ? F.n(p.forwardPeg, 2) : '—'}</span><span class="s mut">${fwdG ? `预期 ${esc(fwdG.x)} 年盈利增长 ${F.n(fwdG.y, 1)}%` : '来自 Nasdaq'}</span></div></div>
    ${ok(c.peg) && ok(p.forwardPeg) && p.forwardPeg > 0 && Math.abs(c.peg - p.forwardPeg) > 1 ? '<div class="note">两种口径差别较大：历史增速和分析师对未来的预期并不一致，判断时应以你更相信的那个增速为准。</div>' : ''}
    ${src(c.fund.source + '；' + (p.source || 'Nasdaq'), c.fund.asOf)}</div>
  <div class="grid g2"><div class="card"><h2>每股收益走势</h2>${bars(Y.map(y => ({ label: y.fy, v: y.eps })), { fmt: v => F.n(v, 2), h: 140 })}
    ${ck(D.epsUpYears5 >= 4, '近五年每股收益基本连续增长', `${D.epsUpYears5}/${Math.min(5, Y.length - 1)} 年上升`, '股价长期跟着盈利走。')}
    ${ck(lastS ? lastS.pct >= 0 : null, '最新季报达到或超过预期', lastS ? `${lastS.pct > 0 ? '+' : ''}${F.n(lastS.pct, 1)}%` : '—', lastS ? `${esc(lastS.quarter)}：实际 ${lastS.eps}，预期 ${lastS.est}。` : '暂无可靠数据')}
    ${ck(ok(rev) ? rev > -1 : null, '近一个月盈利预期没有被下调', ok(rev) ? (Math.abs(rev) < 0.05 ? '持平' : F.p(rev, 1)) : '—', '预期被明显下调时应立即重新审视：宁可卖早，不要拿晚。')}</div>
  <div class="card"><h2>聪明钱与关注度</h2>
    ${ck(p.insider && ok(p.insider.buys3m) ? p.insider.buys3m > 0 : null, '管理层近三个月有公开市场买入', p.insider && ok(p.insider.buys3m) ? `买 ${p.insider.buys3m} / 卖 ${p.insider.sells3m} 笔` : '—', '只统计真金白银的公开市场买卖，不含股权激励。内部人买入只有一个理由：他们认为股价会涨。')}
    ${ck(p.institutional ? p.institutional.pct < 30 : null, '机构持股低于 30%（还没被华尔街发现）', p.institutional ? F.pc(p.institutional.pct) : '—', '大多数成熟公司都不满足这一条；满足时才有“先人一步”的空间。')}
    <div class="check"><span>📣</span><span class="t">市场关注度</span><span class="val">${heat || '—'}</span><span class="d">${an != null ? `共有 ${an} 位分析师给出评级。` : ''}“人人都在谈论”的程度无法用数据量化：如果身边不炒股的人也在推荐它，通常已是后段行情。</span></div>
    <h3>动手前先自己验证三件事</h3><ul class="plain sm"><li>你或身边的人真的在用它的产品吗？口碑在变好还是变差？</li><li>它最关键的经营数字（客单价、复购、新增用户或订单）最近的趋势如何？</li><li>它做的生意，同行是觉得“太小不值得抢”，还是已经挤满了对手？</li></ul></div></div>
  <div class="card"><h2>基本面变坏的卖出信号（建议写进备忘）</h2><ul class="plain"><li>年度营收增速跌破 <b>${revFloor}%</b>（当前三年年均 ${F.pc(D.revCagr3)}，最近一年 ${F.p(D.revYoY, 1)}）。</li><li>净利率跌破 <b>${nmFloor != null ? nmFloor + '%' : '—'}</b>（当前 ${F.pc(L.netMargin)}），说明竞争在侵蚀利润。</li><li>分析师对本财年盈利预期一个月内下调超过 <b>5%</b>，或连续两个季度业绩不及预期。</li></ul><p class="mut sm">阈值按固定规则由当前数据推出（增速取当前三年均值的一半且不低于 5%，净利率取当前值减 5 个百分点），请按你对这家公司的了解调整。</p></div>`;
};

Stock.value = function (b, c) {
  if (!c.fund) { b.innerHTML = Stock.fundNote(c); return; }
  const L = c.L, D = c.D, Y = c.fund.years;
  if (!c.usd || c.stale || !ok(L.fcf) || !c.shares) { b.innerHTML = Stock.fundNote(c) + `<div class="card"><div class="verdict">无法用现金流估值</div><p>${c.stale ? '能取到的年报已不是最新财年。' : !c.usd ? '财报不是美元计价。' : !ok(L.fcf) ? '年报里取不到经营现金流或资本开支（银行、保险等金融公司常见），这类公司不适合用自由现金流折现。' : '取不到市值数据。'}</p></div>`; return; }
  const avg3 = (() => { const a = Y.slice(-3).map(y => y.fcf).filter(ok); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : L.fcf; })();
  const hist = [D.fcfCagr5, D.revCagr5].filter(ok), g0 = Math.round(Math.max(2, Math.min(12, hist.length ? Math.min(...hist) : 5)));
  b.innerHTML = `<div class="card"><h2>假设（可以改）</h2><div class="form">
    <label class="f">起点自由现金流<select id="v_base"><option value="${L.fcf}">最近财年 ${F.big(L.fcf)}</option><option value="${avg3}" ${L.fcf > avg3 * 1.3 ? 'selected' : ''}>近三年平均 ${F.big(avg3)}</option>${L.netIncome > 0 ? `<option value="${L.netIncome}">最近财年净利润 ${F.big(L.netIncome)}（假设当前投入都能收回）</option>` : ''}</select></label>
    <label class="f">前5年每年增长 %<input class="w" id="v_g" type="number" step="0.5" value="${g0}"></label>
    <label class="f">第6–10年每年增长 %<input class="w" id="v_g2" type="number" step="0.5" value="${Math.max(2, Math.round(g0 / 2))}"></label>
    <label class="f">十年后永续增长 %<input class="w" id="v_t" type="number" step="0.1" value="2.5"></label>
    <label class="f">风险溢价 %（加在10年期美债之上）<input class="w" id="v_rp" type="number" step="0.5" value="5"></label></div>
    <p class="mut sm" style="margin:0">默认增速取“近五年自由现金流增速”与“近五年营收增速”中较低者，并限制在 2%–12% 之间（历史值：现金流 ${F.pc(D.fcfCagr5)}，营收 ${F.pc(D.revCagr5)}）。折现率 = 10年期美债收益率 ${ok(c.y10) ? F.n(c.y10) + '%' : '（暂无，按 4.5% 代入）'} + 风险溢价。</p>
    ${ok(L.capexToNI) && L.capexToNI > 50 ? `<div class="note">这家公司正处在大举投入期：资本开支相当于净利润的 ${F.pc(L.capexToNI, 0)}，自由现金流（${F.big(L.fcf)}）远低于净利润（${F.big(L.netIncome)}）。如果这些投入是为了扩张、未来能带来回报，用自由现金流估值会明显偏低；如果它们只是维持现有业务所必需，偏低的估值才是对的。可以把“起点”切换成净利润，看看两种看法下的差距。</div>` : ''}</div><div id="v_out"></div>`;
  const dcf = (base, g1, g2, t, r) => { if (r <= t) return null; let pv = 0, f = base; for (let i = 1; i <= 10; i++) { f *= 1 + (i <= 5 ? g1 : g2); pv += f / Math.pow(1 + r, i); } return pv + f * (1 + t) / (r - t) / Math.pow(1 + r, 10); };
  const calc = () => {
    const base = +$('#v_base').value, g1 = +$('#v_g').value / 100, g2 = +$('#v_g2').value / 100, t = +$('#v_t').value / 100, r = ((ok(c.y10) ? c.y10 : 4.5) + +$('#v_rp').value) / 100;
    const debt = L.longTermDebt || 0, per = v => v == null ? null : Math.max(0, v - debt) / c.shares;
    const hi = per(dcf(base, g1, g2, t, r)), lo = per(dcf(base, g1 * 0.6, g2 * 0.6, t, r + 0.01));
    if (hi == null || base <= 0) { $('#v_out').innerHTML = `<div class="card"><div class="verdict">无法估值</div><p>${base <= 0 ? '自由现金流为负，折现没有意义。' : '折现率必须高于永续增长率。'}</p></div>`; return; }
    const mid = (hi + lo) / 2, margin = (1 - c.price / lo) * 100, v = c.price <= lo * 0.75 ? ['显著低估，具备安全边际', 'ok'] : c.price <= lo ? ['低于保守估值，但折扣不足 25%', ''] : c.price <= hi ? ['价格合理但缺乏安全边际，继续观望', 'warn'] : ['估值偏高', 'bad'];
    $('#v_out').innerHTML = `<div class="card"><div class="verdict">${v[0]}</div>
      <div class="grid g4" style="margin:10px 0"><div class="kpi"><span class="k">现价</span><span class="v">${F.usd(c.price)}</span></div><div class="kpi"><span class="k">每股内在价值区间</span><span class="v">${F.usd(lo, 0)} – ${F.usd(hi, 0)}</span><span class="s mut">保守 – 基准</span></div><div class="kpi"><span class="k">相对保守估值</span><span class="v ${margin > 0 ? '' : 'mut'}">${margin > 0 ? '折价 ' + F.n(margin, 0) + '%' : '溢价 ' + F.n(-margin, 0) + '%'}</span><span class="s mut">折价 ≥25% 才算有安全边际</span></div><div class="kpi"><span class="k">自由现金流收益率</span><span class="v">${F.pc(c.fcfYield, 2)}</span><span class="s mut">10年期美债 ${ok(c.y10) ? F.n(c.y10) + '%' : '—'}</span></div></div>
      <p class="mut sm">基准情形用你填的假设，折现率 ${F.n(r * 100, 1)}%；保守情形把增速打六折、折现率再加 1 个百分点。股权价值 = 现金流现值 − 长期负债（${F.big(debt)}），未加回账上现金，结果偏保守。区间中值约 ${F.usd(mid, 0)}。</p>
      <h3>如果股市关门五年</h3><p style="margin:0">按现价买下整家公司，每年拿到的自由现金流相当于 ${F.pc(c.fcfYield, 2)} 的回报${ok(c.y10) ? `，${c.fcfYield >= c.y10 ? '高于' : '低于'}无风险的10年期美债（${F.n(c.y10)}%）` : ''}。低于美债时，你是在为未来的增长付钱，增长落空就没有保护。</p>
      <h3>反过来想：什么会让这笔投资失败</h3><ul class="plain sm"><li>它的定价权消失：出现更便宜或更好的替代品，毛利率（当前 ${F.pc(L.grossMargin)}）持续下滑。</li><li>管理层把现金花在高价并购或高位回购上，而不是回报股东（近三年回购占净利润 ${c.D.payout3 ? F.pc(c.D.payout3.buyback, 0) : '—'}，分红占 ${c.D.payout3 ? F.pc(c.D.payout3.dividend, 0) : '—'}）。</li><li>监管或诉讼直接改变它的商业模式。</li></ul>
      <div class="note">估值对假设非常敏感：增速或折现率改动 1 个百分点，结果可能相差两成以上。它回答的是“在这些假设下值多少”，不是“会涨到多少”。如果你无法用几句话向外行讲清这家公司怎么赚钱，这个数字对你就没有意义。</div>${src(c.fund.source + '；美国财政部；Nasdaq 市值', c.fund.asOf)}</div>`;
  };
  $$('#v_base,#v_g,#v_g2,#v_t,#v_rp').forEach(e => e.oninput = calc); calc();
};

Stock.news = function (b, c) {
  b.innerHTML = `<div class="grid g2"><div class="card"><h2>提交给美国证监会的最新文件</h2><div id="fl"></div></div><div class="card"><h2>最新新闻</h2><div id="nw"></div></div></div>`;
  mount('#fl', async () => { const f = await api('/api/filings?symbol=' + c.d.symbol); return f.items.length ? `<table>${f.items.map(i => `<tr><td class="mut" style="white-space:nowrap">${esc(i.date)}</td><td><span class="tag acc">${esc(i.formCn)}</span> <a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.form)}</a>${i.items.length ? '<div class="sm mut">' + i.items.map(esc).join('、') + '</div>' : ''}</td></tr>`).join('')}</table>${src(f.source, F.t(f.fetchedAt) + ' 获取')}` : '<p class="mut">暂无近期文件。</p>'; });
  mount('#nw', async () => { const n = await api('/api/news?symbol=' + c.d.symbol); return `<table>${n.items.map(i => `<tr><td><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><div class="sm mut">${i.time ? F.t(i.time) : esc(i.ago || '')} · ${esc(i.publisher || '')}</div></td></tr>`).join('')}</table>${src(n.source + '，标题保留英文原文', '')}`; });
};

Stock.peers = function (b, c) {
  const key = 'peers:' + c.d.symbol;
  b.innerHTML = `<div class="card"><div class="form"><label class="f" style="flex:1;min-width:240px">输入 1–5 个同行或你想对比的公司代码<input id="pr" value="${esc(store.get(key, ''))}" placeholder="例如 MSFT GOOGL"></label><button class="go" id="prGo">对比</button></div><div id="prOut"><p class="mut sm">谁是真正的竞争对手需要你来定：同一批客户会在它们之间做选择的，才算同行。</p></div></div>`;
  const run = () => { const a = Watch.parse($('#pr').value).filter(s => s !== c.d.symbol).slice(0, 5); if (!a.length) return; store.set(key, a.join(' '));
    mount('#prOut', async () => {
      const all = [c, ...(await Promise.all(a.map(s => api('/api/stock?symbol=' + s).then(Stock.ctx).catch(() => null)))).filter(Boolean)];
      const row = (n, f) => `<tr><td>${n}</td>${all.map(x => `<td class="n">${f(x)}</td>`).join('')}</tr>`, L = x => x.L || {};
      return `<div class="scroll"><table><tr><th></th>${all.map(x => `<th class="n">${x.d.symbol}</th>`).join('')}</tr>
      ${row('市值（美元）', x => F.big(x.mcap))}${row('最近财年营收', x => F.big(L(x).revenue) + (x.fund && !x.usd ? ' ' + x.fund.currency : ''))}${row('营收近三年年均增速', x => F.pc(x.D.revCagr3))}${row('毛利率', x => F.pc(L(x).grossMargin))}${row('净利率', x => F.pc(L(x).netMargin))}${row('净资产收益率', x => F.pc(L(x).roe))}${row('资本开支 ÷ 净利润', x => F.pc(L(x).capexToNI, 0))}${row('市盈率', x => ok(x.pe) ? F.n(x.pe, 1) : '—')}${row('PEG（历史增速）', x => ok(x.peg) ? F.n(x.peg, 2) : '—')}${row('自由现金流收益率', x => F.pc(x.fcfYield, 2))}${row('距52周高点', x => F.p(x.snap.drawdown, 1))}${row('分析师目标价空间', x => F.p(x.upside, 1))}${row('财年截至', x => L(x).end || '—')}</table></div>${src('SEC EDGAR 年报；Nasdaq；Yahoo Finance', '各公司财年不同，见末行')}`;
    }); };
  $('#prGo').onclick = run; if (store.get(key, '')) run();
};
