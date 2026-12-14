// 下单前检查（一）：入口、这笔值不值、关键价位
const Trade = {};
App.views.trade = function (app, params) {
  const sym = (params.s || store.get('lastSym', 'AAPL')).toUpperCase();
  app.innerHTML = `<h1>下单前检查</h1><p class="lead">买卖之前花两分钟：算清楚输赢、看清楚价位、想清楚错了怎么办。这里给的是计划，不是预测。</p>
  <div class="form"><input class="sym" id="t_sym" value="${esc(sym)}"><button class="go" id="t_go">查看</button><span class="mut sm">自选：${Watch.get().slice(0, 12).map(s => `<a href="#trade?s=${s}">${s}</a>`).join(' · ')}</span></div><div id="tz"></div>${DISCLAIMER}`;
  const run = () => { const s = $('#t_sym').value.trim().toUpperCase(); if (s) go('trade', { s }); };
  $('#t_go').onclick = run; $('#t_sym').onkeydown = e => { if (e.key === 'Enter') run(); };
  if (!/^[A-Z0-9.\-]{1,8}$/.test(sym)) { $('#tz').innerHTML = '<div class="note">代码格式不正确。</div>'; return; }
  store.set('lastSym', sym);
  mount('#tz', async () => {
    const c = Stock.ctx(await api('/api/stock?symbol=' + sym));
    if (!c.snap.price || c.snap.error) return `<div class="note">取不到 ${esc(sym)} 的行情，请确认代码。</div>`;
    c.snap.supports = c.snap.supports || []; c.snap.resistances = c.snap.resistances || [];
    setTimeout(() => tabs($('#ttabs'), [
      { id: 'rr', label: '这笔值不值得做', render: b => Trade.risk(b, c) },
      { id: 'lv', label: '关键价位', render: b => Trade.levels(b, c) },
      { id: 'sc', label: '三种剧本', render: b => Trade.scenarios(b, c) },
      { id: 'blind', label: '我可能漏了什么', render: b => Trade.blind(b, c) },
    ], 'trade'), 0);
    const s = c.snap;
    return `<div class="card" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center"><div><b style="font-size:18px">${esc(s.name || sym)}</b> <span class="mut">${sym}</span> <span class="tag">${s.label || ''}</span></div><div><b style="font-size:20px">${F.usd(s.price)}</b> ${F.chg(s.chgPct)} <span class="mut sm">${esc(s.asOf)} · ${esc(s.source)}</span></div></div><div id="ttabs"></div>`;
  });
};

