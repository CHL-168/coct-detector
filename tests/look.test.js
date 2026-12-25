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

if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
