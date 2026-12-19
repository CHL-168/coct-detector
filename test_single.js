/* 單一詞模式測試：全部使用虛構數字，不含真實語料 */
const S = require('./single.js'), A = require('assert');
const mk = (hits, rows) => `查詢“甲”傳回 ${hits} 筆結果\n` + rows.map((r, i) => `${i + 1}\t${r[0]}\t${r[2]}\t5.0\t${r[1]}\t50\t99`).join('\n');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };
t('解析：次數與搭配詞', () => {
  const p = S.parse(mk('10,000', [['很', 900, 8000], ['的', 5000, 900000]]));
  A.equal(p.hits, 10000); A.equal(p.word, '甲'); A.equal(p.rows.length, 2); A.equal(p.rows[0].w, '很');
});
t('功能詞與標點不進入結果', () => {
  const r = S.single(mk('10,000', [['的', 5000, 900000], ['，', 4000, 500000], ['很', 900, 8000]]), { corpusSize: 1e8 });
  A(r.rows.every((x) => !S.FUNC.has(x.w) && x.w !== '，'));
});
t('顯著且高於期望才列出（期望值相等者排除）', () => {
  const r = S.single(mk('10,000', [['很', 900, 8000], ['極', 100, 1000000]]), { corpusSize: 1e8 });
  A(r.rows.some((x) => x.w === '很')); A(!r.rows.some((x) => x.w === '極'));
});
t('低於最低頻次不計入，且不寫成沒有', () => {
  const r = S.single(mk('10,000', [['很', 3, 8000]]), { corpusSize: 1e8 });
  A.equal(r.rows.length, 0); A(r.note.includes('未進入前 100 名'));
});
t('每百萬詞次數依語料總詞數計算', () => {
  const r = S.single(mk('10,000', [['很', 900, 8000]]), { corpusSize: 1e8 });
  A.equal(r.perMillion.toFixed(1), '100.0');
});
t('缺資料時給出中文說明', () => {
  A.throws(() => S.single('亂碼', { corpusSize: 1e8 }), /讀不到搭配詞資料/);
  A.throws(() => S.single(mk('10,000', [['很', 900, 8000]]), {}), /缺少語料庫總詞數/);
});
console.log(n, 'tests passed');
