/* 觀察清單（look.js）：用自編、帶詞類標記的短句測試（不含 COCT 語料） */
const path = require('path'), dir = path.resolve(process.argv[2] || '.');
require(path.join(dir, 'engine.js')); const L = require(path.join(dir, 'look.js')); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('失敗：' + m); } else console.log('通過：' + m); };
const mk = (b, q, a, t) => ({ t: t || [...b, ...q, ...a].map((x) => x[0]).join(''), text: 'T' + Math.random(), reg: '書', tok: { b, q, a } });

/* 分診 */
const R = (tags) => tags.map((t) => ({ t: 'x', tok: { b: [], q: [['詞', t]], a: [] } }));
ok(L.classify(R(Array(8).fill('VH').concat(['VK', 'VK']))).sub === '狀態動詞', '80% VH＋20% VK 定為狀態動詞');
ok(L.classify(R(Array(6).fill('VH').concat(Array(4).fill('VC')))).cls === '跨類', '60% 不定類，標跨類');
ok(L.classify(R(Array(10).fill('Dfa'))).cls === '虛詞', 'D 類是虛詞');
ok(L.classify(R(Array(10).fill('Na'))).cls === '實詞' && L.classify(R(Array(10).fill('Na'))).sub === '名詞', 'Na 是實詞、名詞');
ok(L.classify([{ t: 'x', tok: null }]).cls === null, '沒有標記時不分類');
ok(L.classify(R(Array(6).fill('VH').concat(Array(4).fill('VC')))).dist[0].tag === 'VH', 'dist 依比例排序');

/* 可信度 */
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6 }) === '高', '高');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 3 }) !== '高', '文本 < 5 不給高');
ok(L.confidence({ a: 12, na: 800, b: 2, nb: 800, textsMax: 6 }) === '中', '中');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6, flip: true }) === '中', '兩語體相反最高中');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6, tagDep: true }) === '中', '標記依賴度高最高中');
ok(L.confidence({ a: 12, na: 800, b: 11, nb: 800, textsMax: 6 }) === '無明顯差異', '無明顯差異');
ok(L.confidence({ a: 8, na: 800, b: 1, nb: 800, textsMax: 3 }) === '資料不足', '較多方 < 10');
ok(L.confidence({ a: 30, na: 80, b: 2, nb: 800, textsMax: 9 }) === '資料不足', '有效例句 < 100');
ok(L.confidence({ label: { n: 24, top: 0.75 } }) === '中', 'AI 標籤樣本夠、多數 ≥ 70%');
ok(L.confidence({ label: { n: 12, top: 0.9 } }) === '資料不足', 'AI 標籤樣本 < 20');

/* 措辭 */
ok(!/不能用|不合語法/.test(L.soften('「快樂」不能用在這裡，不合語法')) && /本次樣本未見/.test(L.soften('不能用')), '改寫不能用、不合語法');

