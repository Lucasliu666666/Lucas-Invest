// 零依赖 HTTP 客户端：支持 gzip、超时、重定向，以及带认证的 HTTP(S)_PROXY 隧道
const http = require('http'), https = require('https'), zlib = require('zlib'), tls = require('tls');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.ALL_PROXY || process.env.all_proxy || '';

function tunnel(host, port, timeout) {
  return new Promise((resolve, reject) => {
    const p = new URL(PROXY);
    const headers = { Host: `${host}:${port}` };
    if (p.username) headers['Proxy-Authorization'] = 'Basic ' + Buffer.from(decodeURIComponent(p.username) + ':' + decodeURIComponent(p.password)).toString('base64');
    const req = http.request({ host: p.hostname, port: p.port || 80, method: 'CONNECT', path: `${host}:${port}`, headers, timeout });
    req.on('connect', (res, socket) => {
      if (res.statusCode !== 200) { socket.destroy(); return reject(new Error('proxy ' + res.statusCode)); }
      resolve(tls.connect({ socket, servername: host }));
    });
    req.on('timeout', () => req.destroy(new Error('proxy timeout')));
    req.on('error', reject); req.end();
  });
}

async function get(url, opt = {}, depth = 0) {
  const u = new URL(url), timeout = opt.timeout || 15000;
  const headers = Object.assign({ 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9', 'Accept-Encoding': 'gzip, deflate' }, opt.headers || {});
  const ro = { host: u.hostname, port: u.port || 443, path: u.pathname + u.search, method: 'GET', headers, timeout };
  let mod = u.protocol === 'https:' ? https : http;
  if (PROXY && u.protocol === 'https:') { const sock = await tunnel(u.hostname, ro.port, timeout); const ag = new http.Agent({ keepAlive: false }); ag.createConnection = () => sock; ro.agent = ag; ro.headers.Host = u.hostname; mod = http; }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { req.destroy(new Error('timeout')); }, timeout + 2000);
    const req = mod.request(ro, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && depth < 4) {
        res.resume(); clearTimeout(timer);
        return resolve(get(new URL(res.headers.location, url).href, opt, depth + 1));
      }
      let s = res; const enc = res.headers['content-encoding'];
      if (enc === 'gzip') s = res.pipe(zlib.createGunzip()); else if (enc === 'deflate') s = res.pipe(zlib.createInflate()); else if (enc === 'br') s = res.pipe(zlib.createBrotliDecompress());
      const chunks = [];
      s.on('data', c => chunks.push(c));
      s.on('end', () => { clearTimeout(timer); const buf = Buffer.concat(chunks);
        if (res.statusCode >= 400) return reject(new Error('HTTP ' + res.statusCode + ' ' + u.hostname));
        resolve({ status: res.statusCode, buf, text: () => buf.toString(opt.encoding || 'utf8') }); });
      s.on('error', e => { clearTimeout(timer); reject(e); });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', e => { clearTimeout(timer); reject(e); });
    req.end();
  });
}
const getJSON = async (url, opt) => JSON.parse((await get(url, opt)).text());
const getText = async (url, opt) => (await get(url, opt)).text();
module.exports = { get, getJSON, getText, UA };
