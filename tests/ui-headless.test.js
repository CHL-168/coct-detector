/* Headless Chrome：桌機 1280×800、手機 390×844。檢查水平溢出、console 錯誤、失敗請求。 */
const { spawn, execSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = require('assert');

const root = path.resolve(__dirname, '..');
const chrome = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].find((c) => {
  try { execSync(`command -v ${c}`, { stdio: 'ignore' }); return true; } catch { return false; }
});
if (!chrome) { console.log('skip: 找不到 Chrome'); process.exit(0); }

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.json': 'application/json', '.jsonl': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const rel = u === '/' ? 'index.html' : u.replace(/^\//, '');
  const f = path.join(root, rel);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

function getJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => { let d = ''; res.on('data', (c) => d += c); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } }); }).on('error', reject);
  });
}

async function openPage(dbgPort) {
  const pages = await getJSON(`http://127.0.0.1:${dbgPort}/json/list`);
  const target = pages.find((p) => p.type === 'page') || pages[0];
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  let id = 0; const pending = new Map();
  const consoles = [], failed = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) consoles.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    if (msg.method === 'Runtime.exceptionThrown') consoles.push((msg.params.exceptionDetails && (msg.params.exceptionDetails.text || (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description))) || 'exception');
    if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) failed.push((msg.params.errorText || 'failed') + ' ' + (msg.params.type || ''));
    if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) failed.push(msg.params.response.status + ' ' + msg.params.response.url);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (msg) => msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  return { ws, send, consoles, failed };
}

async function visit(dbgPort, width, height, url) {
  const page = await openPage(dbgPort);
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
  await page.send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, 2800));
  const ev = await page.send('Runtime.evaluate', {
    expression: `({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,href:location.href,guest:(()=>{const g=document.getElementById('gate'),q=document.getElementById('query');if(!g)return null;const a=g.hidden;document.getElementById('f-query').click();const b=!g.hidden&&!q.offsetParent&&!!document.getElementById('gate-in').offsetParent;document.getElementById('f-tour').click();return !!(a&&b&&g.hidden)})(),pipe:!!document.getElementById('wz'),analysis:!!document.getElementById('airep'),text:document.body.innerText.slice(0,4000)})`,
    returnByValue: true,
  });
  page.ws.close();
  return { ...ev.result.value, consoles: page.consoles, failed: page.failed };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close((e) => e ? reject(e) : resolve(p)); });
    s.on('error', reject);
  });
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const httpPort = server.address().port;
  const dbg = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'coct-chrome-ui-'));
  let chromeErr = '';
  const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-address=127.0.0.1', `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', (d) => { chromeErr += d.toString(); });
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      if (proc.exitCode != null) break;
      try { await getJSON(`http://127.0.0.1:${dbg}/json/version`); ready = true; break; } catch { await new Promise((r) => setTimeout(r, 250)); }
    }
    A(ready, 'Chrome remote debugging 未就緒' + (chromeErr ? '：' + chromeErr.slice(-400) : '') + (proc.exitCode != null ? `（結束碼 ${proc.exitCode}）` : ''));
    for (const [w, h, name] of [[1280, 800, 'desktop'], [390, 844, 'mobile']]) {
      const info = await visit(dbg, w, h, `http://127.0.0.1:${httpPort}/index.html`);
      A(!/login\.html/.test(info.href), name + ' 不應跳轉登入頁');
      A(info.guest, name + ' 示範不擋，開始查詢要先登入');
      A(info.pipe && info.analysis, name + ' 應顯示步驟與分析結果');
      A(/高興/.test(info.text), name + ' 應看得到高興示範');
      A(/示範導覽/.test(info.text) && /設計任務/.test(info.text) && /導覽 1／5/.test(info.text), name + ' 應顯示示範導覽與五個步驟');
      A(info.sw <= info.cw + 1, `${name} 水平溢出 ${info.sw} > ${info.cw}`);
      A.equal(info.consoles.length, 0, name + ' console: ' + info.consoles.join(' | '));
      const hard = info.failed.filter((x) => !/supabase\.co/.test(x));
      A.equal(hard.length, 0, name + ' 失敗請求: ' + hard.join(' | '));
      console.log('ok', name, `${w}x${h}`);
    }
    const page = await openPage(dbg);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/index.html` });
    await new Promise((r) => setTimeout(r, 2800));
    await page.send('Runtime.evaluate', { expression: `document.querySelector('[data-w5="go"]').click()`, returnByValue: true });
    await new Promise((r) => setTimeout(r, 600));
    await page.send('Runtime.evaluate', { expression: `document.getElementById('t-student').click()`, returnByValue: true });
    await new Promise((r) => setTimeout(r, 600));
    const preview = await page.send('Runtime.evaluate', { expression: `({sheet:!!document.querySelector('.ws'), preview:/示範預覽/.test(document.body.innerText), sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth})`, returnByValue: true });
    A(preview.result.value.sheet && preview.result.value.preview, '應能預覽示範學生學習單');
    A(preview.result.value.sw <= preview.result.value.cw + 1, '學習單預覽水平溢出');
    A.equal(page.consoles.length, 0, '預覽 console: ' + page.consoles.join(' | '));
    page.ws.close();
    console.log('ok ddl preview');
    const login = await visit(dbg, 1280, 800, `http://127.0.0.1:${httpPort}/login.html`);
    A(login.sw <= login.cw + 1, 'login 水平溢出');
    A.equal(login.consoles.length, 0, 'login console: ' + login.consoles.join(' | '));
    A(/先免登入體驗 Demo/.test(login.text));
    console.log('ok login');
    const missingEval = await new Promise((resolve) => http.get(`http://127.0.0.1:${httpPort}/eval.html`, (res) => resolve(res.statusCode)));
    A.equal(missingEval, 404);
    console.log('ok eval.html 不在網站根目錄');
    console.log('ui tests passed');
  } finally {
    proc.kill('SIGKILL');
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
})().catch((e) => { console.error(e); process.exit(1); });
