// 配置与买入计划（二）：按金额建组合
Plan.build = function (b) {
  const TPL = {
    my: ['我自己选的股票', null, ''],
    safe: ['保守：先求不亏', 'SPY 25, VTV 15, AGG 45, SHY 15', '四成股票、六成债券。波动小，长期回报也相应较低。'],
    mid: ['适中：攻守平衡', 'SPY 40, QQQ 15, VTV 10, AGG 30, SHY 5', '约六成半股票、三成半债券。'],
    bold: ['激进：追求成长', 'QQQ 35, SPY 30, SMH 15, IWM 10, AGG 10', '九成股票且偏科技。回撤可能超过三成，要确认自己拿得住。'],
  };
  const s = store.get('build', { amt: 20000, tpl: 'my', list: Watch.get().slice(0, 5).map(x => x + ' 20').join(', '), n: 3, stop: 15, frac: false });
  b.innerHTML = `<div class="card"><div class="form"><label class="f">投入金额（美元）<input class="w" id="b_a" type="number" value="${s.amt}"></label>
    <label class="f">组合类型<select id="b_t">${Object.entries(TPL).map(([k, v]) => `<option value="${k}" ${s.tpl === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
    <label class="f">分几次买入<select id="b_n">${[1, 2, 3, 4].map(n => `<option ${s.n == n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="f">单只止损线 −%<input class="w" id="b_s" type="number" value="${s.stop}"></label>
    <label class="f">碎股<select id="b_f"><option value="0">只买整股</option><option value="1" ${s.frac ? 'selected' : ''}>可以买碎股</option></select></label></div>
    <label class="f">持仓与权重（代码 + 占比%，逗号分隔；不写占比则平均分配）<input id="b_l" value="${esc(s.list)}"></label>
    <p class="mut sm" id="b_d" style="margin:6px 0 10px"></p><button class="go" id="b_go">生成买入步骤</button></div><div id="b_out"></div>`;
  const desc = () => { const t = TPL[$('#b_t').value]; $('#b_d').textContent = t[2] ? t[2] + ' 这是常见的示例配比，不是为你定制的建议。' : ''; };
  $('#b_t').onchange = () => { const t = TPL[$('#b_t').value]; if (t[1]) $('#b_l').value = t[1]; desc(); };
  const run = () => {
    const amt = +$('#b_a').value || 0, n = +$('#b_n').value, stop = Math.abs(+$('#b_s').value || 15), frac = $('#b_f').value === '1';
    let items = $('#b_l').value.split(/[,，;；\n]+/).map(x => x.trim()).filter(Boolean).map(x => { const m = x.toUpperCase().match(/^([A-Z0-9.\-]{1,8})\s*([\d.]+)?%?$/); return m ? { sym: m[1], w: m[2] ? +m[2] : null } : null; }).filter(Boolean).slice(0, 12);
    if (!items.length || amt <= 0) { $('#b_out').innerHTML = '<div class="note">请填写金额和至少一个代码。</div>'; return; }
    if (items.some(i => i.w == null)) items.forEach(i => i.w = 100 / items.length);
    const tw = items.reduce((a, i) => a + i.w, 0); items.forEach(i => i.w = i.w / tw * 100);
    store.set('build', { amt, tpl: $('#b_t').value, list: $('#b_l').value, n, stop, frac });
    mount('#b_out', async () => {
      const data = await api('/api/watch?symbols=' + items.map(i => i.sym).join(',')), by = {}; data.forEach(d => by[d.symbol] = d);
      const bad = items.filter(i => !by[i.sym] || by[i.sym].error); items = items.filter(i => by[i.sym] && !by[i.sym].error);
      if (!items.length) return '<div class="note">这些代码都取不到行情。</div>';
      let used = 0; items.forEach(i => { const q = by[i.sym]; i.q = q; i.target = amt * i.w / 100; i.shares = frac ? Math.floor(i.target / q.price * 1000) / 1000 : Math.floor(i.target / q.price); i.cost = i.shares * q.price; used += i.cost; });
      const cash = amt - used, maxLoss = used * stop / 100, heavy = items.filter(i => i.w > 20.01 && !/^(SPY|QQQ|VTV|AGG|SHY|TLT|IWM|RSP|VTI|VOO|BND)$/.test(i.sym)), soon = items.filter(i => ok(i.q.nextEarningsDays) && i.q.nextEarningsDays >= 0 && i.q.nextEarningsDays <= 21), zero = items.filter(i => i.shares === 0);
      const per = k => frac ? Math.floor(k / n * 1000) / 1000 : Math.floor(k / n);
      return `${bad.length ? `<div class="note">以下代码取不到行情，已从方案中剔除：${bad.map(i => i.sym).join('、')}</div>` : ''}
      <div class="card"><h2>买什么、买多少</h2><div class="scroll"><table><tr><th>代码</th><th class="n">占比</th><th class="n">现价</th><th class="n">计划金额</th><th class="n">股数</th><th class="n">实际金额</th><th class="n">止损价（−${stop}%）</th><th>当前位置</th><th>下次财报</th></tr>
        ${items.map(i => `<tr class="rowlink" onclick="go('stock',{s:'${i.sym}'})"><td class="b">${i.sym}</td><td class="n">${F.n(i.w, 1)}%</td><td class="n">${F.usd(i.q.price)}</td><td class="n">${F.usd(i.target, 0)}</td><td class="n b">${i.shares}</td><td class="n">${F.usd(i.cost, 0)}</td><td class="n">${F.usd(i.q.price * (1 - stop / 100))}</td><td><span class="tag">${i.q.label || '—'}</span> <span class="mut sm">距高点 ${F.p(i.q.drawdown, 0)}</span></td><td class="sm">${i.q.nextEarnings ? esc(i.q.nextEarnings) : '—'}</td></tr>`).join('')}
        <tr><td class="b">合计</td><td class="n">100%</td><td></td><td class="n">${F.usd(amt, 0)}</td><td></td><td class="n b">${F.usd(used, 0)}</td><td colspan="3" class="mut">剩余现金 ${F.usd(cash, 0)}</td></tr></table></div>${src('Yahoo Finance 行情；Nasdaq 财报日', (items[0].q || {}).asOf + ' 价格，下单时以实时报价为准')}</div>
      <div class="card"><h2>具体怎么操作</h2><ol class="steps">
        <li><b>先逐只体检。</b>个股点上表任意一行，看财报健康度和估值，不达标或看不懂的宁可换掉。指数基金和债券基金不需要这一步。</li>
        <li><b>${n === 1 ? '一次买入。' : `分 ${n} 次买入，每次约 ${F.usd(used / n, 0)}。`}</b>${n === 1 ? '按上表股数用限价单买入。' : `第 1 次现在执行：${items.map(i => `${i.sym} ${per(i.shares)} 股`).join('、')}。其余 ${n - 1} 次每隔两到四周执行一次，日期现在就定好写下来，到期不管涨跌都照做；最后一次补足剩余股数。`}</li>
        <li><b>用限价单。</b>限价设在现价附近，不用市价单，避免开盘和财报前后的跳空成交。</li>
        <li><b>挂好止损。</b>每只跌破上表止损价就卖出该只。全部触发时最多亏损约 <b>${F.usd(maxLoss, 0)}</b>（占投入的 ${F.n(maxLoss / amt * 100, 1)}%）。这个数字你能接受再开始。</li>
        ${soon.length ? `<li><b>留意财报。</b>${soon.map(i => `${i.sym}（${i.q.nextEarningsDays} 天后）`).join('、')} 即将公布业绩，财报后股价常有一成以上的跳动。可以把这几只的后续批次安排在财报之后。</li>` : ''}
        <li><b>定期复查。</b>每季度财报后回到体检页看一遍；单只占比超过组合的 ${Math.max(30, Math.round(100 / items.length * 1.5))}% 时减回原定比例。</li></ol>
        ${heavy.length ? `<div class="note">集中度提醒：${heavy.map(i => i.sym).join('、')} 单只占比超过 20%。个股占比越高，一家公司出问题对整体的伤害越大。</div>` : ''}
        ${zero.length ? `<div class="note">${zero.map(i => i.sym).join('、')} 的股价高于分配到的金额，整股一股也买不了。可以改成允许碎股，或调高它的占比。</div>` : ''}
        <div class="note">关于收益目标：没有任何买入方案能保证收益，10% 以上的回报目标意味着要承受相应的下跌。这份步骤解决的是“怎么有纪律地买”，买的对不对取决于第 1 步的体检和你自己的判断。</div></div>`;
    });
  };
  $('#b_go').onclick = run; desc(); run();
};
