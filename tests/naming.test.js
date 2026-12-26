/* 觀察面向的名稱（使用者 2026-12-26 定稿）。只用自編資料與示範統計。 */
const A = require('assert');
const O = require('../engine.js'), L = require('../look.js'), D = require('../demo.js'), T = require('../tbcl.js');
const N = { A1: '右側環境', A2: '左側環境', A3: '搭配語義', A4: '句法分布', A5: '子類面向', A6: '用法分群', A7: '評價傾向', A8: '典型邊緣',
  B1: '句法位置', B2: '詞類共現', B3: '常見句型', B4: '語法功能', B5: '例句反例', B6: '句類分布', B7: '多詞連用',
  C1: '搭配對照', C2: '環境對比', C3: '虛詞對比', C4: '同框例句', C5: '評價對比', C6: '子類對比', C7: '混淆分析' };
A.deepEqual(L.NAMES, N);
const row = (t, w, tag) => ({ t: `他很${w}。`, text: t, reg: '書', tok: { b: [['他', 'Nh'], ['很', 'Dfa']], q: [[w, tag]], a: [['。', 'PERIODCATEGORY']] } });
const rows = (w, tag) => Array.from({ length: 10 }, (_, i) => row('X' + i, w, tag));
const seen = new Set(), chk = (k) => { A.ok(k.rows.length); k.rows.forEach((r) => { A.equal(r.name, N[r.dim]); A.ok(r.desc, r.dim + ' 有說明'); seen.add(r.dim); }); return k; };
const one = (w) => ({ mode: 'single', words: [w], result: { rows: [] } }), two = { words: ['高興', '快樂'], corpora: [] };
chk(L.checklist(one('高興'), [{ rows: rows('高興', 'VH') }], {})); chk(L.checklist(one('才'), [{ rows: rows('才', 'D') }], {}));
const k = chk(L.checklist(two, [{ rows: rows('高興', 'VH') }, { rows: rows('快樂', 'VH') }], {}));
A.deepEqual([...seen].sort(), Object.keys(N));
/* 發現點顯示新名稱；改名前採用過的紀錄仍然有效 */
const r = k.rows.find((x) => x.dim === 'C2'), p = L.toPoint(r, two, []);
A.equal(p.title, '環境對比'); A.equal(p.stitle, '環境對比'); A.equal(p.type, '環境對比');
A.equal(O.status(p, { 'look-C2': { st: 'ok', src: '句法環境並排|' + Object.values(p.ask).join('|') } }), 'ok');
/* 統計面向 */
const ty = new Set(O.analyse(D, { tbcl: T, level: 7 }).map((x) => x.type));
A.deepEqual([...ty].sort(), ['高頻搭配', '詞類分布', '詞彙用法', '語體分布', '句法位置', '虛詞搭配'].sort());
console.log('naming tests passed');
