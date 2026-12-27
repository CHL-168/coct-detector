/* 免登入示範入口：不把訪客直接趕到登入頁；示範資料不含 COCT 原句。 */
const fs = require('fs'), path = require('path'), A = require('assert');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };

t('首頁不強制登入，並提供示範說明與登入入口', () => {
  const html = read('index.html');
  A(html.includes('data-auth="optional"'));
  A(html.includes('id="gate"') && html.includes('id="gate-in"') && html.includes('id="signin"'), '開始查詢與頁首都有登入按鈕');
  A(html.includes('login.html?next=index.html'));
  const app = read('app.js');
  A(html.includes('id="wz"') && ['提出需求', '檢索語料', '匯入檔案', '檢視結果', '設計任務'].every((x) => app.includes(`'${x}'`)), '全站共用一條五步驟進度列');
  A(!/location\.replace\(['"]login/.test(html));
  A(html.includes('name="claude:search"'), 'claude.ai 版需要這個說明，GitHub Pages 不受影響');
  A(/示範導覽和說明不用登入/.test(html), '登入關卡要講清楚：示範和說明不用登入');
});

t('登入頁提供先看示範導覽', () => {
  const html = read('login.html');
  A(html.includes('先看示範導覽'));
  A(html.includes('href="index.html"'));
});

t('demo.js 只有統計數字，不含例句原文', () => {
  const src = read('demo.js');
  A(src.includes('不含例句原文'));
  A(!/聽到這個好消息/.test(src));
  A(!/concordance|Query item|Context before/.test(src));
  const D = require('../demo.js');
  A.deepEqual(D.words, ['高興', '快樂']);
  A(D.corpora[0].hits[0] > 0);
});

t('示範導覽只放做得出學習單的那一組（高興／快樂）', () => {
  A(read('app.js').includes('const SETS = [DEMO].map(merge1)'));
  A(!read('index.html').includes('more.js'), '另外兩組沒有例句，先不載入');
});

t('畫面寫的候選句上限和程式一致', () => {
  A(read('index.html').includes('最多 160 句') && !read('index.html').includes('最多 120 句'));
  A(read('app.js').includes('find(skip, 1, 160)'));
});

t('示範例句都是 COCT 原句，每句查得到文本編號', () => {
  require('../demo_lines.js'); const O = require('../engine.js'), src = globalThis.DEMO_SRC, seen = new Set();
  const all = [globalThis.DEMO_LINES, globalThis.DEMO_LINES_B].flatMap((g) => ['dif-0', 'dif-1', 'dif-2'].flatMap((k) => {
    const x = g['高興/快樂'][k]; A.equal(x.lines.length, 20, k); for (const w of ['高興', '快樂']) A.equal(x.lines.filter((l) => l.includes(w)).length, 10, k + w); A.equal(x.test.length, 6, k); return [...x.lines, ...x.test];
  }));
  for (const l of all) {
    const s = O.tagged(l); A(s.reg, '每句要標語體：' + l); A(src[s.t], '沒有出處：' + l);
    A(/^(書面語|口語)$/.test(src[s.t][0]) && /^\d{4}_?\d+$/.test(src[s.t][1]) && src[s.t][2] > 0, '出處格式：' + l);
    A(s.t.includes('高興') !== s.t.includes('快樂'), '一句只有一個目標詞：' + l); seen.add(s.t);
  }
  A.equal(seen.size, all.length, 'A、B 兩版和三個發現點不重複');
  for (const side of Object.values(globalThis.DEMO_SUPPORT['高興/快樂']).flat()) for (const r of side.lines) A(src[r.t], '佐證例句沒有出處：' + r.t);
});

t('畫面照實說明示範的來源', () => {
  const bad = /自編示例|自編例句|自編的句子|教師自編|AI 草擬的(教學)?示/;
  for (const f of ['index.html', 'app.js', 'design.html', 'guide.html', 'demo_lines.js']) A(!bad.test(read(f)), f);
  require('../advice.js'); A(!bad.test(JSON.stringify(globalThis.ADVICE['高興/快樂'])), '示範的分析');
  A(read('index.html').includes('例句逐字摘錄'));
});

t('網站根目錄不再公開 eval.html', () => {
  A(!fs.existsSync(path.join(root, 'eval.html')));
  A(fs.existsSync(path.join(root, 'scripts/eval/index.html')));
  A(read('scripts/eval/index.html').includes('noindex'));
});

t('訪客示範程式不會寫入雲端或呼叫 OpenAI', () => {
  const app = read('app.js');
  A(app.includes('guestDemo'));
  A(app.includes('示範預覽'));
  A(!/openai\.com/.test(app));
});

console.log(n, 'tests passed');
