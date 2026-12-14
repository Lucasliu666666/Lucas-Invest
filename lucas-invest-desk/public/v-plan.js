// 配置与买入计划（一）：股债再平衡、越跌越买
const Plan = {};
App.views.plan = function (app) {
  app.innerHTML = `<h1>配置与买入计划</h1><p class="lead">把“该买多少、什么时候买、什么时候调”变成事先写好的规则，避免临场凭感觉。</p><div id="pz"></div>${DISCLAIMER}`;
  tabs($('#pz'), [
    { id: 'reb', label: '股票和债券怎么配', render: Plan.rebalance },
    { id: 'dip', label: '越跌越买计划', render: Plan.dip },
    { id: 'build', label: '按金额建组合', render: Plan.build },
  ], 'plan');
};

Plan.rebalance = function (b) {
  const s = store.get('reb', { stock: 60000, bond: 40000, target: 50, band: 5, freq: 12 });
  b.innerHTML = `<div class="card"><div class="info">做法很简单：定一个股票占比的目标（经典是一半股票、一半债券），只有当实际占比偏离目标超过容忍范围时才买卖，把它拉回目标。涨多了自动卖一点，跌多了自动买一点，其余时间不动。</div>
    <div class="form"><label class="f">股票现值（美元）<input class="w" id="r_s" type="number" value="${s.stock}"></label><label class="f">债券现值（美元）<input class="w" id="r_b" type="number" value="${s.bond}"></label>
    <label class="f">股票目标占比 %<input class="w" id="r_t" type="number" min="25" max="75" value="${s.target}"></label><label class="f">容忍范围 ±%<select id="r_band"><option ${s.band == 5 ? 'selected' : ''}>5</option><option ${s.band == 10 ? 'selected' : ''}>10</option></select></label>
    <label class="f">多久检查一次<select id="r_f"><option value="12" ${s.freq == 12 ? 'selected' : ''}>每年一次（最省心）</option><option value="6" ${s.freq == 6 ? 'selected' : ''}>每半年一次</option></select></label></div><div id="r_out"></div></div>
    <div class="card"><h2>眼下的股债行情（背景，不作为操作依据）</h2><div id="r_mk"></div></div>`;
  const calc = () => {
    const st = +$('#r_s').value || 0, bd = +$('#r_b').value || 0, tg = Math.min(75, Math.max(25, +$('#r_t').value || 50)), band = +$('#r_band').value, fq = +$('#r_f').value, tot = st + bd;
    store.set('reb', { stock: st, bond: bd, target: tg, band, freq: fq });
    if (tot <= 0) { $('#r_out').innerHTML = '<div class="note">请填入持仓金额。</div>'; return; }
    const pct = st / tot * 100, lo = tg - band, hi = tg + band, diff = st - tot * tg / 100, out = pct > hi || pct < lo;
    const next = new Date(); next.setMonth(next.getMonth() + fq);
    $('#r_out').innerHTML = `<div class="verdict">${out ? (diff > 0 ? `需要再平衡：卖出约 ${F.usd(diff, 0)} 股票，买入等额债券` : `需要再平衡：卖出约 ${F.usd(-diff, 0)} 债券，买入等额股票`) : '在安全区间内，不用动'}</div>
      <div style="position:relative;height:30px;background:var(--chip);border-radius:8px;margin:14px 0 6px;overflow:hidden"><div style="position:absolute;left:${lo}%;width:${hi - lo}%;top:0;bottom:0;background:color-mix(in srgb,var(--ok) 25%,transparent)"></div><div style="position:absolute;left:${Math.min(99.4, Math.max(0, pct))}%;top:0;bottom:0;width:3px;background:var(--ink)"></div></div>
      <div class="sm mut" style="display:flex;justify-content:space-between"><span>全是债券</span><span>安全区间 ${lo}%–${hi}%，当前股票占 <b style="color:var(--ink)">${F.n(pct, 1)}%</b></span><span>全是股票</span></div>
      <ol class="steps"><li>总资产 ${F.usd(tot, 0)}，按目标应持有股票 ${F.usd(tot * tg / 100, 0)}、债券 ${F.usd(tot * (100 - tg) / 100, 0)}。</li>
      <li>${out ? `当前偏离目标 ${F.n(Math.abs(pct - tg), 1)} 个百分点，已超出 ±${band}% 的范围。一次性调回目标，调整后股票 ${F.usd(tot * tg / 100, 0)}、债券 ${F.usd(tot * (100 - tg) / 100, 0)}。` : `当前偏离目标 ${F.n(Math.abs(pct - tg), 1)} 个百分点，在 ±${band}% 之内。股票要涨到占比 ${hi}% 以上或跌到 ${lo}% 以下才需要动。`}</li>
      <li>下次检查定在 <b>${next.toLocaleDateString('zh-CN')}</b>。中间无论涨跌几个点都不操作；判断标准只有占比，没有涨跌幅。</li>
      <li>任何情况下，股票占比不低于 25%、不高于 75%。</li></ol>`;
  };
  $$('#r_s,#r_b,#r_t,#r_band,#r_f').forEach(e => e.oninput = calc); calc();
  mount('#r_mk', async () => {
    const o = await api('/api/overview'), g = s => o.styles.find(x => x.symbol === s) || {}, R = o.rates, spy = g('SPY'), agg = g('AGG'), tlt = g('TLT');
    const row = x => x.error || !x.symbol ? '' : `<tr><td>${esc(x.cn)} <span class="mut">${x.symbol}</span></td><td class="n">${F.n(x.price)}</td><td class="n">${F.chg(x.d21, 1)}</td><td class="n">${F.chg(x.ytd, 1)}</td><td class="n">${F.p(x.drawdown, 1)}</td></tr>`;
    return `<div class="scroll"><table><tr><th>资产</th><th class="n">现价</th><th class="n">近1月</th><th class="n">今年以来</th><th class="n">距52周高点</th></tr>${row(spy)}${row(agg)}${row(tlt)}</table></div>
    <p style="margin:10px 0 0">${R ? `10年期美债收益率 ${F.n(R.y10.now)}%，2年期 ${F.n(R.y2.now)}%。` : ''}${ok(spy.ytd) && ok(agg.ytd) ? `今年以来股票${spy.ytd >= 0 ? '上涨' : '下跌'} ${F.n(Math.abs(spy.ytd), 1)}%、债券${agg.ytd >= 0 ? '上涨' : '下跌'} ${F.n(Math.abs(agg.ytd), 1)}%，${Math.abs(spy.ytd - agg.ytd) > 10 ? '两者走势差距较大，年初按目标配好的组合现在很可能已经偏离，值得按上面的方法算一次。' : '两者差距不大，年初配好的组合大概率仍在区间内。'}` : ''}</p>${src('Yahoo Finance；' + (R ? R.source : ''), spy.asOf)}`;
  });
};

