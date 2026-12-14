// 下单前检查（二）：三种剧本、盲点检查
Trade.scenarios = function (b, c) {
  const s = c.snap, R = s.resistances, S = s.supports, r1 = R[0], r2 = R[1], s1 = S[0], s2 = S[1], p = c.prof, atr = s.atr || s.price * 0.02;
  const hiT = r1 ? r1.price : s.hi52, loT = s1 ? s1.price : s.price - 2 * atr;
  const up2 = r2 ? r2.price : hiT + 3 * atr, dn2 = s2 ? s2.price : loT - 3 * atr;
  const er = ok(p.nextEarningsDays) && p.nextEarningsDays >= 0 && p.nextEarningsDays <= 30 ? `<div class="note">${p.nextEarningsDays} 天后（${esc(p.nextEarnings)}${p.nextEarningsEstimated ? '，预估日期' : ''}）公布财报。财报会直接决定走哪个剧本，财报前建立的仓位要按“可能跳空”来控制大小。</div>` : '';
  const sc = (cls, title, rows) => `<div class="sc ${cls}"><h3>${title}</h3><table>${rows.map(([k, v]) => `<tr><td style="width:92px" class="mut">${k}</td><td>${v}</td></tr>`).join('')}</table></div>`;
  b.innerHTML = `<div class="card"><div class="info">不猜会走哪条路，只事先写好：看到什么就做什么。现价 ${F.usd(s.price)}，当前状态：${s.label || '—'}。</div>${er}
    ${sc('bull', '看涨剧本', [
      ['触发条件', r1 ? `收盘站上 <b>${F.usd(hiT)}</b>（${esc(r1.label)}）` : `收盘创一年新高，站上 <b>${F.usd(hiT)}</b>`],
      ['确认信号', `突破当天成交量高于近三个月平均水平，且随后两个交易日收盘都没有跌回 ${F.usd(hiT)} 下方。`],
      ['失效价位', `收盘跌回 <b>${F.usd(hiT - atr)}</b> 以下（突破位下方一个日均波幅），说明是假突破。`],
      ['可执行动作', `确认后再买入或加仓，止损放在失效价位；第一目标 <b>${F.usd(up2)}</b>${r2 ? `（${esc(r2.label)}）` : '（突破位上方三个日均波幅）'}。到第一目标后卖出一部分，把余下仓位的止损上移到成本价。`]])}
    ${sc('', '中性剧本', [
      ['触发条件', `价格在 <b>${F.usd(loT)}</b> 与 <b>${F.usd(hiT)}</b> 之间来回，没有收盘突破任何一边。`],
      ['确认信号', `成交量萎缩，RSI 在 40–60 之间（当前 ${F.n(s.rsi, 0)}）。`],
      ['失效价位', '任何一边被收盘突破，即转入对应的看涨或看跌剧本。'],
      ['可执行动作', `已有仓位：持有不动，不加不减。没有仓位：只在靠近区间下沿 ${F.usd(loT)} 时考虑小仓位买入；在区间中部不交易。`]])}
    ${sc('bear', '看跌剧本', [
      ['触发条件', `收盘跌破 <b>${F.usd(loT)}</b>${s1 ? `（${esc(s1.label)}）` : '（现价下方两个日均波幅）'}`],
      ['确认信号', `跌破当天放量，随后反弹到 ${F.usd(loT)} 附近却站不回去。`],
      ['失效价位', `收盘重新站上 <b>${F.usd(loT + atr)}</b>，说明是假跌破。`],
      ['可执行动作', `短线仓位按计划止损离场，不摊低成本。下一个可能止跌的位置在 <b>${F.usd(dn2)}</b>${s2 ? `（${esc(s2.label)}）` : ''}。长期投资者此时回到体检页确认基本面有没有变坏：没变坏，按“越跌越买计划”的买入线等待；变坏了就卖出。`]])}
    <p class="mut sm">剧本里的价位取自“关键价位”页，缓冲距离为一个日均波幅（${F.usd(atr)}）。规则是通用的技术分析约定，不是对走势的判断。</p>${src(s.source + '；Nasdaq 财报日', s.asOf)}</div>`;
};