/* ── Task 3：實詞面向 ── */
const S = [mk([['我', 'Nh'], ['很', 'Dfa']], [['高興', 'VH']], [['的', 'DE'], ['事', 'Na']]), mk([['他', 'Nh'], ['不', 'D']], [['高興', 'VH']], [['了', 'T']])];
ok(L.rightEnv(S, '高興').ev.stats.some((x) => x.w === '的') && L.rightEnv(S, '高興').dim === 'A1', 'A1 右側環境有「的」');
ok(L.leftEnv(S, '高興').ev.stats.some((x) => x.w === '很'), 'A2 左側環境有「很」');
const F = L.frames(S, '高興');
ok(F.ev.stats.find((x) => x.w === 'X的N').n === 1 && F.ev.stats.find((x) => x.w === '不X').n === 1 && F.tagDep === true, 'A4 可觀察格式');
ok(F.ev.stats.some((x) => x.w === '其他／無法判定'), 'A4 回報無法判定比例');
ok(L.subtype(S, '高興', '狀態動詞').ev.stats.some((x) => x.w === '很'), 'A5 狀態動詞看程度修飾');
ok(L.subtype([mk([['一', 'Neu'], ['本', 'Nf']], [['書', 'Na']], [])], '書', '名詞').ev.stats[0].w === '本', 'A5 名詞看量詞');
ok(L.subtype([mk([], [['看', 'VC']], [['完', 'VH'], ['書', 'Na']])], '看', '動作動詞').ev.stats.some((x) => x.w === '結果補語'), 'A5 動作動詞看補語');
ok(L.rightEnv([], '高興').conf === '資料不足' && /需要例句檔/.test(L.rightEnv([], '高興').seen), '沒有例句時資料不足');
ok(/沒有詞類標記/.test(L.frames([{ t: '我很高興。', tok: null }], '高興').seen), '沒有標記時說明');
const TY = L.typical([mk([], [['高興', 'VH']], [['見到', 'VC']]), mk([['大家', 'Nh'], ['很', 'Dfa']], [['高興', 'VH']], [['。', 'PERIODCATEGORY']])], '高興', ['見到']);
ok(TY.ev.edge && TY.ev.edge.length >= 1, 'A8 有邊緣例（不含觀察詞的句子）');
ok(L.evalOne(S, '高興').conf === '資料不足' && L.evalOne(S, '高興').ai.labels.includes('中性'), 'A7 未標前資料不足');
ok(L.usageGroups(S, '高興').ai.kind === 'note-then-label' && L.usageGroups(S, '高興').must === false, 'A6 選看、先命名再標記');
const D1 = { mode: 'single', words: ['漂亮'], corpus: { code: '書面語2026', name: '書面語', size: 1e8 }, result: { hits: 5000, rows: [{ w: '女孩', freq: 196 }, { w: '衣服', freq: 126 }] } };
ok(L.colloc(D1, 0).ev.stats[0].w === '女孩' && L.colloc(D1, 0).ai.kind === 'note', 'A3 搭配詞（單詞）');
const HD = L.header(D1, [{ rows: S }], { tbcl: new Map([['漂亮', 2]]), grammar: {} });
ok(HD.words[0].level === 2 && HD.words[0].hits[0] === 5000 && HD.words[0].n === 2, '詞卡標頭');

ok(L.classify([mk([], [['漂亮', 'VH'], ['女人', 'Na']], [])], '漂亮').sub === '狀態動詞', '查詢含兩個詞時，用目標詞的標記分類');
ok(L.rightEnv([mk([], [['漂亮', 'VH'], ['女人', 'Na']], [['了', 'T']])], '漂亮').ev.stats[0].w === '女人', '查詢裡目標詞後面的詞算右側環境');
/* ── Task 4：虛詞面向 ── */
const T4 = [mk([['他', 'Nh']], [['才', 'Da']], [['來', 'VA'], ['。', 'PERIODCATEGORY']]), mk([['三', 'Neu'], ['點', 'Nf']], [['才', 'Da']], [['到', 'VCL']])];
ok(L.clausePos(T4, '才').ev.stats.find((x) => x.w === '動詞前').n === 2 && L.clausePos(T4, '才').dim === 'B1', 'B1 動詞前');
ok(L.coOccur([mk([], [['才', 'Da']], [['來', 'VA'], ['了', 'T']])], '才').ev.stats.some((x) => x.w === '了'), 'B2 共現「了」');
ok(L.patterns([{ ...T4[0], t: '他十點才起床，八點就走了。' }], '才').ev.stats.some((x) => x.w === '才…就'), 'B3 才…就');
ok(L.funcClues(T4, '才').ai.labels.includes('時間晚') && L.funcClues(T4, '才').ev.stats.some((x) => /數量詞/.test(x.w)), 'B4 用「才」的標籤表，先算線索');
ok(L.funcClues(T4, '居然').ai.labels.includes('語氣'), 'B4 沒有標籤表時用通用標籤');
ok(L.sentType([{ t: '你才來嗎？', tok: null }]).ev.stats[0].w === '疑問', 'B6 疑問句');
ok(L.chains([mk([['他', 'Nh']], [['才', 'Da']], [['剛', 'D'], ['來', 'VA']])], '才').ev.stats[0].w === '才剛', 'B7 連用');
ok(L.typical(T4, '才', [], 'B5').must === true, 'B5 必看');

