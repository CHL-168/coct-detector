/* 操作說明的畫面：用示範資料（自編句）走一遍網站，拍下每一步，並算出圖上編號的位置。
   不連線後台：登入、班級代碼和學生答案都是模擬的。介面改版後重跑一次就能更新圖片。
   用法：node scripts/guide/capture.js 輸出資料夾 [只拍其中一組：home|query|result|ddl|class] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '../..'), OUT = path.resolve(process.argv[2] || 'shots'), ONLY = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'https://chl-168.github.io/coct-detector/', MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', ico: 'image/x-icon' };
const DB = { sheets: [], ans: [] }, META = {}, CODE = 'K7P2Q4';
const wait = (p, t) => p.waitForTimeout(t);

async function context(b, o) {
  const c = await b.newContext({ viewport: { width: 900, height: 860 }, deviceScaleFactor: 2, colorScheme: 'light', locale: 'zh-TW', timezoneId: 'Asia/Taipei', ...o });
  await c.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const J = (x, s = 200) => r.fulfill({ status: s, headers: h, contentType: 'application/json', body: JSON.stringify(x) });
    if (q.url().startsWith(BASE)) { const f = path.join(R, u.pathname.replace('/coct-detector/', '') || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: MIME[f.split('.').pop()] }) : r.fulfill({ status: 404 }); }
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
    const body = () => JSON.parse(q.postData());
    if (u.pathname === '/rest/v1/class_sheets') {
      if (q.method() !== 'POST') return J(DB.sheets.map(({ data, ...x }) => x));
      const x = [].concat(body())[0], row = { ...x, id: 'sid1', code: CODE, created_at: new Date().toISOString() }, m = { id: row.id, code: row.code };
      DB.sheets.push(row); return J((q.headers().accept || '').includes('object') ? m : [m], 201);
    }
    if (u.pathname === '/rest/v1/class_answers') return J(DB.ans);
    if (u.pathname === '/rest/v1/rpc/get_class_sheet') { const x = DB.sheets[0]; return J(x ? { title: x.title, data: x.data, expires_at: x.expires_at } : null); }
    if (u.pathname === '/rest/v1/rpc/submit_class_answer') { const x = body(); DB.ans.push({ sheet_id: 'sid1', token: x.p_token, name: x.p_name, summary: x.p_summary, text: x.p_text, submitted_at: new Date().toISOString() }); return J({ ok: true }); }
    if (u.pathname === '/rest/v1/analyses') return J([]);
    if (u.pathname === '/functions/v1/parse-request') return J({ spec: { formula: null, target: '高興', target2: '快樂', intent: 'compare' } });
    return r.abort();
  });
  return c;
}
async function open(c, page = 'index.html', login = true) {
  const p = await c.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => { console.log('頁面錯誤', e.message); process.exitCode = 1; });
  if (login) {
    await p.goto(BASE + 'login.html');
    await p.evaluate((now) => localStorage.setItem('sb-fdlmkflolqfijbarxrgt-auth-token', JSON.stringify({ access_token: 'x.eyJleHAiOjk5OTk5OTk5OTl9.x', refresh_token: 'r', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user: { id: 'u', email: 'demo@example.com' } })), Math.floor(Date.now() / 1000));
  }
  await p.goto(BASE + page); await wait(p, 900); return p;
}
/* area：要拍的元素（可多個，取聯集）；marks：依序編號的元素。to：高度上限（px） */
async function shot(p, name, area, marks = [], { pad = 16, max = 0, full = true } = {}) {
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); scrollTo(0, 0); }); await wait(p, 150);
  const g = await p.evaluate(({ area, marks }) => {
    const box = (s) => { const [q, n] = Array.isArray(s) ? s : [s, 0], e = [...document.querySelectorAll(q)].filter((x) => x.getClientRects().length)[n || 0]; if (!e) return { miss: q }; const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
    return { a: area.map(box), m: marks.map(box), W: document.documentElement.scrollWidth, H: document.documentElement.scrollHeight };
  }, { area, marks });
  const miss = [...g.a, ...g.m].filter((x) => x.miss); if (miss.length) { console.log(name, '找不到', miss.map((x) => x.miss)); process.exitCode = 1; return; }
  const x0 = Math.max(0, Math.min(...g.a.map((r) => r.x)) - pad), y0 = Math.max(0, Math.min(...g.a.map((r) => r.y)) - pad);
  const x1 = Math.min(g.W, Math.max(...g.a.map((r) => r.x + r.w)) + pad); let y1 = Math.min(g.H, Math.max(...g.a.map((r) => r.y + r.h)) + pad); if (max) y1 = Math.min(y1, y0 + max);
  const w = x1 - x0, h = y1 - y0;
  await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full, clip: { x: x0, y: y0, width: w, height: h } });
  META[name] = { w: Math.round(w), h: Math.round(h), marks: g.m.map((r) => [+(100 * (r.x - x0) / w).toFixed(2), +(100 * (r.y - y0) / h).toFixed(2), +(100 * r.w / w).toFixed(2), +(100 * r.h / h).toFixed(2)]) };
}
const wz = (p, n) => p.evaluate((n) => document.querySelector(`#wz [data-w="${n}"]`).click(), n).then(() => wait(p, 400));

