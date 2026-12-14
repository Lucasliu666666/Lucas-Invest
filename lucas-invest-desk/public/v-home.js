// 首页：按“我现在想做什么”选场景；数据源状态页
App.views.home = function (app) {
  const scenes = [
    ['market', '🌤', '看看今天市场怎么样', '大盘涨跌、利率松紧、资金在买什么、这周有哪些大事，一页看完。', ['大盘与板块', '利率环境', '本周日历', '自选股异动', '期权异常']],
    ['discover', '🔎', '帮我找值得研究的股票', '从全市场里按常见思路初筛出一批候选，再逐个点进去体检。', ['大跌的大公司', '便宜的好公司', '小盘成长', '稳健分红', '内部人动向']],
    ['stock', '🩺', '给一只股票做体检', '输入代码，用十年财报和最新预期回答：它赚钱稳不稳、贵不贵、值多少钱。', ['财报健康度', '成长性价比', '值多少钱', '同行对比', '公告与新闻']],
    ['plan', '🧭', '帮我定配置和买入计划', '手里有一笔钱，怎么分股票和债券、怎么分批买、每只买几股。', ['股债再平衡', '越跌越买计划', '按金额建组合']],
    ['trade', '🎯', '下单前再想一遍', '买卖之前算清楚：亏得起吗、关键价位在哪、错了怎么办、我漏了什么。', ['这笔值不值', '关键价位', '三种剧本', '盲点检查']],
    ['review', '📒', '复盘我的交易', '贴上交易记录，找出反复犯的错和最赚钱的做法，给出三条纪律。', ['胜率与盈亏比', '亏损模式', '三条规则']],
  ];
  app.innerHTML = `
  <h1>今天想解决什么问题？</h1>
  <p class="lead">选一个最接近你当下需要的场景。行情、新闻与财务数据通过云端接口按需查询；每项数据以来源和实际更新时间为准。</p>
  <div class="card" style="padding:12px 20px"><div class="strip" id="strip">${loading('正在获取行情…')}</div></div>
  <div class="grid g3">${scenes.map(s => `<a class="card scene" href="#${s[0]}"><span class="ico">${s[1]}</span><b>${s[2]}</b><p>${s[3]}</p><ul>${s[4].map(x => `<li>${x}</li>`).join('')}</ul></a>`).join('')}</div>
  <div class="card" style="margin-top:14px">
    <h2>我的自选股</h2>
    <p class="mut sm" style="margin:-6px 0 10px">各页面里的“自选股”都用这份名单。用空格或逗号分隔，最多 20 只。</p>
    <div class="form"><input id="wl" style="flex:1;min-width:260px" value="${esc(Watch.get().join(' '))}"><button class="go" id="wlSave">保存</button><span class="mut sm" id="wlMsg"></span></div>
  </div>${DISCLAIMER}`;
  $('#wlSave').onclick = () => { const a = Watch.parse($('#wl').value); if (!a.length) return; Watch.set(a); $('#wl').value = a.join(' '); $('#wlMsg').textContent = `已保存 ${a.length} 只`; };
  mount('#strip', async () => {
    const o = await api('/api/overview');
    const items = [...o.indices, ...o.assets.slice(0, 5)].filter(x => !x.error);
    const y = o.rates ? `<span>10年期美债<b>${F.n(o.rates.y10.now)}%</b>${F.bp(o.rates.y10.dBp)}</span>` : '';
    return items.map(x => `<span>${esc(x.cn)}<b>${F.n(x.price)}</b>${F.chg(x.chgPct)}</span>`).join('') + y;
  });
};

App.views.sources = function (app) {
  app.innerHTML = `<h1>数据源</h1><p class="lead">每个数字从哪来、现在连不连得上。页面通过 Netlify Functions 在服务端查询公开数据，主源失败时尝试备用源，并标注实际来源。</p><div class="card" id="hs"></div>
  <div class="card"><h2>时效说明</h2><ul class="plain">
  <li><b>行情</b>：打开对应页面或点击右上角“刷新数据”时发起查询；服务端会按数据类型缓存约 30 秒至 30 分钟。Yahoo 与 Nasdaq 的免费行情可能延迟（部分品种最长约 15 分钟），不是逐笔实时行情。</li>
  <li><b>国债收益率</b>：美国财政部每个交易日收盘后公布一次，页面显示的是最近一个已公布日期。</li>
  <li><b>财务数据</b>：直接取自公司提交给美国证监会的年报，口径为最近一个完整财年，不含之后的季度；新年报披露后自动更新。</li>
  <li><b>分析师预期、内部人交易、机构持股</b>：来自 Nasdaq，更新频率为日级到季度级（机构持股按季度披露）。</li>
  <li><b>期权</b>：延迟行情，统计未来 45 天内到期的合约。公开数据看不到逐笔大单，页面用“成交量远超未平仓量”作为近似信号。</li>
  <li><b>暂未接入</b>：社交媒体账号监控、CME 降息概率、全市场宽度（均线上方个股占比、涨跌家数）需要付费或授权数据，本版本没有接入，也不会用估算值代替。</li></ul></div>`;
  mount('#hs', async () => {
    const h = await api('/api/health');
    return `<div class="scroll"><table><tr><th>数据源</th><th>用在哪里</th><th>状态</th><th class="n">响应</th></tr>${h.sources.map(s => `<tr><td class="b">${esc(s.name)}</td><td>${esc(s.use)}</td><td>${s.ok ? '<span class="tag ok">正常</span>' : `<span class="tag bad">连接失败</span>`}</td><td class="n">${s.ms} ms</td></tr>`).join('')}</table></div>${src('实时连通性检测', F.t(h.checkedAt))}
    ${h.sources.some(s => !s.ok) ? '<div class="note">有数据源连不上。如果某个数据源失败，其他可用来源仍可能正常提供数据；请检查部署环境变量、服务商可用性及该源的访问限制。</div>' : ''}`;
  });
};