/* ── Task 5：兩詞對比 ── */
const A = Array(120).fill(0).map((_, i) => ({ ...mk([['很', 'Dfa']], [['高興', 'VH']], [['見到', 'VC']]), text: 'A' + (i % 8) }));
const B = Array(120).fill(0).map((_, i) => ({ ...mk([['很', 'Dfa']], [['快樂', 'VH']], [['的', 'DE'], ['生活', 'Na']]), text: 'B' + (i % 8) }));
const C1 = L.prefer({ words: ['高興', '快樂'], corpora: [] }, [A, B]);
ok(C1.dim === 'C1' && C1.ev.cols.a.some((x) => x.w === '見到') && C1.ev.cols.b.some((x) => x.w === '的') && C1.ev.cols.both.some((x) => x.w === '很'), 'C1 三欄表');
const C2 = L.side(L.frames, [A, B], ['高興', '快樂'], 'C2', '句法環境並排');
ok(C2.dim === 'C2' && C2.ev.pair.length === 2 && C2.ev.stats.some((x) => x.w === 'X的N' && x.b > 0 && x.a === 0), 'C2 並排');
ok(L.funcPair([A, B], ['高興', '快樂']).ev.stats.some((x) => x.w === '很'), 'C3 前後功能詞並排');
ok(L.sameFrame([[mk([['很', 'Dfa']], [['高興', 'VH']], [['。', 'PERIODCATEGORY']])], [mk([['很', 'Dfa']], [['快樂', 'VH']], [['。', 'PERIODCATEGORY']])]], ['高興', '快樂']).ev.lines.length === 1, 'C4 找到同框句');
ok(L.sameFrame([[A[0]], [B[0]]], ['高興', '快樂']).conf === '資料不足', 'C4 沒有同框句');
ok(L.evalPair([A, B], ['高興', '快樂']).ai.labels.join() === '正面,負面,中性' && L.evalPair([A, B], ['高興', '快樂']).must, 'C5 評價傾向對比（AI 標記）');
ok(L.confusion({ words: ['高興', '快樂'] }).limits.includes('推論，不是語料事實') && !L.confusion({ words: ['高興', '快樂'] }).must, 'C7 標推論、選看');
const fl = (w, x, y) => Array(120).fill(0).map((_, i) => ({ ...mk([['很', 'Dfa']], [[w, 'VH']], [[i < 60 ? x : y, 'VC']]), text: w + (i % 8), reg: i < 60 ? '書' : '口' }));
const flipA = fl('高興', '見到', '走'), flipB = fl('快樂', '走', '見到');
ok(L.prefer({ words: ['高興', '快樂'], corpora: [] }, [flipA, flipB]).limits.some((x) => /兩語體方向相反/.test(x)), '兩語體方向相反時註明');

