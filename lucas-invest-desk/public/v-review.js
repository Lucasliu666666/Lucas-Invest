// 交易复盘：贴上记录，找出模式，给出三条规则（全部在浏览器本地计算）
App.views.review = function (app) {
  const SAMPLE = `2026-09-02, 2026-09-05, NVDA, 多, 171.2, 178.9, 50, 突破
2026-09-08, 2026-09-09, TSLA, 多, 352.0, 341.5, 30, 追高
2026-09-10, 2026-09-10, TSLA, 多, 345.0, 338.2, 60, 追高
2026-09-15, 2026-10-01, MSFT, 多, 498.0, 521.4, 20, 回调买入
2026-09-22, 2026-09-23, COIN, 多, 310.5, 296.0, 40, 追高
2026-09-24, 2026-09-24, COIN, 空, 294.0, 301.8, 40, 追高
2026-10-05, 2026-10-20, AAPL, 多, 251.3, 262.9, 40, 回调买入
2026-10-12, 2026-10-13, PLTR, 多, 182.4, 174.1, 50, 财报前
2026-10-21, 2026-11-06, AVGO, 多, 344.0, 371.5, 25, 突破
2026-11-03, 2026-11-04, AMD, 多, 236.0, 224.3, 40, 财报前
2026-11-10, 2026-11-25, GOOGL, 多, 284.5, 297.0, 35, 回调买入
2026-11-17, 2026-11-18, TSLA, 多, 401.0, 389.9, 30, 追高`;
  app.innerHTML = `<h1>交易复盘</h1><p class="lead">把最近的交易贴进来，看清楚钱是怎么赚的、怎么亏的。记录只在你的浏览器里计算，不会上传。</p>
  <div class="card"><p style="margin:0 0 8px">每行一笔已平仓的交易，用逗号分隔：<b>买入日期, 卖出日期, 代码, 多/空, 入场价, 出场价, 股数, 当时的理由（可选）</b></p>
    <textarea id="rv_t" placeholder="2026-09-02, 2026-09-05, NVDA, 多, 171.2, 178.9, 50, 突破">${esc(store.get('trades', ''))}</textarea>
    <div class="form" style="margin:10px 0 0"><button class="go" id="rv_go">开始复盘</button><button class="ghost" id="rv_s">填入示例数据</button><span class="mut sm">“理由”一栏建议用固定的几个词（如 突破、回调买入、追高、财报前），这样才能按做法统计。可直接从 Excel 复制。</span></div></div><div id="rv_out"></div>${DISCLAIMER}`;
  const parse = txt => { const rows = [], bad = []; txt.split(/\n/).map(l => l.trim()).filter(Boolean).forEach((l, i) => {
    const p = l.split(/[,，\t]/).map(x => x.trim()); if (/日期|date/i.test(p[0])) return;
    const d1 = new Date(p[0]), d2 = new Date(p[1]), e = parseFloat(p[4]), x = parseFloat(p[5]), q = parseFloat(p[6]), short = /空|short|sell/i.test(p[3] || '');
    if (isNaN(d1) || isNaN(d2) || !(e > 0) || !(x > 0) || !(q > 0) || !p[2]) { bad.push(i + 1); return; }
    const pnl = (short ? e - x : x - e) * q; rows.push({ d1, d2, sym: p[2].toUpperCase(), short, e, x, q, tag: p[7] || '未注明', pnl, pct: (short ? e - x : x - e) / e * 100, days: Math.max(0, Math.round((d2 - d1) / 864e5)), size: e * q });
  }); rows.sort((a, b) => a.d1 - b.d1 || a.d2 - b.d2); return { rows, bad }; };
  const stat = a => { const w = a.filter(t => t.pnl > 0), l = a.filter(t => t.pnl < 0), sum = x => x.reduce((s, t) => s + t.pnl, 0), aw = w.length ? sum(w) / w.length : 0, al = l.length ? -sum(l) / l.length : 0; return { n: a.length, win: a.length ? w.length / a.length * 100 : 0, pnl: sum(a), aw, al, ratio: al ? aw / al : null, exp: a.length ? sum(a) / a.length : 0, days: a.length ? a.reduce((s, t) => s + t.days, 0) / a.length : 0 }; };
  const group = (rows, fn) => { const m = {}; rows.forEach(t => (m[fn(t)] = m[fn(t)] || []).push(t)); return Object.entries(m).map(([k, v]) => ({ k, ...stat(v) })).sort((a, b) => b.pnl - a.pnl); };
  const gt = (title, g) => `<div class="card"><h2>${title}</h2><div class="scroll"><table><tr><th></th><th class="n">笔数</th><th class="n">胜率</th><th class="n">合计盈亏</th><th class="n">平均每笔</th><th class="n">平均持有</th></tr>${g.map(x => `<tr><td class="b">${esc(x.k)}</td><td class="n">${x.n}</td><td class="n">${F.n(x.win, 0)}%</td><td class="n ${F.cls(x.pnl)}">${F.usd(x.pnl, 0)}</td><td class="n ${F.cls(x.exp)}">${F.usd(x.exp, 0)}</td><td class="n">${F.n(x.days, 1)} 天</td></tr>`).join('')}</table></div></div>`;
  const run = () => {
    const txt = $('#rv_t').value; store.set('trades', txt); const { rows, bad } = parse(txt), out = $('#rv_out');
    if (rows.length < 5) { out.innerHTML = `<div class="note">至少需要 5 笔格式正确的交易才能看出模式（目前识别到 ${rows.length} 笔${bad.length ? '，第 ' + bad.join('、') + ' 行格式有误' : ''}）。</div>`; return; }
    const S = stat(rows), W = rows.filter(t => t.pnl > 0), Lz = rows.filter(t => t.pnl < 0), sw = stat(W), sl = stat(Lz);
    const byTag = group(rows, t => t.tag), bySide = group(rows, t => t.short ? '做空' : '做多'), byHold = group(rows, t => t.days <= 1 ? '当天或隔夜' : t.days <= 7 ? '2–7 天' : '一周以上'), bySym = group(rows, t => t.sym);
    // 亏损后的下一笔
    let after = []; rows.forEach((t, i) => { if (i && rows[i - 1].pnl < 0 && (t.d1 - rows[i - 1].d2) / 864e5 <= 2) after.push(t); }); const A = stat(after);
    const bigL = Lz.filter(t => -t.pnl > S.al * 1.5), worst = Lz.slice().sort((a, b) => a.pnl - b.pnl)[0], top = W.slice().sort((a, b) => b.pnl - a.pnl)[0], grossL = -Lz.reduce((s, t) => s + t.pnl, 0);
    const avgSize = rows.reduce((s, t) => s + t.size, 0) / rows.length, sizeAfter = after.length ? after.reduce((s, t) => s + t.size, 0) / after.length : null;
    const tagged = byTag.filter(x => x.k !== '未注明' && x.n >= 2), bestTag = tagged.filter(x => x.pnl > 0)[0], worstTag = tagged.slice().reverse().filter(x => x.pnl < 0)[0];
    const mistakes = [], rules = [];
    if (worstTag) { mistakes.push(`<b>“${esc(worstTag.k)}”是最大的亏损来源</b>：${worstTag.n} 笔，胜率 ${F.n(worstTag.win, 0)}%，合计亏损 ${F.usd(-worstTag.pnl, 0)}${grossL ? '，占全部亏损的 ' + F.n(-Lz.filter(t => t.tag === worstTag.k).reduce((s, t) => s + t.pnl, 0) / grossL * 100, 0) + '%' : ''}。`); rules.push(`停止做“${esc(worstTag.k)}”这类交易，至少暂停到下次复盘。只这一条，按这批记录就能少亏 ${F.usd(-worstTag.pnl, 0)}。`); }
    if (after.length >= 2 && A.win < S.win - 10) { mistakes.push(`<b>亏损之后急着再做</b>：亏损后两天内开的 ${after.length} 笔，胜率只有 ${F.n(A.win, 0)}%（整体 ${F.n(S.win, 0)}%），合计 ${F.usd(A.pnl, 0)}${sizeAfter > avgSize * 1.2 ? `，而且平均仓位比平时大 ${F.n((sizeAfter / avgSize - 1) * 100, 0)}%` : ''}。`); rules.push('每次亏损平仓后，至少隔两个交易日再开新仓，且下一笔仓位不得大于平时。'); }
    if (S.ratio != null && S.ratio < 1) { mistakes.push(`<b>赚小钱、亏大钱</b>：平均每笔盈利 ${F.usd(S.aw, 0)}，平均每笔亏损 ${F.usd(S.al, 0)}，盈亏比只有 ${F.n(S.ratio, 2)}。按这个比例，胜率要高于 ${F.n(1 / (1 + S.ratio) * 100, 0)}% 才不亏。`); rules.push(`开仓前先写下止损价和目标价，预期盈利不到预期亏损 2 倍的不做；单笔亏损上限定为 ${F.usd(Math.min(S.al, S.aw || S.al), 0)}。`); }
    if (bigL.length && rules.length < 3) { mistakes.push(`<b>个别大亏拖累整体</b>：${bigL.length} 笔亏损超过平均亏损的 1.5 倍，最大一笔是 ${worst.sym} 亏 ${F.usd(-worst.pnl, 0)}（${F.n(worst.pct, 1)}%）。`); rules.push(`任何一笔亏损到 ${F.usd(S.al, 0)}（你的平均亏损额）就无条件离场。`); }
    if (W.length && Lz.length && sl.days > sw.days * 1.3 && rules.length < 3) { mistakes.push(`<b>亏损单拿得比盈利单久</b>：亏损单平均持有 ${F.n(sl.days, 1)} 天，盈利单 ${F.n(sw.days, 1)} 天。`); rules.push(`亏损的持仓最多持有 ${Math.max(1, Math.round(sw.days))} 天，到期没有回本就卖出。`); }
    if (W.length && Lz.length && sw.days > sl.days * 2 && byHold.length > 1 && rules.length < 3) { const sh = byHold.find(x => x.k === '当天或隔夜'); if (sh && sh.pnl < 0) { mistakes.push(`<b>短线进出在亏钱</b>：持有不超过一天的 ${sh.n} 笔合计亏损 ${F.usd(-sh.pnl, 0)}，而盈利单平均持有 ${F.n(sw.days, 1)} 天。`); rules.push('不做当天进出的交易；每笔至少计划持有一周。'); } }
    if (bestTag && rules.length < 3) rules.push(`把资金集中到“${esc(bestTag.k)}”上：这是你胜率（${F.n(bestTag.win, 0)}%）和盈利（${F.usd(bestTag.pnl, 0)}）最好的做法。`);
    if (rules.length < 3) rules.push('每笔交易都写下当时的理由，并固定用几个词来归类。下次复盘才能看出哪种做法在赚钱。');
    if (rules.length < 3) rules.push('单笔可亏金额不超过账户的 1%，用“下单前检查”先算出股数再下单。');
    out.innerHTML = `${bad.length ? `<div class="note">第 ${bad.join('、')} 行格式无法识别，已跳过。</div>` : ''}
    <div class="grid g4" style="margin-bottom:14px"><div class="card kpi"><span class="k">合计盈亏</span><span class="v ${F.cls(S.pnl)}">${F.usd(S.pnl, 0)}</span><span class="s mut">${S.n} 笔，平均每笔 ${F.usd(S.exp, 0)}</span></div><div class="card kpi"><span class="k">胜率</span><span class="v">${F.n(S.win, 0)}%</span><span class="s mut">${W.length} 赚 / ${Lz.length} 亏</span></div><div class="card kpi"><span class="k">盈亏比</span><span class="v">${S.ratio != null ? F.n(S.ratio, 2) : '—'}</span><span class="s mut">平均赚 ${F.usd(S.aw, 0)} / 平均亏 ${F.usd(S.al, 0)}</span></div><div class="card kpi"><span class="k">持有时间</span><span class="v">${F.n(S.days, 1)} 天</span><span class="s mut">盈利单 ${F.n(sw.days, 1)} 天 / 亏损单 ${F.n(sl.days, 1)} 天</span></div></div>
    <div class="card"><h2>给你的三条规则</h2><ol class="steps">${rules.slice(0, 3).map(r => `<li>${r}</li>`).join('')}</ol><p class="mut sm">规则完全由上面这批记录推出。样本只有 ${S.n} 笔时结论并不稳固，建议积累到 30 笔以上再复盘一次。</p></div>
    <div class="grid g2"><div class="card"><h2>反复出现的问题</h2>${mistakes.length ? `<ul class="plain">${mistakes.map(m => `<li>${m}</li>`).join('')}</ul>` : '<p class="mut">这批记录里没有发现明显的重复性错误。</p>'}</div>
    <div class="card"><h2>做得最好的地方</h2><ul class="plain">${bestTag ? `<li><b>“${esc(bestTag.k)}”</b>：${bestTag.n} 笔，胜率 ${F.n(bestTag.win, 0)}%，合计盈利 ${F.usd(bestTag.pnl, 0)}，平均持有 ${F.n(bestTag.days, 1)} 天。</li>` : ''}${top ? `<li>最赚钱的一笔：${top.sym}，盈利 ${F.usd(top.pnl, 0)}（${F.p(top.pct, 1)}），持有 ${top.days} 天。</li>` : ''}${byHold[0] && byHold[0].pnl > 0 ? `<li>持有“${byHold[0].k}”的交易表现最好：合计 ${F.usd(byHold[0].pnl, 0)}。</li>` : ''}</ul></div></div>
    <div class="grid g2">${gt('按当时的理由', byTag)}${gt('按持有时间', byHold)}${gt('按方向', bySide)}${gt('按股票', bySym.slice(0, 8))}</div>`;
  };
  $('#rv_go').onclick = run; $('#rv_s').onclick = () => { $('#rv_t').value = SAMPLE; run(); };
  if (store.get('trades', '').trim()) run();
};
