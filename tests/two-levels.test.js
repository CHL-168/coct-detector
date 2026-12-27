/* 看得懂的比例、兩種級別的版本 */
const A = require('assert'), fs = require('fs'), path = require('path'); global.window = global;
const O = require('../engine.js'), T = require('../tbcl.js'); require('../demo_lines.js');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };
const W = ['高興', '快樂'], o = (level) => ({ tbcl: T, level });

t('比例＝級別以內的詞數除以全部詞數，目標詞算看得懂', () => {
  const c = O.cover('我們一起過了很快樂的時光。', o(3), W); /* 我們 一起 過 了 很 快樂 的 時光（5） */
  A.equal(c.n - c.ok, 1); A.equal(c.pct, Math.floor(100 * c.ok / c.n)); A(c.pct < 100);
  A.equal(O.cover('我們一起過了很快樂的時光。', o(5), W).pct, 100);
});
t('重複的詞每次都算；詞表沒有的詞算不在級別以內', () => {
  A.equal(O.cover('時光時光', o(3), W).ok, 0); A.equal(O.cover('時光時光', o(3), W).n, 2);
  const c = O.cover('他很快樂饕餮。', o(7), W); A(c.ok < c.n);
});
t('級別越高，比例不會變低；沒有中文時不給比例', () => {
  for (const x of Object.values(DEMO_LINES['高興/快樂'])) for (const s of x.lines) for (let l = 2; l < 7; l++) A(O.cover(s, o(l + 1), W).pct >= O.cover(s, o(l), W).pct, s);
  A.equal(O.cover('OK 123', o(3), W).pct, null);
});
t('刪節號不算詞，比例和「較難的詞」用同一套斷詞', () => {
  const s = '每個人都在〔…〕追求快樂的人生。', c = O.cover(s, o(3), W), h = O.over(s, o(3), W);
  A.equal(c.n - c.ok, h.over.length + h.miss.length);
});
t('示範的 B 版：三個發現點都有句子，每句只有一個目標詞，和 A 版不重複，平均比 A 版難', () => {
  const a = DEMO_LINES['高興/快樂'], b = DEMO_LINES_B['高興/快樂'], avg = (xs, l) => xs.reduce((s, x) => s + O.cover(x, o(l), W).pct, 0) / xs.length;
  for (const k of ['dif-0', 'dif-1', 'dif-2']) {
    const all = [...a[k].lines, ...a[k].test]; A.equal(b[k].lines.length, 20); A.equal(b[k].test.length, 6);
    for (const s of [...b[k].lines, ...b[k].test]) { A.equal(W.filter((w) => s.includes(w)).length, 1, s); A(!all.includes(s), s); A.equal(O.over(s, o(7), W).miss.length, 0, s + JSON.stringify(O.over(s, o(7), W).miss)); }
    W.forEach((w) => { A.equal(b[k].lines.filter((s) => s.includes(w)).length, 10); A.equal(b[k].test.filter((s) => s.includes(w)).length, 3); });
    A(avg(b[k].lines, 3) < avg(a[k].lines, 3), `${k} B 版應該比較難`); console.log('  ', k, 'A@3', avg(a[k].lines, 3).toFixed(0), 'B@3', avg(b[k].lines, 3).toFixed(0), 'B@5', avg(b[k].lines, 5).toFixed(0));
  }
});
t('比例只在老師端：學生學習單的資料和程式都沒有', () => {
  A(!/cover|以內/.test(fs.readFileSync(path.join(__dirname, '../sheet.js'), 'utf8')));
});
console.log(`${n} 項通過`);
