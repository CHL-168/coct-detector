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

t('示範學習單句子標示為自編，不是 COCT 原句', () => {
  const src = read('demo_lines.js');
  A(src.includes('自編的句子，不是 COCT 語料原文'));
  const html = read('index.html');
  A(html.includes('AI 草擬的教學示例') && !html.includes('教師自編'), '示範句由 AI 草擬，畫面要照實寫');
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
