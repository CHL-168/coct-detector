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

t('單一詞也能產生學習單：只有一組例句、驗一驗用是非題的句子', () => {
  require('../look_labels.js'); const L = require('../look.js');
  const mk = (b, q, a) => ({ t: [...b, ...q, ...a].map((x) => x[0]).join(''), text: 'T', tok: { b, q, a } });
  const rows = Array(120).fill(0).map((_, i) => mk([['他', 'Nh']], [['才', 'Da']], [[i % 2 ? '來' : '走', 'VA'], ['。', 'PERIODCATEGORY']]));
  const D1 = { mode: 'single', words: ['才'], corpus: { code: '書面語2026', ...O.CORPORA['書面語2026'] }, result: { hits: 500, rows: [] } };
  const k = L.checklist(D1, [{ rows }], {}), pt = L.toPoint(k.rows.find((r) => r.dim === 'B2'), D1, []);
  const rev = { [pt.id]: { st: 'ok', src: O.sign(pt), lines: '他才來。〔書面語〕\n他才走。〔書面語〕', test: '我才到。〔書面語〕\n你才說。〔書面語〕\n她才笑。〔書面語〕' } };
  const sd = O.sheetData(D1, [pt], rev, opt, 'tap');
  A.equal(sd.items.length, 1); A.deepEqual(sd.words, ['才']);
  A.equal(sd.items[0].lines.length, 2); A.equal(sd.items[0].test.length, 3); A.equal(sd.items[0].quiz.length, 0);
  A(!/undefined/.test(JSON.stringify(sd)));
});

t('單一詞的例句檢查不要求第二個詞', () => {
  const r = O.lineIssues({ words: ['漂亮'] }, { words: [{ w: '衣服' }] }, '她穿著漂亮的衣服去上班。\n我們今天去看海。');
  A(!/undefined/.test(JSON.stringify(r))); A.equal(r.card.length, 0); A(r.lines[1].some((x) => /沒有「漂亮」/.test(x)));
});

t('AI 歸納附「詞彙差異說明」：共同點、1～3 個差異點、例子只收證據裡有的搭配詞', () => {
  const d = { words: ['愛惜', '珍惜'], corpora: [{ name: '書面語', hits: [300, 900] }] };
  const ev = [{ id: 'E1', text: '「愛惜」較突出：公物（12）、身體（9）' }, { id: 'E2', text: '「珍惜」較突出：機會（40）、友誼（15）' }];
  const p = O.digestPrompt(d, ev);
  A(p.includes('diff') && p.includes('items') && p.includes('較凸顯'));
  const pt = [{ res: '「愛惜」較常和「公物」一起出現', read: '', teach: '', ev: ['E1'] }];
  const reply = JSON.stringify({ core: 'x', points: pt,
    diff: { shared: '兩詞都表示重視某物', items: [{ topic: '語意焦點', a: '較凸顯照顧、保護，避免損壞或浪費', b: '較凸顯價值、難得或可能失去', egA: ['愛惜公物', '愛惜身體', '愛惜羽毛'], egB: ['珍惜機會', '珍惜友誼'] }, { topic: '', a: '', b: 'x' }], also: ['「珍惜」在語料中次數較多'] } });
  const g = O.readDigest(reply, d, ev);
  A.equal(g.diff.shared, '兩詞都表示重視某物');
  A.equal(g.diff.items.length, 1);
  A.deepEqual(g.diff.items[0].egA, ['愛惜公物', '愛惜身體']);
  A.deepEqual(g.diff.items[0].egB, ['珍惜機會', '珍惜友誼']);
  A.equal(g.diff.also.length, 1);
  A.equal(O.analysisReport(D, opt, g).diff.items[0].a, '較凸顯照顧、保護，避免損壞或浪費');
  /* 舊格式（a、b 各一句）也讀得懂 */
  const old = O.readDigest(JSON.stringify({ core: 'x', points: pt, diff: { shared: 's', a: { say: '保護', eg: ['愛惜公物'] }, b: { say: '價值', eg: ['珍惜機會'] } } }), d, ev);
  A.deepEqual(old.diff.items, [{ dim: 'C1', topic: '', a: '保護', b: '價值', egA: ['愛惜公物'], egB: ['珍惜機會'] }]);
  A.equal(O.readDigest(JSON.stringify({ core: 'x', points: [{ res: 'r', ev: ['E1'] }] }), d, ev).diff, null);
});