/* ── Task 6：組裝 ── */
const D2 = { words: ['高興', '快樂'], corpora: [{ name: '書面語2026', hits: [100, 100] }] };
const k1 = L.checklist(D2, [{ rows: A }, { rows: B }], {});
const nMust = k1.rows.filter((r) => r.must).length;
ok(k1.mode === 'C' && nMust >= 5 && nMust <= 6 && k1.rows.slice(0, nMust).every((r) => r.must), '兩詞：必看 5–6 列，排在前面');
const k2 = L.checklist(D2, [null, null], {});
ok(k2.rows.length > 0 && k2.rows.filter((r) => r.method === '算' && r.dim !== 'C1').every((r) => r.conf === '資料不足'), '沒有例句檔：清單仍出現，標資料不足');
const k3 = L.checklist(D2, [{ rows: [{ t: '我很高興。', tok: null }] }, { rows: [{ t: '我很快樂。', tok: null }] }], {});
ok(k3.rows.some((r) => /沒有詞類標記/.test(r.seen)), '示範資料沒有詞類標記');
const k4 = L.checklist({ words: ['高興', '才'], corpora: D2.corpora }, [{ rows: A }, { rows: Array(120).fill(0).map(() => T4[0]) }], {});
ok(k4.mixed && k4.rows.every((r) => ['C1', 'C2', 'C3', 'C4'].includes(r.dim)) && /詞類不同/.test(k4.note), '兩詞詞類不同只出 C1–C4');
ok(L.preselect(k1).length <= 3, '預設最多勾 3 項');
const pt = L.toPoint(k1.rows.find((r) => r.dim === 'C2'), D2, []);
ok(pt.id === 'look-C2' && pt.ask.see && pt.ask.compare && pt.ask.infer && pt.ask.test && Array.isArray(pt.teach) && Array.isArray(pt.skip), 'toPoint 產生發現點');
ok(L.toPoint({ ...k1.rows[0], src: 'partners' }, D2, [{ id: 'partners-w', title: '舊的' }]).title === '舊的', 'toPoint 對到舊發現點');
const one = L.checklist({ mode: 'single', words: ['才'], corpus: { name: '書面語' }, result: { hits: 500, rows: [] } }, [{ rows: Array(120).fill(0).map(() => T4[0]) }], {});
ok(one.mode === 'B' && one.rows.filter((r) => r.must).map((r) => r.dim).slice(0, 5).join() === 'B1,B2,B3,B4,B5', '單一虛詞用 B 清單');
const cross = L.checklist({ mode: 'single', words: ['高興'], corpus: {}, result: { hits: 9, rows: [] } }, [{ rows: R(Array(6).fill('VH').concat(Array(4).fill('VC'))).map((r) => ({ ...r, tok: { ...r.tok, q: [['高興', r.tok.q[0][1]]] } })) }], {});
ok(cross.rows.length === 0 && /跨類/.test(cross.note), '跨類詞未選子類時先請教師選');
ok(L.checklist(cross && { mode: 'single', words: ['高興'], corpus: {}, result: { hits: 9, rows: [] } }, [{ rows: R(Array(6).fill('VH').concat(Array(4).fill('VC'))).map((r) => ({ ...r, tok: { ...r.tok, q: [['高興', r.tok.q[0][1]]] } })) }], { pick: { 高興: '狀態動詞' } }).mode === 'A', '教師選子類後出清單');