/* 假的 COCT 下載檔：格式相同，句子是自編示例 */
const S = require('../../demo_lines.js') || 0, LINES = globalThis.DEMO_LINES['高興/快樂']['dif-0'];
const conc = (w) => 'Number of hit\tText ID\tContext before\tQuery item\tContext after\tTagged context before\tTagged query item\tTagged context after\tURL\tMatch-begin corpus position\tMatch-end corpus position\n'
  + LINES.lines.concat(LINES.test).filter((t) => t.includes(w)).map((t, i) => { const [a, b] = t.split(w), sp = (x) => [...x].join(' '); return [i + 1, '2016_00000' + i, sp(a), w, sp(b), [...a].map((c) => c + '_Na').join(' '), w + '_VK', [...b].map((c) => c + '_Na').join(' '), 'x', i, i].join('\t'); }).join('\n');
const coll = (w) => `There are 900 different word types in the collocation database for this query (查詢“[word="${w}"]"傳回 ${w === '高興' ? '47,136' : '59,390'} 筆結果，分布於 3,000 篇文本, 依 *位置 -3 至 +3* (${w === '高興' ? '47,136' : '59,390'} 筆）)\n__________________\n\nNo.\tWord\tTotal no. in whole corpus\tExpected collocate frequency\tObserved collocate frequency\tIn no. of texts\tLog-likelihood value\n\n` + [['很', 900], ['今天', 300], ['生活', 200], ['的', 1200]].map(([x, n], i) => [i + 1, x, 90000, 20.5, n, 100, 500.5].join('\t')).join('\n');
const file = (name, t) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) });