Plan.dip = function (b) {
  const s = store.get('dip', { sym: store.get('lastSym', 'MSFT'), cap: 100000 });
  b.innerHTML = `<div class="card"><div class="info">适合想在好公司大跌时分批买入的人。规则事先定死：从近一年高点跌到某个幅度才买一批，每批金额固定，单只股票最多占总资金 20%，永远留 40% 现金。不追求买在最低点。</div>
    <div class="form"><label class="f">股票代码<input class="sym" id="d_s" value="${esc(s.sym)}"></label><label class="f">可用于这类策略的总资金（美元）<input class="w" id="d_c" type="number" value="${s.cap}"></label><button class="go" id="d_go">生成计划</button></div></div><div id="d_out"></div>`;
  const run = () => { const sym = $('#d_s').value.trim().toUpperCase(), cap = +$('#d_c').value || 0; if (!sym || cap <= 0) return; store.set('dip', { sym, cap });
    mount('#d_out', async () => {
      const c = Stock.ctx(await api('/api/stock?symbol=' + sym)), sn = c.snap, ck = Stock.check;
      if (sn.error || !ok(sn.hi52)) return `<div class="note">取不到 ${esc(sym)} 的行情，无法生成计划。</div>`;
      const dd = -sn.drawdown, hi = sn.hi52, L = c.L || {}, D = c.D || {}, fin = /Financ|Bank|Insur|Utilit/i.test((c.prof.sector || '') + (c.prof.industry || '')), debtCap = fin ? 70 : 60;
      const q = c.fund ? [
        ck(ok(D.niCagr5) ? D.niCagr5 >= 15 : null, '近五年净利润年均增长不低于 15%', ok(D.niCagr5) ? F.pc(D.niCagr5) : '—', ''),
        ck(ok(L.grossMargin) ? L.grossMargin >= 30 : null, '毛利率不低于 30%', F.pc(L.grossMargin), ''),
        ck(ok(L.netMargin) ? L.netMargin >= 10 : null, '净利率不低于 10%', F.pc(L.netMargin), ''),
        ck(D.ocfPositive5 != null && ok(L.ocf) ? D.ocfPositive5 : null, '经营现金流连续五年为正', D.ocfPositive5 ? '是' : ok(L.ocf) ? '否' : '—', ''),
        ck(ok(L.debtRatio) ? L.debtRatio <= debtCap : null, `资产负债率不高于 ${debtCap}%`, F.pc(L.debtRatio), fin ? '金融与公用事业放宽到 70%。' : ''),
        ck(D.payout3 ? D.payout3.dividend >= 30 || D.payout3.buyback > 5 : null, '近三年分红不低于利润的 30%，或持续回购', D.payout3 ? `分红 ${F.pc(D.payout3.dividend, 0)} / 回购 ${F.pc(D.payout3.buyback, 0)}` : '—', ''),
      ] : [];
      const pass = q.filter(x => x.includes('✅')).length, fails = q.filter(x => x.includes('❌')).length;
      const T = [['第1批 试探', 30, 35, 3, ''], ['第2批 轻仓', 35, 40, 4, '或跌破近一年低点 ' + F.usd(sn.lo52)], ['第3批 中仓', 40, 45, 5, '或估值跌到近五年最低一成'], ['第4批 补仓', 45, 50, 4, '或大盘单日跌 5% 以上的恐慌日'], ['第5批 最后一批', 50, null, 4, '且公司基本面没有变坏']];
      let cost = 0, sh = 0; const rows = T.map(([n, a, z, w, alt]) => { const px = hi * (1 - a / 100), amt = cap * w / 100, n1 = Math.floor(amt / px), hit = dd >= a; if (hit) { cost += n1 * px; sh += n1; } return `<tr><td class="b">${n}</td><td>较高点下跌 ${a}%${z ? '–' + z + '%' : ' 以上'}${alt ? `<div class="sm mut">${alt}</div>` : ''}</td><td class="n">${F.usd(px)}${z ? ' – ' + F.usd(hi * (1 - z / 100)) : ' 以下'}</td><td class="n">${w}%　${F.usd(amt, 0)}</td><td class="n">约 ${n1} 股</td><td>${hit ? '<span class="tag ok">已触发</span>' : `<span class="tag">还差 ${F.n(a - dd, 1)} 个点</span>`}</td></tr>`; });
      const avg = sh ? cost / sh : hi * 0.7;
      return `<div class="card"><div class="verdict">${dd >= 30 ? `${sym} 已从高点回落 ${F.n(dd, 1)}%，进入买入区间` : `${sym} 距高点只跌了 ${F.n(dd, 1)}%，还没到第一批的买入线`}</div>
        <p style="margin:0">现价 ${F.usd(sn.price)}，近一年高点 ${F.usd(hi)}。第一批的触发价是 <b>${F.usd(hi * 0.7)}</b>${dd < 30 ? `，还需再跌 ${F.n((1 - hi * 0.7 / sn.price) * 100, 1)}%` : ''}。${dd < 30 ? '在那之前，这套规则的答案是：等。' : ''}</p>${src(sn.source, sn.asOf)}</div>
      <div class="grid g2"><div class="card"><h2>第一步：它够不够格</h2>${c.fund ? `<p class="mut sm" style="margin:-4px 0 4px">${fails ? `有 ${fails} 项不达标。这套方法要求全部满足才纳入，不达标的公司大跌时更可能是“便宜有便宜的道理”。` : `可判定的 ${pass} 项全部达标。`}</p>${q.join('')}
        <div class="check"><span>➖</span><span class="t">行业前三、有护城河、管理层稳定无造假</span><span class="val">需自行判断</span><span class="d">这些无法用数字自动判定。</span></div><div class="check"><span>➖</span><span class="t">市盈率处于近五年最低三成</span><span class="val">${ok(c.pe) ? '当前 ' + F.n(c.pe, 1) + ' 倍' : '—'}</span><span class="d">历史估值分位需要逐日历史市盈率，免费公开数据不提供，请在券商软件中核对。</span></div>${Stock.fundNote(c)}${src(c.fund.source, c.fund.asOf)}` : Stock.fundNote(c)}</div>
      <div class="card"><h2>第三步：事先写好退出规则</h2><ul class="plain"><li><b>必须卖</b>：盈利或现金流骤降、财务造假等基本面变坏，立即清仓，不看价格。</li><li><b>减半</b>：跌破近三年低点${ok(c.d.low3y) ? '（' + F.usd(c.d.low3y) + '）' : ''}且三个交易日没有收回，卖出一半。</li><li><b>分批止盈</b>（按已触发批次的平均成本约 ${F.usd(avg)} 估算）：涨到 ${F.usd(avg * 1.3)}（+30%）卖四成；${F.usd(avg * 1.5)}（+50%）再卖三成；${F.usd(avg * 2)}（+100%）清仓。</li><li><b>仓位上限</b>：这一只最多投入 ${F.usd(cap * 0.2, 0)}（20%）；所有同类持仓合计不超过 ${F.usd(cap * 0.6, 0)}，其余 ${F.usd(cap * 0.4, 0)} 留作现金；不加杠杆；分散在 3–5 个行业。</li><li>预计持有 1–3 年，每季度对照左侧清单复查一次。</li></ul></div></div>
      <div class="card"><h2>第二步：五批买入线</h2><div class="scroll"><table><tr><th>批次</th><th>触发条件</th><th class="n">对应股价</th><th class="n">投入（占总资金）</th><th class="n">股数</th><th>当前状态</th></tr>${rows.join('')}</table></div><p class="mut sm" style="margin:8px 0 0">股数按每批区间上沿价格估算并向下取整。每次只执行已触发的那一批，不提前、不合并补仓。如果你现在才开始而股价已经越过好几批，只按当前所在的那一批买入，不要一次把前面几批补齐。高点取近 52 周最高价。</p>${src(sn.source + '，价位为本地计算', sn.asOf)}</div>`;
    }); };
  $('#d_go').onclick = run; $('#d_s').onkeydown = e => { if (e.key === 'Enter') run(); }; run();
};
