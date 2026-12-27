/* 上傳之後的流程：AI 差異說明 → 例句佐證 → 學習單四步驟（2026-12-26 審查後的修正） */
const A = require('assert'), fs = require('fs'), path = require('path');
global.window = global;
const O = require('../engine.js');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };

const d = { words: ['愛惜', '珍惜'], corpora: [{ id: 'user', name: '書面語', hits: [1000, 1000], win: { both: [['公物', 50, 2], ['身體', 40, 10], ['機會', 3, 90], ['友誼', 1, 40]] } }] };
const ev = [{ id: 'E1', text: '「愛惜」較突出：公物（50 次）、身體（40 次）' }, { id: 'E2', text: '「珍惜」較突出：機會（90 次）、友誼（40 次）' }];
const item = { dim: 'C1', topic: '對象', a: '較凸顯保護', b: '較凸顯價值', egA: ['愛惜公物', '愛惜身體'], egB: ['珍惜機會', '珍惜友誼'] };
const pt = () => O.diffPoints(d, { items: [JSON.parse(JSON.stringify(item))] }, [0], {})[0];
const adopt = (p, r) => ({ [p.id]: { st: 'ok', src: O.sign(p), ...r } });
const L = ['大家要愛惜公物。', '請你愛惜身體。', '我們都愛惜公物和書本。', '他很珍惜機會。', '我珍惜這份友誼。', '要珍惜機會。'].join('\n');
const opt = { tbcl: new Map(), grammar: [], level: 3, gloss: {}, l1: {} };