const JOBS = {
  async home(b) {
    const p = await open(await context(b), 'index.html', false);
    await shot(p, 'home', ['#top', '#wz'], ['#f-tour', '#f-query', '#f-ddl', '#f-help', '#signin', '#wz .cur button'], { pad: 0 });
    const q = await open(await context(b, { viewport: { width: 620, height: 700 } }), 'login.html', false); await shot(q, 'login', ['main'], ['#email', '#password', '#loginForm .go'], { pad: 12 });
  },
  async query(b) {
    const p = await open(await context(b)); await p.click('#f-query'); await p.fill('#req', '我想比較「高興」和「快樂」有什麼不同'); await p.click('#say .go'); await wait(p, 700);
    await shot(p, 'ask', ['#s1 h2', '#req', '#s1 .confirmrow'], ['#req', '#mic', '#say .go', '#plan', '#ok'], { pad: 14 });
    await p.click('#ok'); await wait(p, 400); await wz(p, 2);
    await shot(p, 'cqp', ['#s2 h2', '#qs .coct-guide > p a.go'], ['#qs button', '#qs .need', '#qs .coct-guide > p a.go'], { pad: 14 });
    console.log('步驟 2：', (await p.$$eval('#s2 button, #s2 a', (x) => x.filter((y) => y.offsetParent).map((y) => y.className + '|' + y.textContent.trim()))).join(' ; '));
    await wz(p, 3); await p.setInputFiles('#bf', [file('collocations.txt', coll('高興')), file('collocations (1).txt', coll('快樂')), file('concordance.txt', conc('高興')), file('concordance (1).txt', conc('快樂'))]); await wait(p, 700);
    /* 瀏覽器自己的按鈕文字跟著系統語言，換成中文介面會看到的樣子 */
    await p.evaluate(() => { const f = document.querySelector('#bf'); f.style.display = 'none'; f.insertAdjacentHTML('afterend', '<span style="font-size:15px"><span style="border:1px solid #767676;border-radius:3px;background:#efefef;padding:2px 8px">選擇檔案</span> 4 個檔案</span>'); });
    console.log('匯入：', (await p.textContent('#chk')).replace(/\s+/g, ' ').slice(0, 300));
    await shot(p, 'files', ['#s3 h2', '#run'], ['#s3 a.go', '#bulk', '#chk', '#run'], { pad: 14 });
  },
  async result(b) {
    const p = await open(await context(b)); await wz(p, 4);
    await p.addStyleTag({ content: '#wdiff [data-lv2]{margin-left:8px}#dfgo{margin-left:20px!important}' });
    await shot(p, 'diff', ['#wdiff'], ['#wdiff [data-dfp]', ['#wdiff .supl li', 0], ['#wdiff .supl', 1]], { pad: 14, max: 590 });
    await shot(p, 'diffgo', ['#wdiff label:has([data-lv2]), #wdiff [data-lv2]', '#dfgo'], ['#wdiff [data-lv2]', '#dfgo'], { pad: 14 });
    await p.evaluate(() => { document.querySelector('#w4more').open = true; document.querySelector('[data-sub="1"]').click(); }); await wait(p, 400);
    await shot(p, 'more', ['#w4more'], ['[data-sub="1"]', '[data-sub="2"]', '[data-sub="3"]', '[data-sub="4"]'], { pad: 14 });
  },
  async ddl(b) {
    const p = await open(await context(b, { viewport: { width: 1200, height: 720 } }), 'index.html', false); await wz(p, 4); await p.click('#dfgo'); await wait(p, 900);
    await p.addStyleTag({ content: '.tvd{position:static!important}' });
    await shot(p, 'check', ['#t-teacher', '.tvn', '#sub'], [':has(> #t-teacher)', 'select', '.tvn'], { pad: 10, max: 610 });
    await shot(p, 'pick', ['.tvls', '#tvprev'], ['.tvls li', '.tvls li:nth-child(2) small.wa', ['.tvls [data-swap]', 2], '#tvprev'], { pad: 46, max: 590 });
    await shot(p, 'decide', ['.tvd'], ['[data-okn]', '[data-non]'], { pad: 10 });
    for (let i = 0; i < 5; i++) { const k = await p.$('[data-okn]'); if (!k) break; await k.click(); await wait(p, 250); }
    const pop = p.context().waitForEvent('page', { timeout: 1500 }).catch(() => null), before = p.url();
    await p.click('.next [data-projsheet]'); const q = (await pop) || p; await wait(q, 700);
    console.log('投影：', q === p ? '同一頁' : '新分頁', (await q.$$eval('button', (x) => x.filter((y) => y.offsetParent).map((y) => y.textContent.trim()).slice(0, 14))).join(' ; '));
    await q.evaluate(() => { const b = [...document.querySelectorAll('[data-pos]')].find((x) => /看例句/.test(x.textContent) && x.offsetParent); b && b.click(); }); await wait(q, 400); await q.evaluate(() => { const e = [...document.querySelectorAll('.kx')].find((x) => x.offsetParent); e && e.scrollIntoView({ block: 'end' }); }); await wait(q, 200);
    await q.screenshot({ path: path.join(OUT, 'proj.png') }); META.proj = { w: 1200, h: 720, marks: [] };
    if (q === p) { await p.keyboard.press('Escape'); await wait(p, 400); } else await q.close();
    await shot(p, 'done', ['.next'], ['.next [data-nx="prev"]', '.next [data-projsheet]', ['.next [data-nx]', 1], ['.next [data-nx]', 2]], { pad: 12 });
  },
  async class(b) {
    const c = await context(b), p = await open(c); await wz(p, 4); await p.click('#dfgo'); await wait(p, 1200);
    for (let i = 0; i < 5; i++) { const k = await p.$('[data-okn]'); if (!k) break; await k.click(); await wait(p, 250); }
    await p.click('#t-student'); await wait(p, 700); await p.click('#clsnew'); await wait(p, 900);
    await p.addStyleTag({ content: '.clsi [data-cdue],.clsi [data-cans]{margin-left:36px!important}' }); /* 留位置放編號 */
    /* 示範代碼不能真的打開，QR code 蓋成示意圖 */
    await p.evaluate(() => { const q = document.querySelector('.clsi .qr'); q.style.cssText = 'position:relative;align-self:start;height:max-content'; q.insertAdjacentHTML('beforeend', '<b style="position:absolute;inset:0;margin:auto;width:64px;height:34px;display:grid;place-items:center;background:#1f4e3d;color:#fff;border-radius:6px;font-size:17px">示意</b>'); });
    await shot(p, 'send', ['.clsi'], ['.clsi .qr', '.clsi a', '.clsi [data-cdue]', '.clsi [data-cans]', '.clsi [data-cproj]', '.clsi [data-cmsg]'], { pad: 12 });
    const sc = await context(b, { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true }), s = await open(sc, 's.html?c=' + CODE, false); await wait(s, 700);
    await s.addStyleTag({ content: 'header,#due{display:none!important}' });
    const seen = {}, stage = () => s.$eval('.rail [aria-current]', (x) => x.textContent.trim()).catch(() => '用一用');
    const snap = async (n) => { if (seen[n]) return; seen[n] = 1; await s.evaluate(() => scrollTo(0, 0)); await wait(s, 200); await s.screenshot({ path: path.join(OUT, n + '.png') }); META[n] = { w: 390, h: 760, marks: [] }; };
    for (let g = 0; g < 70 && !(await s.$('[data-submit]')); g++) {
      const st = await stage();
      if (process.env.DBG) console.log(g, st, (await s.textContent('.page')).replace(/\s+/g, ' ').slice(0, 60));
      if (st === '看例句') await snap('s2');
      /* 一次做一個動作：點選、勾選、寫字、打開下一題，都做完才翻頁 */
      const did = await s.evaluate(() => {
        const q = [...document.querySelectorAll('.pair')].find((x) => x.querySelector('[data-z],[data-cm],[data-cz]') && !x.querySelector('[aria-pressed=true]')); if (q) { q.querySelector('button').click(); return 1; }
        const c = document.querySelector('[data-chk]'), key = document.querySelector('.page').textContent.slice(0, 20), seen = (window.CHK ||= new Set()); if (c && !seen.has(key)) { if (c.disabled) document.querySelector('.opts input:not(:checked)').click(); else { seen.add(key); c.click(); } return 1; }
        const t = [...document.querySelectorAll('textarea')].find((x) => x.value.trim().length < 8); if (t) { t.value = '聽到好消息的時候用「高興」，說生活的時候用「快樂」。'; t.dispatchEvent(new Event('input', { bubbles: true })); return 1; }
        return 0;
      });
      if (did) continue;
      if (st === '猜一猜') await snap('s1'); if (st === '逐步提問') await snap('s3'); if (st === '驗一驗') await snap('s4');
      await s.evaluate(() => { const r = document.querySelector('[data-ref]'), n = document.querySelector('[data-next]:not([data-done])'); if (r && !document.querySelector('.result')) r.click(); else if (n) n.click(); else document.querySelector('.pager .go').click(); }); await wait(s, 40);
    }
    await s.fill('#r1', '是聽到或看到一件事以後的心情').catch(() => {}); await s.fill('#r2', '是說生活、時光，或是祝福別人').catch(() => {}); await s.fill('[data-name]', '12 號'); await s.evaluate(() => document.querySelector('[data-submit]').scrollIntoView({ block: 'center' })); await wait(s, 200);
    await s.screenshot({ path: path.join(OUT, 's5.png') }); META.s5 = { w: 390, h: 760, marks: [] };
    await s.click('[data-submit]'); await wait(s, 500); console.log('已拍學生頁', Object.keys(seen).join(), '交卷', DB.ans.length);
    /* 另外兩位學生：自編答案 */
    const ex = [['7 號', ['因為一件事，心情很好用「高興」。', '「高興」前面常常有「很」「真」。', '「高興」後面可以接「地」和「得」。']], ['小雨', ['「快樂」可以說很長的時間，「高興」是那個時候的感覺。', '兩個詞前面都可以用「很」。', '「快樂的」後面是名詞。']]];
    const one = DB.ans[0]; one.summary.items.forEach((x, i) => { x.rule = ['聽到好消息用「高興」，說生活用「快樂」。', '「很高興」比較多。', '「高興地」說動作，「快樂的」說名詞。'][i] || x.rule; });
    ex.forEach(([name, rules], k) => { const y = JSON.parse(JSON.stringify(one)); y.name = name; y.token = 't' + k; y.summary.items.forEach((x, i) => { x.rule = rules[i]; x.ok = Math.max(0, (x.done || 3) - k); }); DB.ans.push(y); });
    await p.click('[data-cans]'); await wait(p, 900); await shot(p, 'answers', ['#answers'], [], { pad: 0, max: 900 });
    console.log('答案頁按鈕：', (await p.$$eval('#answers button', (x) => x.map((y) => y.id + '|' + y.textContent.trim()))).join(' ; '));
  },
};
(async () => {
  const b = await chromium.launch({ args: ['--lang=zh-TW'], env: { ...process.env, LANGUAGE: 'zh_TW', LANG: 'zh_TW.UTF-8' } });
  try { for (const [k, f] of Object.entries(JOBS)) if (!ONLY || ONLY === k) await f(b); } finally { await b.close(); }
  fs.writeFileSync(path.join(OUT, `meta${ONLY ? '-' + ONLY : ''}.json`), JSON.stringify(META));
})().catch((e) => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