/* ── Task 7：AI 逐句標籤 ── */
const row7 = L.evalPair([A, B], ['高興', '快樂']);
const rq = L.labelRequest(row7, [A, B], ['高興', '快樂']);
ok(rq.sentences.length <= 40 && rq.sentences.filter((x) => x.w === '高興').length <= 20 && rq.labels.join() === '正面,負面,中性' && rq.sentences.every((x) => x.t.length <= 80 && /^[01]-\d+$/.test(x.id)), '請求：每詞最多 20 句、固定標籤、≤ 80 字');
const got = L.applyLabels(row7, { labels: [{ id: rq.sentences[0].id, label: '正面' }, { id: 'zz', label: '正面' }, { id: rq.sentences[1].id, label: '很好' }] }, [A, B]);
ok(got.ev.stats.reduce((a, x) => a + x.n, 0) === 1, '丟掉不存在的句號與不在選項內的標籤');
ok(!/不能用/.test(L.applyLabels(row7, { labels: [] }, [A, B]).seen), '套用後措辭仍經過改寫');
const many = rq.sentences.map((x) => ({ id: x.id, label: x.w === '高興' ? '正面' : '中性' }));
const g2 = L.applyLabels(row7, { labels: many }, [A, B]);
ok(/「高興」大多標為「正面」/.test(g2.seen) && g2.conf === '中' && g2.ev.stats.some((x) => x.w === '正面' && x.a === 20 && x.b === 0), '兩詞標籤：各 20 句、多數 ≥ 70% → 中，並排次數');
ok(L.labelRequest(L.funcClues(T4, '才'), [T4], ['才']).labels.slice(-1)[0] === '其他', '沒有「其他」時補上');
const np = L.notePrompt(L.patterns(T4, '才'), { words: ['才'] });
ok(/60 字/.test(np) && np.indexOf('臺灣華語') < np.indexOf('資料：') && !/HSK/.test(np.replace('不要引用 HSK', '')), '註解提示：固定說明在前、限 60 字、不引用 HSK');
const ug = L.setGroups(L.usageGroups(S, '高興'), '表示心情、當作定語、其他');
ok(ug.ai.kind === 'label' && ug.ai.labels.join() === '表示心情,當作定語,其他', 'A6 命名後變成可標記的標籤');

/* ── Task 8：發現點要能接上既有 DDL（找例句的觀察詞、預測題的長條） ── */
const c2 = L.toPoint(k1.rows.find((r) => r.dim === 'C2'), D2, []);
ok(c2.words.some((x) => x.w === '的') && c2.bars && c2.bars.every((b) => b.pct && b.label.includes('｜') && b.v.length === 2), 'C2 發現點：格式轉成觀察詞「的」，附長條');
ok(c2.words.find((x) => x.w === '的').side === 1, 'C2 發現點：「的」偏向第二個詞');

ok(Array.isArray(c2.look) && c2.look.length === 2 && c2.look.every((x) => x.word && /\[/.test(x.q)), 'C2 發現點：附兩詞的 COCT 查詢式');
ok(Array.isArray(L.toPoint(k1.rows.find((r) => r.dim === 'C4'), D2, []).bars), '發現點一定有 bars 陣列（可為空）');
/* 單一詞：CQP 查詢式的搭配詞檔也讀得到查詢詞（原本會讀成「[word=」） */
{ const SG = require(path.join(dir, 'single.js')), head = 'There are 10 word types (查詢“[word="漂亮"] [pos="(Na|Nv)"]"傳回 2,221 筆結果)\n';
  ok(SG.parse(head).word === '漂亮', 'single.js 讀 CQP 查詢詞'); }

/* 回測後調整（漂亮）：把字句要求目標詞在動詞後、分句尾；新增「XN」直接修飾名詞 */
const F2 = L.frames([mk([['把', 'P'], ['一', 'Neu'], ['個', 'Nf']], [['漂亮', 'VH']], [['女孩', 'Na'], ['帶', 'VC'], ['走', 'VA']]), mk([['把', 'P'], ['房間', 'Nc'], ['弄', 'VC'], ['得', 'DE']], [['漂亮', 'VH']], [['。', 'PERIODCATEGORY']]), mk([], [['漂亮', 'VH']], [['衣服', 'Na']])], '漂亮');
ok(F2.ev.stats.find((x) => x.w === '把N V X').n === 1, '把字句：只算目標詞在動詞後的句子');
ok(F2.ev.stats.find((x) => x.w === 'XN').n === 2, 'XN：直接修飾名詞');

/* 最終檢查：教師已採用原本的發現點、還沒在清單勾選時，不換掉發現點 */
ok(L.useList({ picked: null, tagged: true, adopted: 0 }) === true && L.useList({ picked: null, tagged: true, adopted: 2 }) === false && L.useList({ picked: ['C1'], tagged: true, adopted: 2 }) === true && L.useList({ picked: null, tagged: false, adopted: 0 }) === false, '何時改用清單的發現點');

if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
