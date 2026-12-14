// 公共工具：请求、格式化、路由、自选股
const App = { views: {}, cache: {} };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = v => v != null && isFinite(v);
const F = {
  n: (v, d = 2) => ok(v) ? Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—',
  p: (v, d = 2) => ok(v) ? (v > 0 ? '+' : '') + Number(v).toFixed(d) + '%' : '—',
  pc: (v, d = 1) => ok(v) ? Number(v).toFixed(d) + '%' : '—',
  usd: (v, d = 2) => ok(v) ? (v < 0 ? '-$' : '$') + F.n(Math.abs(v), d) : '—',
  big: v => { if (!ok(v)) return '—'; const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e12 ? s + (a / 1e12).toFixed(2) + ' 万亿' : a >= 1e8 ? s + (a / 1e8).toFixed(a >= 1e10 ? 0 : 1) + ' 亿' : a >= 1e4 ? s + (a / 1e4).toFixed(0) + ' 万' : s + a.toFixed(0); },
  cls: v => !ok(v) || v === 0 ? '' : v > 0 ? 'up' : 'down',
  chg: (v, d = 2) => `<span class="${F.cls(v)}">${F.p(v, d)}</span>`,
  bp: v => ok(v) ? `<span class="${F.cls(v)}">${v > 0 ? '+' : ''}${v} bp</span>` : '—',
  t: iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); },
  d: s => s ? s.slice(5).replace('-', '/') : '',
};
const src = (name, time) => `<div class="src">数据来源：${esc(name || '—')}${time ? ' · 数据时间 ' + esc(time) : ''}</div>`;
const NA = '<span class="mut">暂无可靠数据</span>';
const loading = (t = '正在获取最新数据…') => `<div class="load">${t}</div>`;
const fail = e => `<div class="note">这部分数据暂时取不到（${esc(e.message || e)}）。为保证准确，这里不显示任何估算值，请稍后重试或到「数据源」页查看连接状态。</div>`;

async function api(path) {
  const r = await fetch(path); const j = await r.json().catch(() => ({ error: '返回格式异常' }));
  if (!r.ok || (j && j.error && Object.keys(j).length === 1)) throw new Error(j.error || '请求失败');
  return j;
}
// 把一个异步渲染挂到容器上：先显示加载，再显示结果或失败说明
async function mount(el, fn) {
  if (typeof el === 'string') el = $(el); if (!el) return;
  const token = el._t = Math.random(); el.innerHTML = loading();
  try { const html = await fn(); if (el._t === token && html != null) el.innerHTML = html; }
  catch (e) { if (el._t === token) el.innerHTML = fail(e); }
}

const DEFAULT_WATCH = ['MSFT', 'PLTR', 'NOC', 'PAAS', 'TSLA', 'BSX', 'COIN', 'SPCX', 'COHR', 'AAOI', 'AAPL', 'ACHR'];
const Watch = {
  get: () => { try { const a = JSON.parse(localStorage.getItem('watch')); return Array.isArray(a) && a.length ? a : DEFAULT_WATCH.slice(); } catch (e) { return DEFAULT_WATCH.slice(); } },
  set: a => localStorage.setItem('watch', JSON.stringify(a)),
  parse: s => [...new Set(String(s).toUpperCase().split(/[\s,，、;；]+/).filter(x => /^[A-Z0-9.\-]{1,8}$/.test(x)))].slice(0, 20),
};
const store = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

// 迷你图表
function spark(vals, w = 120, h = 34) {
  const a = vals.filter(ok); if (a.length < 2) return '';
  const mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1;
  const pts = a.map((v, i) => `${(i / (a.length - 1) * w).toFixed(1)},${(h - 3 - (v - mn) / r * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="var(${a[a.length - 1] >= a[0] ? '--up' : '--down'})" stroke-width="1.6"/></svg>`;
}
function bars(items, opt = {}) { // items: [{label, v}]
  const h = opt.h || 150, w = opt.w || 520, pad = 22, a = items.filter(x => ok(x.v)); if (!a.length) return NA;
  const mx = Math.max(0, ...a.map(x => x.v)), mn = Math.min(0, ...a.map(x => x.v)), r = mx - mn || 1, bw = (w - 10) / items.length;
  const y = v => 8 + (mx - v) / r * (h - pad - 12);
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:${w}px;height:auto">` + items.map((x, i) => {
    if (!ok(x.v)) return `<text x="${5 + i * bw + bw / 2}" y="${h - 6}" font-size="10" fill="var(--sub)" text-anchor="middle">${esc(x.label)}</text>`;
    const y0 = y(0), y1 = y(x.v), top = Math.min(y0, y1), hh = Math.max(1, Math.abs(y1 - y0));
    return `<rect x="${5 + i * bw + bw * .18}" y="${top}" width="${bw * .64}" height="${hh}" rx="2" fill="var(${x.v >= 0 ? '--accent' : '--bad'})" opacity=".85"><title>${esc(x.label)}：${esc(opt.fmt ? opt.fmt(x.v) : x.v)}</title></rect><text x="${5 + i * bw + bw / 2}" y="${h - 6}" font-size="10" fill="var(--sub)" text-anchor="middle">${esc(x.label)}</text>`;
  }).join('') + `<line x1="0" x2="${w}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/></svg>`;
}
function tabs(el, defs, key) { // defs: [{id,label,render(container)}]
  const saved = store.get('tab:' + key, defs[0].id), cur = defs.find(d => d.id === saved) ? saved : defs[0].id;
  el.innerHTML = `<div class="tabs">${defs.map(d => `<button data-id="${d.id}">${d.label}</button>`).join('')}</div><div class="tabbody"></div>`;
  const body = $('.tabbody', el);
  const show = id => { store.set('tab:' + key, id); $$('.tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.id === id)); body.innerHTML = ''; defs.find(d => d.id === id).render(body); };
  $$('.tabs button', el).forEach(b => b.onclick = () => show(b.dataset.id)); show(cur);
}
const go = (view, params) => { location.hash = view + (params ? '?' + new URLSearchParams(params) : ''); };

App.start = function () {
  const colorBtn = $('#colorBtn');
  const paint = () => { const us = store.get('us', false); document.body.classList.toggle('us', us); colorBtn.textContent = us ? '绿涨红跌' : '红涨绿跌'; };
  colorBtn.onclick = () => { store.set('us', !store.get('us', false)); paint(); }; paint();
  const route = () => {
    const [name, qs] = (location.hash.slice(1) || 'home').split('?'), params = Object.fromEntries(new URLSearchParams(qs || ''));
    const view = App.views[name] || App.views.home;
    $$('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + name));
    const app = $('#app'); app.innerHTML = ''; window.scrollTo(0, 0); view(app, params);
  };
  window.addEventListener('hashchange', route); route();
};
const DISCLAIMER = `<div class="foot">本工具把公开数据按固定规则整理成清单和计算结果，帮助你自己做判断；它不预测涨跌，也不构成投资建议。所有数字都标注了来源和时间，取不到的数据会明确显示“暂无可靠数据”，不会用估算值填充。</div>`;
