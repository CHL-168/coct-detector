/* 觀察面向的名稱（使用者 2026-12-26 定稿）。只用自編資料與示範統計。 */
const A = require('assert');
const O = require('../engine.js'), L = require('../look.js'), D = require('../demo.js'), T = require('../tbcl.js');
const N = { A1: '右側環境', A2: '左側環境', A3: '搭配語義', A4: '句法分佈', A5: '子類面向', A6: '用法分群', A7: '評價傾向', A8: '典型邊緣',
  B1: '句法位置', B2: '詞類共現', B3: '常見句型', B4: '語法功能', B5: '例句反例', B6: '句類分佈', B7: '多詞連用',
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
const q = L.toPoint(L.checklist(one('才'), [{ rows: rows('才', 'D') }], {}).rows.find((x) => x.dim === 'B6'), one('才'), []);
A.equal(q.title, '句類分佈'); A.equal(q.sig, '句類分布');
/* 統計面向 */
const ty = new Set(O.analyse(D, { tbcl: T, level: 7 }).map((x) => x.type));
A.deepEqual([...ty].sort(), ['高頻搭配', '詞類分佈', '共同搭配', '語體分佈', '前後成分', '虛詞搭配'].sort());
/* AI 的詞彙差異說明：只能用 C1–C7 的名稱（AI 只看統計，沒有例句，所以不收 C4） */
const W = ['尊重', '尊敬'], d2 = { words: W, corpora: [{ name: '書面語', hits: [10, 10] }] }, ev = [{ id: 'E1', text: '「尊重」較突出：意見、選擇；「尊敬」較突出：長輩、老師' }];
const read = (items) => O.readDigest(JSON.stringify({ core: 'x', points: [{ res: 'r', ev: ['E1'] }], diff: { shared: '', items } }), d2, ev).diff.items;
const it = (x) => ({ a: '較常甲', b: '較常乙', egA: [], egB: [], ...x });
A.deepEqual(read([it({ dim: 'C5', topic: '情感強度' }), it({ dim: 'c1 搭配對照', topic: '對象' }), it({ dim: 'C4', topic: '書面語或口語' })]).map((x) => x.dim), ['C5', 'C1', 'C2']);
/* 舊紀錄沒有 dim：依主題對應 */
A.deepEqual(O.diffDims({ items: [it({ topic: '語意焦點' }), it({ topic: '搭配詞情感強度' }), it({ topic: '搭配詞類型' })] }).items.map((x) => x.dim), ['C1', 'C5', 'C1']);
A.equal(O.diffDims({ items: [it({ topic: '', egA: ['尊重意見'] })] }).items[0].dim, 'C1');
A.equal(O.diffDims({ items: [it({ topic: '其他' })] }).items[0].dim, 'C7'); A.equal(O.diffDims(null), null);
const ps = O.diffPoints(d2, { items: [it({ topic: '語意焦點' }), it({ topic: '搭配詞情感強度' }), it({ topic: '搭配詞類型' })] }, [0, 1, 2], {});
A.deepEqual(ps.map((x) => x.title), ['C1 搭配對照：語意焦點', 'C5 評價對比：搭配詞情感強度', 'C1 搭配對照：搭配詞類型']);
A.deepEqual(ps.map((x) => x.stitle), ['搭配對照（一）', '評價對比', '搭配對照（二）']);
A.equal(O.status(ps[0], { 'dif-0': { st: 'ok', src: '語意焦點|' + Object.values(ps[0].ask).join('|') } }), 'ok');
const pr = O.digestPrompt(D, O.evidence(D, { tbcl: T, level: 7 }));
for (const c of ['C1', 'C2', 'C3', 'C5', 'C6', 'C7']) A.ok(pr.includes(c + ' ' + N[c]), c); A.ok(!pr.includes('語意焦點')); A.ok(pr.length < 12000, String(pr.length)); console.log('prompt', pr.length);
A.ok(Object.values(require('../advice.js')).every((a) => !a.diff || a.diff.items.every((x) => N[x.dim])));
console.log('naming tests passed');