Trade.risk = function (b, c) {
  const s = c.snap, sup = s.supports[0], res = s.resistances[0], k = 'rr:' + s.symbol, atr = s.atr || s.price * 0.02;
  const v = store.get(k, { side: 'long', entry: +s.price.toFixed(2), stop: +(sup ? Math.min(sup.price * 0.99, s.price - atr) : s.price - 2 * atr).toFixed(2), target: +(res && res.price > s.price * 1.03 ? res.price : s.price + 3 * atr).toFixed(2), acct: 50000, risk: 1 });
  b.innerHTML = `<div class="card"><div class="form">
    <label class="f">方向<select id="q_side"><option value="long">做多（买入）</option><option value="short" ${v.side === 'short' ? 'selected' : ''}>做空</option></select></label>
    <label class="f">入场价<input class="w" id="q_e" type="number" step="0.01" value="${v.entry}"></label><label class="f">止损价<input class="w" id="q_s" type="number" step="0.01" value="${v.stop}"></label><label class="f">目标价<input class="w" id="q_t" type="number" step="0.01" value="${v.target}"></label>
    <label class="f">账户总额（美元）<input class="w" id="q_a" type="number" value="${v.acct}"></label><label class="f">这一笔最多亏账户的 %<input class="w" id="q_r" type="number" step="0.25" value="${v.risk}"></label></div>
    <p class="mut sm" style="margin:0">默认值只是起点：止损放在最近支撑位下方约 1%，目标取最近压力位（若太近则取 3 倍日均波幅）。请改成你自己的计划。</p></div><div id="q_out"></div>`;
  const calc = () => {
    const side = $('#q_side').value, e = +$('#q_e').value, st = +$('#q_s').value, t = +$('#q_t').value, a = +$('#q_a').value, r = +$('#q_r').value, L = side === 'long';
    store.set(k, { side, entry: e, stop: st, target: t, acct: a, risk: r });
    const riskPS = L ? e - st : st - e, rewPS = L ? t - e : e - t;
    if (!(e > 0 && riskPS > 0 && rewPS > 0 && a > 0 && r > 0)) { $('#q_out').innerHTML = `<div class="note">价格关系不成立：${L ? '做多时应为 止损 < 入场 < 目标' : '做空时应为 目标 < 入场 < 止损'}，账户与风险比例需大于 0。</div>`; return; }
    const rr = rewPS / riskPS, budget = a * r / 100, sh = Math.floor(budget / riskPS), pos = sh * e, be = 1 / (1 + rr) * 100, atrN = riskPS / atr;
    const verdict = rr >= 3 ? '盈亏比出色' : rr >= 2 ? '盈亏比合格' : rr >= 1.5 ? '盈亏比勉强，需要较高胜率' : '盈亏比不划算';
    const warn = [];
    if (atrN < 1) warn.push(`止损距离只有 ${F.n(atrN, 1)} 倍日均波幅（这只股票平均每天波动约 ${F.usd(atr)}），很容易被正常波动扫掉。`);
    if (pos > a) warn.push(`按这个止损算出的仓位（${F.usd(pos, 0)}）超过了账户总额，需要杠杆。不借钱的话最多买 ${Math.floor(a / e)} 股，实际风险会小于设定值。`);
    else if (pos > a * 0.25) warn.push(`这笔仓位占账户的 ${F.n(pos / a * 100, 0)}%，偏集中。止损只能限制正常行情下的亏损，跳空时实际亏损会更大。`);
    if (ok(c.prof.nextEarningsDays) && c.prof.nextEarningsDays >= 0 && c.prof.nextEarningsDays <= 14) warn.push(`${c.prof.nextEarningsDays} 天后（${esc(c.prof.nextEarnings)}）公布财报，股价可能直接跳过你的止损价。`);
    if (!L) warn.push('做空的亏损理论上没有上限，且需支付借券费用。');
    const between = (L ? s.resistances : s.supports).filter(x => L ? x.price > e && x.price < t : x.price < e && x.price > t);
    $('#q_out').innerHTML = `<div class="card"><div class="verdict">${verdict}：每冒 1 元风险，博 ${F.n(rr, 1)} 元收益</div>
      <div class="grid g4" style="margin:12px 0"><div class="kpi"><span class="k">建议股数</span><span class="v">${sh} 股</span><span class="s mut">约 ${F.usd(pos, 0)}，占账户 ${F.n(pos / a * 100, 0)}%</span></div><div class="kpi"><span class="k">止损时亏损</span><span class="v">${F.usd(sh * riskPS, 0)}</span><span class="s mut">每股 ${F.usd(riskPS)}（${F.n(riskPS / e * 100, 1)}%）</span></div><div class="kpi"><span class="k">到目标时盈利</span><span class="v">${F.usd(sh * rewPS, 0)}</span><span class="s mut">每股 ${F.usd(rewPS)}（${F.n(rewPS / e * 100, 1)}%）</span></div><div class="kpi"><span class="k">保本所需胜率</span><span class="v">${F.n(be, 0)}%</span><span class="s mut">胜率低于它，长期做下去会亏</span></div></div>
      <p class="mut sm">股数 = 账户 × 单笔可亏比例 ÷ 每股风险 = ${F.usd(a, 0)} × ${r}% ÷ ${F.usd(riskPS)}，向下取整。未计佣金与滑点。</p>
      ${warn.map(w => `<div class="note">${w}</div>`).join('')}
      <h3>这笔交易成立，依赖这些假设</h3><ul class="plain"><li>价格能${L ? '涨' : '跌'}到 ${F.usd(t)}。${between.length ? `途中要先${L ? '突破' : '跌破'} ${between.map(x => `${F.usd(x.price)}（${esc(x.label)}）`).join('、')}。` : '途中没有明显的技术关口。'}</li><li>${F.usd(st)} 这个止损位有意义：价格到这里说明判断错了，而不只是正常波动。${L && sup ? `最近的支撑在 ${F.usd(sup.price)}（${esc(sup.label)}）。` : ''}</li><li>止损能按设定价成交。财报、突发消息造成的跳空会让实际亏损超过 ${F.usd(sh * riskPS, 0)}。</li><li>你会在触发时真的执行，而不是临时改主意。</li></ul>${src(s.source + '，计算在本地完成', s.asOf)}</div>`;
  };
  $$('#q_side,#q_e,#q_s,#q_t,#q_a,#q_r').forEach(e => e.oninput = calc); calc();
};

