/* 操作說明與設計理念：圖片、連結都在，級別示範和實際引擎一致 */
const fs = require('fs'), path = require('path'), A = require('assert'), R = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const O = require('../engine.js'), T = require('../tbcl.js'), L = require('../look.js');
for (const f of ['guide.html', 'design.html']) {
  const h = read(f);
  for (const [, u] of h.matchAll(/(?:src|href)="([^"#]+?)(?:#[^"]*)?"/g)) if (!/^https?:/.test(u)) A(fs.existsSync(path.join(R, u)), `${f} 找不到 ${u}`);
  for (const [, id] of h.matchAll(/href="#([^"]+)"/g)) A(h.includes(`id="${id}"`), `${f} 沒有段落 #${id}`);
  for (const [t] of h.matchAll(/<img [^>]*>/g)) A(/alt="/.test(t), `${f} 圖片要有替代文字`);
  A(!/@[a-z0-9-]+\.[a-z]/i.test(h.replace(/<link[^>]*>/g, '')), `${f} 不得出現帳號或電子郵件`);
}
{ /* 圖上編號的數量要和下面的說明一樣多 */
  const h = read('guide.html'), w = {}; new Function('window', read('guide/marks.js'))(w);
  for (const [, k, rest] of h.matchAll(/data-shot="(\w+)"([\s\S]*?)<\/ol>/g)) A.equal((rest.match(/<li>/g) || []).length, w.GUIDE_SHOTS[k].marks.length, `${k} 的編號和說明數量不同`);
}
{ const S = new Function('return ' + read('design.html').match(/const S = (\[.*\]);/)[1])();
  for (const [a, t, b, h] of S) for (const l of [2, 3, 4, 5]) {
    const o = O.over(a + t + b, { tbcl: T, level: l }, [t]); A.equal(o.miss.length, 0);
    A.deepEqual(Object.fromEntries(o.over.map((x) => [x.w, x.level])), Object.fromEntries(Object.entries(h).filter(([, v]) => v > l)), a + t + b);
  }
  const lv = { 健康: 2, 心情: 3, 幸福: 4, 追求: 4, 時光: 5 }; for (const w in lv) A.equal(T.get(w), lv[w], w);
  A(read('design.html').includes(T.size.toLocaleString('en-US')), '詞表詞數'); }
/* 互動圖表：每個詞的級別和引擎一致；按鈕和內容一樣多；操作說明每一站都有圖 */
for (const f of ['index.html', 'design.html']) {
  const h = read(f), li = [...h.matchAll(/<li><span>((?:<span data-w="\d">[^<]+<\/span>[，。]?)+)<\/span>/g)]; A.equal(li.length, 3, f);
  for (const [, s] of li) for (const part of s.split(/[，。]/).filter(Boolean)) {
    const w = [...part.matchAll(/data-w="(\d)">([^<]+)</g)].map((m) => [m[2], +m[1]]);
    A.deepEqual(O.cutTB(w.map((x) => x[0]).join(''), { tbcl: T }, ['高興', '快樂']).map((x) => [...x]), w, part);
  }
  A.equal((h.match(/ data-t[ >]/g) || []).length, (h.match(/ data-pn[ >]/g) || []).length, f + ' 分頁數');
  A(h.includes('info.css') && h.includes('info.js'));
}
{ const h = read('guide.html'), n = (h.match(/ data-t>/g) || []).length, s = [...h.matchAll(/data-s="(\d)"/g)].map((m) => +m[1]); A.equal(n, 7); A.deepEqual([...new Set(s)], [0, 1, 2, 3, 4, 5, 6]); }
console.log('說明頁檢查通過');
