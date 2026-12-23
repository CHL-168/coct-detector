/* 搭配詞的上下文：從例句檔替搭配詞找原句（不改字） */
const path = require('path'), A = require('assert');
require(path.resolve(process.argv[2] || '.', 'engine.js')); const O = globalThis.Obs;
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };
const rows = ['今天很高興見到大家。', '我很高興地說，這次比賽我們贏了，而且大家都很開心，非常高興。', '看到孩子們的笑臉，我非常高興。', '〔…〕大家都高興得跳起來。', '見到他時，我心裡想了很多很多很多很多事情，才終於高興了。', '這件事讓媽媽十分高興。']
  .map((t) => ({ t }));
t('只挑同時有目標詞與搭配詞、距離近的原句', () => {
  const r = O.collocContext('高興', rows, ['見到', '非常', '十分', '沒有這個詞']);
  const by = Object.fromEntries(r.map((x) => [x.w, x.lines]));
  A.deepStrictEqual(by['見到'], ['今天很高興見到大家。']);
  A.deepStrictEqual(by['非常'], ['看到孩子們的笑臉，我非常高興。'], '目標詞出現兩次的句子不用');
  A.deepStrictEqual(by['十分'], ['這件事讓媽媽十分高興。']);
  A(!('沒有這個詞' in by));
});
t('句子原樣保留，不改字', () => {
  const all = O.collocContext('高興', rows, ['大家', '得']).flatMap((x) => x.lines);
  all.forEach((l) => A(rows.some((r) => r.t === l)));
});
t('距離太遠的不算搭配的上下文', () => {
  A.deepStrictEqual(O.collocContext('高興', rows, ['見到'], { near: 12 }).find((x) => x.w === '見到').lines.length, 1);
});
t('沒有例句檔時回空陣列', () => { A.deepStrictEqual(O.collocContext('高興', [], ['見到']), []); A.deepStrictEqual(O.collocContext('高興', null, ['見到']), []); });
console.log(n, 'tests passed');
