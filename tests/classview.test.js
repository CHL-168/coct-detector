/* 線上學習單：老師端彙整全班答案、請 AI 歸納的提示詞 */
const V = require('../classview.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('失敗：' + m); } };
const rows = [
  { name: '12 號', submitted_at: '2026-12-25T10:00:00Z', summary: { items: [{ n: 1, title: '語意焦點', rule: '愛惜是保護東西', seen: '', fix: '', ok: 3, done: 4, total: 4 }], r1: '保護', r2: '難得', r3: '', use: { a: '要愛惜公物', b: '' } } },
  { name: '小明', submitted_at: '2026-12-25T11:00:00Z', summary: { items: [{ n: 1, title: '語意焦點', rule: '', seen: '', fix: '珍惜是很重要的東西', ok: 1, done: 2, total: 4 }], r1: '', r2: '', r3: '不清楚差別', use: {} } },
  { name: '壞資料', submitted_at: '2026-12-25T12:00:00Z', summary: null },
];
const g = V.aggregate(rows);
ok(g.n === 3, '交卷人數');
ok(g.items.length === 1 && g.items[0].title === '語意焦點', '依發現點分組');
ok(g.items[0].rows.length === 2, '每個發現點列出每位交卷的學生（沒寫也列）');
const g2 = V.aggregate([{ name: '3 號', summary: { items: [{ n: 1, title: 'x', rule: '', fix: '', ok: 0, done: 0, total: 4 }] } }]);
ok(g2.items[0].rows.length === 1 && g2.items[0].rows[0].rule === '', '沒寫的學生也列出');
ok(g.items[0].acc === Math.round(100 * 4 / 6), '驗一驗全班答對率（只算有作答的）');
ok(g.rules.r1.length === 1 && g.rules.r3[0].name === '小明', '最後規則只列有寫的');
const p = V.prompt(['愛惜', '珍惜'], [{ title: '語意焦點', teach: ['「愛惜」較凸顯保護'] }], g);
ok(p.indexOf('臺灣華語') >= 0 && p.indexOf('HSK') >= 0 && p.indexOf('學生答案：') > p.indexOf('要求'), '固定說明在前、資料在後');
ok(p.includes('12 號') && p.includes('愛惜是保護東西') && p.includes('「愛惜」較凸顯保護'), '送座號、學生寫的規則與參考說法');
ok(!p.includes('2026-12-25'), '不送交卷時間');
ok(V.dueIn(30, new Date('2026-12-25T00:00:00Z')) === '2027-01-24', '預設截止 30 天');
if (bad) process.exit(1); else console.log('全部通過');