t('詞彙差異轉成 DDL 發現點：觀察詞取例子裡的搭配詞，提問與證據都有', () => {
  const d = { words: ['愛惜', '珍惜'] };
  const diff = { shared: '都表示重視', items: [{ topic: '語意焦點', a: '較凸顯保護', b: '較凸顯價值', egA: ['愛惜公物', '愛惜身體'], egB: ['珍惜機會'] }, { topic: '', a: '較常用於書面', b: '較常用於口語', egA: [], egB: [] }], also: [] };
  const ps = O.diffPoints(d, diff, [0, 1], { tbcl: new Map([['機會', 2]]), level: 3 });
  A.equal(ps.length, 2);
  A.equal(ps[0].id, 'dif-0'); A.equal(ps[0].title, 'C1 搭配對照：語意焦點');
  A.deepEqual(ps[0].words.map((x) => [x.w, x.side]), [['公物', 0], ['身體', 0], ['機會', 1]]);
  A.equal(ps[0].words[2].level, 2);
  A(ps[0].teach.join('').includes('較凸顯保護') && ps[0].teach.join('').includes('較凸顯價值'));
  A(['see', 'compare', 'infer', 'test'].every((k) => ps[0].ask[k]));
  A(Array.isArray(ps[0].bars) && Array.isArray(ps[0].look) && Array.isArray(ps[0].grammar));
  A.equal(ps[1].title, 'C2 環境對比');
  A.equal(O.diffPoints(d, diff, [1], {}).length, 1);
  /* AI 的說法已經以詞開頭時，不再重複詞 */
  const dup = O.diffPoints(d, { items: [{ topic: 't', a: '「愛惜」較凸顯保護', b: '珍惜較凸顯價值', egA: [], egB: [] }] }, [0], {});
  A.equal(dup[0].teach[0], '「愛惜」較凸顯保護'); A.equal(dup[0].teach[1], '「珍惜」較凸顯價值');
  /* 沒有搭配詞的差異點（例如語體）：例句只要含目標詞即可 */
  A.equal(ps[1].any, true);
  const c = O.exampleCandidates(d, [ps[1]], [{ rows: [{ t: '我們要好好愛惜自己的身體和健康。' }] }, { rows: [{ t: '大家都很珍惜這次難得的見面機會。' }] }], { per: 3 });
  A.equal(c.length, 2);
});

t('找例句：60 字內找不到時，放寬到 90 字', () => {
  const d = { words: ['愛惜', '珍惜'] };
  const long = '我們從小就被教導要好好愛惜公物，因為那是大家共同擁有的東西，不是哪一個人的財產，所以每個人都應該盡力保護，不要隨便破壞或浪費。';
  A(long.length > 60 && long.length <= 90);
  const c = O.exampleCandidates(d, [{ id: 'dif-0', words: [{ w: '公物' }] }], [{ rows: [{ t: long }] }, { rows: [] }], { per: 3 });
  A.equal(c.length, 1);
});

t('觀察詞找不到時，改用只含目標詞的句子（不讓發現點沒有例句）', () => {
  const d = { words: ['尊重', '尊敬'] };
  const rows = (w) => ['我們要' + w + '每一個人的選擇和想法', '大家都很' + w + '這位老師的為人處事'].map((t) => ({ t }));
  const c = O.exampleCandidates(d, [{ id: 'dif-2', words: [{ w: '長輩' }] }], [{ rows: rows('尊重') }, { rows: rows('尊敬') }], { per: 3 });
  A.ok(c.some((x) => x.word === '尊重') && c.some((x) => x.word === '尊敬'), JSON.stringify(c));
  A.ok(c.every((x) => x.loose), '標記為放寬挑選');
});

t('候選句超過上限時，每個發現點都分得到', () => {
  const d = { words: ['尊重', '尊敬'] }, rows = (w) => Array.from({ length: 30 }, (_, i) => ({ t: `第${i}個同學都很${w}班上的每一位老師` }));
  const P = [1, 2, 3].map((i) => ({ id: 'p' + i, any: true }));
  const c = O.exampleCandidates(d, P, [{ rows: rows('尊重') }, { rows: rows('尊敬') }], { per: 20, max: 12 });
  A.equal(c.length, 12); A.ok(['p1', 'p2', 'p3'].every((id) => c.some((x) => x.point === id)), JSON.stringify(c.map((x) => x.point)));
});

console.log(n, 'tests passed');
