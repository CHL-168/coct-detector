/* 結構化 AI 分析 → 四階段 DDL 學習設計。只用示範統計與自編資料，不含 COCT 原句。 */
const A = require('assert');
const O = require('../engine.js');
const D = require('../demo.js');
const T = require('../tbcl.js');
const G = require('../grammar.js');
const AD = require('../advice.js');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };
const opt = { tbcl: T, grammar: G, level: 3 };

t('分析結果含四個教師可讀區塊', () => {
  const ev = O.evidence(D, opt), g = O.fromAdvice(AD['高興/快樂'], ev);
  const r = O.analysisReport(D, opt, g);
  A(r.core.semantic && r.core.pragmatic);
  A(r.collocations.a.length && r.collocations.b.length);
  A(r.collocations.pos.length);
  A(r.tbcl.summary && r.tbcl.vocab.length);
  A(r.confusion.length);
  A(r.note.includes('不含語料'));
  A(!JSON.stringify(r).includes('聽到這個好消息'));
});

t('依分析結果產出四階段 DDL 任務', () => {
  const r = O.analysisReport(D, opt, O.fromAdvice(AD['高興/快樂'], O.evidence(D, opt)));
  const plan = O.ddlFromAnalysis(D, r, opt);
  A.deepEqual(plan.stages.map((s) => s.id), ['predict', 'observe', 'induce', 'apply']);
  A(plan.stages[0].prompt.includes('猜'));
  A(plan.stages[1].prompt.includes('原句') && !plan.stages[1].prompt.includes('統計'), '觀察階段讓學生看原句，不看統計');
  A(plan.stages[2].review);
  A(plan.stages[3].feedback);
  A(plan.note.includes('不是 COCT'));
  A.equal(O.DDL_STAGES.length, 4);
});

t('教師可改寫四階段提示，且仍標示為教學自編', () => {
  const plan = O.ddlFromAnalysis(D, O.analysisReport(D, opt), { custom: { predict: '先猜很高興和很快樂哪一個比較常出現。' } });
  A.equal(plan.stages[0].prompt, '先猜很高興和很快樂哪一個比較常出現。');
  A(plan.note.includes('教學設計'));
});

t('未核對不進學生版；資料改變後須重新核對', () => {
  const ps = O.analyse(D, opt), a = ps[0];
  A.equal(O.adopted(ps, {}).length, 0);
  A.equal(O.sheetData(D, ps, {}, opt, 'tap').items.length, 0);
  A.equal(O.status(a, { [a.id]: { st: 'ok', src: '舊內容' } }), 'stale');
  const rev = { [a.id]: { st: 'ok', src: O.sign(a) } };
  A.equal(O.sheetData(D, ps, rev, opt, 'tap').items.length, 1);
});

t('分析提示詞要求結構化欄位，且仍要求證據編號', () => {
  const p = O.digestPrompt(D, O.evidence(D, opt));
  A(p.includes('semantic') && p.includes('ddl') && p.includes('E1：'));
  A(p.length <= 12000);
});

console.log(n, 'tests passed');