t('例子放錯邊時不收，並記下拿掉幾個', () => {
  const g = O.readDigest(JSON.stringify({ core: 'x', points: [{ res: 'r', ev: ['E1'] }], diff: { items: [{ ...item, egA: ['愛惜機會', '愛惜公物'], egB: ['珍惜身體', '珍惜友誼'] }] } }), d, ev);
  A.deepEqual(g.diff.items[0].egA, ['愛惜公物']); A.deepEqual(g.diff.items[0].egB, ['珍惜友誼']); A.equal(g.diff.items[0].cut, 2);
});
t('從詞彙差異做的學習單有「猜一猜」，答案依語料統計', () => {
  const q = O.sheetData(d, [pt()], adopt(pt(), { lines: L }), opt, 'off').items[0].quiz;
  A(q.length >= 2 && q.length <= 4); A.equal(q.find((x) => x.q.includes('公物')).a, 0); A.equal(q.find((x) => x.q.includes('機會')).a, 1);
  A(!/\d/.test(JSON.stringify(q.map((x) => x.q))), '學生看不到數字');
});
t('沒有搭配詞的差異點，改用句子填空來猜', () => {
  const p = O.diffPoints(d, { items: [{ dim: 'C2', topic: '場合', a: '較常用於書面', b: '較常用於口語', egA: [], egB: [] }] }, [0], {})[0];
  const q = O.sheetData(d, [p], adopt(p, { lines: L }), opt, 'off').items[0].quiz;
  A.equal(q.length, 2); A(q.every((x) => x.s && x.q.includes('＿＿') && !/愛惜|珍惜/.test(x.q))); A.deepEqual(q.map((x) => x.a), [0, 1]);
});
t('參考說法取自教師確認過的差異說明，不會出現寫給老師的話', () => {
  const s = O.sheetData(d, [pt()], adopt(pt(), { lines: L }), opt, 'off').items[0].ref;
  A(s.includes('較凸顯保護') && s.includes('較凸顯價值'));
  A(!s.includes('請老師') && !O.reference(d, { ...pt(), say: null, words: [] }, null).includes('請老師'));
  A.equal(O.sheetData(d, [pt()], adopt(pt(), { lines: L, fb: '老師寫的' }), opt, 'off').items[0].ref, '老師寫的');
});
t('AI 可以提供學生看的參考說法', () => {
  A.equal(O.readAI('[{"id":"dif-0","ref":"用在保護東西"}]', [pt()])['dif-0'].ref, '用在保護東西');
  A(O.aiPrompt(d, [pt()], [], 3, {}).includes('"ref"'));
});
t('例句佐證：數出支持的句數，附原句', () => {
  const rows = [L.split('\n').slice(0, 3), L.split('\n').slice(3)].map((x) => x.map((s) => ({ t: s })));
  const s = O.support(d.words, item, rows);
  A.deepEqual(s[0].by, [['公物', 2], ['身體', 1]]); A.equal(s[0].n, 3); A.equal(s[0].total, 3); A(s[0].lines.length <= 3 && s[0].lines.every((x) => rows[0].some((r) => r.t === x.t)));
  A.equal(O.support(d.words, item, [null, rows[1]])[0], null);
});
t('分配句子：先留觀察 3 句，再留驗一驗 2 句，其餘才補滿', () => {
  const xs = (k) => Array.from({ length: k }, (_, i) => i);
  A.deepEqual([5, 3, 8, 12].map((k) => { const r = O.allot(xs(k), 5, 3); return [r.obs.length, r.test.length]; }), [[3, 2], [3, 0], [5, 3], [5, 3]]);
  A.deepEqual(O.allot(xs(6), 0, 3).test.length, 3);
});
t('重做提問時，保留老師改過的內容', () => {
  const r = { ai: { see: 'AI舊', compare: 'AI舊比' }, ask: { see: '老師改的', compare: 'AI舊比' } };
  A.equal(O.mergeAI(r, { see: 'AI新', compare: 'AI新比', infer: 'AI新想' }), 2);
  A.deepEqual(r.ask, { see: '老師改的', compare: 'AI新比', infer: 'AI新想' }); A.equal(r.ai.see, 'AI新');
  const own = { ai: { see: 'x' }, ask: {}, own: { see: 1 } }; O.mergeAI(own, { see: 'y' }); A.deepEqual(own.ask, {}, '老師還原成系統原題也算老師的決定');
});
t('刪句子後，提問裡的例句編號跟著更新', () => {
  const o = ['a', 'b', 'c', 'd'];
  A.equal(O.remapRefs('看例 1、例 3，比一比例 4。', o, ['a', 'c', 'd']), '看例 1、例 2，比一比例 3。');
  A.equal(O.remapRefs('看例 2，圈出詞。', o, ['a', 'c', 'd']), '看例句，圈出詞。');
  A.equal(O.remapRefs('看例 2、4 和例句', o, ['a', 'c', 'd']), '看例 3 和例句');
  A.equal(O.remapRefs('看例 2。', o, ['a', 'x', 'c', 'd']), '看例 2。', '換一句時編號不變');
});
t('學生頁用到四種提問', () => {
  const s = fs.readFileSync(path.join(__dirname, '../sheet.js'), 'utf8');
  ['see', 'compare', 'infer', 'test'].forEach((k) => A(s.includes('ask.' + k), k));
});
console.log(n, 'tests passed');
t('例句佐證：完整短句、書面語優先；口語長片段只截前後一小段，每邊 2 句', () => {
  const long = '〔…〕啊對啊然後我們那時候就是覺得說小孩回來我就很高興啊然後大家一起吃飯聊天聊到很晚才回去睡覺〔…〕';
  const rows = [[{ t: long, reg: '口' }, { t: '老師很高興。', reg: '口' }, { t: '媽媽很高興。', reg: '書' }, { t: '他很高興。', reg: '書' }], [{ t: long, reg: '口' }]];
  const x = { egA: ['很高興'], egB: ['很高興'] }, s = O.support(['高興', '高興'], x, rows);
  A.deepEqual(s[0].lines.map((r) => r.t), ['媽媽很高興。', '他很高興。']);
  const c = s[1].lines[0].t; A(c.length <= 26 && c.includes('很高興') && c.startsWith('〔…〕') && long.includes(c.split('〔…〕').join('')));
});
t('差異說明整理：面向與搭配詞不重複，例子照語料的語序，找不到的拿掉', () => {
  const rows = [[{ t: '祝你快樂。' }, { t: '祝大家快樂！' }], [{ t: '很高興認識你。' }, { t: '真高興認識您。' }, { t: '高興看到你。' }, { t: '我高興看到這樣。' }]];
  const diff = { shared: 's', also: [], items: [
    { dim: 'C1', topic: '搭配詞', a: '「快樂」較常用於祝福，如祝、生日。', b: '「高興」較常搭配看到。', egA: [], egB: ['看到高興'] },
    { dim: 'C6', topic: '搭配動詞差異', a: '附近較常出現動詞', b: '附近較常出現動詞', egA: [], egB: ['認識高興'] },
    { dim: 'C3', topic: '程度詞', a: 'x', b: 'y', egA: [], egB: ['看到高興', '替高興'] }] };
  const r = O.tidyDiff(['快樂', '高興'], diff, rows);
  A.deepEqual(r.items.map((i) => i.dim), ['C1']);
  A.equal(r.items[0].a, '較常用於祝福'); A.deepEqual(r.items[0].egB, ['高興看到']);
});
