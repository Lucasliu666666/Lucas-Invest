// 找股票：按常见思路初筛候选
App.views.discover = function (app) {
  app.innerHTML = `<h1>找股票</h1><p class="lead">这里只做初筛，给出一批值得进一步研究的候选。点任意一行可进入该股票的体检页，核对财报质量与估值。</p><div id="dz"></div>${DISCLAIMER}`;
  const AR = { 'Strong Buy': '强烈买入', Buy: '买入', Hold: '持有', Underperform: '跑输大盘', Sell: '卖出', 'Strong Sell': '强烈卖出' };
  const rating = r => { if (!r) return '—'; const m = r.match(/^([\d.]+) - (.+)$/); return m ? `${AR[m[2]] || esc(m[2])} <span class="mut sm">${m[1]}</span>` : esc(r); };
  const table = (rows, note, d) => !rows.length ? `<p class="mut">当前没有符合条件的股票。</p>${src(d.source, F.t(d.fetchedAt))}` : `<div class="scroll"><table><tr><th>代码</th><th>公司</th><th class="n">现价</th><th class="n">当日</th><th class="n">距52周高点</th><th class="n">市值（美元）</th><th class="n">市盈率</th><th class="n">预期市盈率</th><th class="n">成交量/3月均量</th><th>分析师共识</th></tr>
    ${rows.map(q => `<tr class="rowlink" onclick="go('stock',{s:'${esc(q.symbol)}'})"><td class="b">${esc(q.symbol)}</td><td>${esc(q.name)}</td><td class="n">${F.n(q.price)}</td><td class="n">${F.chg(q.chgPct)}</td><td class="n">${F.p(q.fromHigh, 1)}</td><td class="n">${F.big(q.marketCap)}</td><td class="n">${ok(q.pe) ? F.n(q.pe, 1) : '<span class="mut">亏损/无</span>'}</td><td class="n">${ok(q.forwardPE) ? F.n(q.forwardPE, 1) : '—'}</td><td class="n">${ok(q.volRatio) ? F.n(q.volRatio, 1) + ' 倍' : '—'}</td><td>${rating(q.rating)}</td></tr>`).join('')}</table></div>
    <p class="mut sm" style="margin:8px 0 0">${note}</p>${src(d.source, F.t(d.fetchedAt) + ' 获取')}`;
  const scr = (id, filter, note) => body => mount(body, async () => { const d = await api('/api/screen?id=' + id); return `<div class="card">${table(filter ? d.rows.filter(filter) : d.rows, note, d)}</div>`; });
  tabs($('#dz'), [
    { id: 'drop', label: '今天大跌的大公司', render: body => mount(body, async () => {
      const d = await api('/api/screen?id=day_losers'), rows = d.rows.filter(q => q.marketCap >= 1e10).sort((a, b) => a.chgPct - b.chgPct);
      const syms = rows.slice(0, 6).map(r => r.symbol);
      setTimeout(() => syms.forEach(s => mount('#why-' + s.replace(/\W/g, '_'), async () => { const n = await api('/api/news?symbol=' + s); const it = n.items.slice(0, 3); return it.length ? `<ul class="plain sm">${it.map(i => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a> <span class="mut">${i.time ? F.t(i.time) : esc(i.ago || '')}</span></li>`).join('')}</ul>` : '<span class="mut sm">暂无相关新闻</span>'; })), 0);
      return `<div class="card"><div class="info">逢低布局的思路是：只在“好公司遇到坏消息”时出手。这里先列出市值 100 亿美元以上、今天跌幅居前的公司；它是不是好公司、跌得够不够深，请点进体检页看「越跌越买资格」。</div>${table(rows, '筛选条件：当日跌幅榜中市值不低于 100 亿美元的公司，按跌幅排序。', d)}</div>
      ${syms.length ? `<div class="card"><h2>它们为什么跌？相关新闻标题</h2>${syms.map(s => `<h3>${s}</h3><div id="why-${s.replace(/\W/g, '_')}"></div>`).join('')}<div class="src">数据来源：Yahoo Finance 新闻聚合；标题保留英文原文，点击可看全文。新闻与下跌的因果关系需要你自己判断。</div></div>` : ''}`;
    }) },
    { id: 'value', label: '便宜的大公司', render: scr('undervalued_large_caps', null, '筛选条件（Yahoo 预设）：大市值、市盈率偏低、PEG 小于 1。低市盈率也可能意味着盈利将下滑，需结合体检页判断。') },
    { id: 'growth', label: '便宜的成长股', render: scr('undervalued_growth_stocks', null, '筛选条件（Yahoo 预设）：每股收益增速 25% 以上且市盈率、PEG 偏低。') },
    { id: 'small', label: '小盘成长', render: scr('aggressive_small_caps', q => q.marketCap < 2e9, '筛选条件：Yahoo 预设的高盈利增长小盘股，再限定市值低于 20 亿美元。小盘股流动性差、波动大，仓位要小。') },
    { id: 'tech', label: '成长型科技股', render: scr('growth_technology_stocks', null, '筛选条件（Yahoo 预设）：科技行业中营收与盈利增速 25% 以上的公司。高增长通常已反映在高估值里。') },
    { id: 'div', label: '稳健分红', render: body => {
      const def = 'KO PG JNJ PEP MCD WMT XOM CVX ABBV ADP LOW CL';
      body.innerHTML = `<div class="card"><div class="form"><label class="f" style="flex:1;min-width:260px">要比较的分红股（最多 16 只）<input id="dvs" value="${esc(store.get('divs', def))}"></label><button class="go" id="dvgo">比较</button></div><div id="dvout"></div></div>`;
      const run = () => { const a = Watch.parse($('#dvs').value).slice(0, 16); store.set('divs', a.join(' ')); mount('#dvout', async () => {
        const rows = (await api('/api/dividends?symbols=' + a.join(','))).sort((x, y) => (y.annualized || -99) - (x.annualized || -99));
        return `<div class="scroll"><table><tr><th>代码</th><th>公司</th><th class="n">股息率</th><th class="n">近5年股息年增</th><th class="n">派息占净利润</th><th class="n">自由现金流覆盖</th><th class="n">近10年总回报（股息再投资）</th><th class="n">年化</th><th class="n">仅股价涨幅</th></tr>
        ${rows.map(r => r.error ? `<tr><td class="b">${r.symbol}</td><td colspan="8">${NA}</td></tr>` : `<tr class="rowlink" onclick="go('stock',{s:'${r.symbol}'})"><td class="b">${r.symbol}</td><td>${esc(r.name)}</td><td class="n">${F.pc(r.yield, 2)}</td><td class="n">${F.pc(r.divGrowth5)}</td><td class="n">${ok(r.payout) ? F.pc(r.payout, 0) + (r.payout > 80 ? ' <span class="tag warn">偏高</span>' : '') : '—'}</td><td class="n">${ok(r.fcfCover) ? F.n(r.fcfCover, 1) + ' 倍' + (r.fcfCover < 1 ? ' <span class="tag warn">不足</span>' : '') : '—'}</td><td class="n b">${F.p(r.totalReturn, 0)}</td><td class="n">${F.pc(r.annualized)}</td><td class="n mut">${F.p(r.priceReturn, 0)}</td></tr>`).join('')}</table></div>
        <p class="mut sm" style="margin:8px 0 0">默认名单是长期连续提高分红的知名公司，仅作起点，你可以改成任何代码；“连续 25 年增加股息”的资格请以公司公告为准。总回报用复权价计算（约 ${F.n((rows.find(r => r.years) || {}).years, 1)} 年），股息率为过去 12 个月已派股息 ÷ 现价，派息占比与现金流覆盖取最近财年年报。</p>${src('Yahoo Finance 复权价与派息记录；SEC EDGAR 年报', (rows.find(r => r.asOf) || {}).asOf)}`;
      }); };
      $('#dvgo').onclick = run; run();
    } },
    { id: 'insider', label: '内部人动向', render: body => mount(body, async () => {
      const rows = (await api('/api/watch?symbols=' + Watch.get().join(','))).filter(x => !x.error && x.insider).sort((a, b) => (b.insider.buys3m || 0) - (a.insider.buys3m || 0));
      return `<div class="card"><div class="info">管理层用自己的钱在公开市场买入，是比“卖出”更有信息量的信号（卖出常常只是套现或缴税）。免费公开数据无法做全市场排名，这里统计你的自选股。</div><div class="scroll"><table><tr><th>代码</th><th class="n">现价</th><th class="n">近3个月公开市场买入笔数</th><th class="n">近3个月公开市场卖出笔数</th><th class="n">近3个月净增减股数（含股权激励）</th><th>读法</th></tr>
      ${rows.map(x => `<tr class="rowlink" onclick="go('stock',{s:'${x.symbol}'})"><td class="b">${x.symbol}</td><td class="n">${F.n(x.price)}</td><td class="n">${F.n(x.insider.buys3m, 0)}</td><td class="n">${F.n(x.insider.sells3m, 0)}</td><td class="n ${F.cls(x.insider.net3m)}">${F.n(x.insider.net3m, 0)}</td><td>${!ok(x.insider.buys3m) ? '<span class="tag">笔数过多，未统计</span>' : x.insider.buys3m > 0 && x.insider.buys3m >= x.insider.sells3m ? '<span class="tag ok">买入占优</span>' : x.insider.buys3m > 0 ? '<span class="tag">有买有卖</span>' : x.insider.sells3m > 0 ? '<span class="tag warn">只有卖出</span>' : '<span class="tag">无交易</span>'}</td></tr>`).join('')}</table></div><p class="mut sm" style="margin:8px 0 0">买卖笔数按逐笔申报记录统计，只算公开市场交易；净增减股数为 Nasdaq 汇总口径，包含股权激励授予和缴税扣股。</p>${src('Nasdaq 内部人交易（源自 SEC Form 4 申报）', '')}</div>`;
    }) },
  ], 'discover');
};