Trade.levels = function (b, c) {
  const s = c.snap, atr = s.atr || s.price * 0.02;
  const row = (x, type) => `<tr><td><span class="tag ${type === '压力' ? 'warn' : 'ok'}">${type}</span></td><td class="n b">${F.usd(x.price)}</td><td class="n">${F.p((x.price / s.price - 1) * 100, 1)}</td><td>${esc(x.label)}</td><td class="sm mut">${type === '压力' ? '收盘站上并在随后两天守住，才算有效突破；冲高后收回下方是假突破。' : '盘中跌破但收盘收回，支撑仍有效；连续两天收在下方则视为失守。'}</td></tr>`;
  const R = s.resistances.slice(0, 4).reverse(), S = s.supports.slice(0, 4), up = R[R.length - 1], dn = S[0];
  b.innerHTML = `<div class="card"><h2>价位地图</h2><div id="lvchart">${loading()}</div><div class="scroll"><table><tr><th>类型</th><th class="n">价位</th><th class="n">距现价</th><th>为什么重要</th><th>怎样算确认</th></tr>
    ${R.map(x => row(x, '压力')).join('')}<tr style="background:var(--accent-soft)"><td><span class="tag acc">现价</span></td><td class="n b">${F.usd(s.price)}</td><td></td><td colspan="2">RSI ${F.n(s.rsi, 0)}，日均波幅约 ${F.usd(atr)}（${F.n(atr / s.price * 100, 1)}%）</td></tr>${S.map(x => row(x, '支撑')).join('')}</table></div>
    ${!R.length ? '<p class="mut sm">上方一年内没有可参考的压力位（接近或处于一年新高）。</p>' : ''}${!S.length ? '<p class="mut sm">下方一年内没有可参考的支撑位。</p>' : ''}
    <h3>四个最要紧的位置</h3><ul class="plain"><li><b>最近支撑</b>：${dn ? `${F.usd(dn.price)}，${esc(dn.label)}` : '暂无'}</li><li><b>最近压力</b>：${up ? `${F.usd(up.price)}，${esc(up.label)}` : '暂无'}</li><li><b>向上突破位</b>：${up ? `收盘站上 ${F.usd(up.price)}，下一个目标看 ${R.length > 1 ? F.usd(R[R.length - 2].price) : F.usd(s.hi52) + '（一年高点）'}` : '已在一年高位附近，无上方参照'}</li><li><b>看多观点的失效区</b>：${dn ? `收盘跌破 ${F.usd(dn.price)}，下一档在 ${S[1] ? F.usd(S[1].price) : F.usd(s.lo52) + '（一年低点）'}` : '暂无'}</li></ul>
    <p class="mut sm">价位由近一年日线计算：20/50/100/200 日均线、52 周高低点，以及近半年内多次转折的价格。它们是很多交易者会看的位置，不保证有效。</p>${src(s.source + '，价位为本地计算', s.asOf)}</div>`;
  mount('#lvchart', async () => {
    const h = await api('/api/history?symbol=' + s.symbol), a = h.c.slice(-126), all = [...a, ...R.map(x => x.price), ...S.map(x => x.price)], mn = Math.min(...all) * 0.98, mx = Math.max(...all) * 1.02, W = 760, H = 230, y = v => 10 + (mx - v) / (mx - mn) * (H - 20), x = i => i / (a.length - 1) * (W - 90);
    const line = (v, col) => `<line x1="0" x2="${W - 90}" y1="${y(v)}" y2="${y(v)}" stroke="var(${col})" stroke-dasharray="4 4" opacity=".7"/><text x="${W - 86}" y="${y(v) + 4}" font-size="11" fill="var(${col})">${F.n(v)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin-bottom:8px">${R.map(v => line(v.price, '--warn')).join('')}${S.map(v => line(v.price, '--ok')).join('')}<polyline fill="none" stroke="var(--accent)" stroke-width="1.8" points="${a.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/></svg><div class="sm mut" style="margin:-6px 0 10px">近半年收盘价；虚线为下表的压力位与支撑位。</div>`;
  });
};