Trade.blind = function (b, c) {
  const s = c.snap, p = c.prof, L = c.L || {}, D = c.D || {}, r = p.revisions, items = [], cat = [];
  const add = (lvl, t, d) => items.push([lvl, t, d]);
  const rev = r && ok(r.yrNow) && r.yrMonthAgo ? (r.yrNow / r.yrMonthAgo - 1) * 100 : null;
  if (ok(c.pe) && c.pe > 40) add(2, `估值很高：市盈率 ${F.n(c.pe, 0)} 倍`, '价格里已经包含了多年的高增长。只要增长放缓，即使公司仍然很好，股价也可能大跌。');
  if (c.fund && L.netIncome < 0) add(2, '公司最近一个财年是亏损的', `净亏损 ${F.big(-L.netIncome)}。要确认账上现金还能撑多久，以及是否需要增发股票融资。`);
  if (ok(c.fcfYield) && ok(c.y10) && c.fcfYield < c.y10 && L.netIncome > 0) add(1, `自由现金流收益率 ${F.pc(c.fcfYield, 1)}，低于 10 年期美债的 ${F.n(c.y10)}%`, '买它的现金回报不如买国债，你押注的是未来的增长。');
  if (ok(L.capexToNI) && L.capexToNI > 60) add(1, `资本开支相当于净利润的 ${F.pc(L.capexToNI, 0)}`, '大量利润要重新投回去。这些投资未来能不能赚回来，是最需要想清楚的假设。');
  if (ok(L.ocfToNI) && L.ocfToNI < 0.8 && L.netIncome > 0) add(2, `经营现金流只有净利润的 ${F.n(L.ocfToNI, 2)} 倍`, '账面利润没有变成现金，留意应收账款和存货。');
  if (ok(L.debtYears) && L.debtYears > 4) add(1, `长期负债需要 ${F.n(L.debtYears, 1)} 年净利润才能还清`, '利率高企时，再融资成本会侵蚀利润。');
  if (ok(D.revYoY) && ok(D.revCagr3) && D.revYoY < D.revCagr3 - 5) add(1, `营收增长在放缓：最近一年 ${F.p(D.revYoY, 1)}，近三年年均 ${F.pc(D.revCagr3)}`, '');
  if (ok(rev) && rev < -1) add(2, `分析师一个月内把本财年盈利预期下调了 ${F.n(-rev, 1)}%`, `上调 ${r.yrUp || 0} 家、下调 ${r.yrDown || 0} 家。预期下修通常不会只发生一次。`);
  if (p.surprises && p.surprises[0] && p.surprises[0].pct < 0) add(1, `最近一个季度业绩低于预期 ${F.n(-p.surprises[0].pct, 1)}%`, esc(p.surprises[0].quarter));
  if (p.insider && p.insider.sells3m > 0 && p.insider.buys3m === 0) add(1, `内部人近三个月卖出 ${p.insider.sells3m} 笔，没有公开市场买入`, '卖出原因很多，单独看不说明问题；和估值偏高、预期下调同时出现时要警惕。');
  if (p.short && p.short.daysToCover > 5) add(1, `空头回补天数 ${F.n(p.short.daysToCover, 1)} 天`, '有相当多的资金在押注它下跌。他们可能知道你不知道的事，也可能在利好时被迫买回、推高股价。');
  if (ok(s.rsi) && s.rsi > 70) add(1, `短线过热：RSI ${F.n(s.rsi, 0)}`, '此时追高，遇到正常回调就可能触发止损。');
  if (ok(s.ma200) && s.price < s.ma200) add(1, `股价在 200 日均线（${F.usd(s.ma200)}）下方`, '长期趋势偏弱，“便宜”可能还会更便宜。');
  if (ok(s.drawdown) && s.drawdown < -30) add(1, `已从一年高点下跌 ${F.n(-s.drawdown, 0)}%`, '大跌本身不是买入理由，要先弄清市场在担心什么。');
  if (ok(c.upside) && c.upside < 0) add(1, `现价已高于分析师平均目标价（${F.usd(p.target.mean)}）`, '连通常偏乐观的卖方分析师都认为空间有限。');
  if (p.target && p.target.sell === 0 && p.target.buy >= 10 && p.target.buy / (p.target.buy + p.target.hold) > 0.85) add(0, `分析师几乎一边倒看多（买入 ${p.target.buy}、持有 ${p.target.hold}、卖出 0）`, '共识高度一致时，好消息多半已在价格里，任何失望都会被放大。');
  if (p.institutional && p.institutional.pct > 90) add(0, `机构持股 ${F.pc(p.institutional.pct, 0)}`, '筹码集中在机构手里，一旦集体减仓，跌速会很快。');
  if (!c.fund) add(1, '没有可核对的结构化年报', '无法自动检查它的财务质量，请自行阅读公司披露。');
  const R0 = s.resistances[0], S0 = s.supports[0];
  if (p.nextEarnings) cat.push([ok(p.nextEarningsDays) ? p.nextEarningsDays : 40, `财报：${esc(p.nextEarnings)}${p.nextEarningsEstimated ? '（预估）' : ''}${ok(p.nextEarningsDays) ? '，' + p.nextEarningsDays + ' 天后' : ''}`, `好于预期并上调指引：有望向上挑战 ${R0 ? F.usd(R0.price) : '前高'}。不及预期或下调指引：可能回到 ${S0 ? F.usd(S0.price) : '前低'} 寻找支撑。${p.surprises && p.surprises.length ? `过去 ${p.surprises.length} 个季度中 ${p.surprises.filter(x => x.pct > 0).length} 次超预期。` : ''}`]);
  if (ok(rev)) cat.push([50, `盈利预期的方向：近一个月${Math.abs(rev) < 0.05 ? '没有变化' : rev > 0 ? '上调 ' + F.n(rev, 1) + '%' : '下调 ' + F.n(-rev, 1) + '%'}`, '持续上调的股票往往走得更远；开始下调是趋势转弱的早期信号。']);
  if (ok(c.y10)) cat.push([60, `利率：10年期美债 ${F.n(c.y10)}%，一周变化 ${c.d.rates.y10.wBp > 0 ? '+' : ''}${c.d.rates.y10.wBp} bp`, ok(c.pe) && c.pe > 30 ? '它的估值偏高，对利率敏感：利率上行压估值，下行是顺风。' : '利率上行会抬高所有股票的折现率，对高估值公司影响更大。']);
  if (R0 || S0) cat.push([70, `技术关口：上方 ${R0 ? F.usd(R0.price) : '—'}，下方 ${S0 ? F.usd(S0.price) : '—'}`, '收盘突破任何一边，都会引来按趋势交易的资金跟进。']);
  b.innerHTML = `<div class="grid g2"><div class="card"><h2>数据里能看到的风险点</h2>${items.length ? items.sort((x, y) => y[0] - x[0]).map(([l, t, d]) => `<div class="check"><span>${l === 2 ? '🔴' : l === 1 ? '🟠' : '🟡'}</span><span class="t" style="grid-column:2/4">${t}</span><span class="d">${d}</span></div>`).join('') : '<p class="mut">按内置的十几条规则，没有发现明显的数据层面风险。这不代表没有风险，只代表风险不在这些数字里。</p>'}
    ${src((c.fund ? c.fund.source + '；' : '') + (p.source || 'Nasdaq') + '；' + s.source, s.asOf)}</div>
    <div class="card"><h2>接下来可能推动股价的因素</h2><ol class="steps">${cat.sort((x, y) => x[0] - y[0]).map(x => `<li><b>${x[1]}</b><div class="sm mut">${x[2]}</div></li>`).join('')}<li><b>期权市场的动向</b><div class="sm" id="bl_opt"></div></li><li><b>最新公告与消息</b><div class="sm" id="bl_news"></div></li></ol><p class="mut sm">排序规则：已排期且最近的事件在前，持续性因素在后。新闻的轻重需要你自己判断。</p></div></div>
    <div class="card"><h2>试着推翻自己的想法</h2><label class="f">用一两句话写下你的判断（只保存在你的浏览器里）<textarea id="bl_th" style="min-height:70px;font-family:inherit" placeholder="例如：我认为它的云业务会继续高增长，现在的回调是买入机会。">${esc(store.get('thesis:' + s.symbol, ''))}</textarea></label>
    <h3>然后逐条回答</h3><ol class="steps"><li>我的判断里，哪些是能在财报或公告里查到的事实，哪些只是我的预期？</li><li>上面列出的风险点里，哪一条最可能让我的判断落空？我凭什么认为它不会发生？</li><li>站在把股票卖给我的那个人的位置，他卖出的理由可能是什么？</li><li>出现什么具体证据我会承认看错？<span class="mut">${c.fund && ok(D.revCagr3) ? `例如：营收增速跌破 ${Math.max(5, Math.round(D.revCagr3 / 2))}%、` : '例如：'}盈利预期被连续下调、收盘跌破 ${S0 ? F.usd(S0.price) : '我设定的止损位'}。</span></li><li>如果今天没有持仓，我还会按现价买入吗？</li></ol><p class="mut sm">这一栏不会替你下结论。写不出第 4 条答案的交易，通常说明还没想清楚。</p></div>`;
  $('#bl_th').oninput = e => store.set('thesis:' + s.symbol, e.target.value);
  mount('#bl_opt', async () => { const o = await api('/api/options?symbol=' + s.symbol); if (!ok(o.pcVolume)) return NA; const u = (o.unusual || [])[0]; return `<span class="mut">未来 45 天到期的合约中，看跌/看涨成交量之比为 ${F.n(o.pcVolume)}（${o.pcVolume > 1.2 ? '防守情绪偏重' : o.pcVolume < 0.6 ? '看涨押注偏多' : '多空大致均衡'}）。${u ? `权利金最大的一笔异常放量：${esc(u.expiry)} 到期、行权价 ${F.n(u.strike, 0)} 的${u.side}期权，成交 ${F.n(u.volume, 0)} 张，是未平仓量的 ${F.n(u.ratio, 1)} 倍；无法分辨买方还是卖方主导。` : '没有明显的异常放量。'}（Nasdaq 延迟行情）</span>`; });
  mount('#bl_news', async () => { const [n, f] = await Promise.all([api('/api/news?symbol=' + s.symbol).catch(() => ({ items: [] })), api('/api/filings?symbol=' + s.symbol).catch(() => ({ items: [] }))]); const fl = f.items.filter(i => /8-K|10-Q|10-K/.test(i.form)).slice(0, 2); const h = fl.map(i => `<div><span class="tag acc">${esc(i.formCn)}</span> <a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.date)}${i.items.length ? ' · ' + i.items.map(esc).join('、') : ''}</a></div>`).join('') + n.items.slice(0, 4).map(i => `<div><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a> <span class="mut">${i.time ? F.t(i.time) : ''}</span></div>`).join(''); return h || NA; });
};
