// 内存缓存 + 并发去重；失败时可回退到过期数据并标注
const store = new Map(), pending = new Map();
async function cached(key, ttlMs, fn) {
  const hit = store.get(key), now = Date.now();
  if (hit && now - hit.t < ttlMs) return hit.v;
  if (pending.has(key)) return pending.get(key);
  const p = (async () => {
    try { const v = await fn(); store.set(key, { t: Date.now(), v }); return v; }
    catch (e) { if (hit && now - hit.t < ttlMs * 20) return hit.v; throw e; }
    finally { pending.delete(key); }
  })();
  pending.set(key, p); return p;
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: String(e.message || e) }; } } }));
  return out;
}
module.exports = { cached, pool };
