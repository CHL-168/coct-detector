/* Frequency breakdown 下載檔讀取：用幾種可能的格式測試（真實檔案到手後再補一份核對） */
const path = require('path'), dir = path.resolve(process.argv[2] || '.');
const O = require(path.join(dir, 'engine.js')); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('失敗：' + m); } else console.log('通過：' + m); };
const A = '您的查詢「[word="生"] [pos="(Na)"]」在 COCT 書面語語料庫2026 傳回 30 筆\n\nNo.\tSearch result\tNo. of occurrences\tPercent\n1\t生 巧克力\t12\t40.00%\n2\t生 魚片\t10\t33.33%\n3\t生 菜\t8\t26.67%\n';
let r = O.parseBreakdown(A, '生');
ok(r.hits === 30 && r.rows.length === 3 && r.rows[0].w === '巧克力' && r.rows[0].freq === 12 && r.word === '生', '英文表頭、空格分詞');
r = O.parseBreakdown('編號\t查詢結果\t次數\t百分比\n1\t生_VH 巧克力_Na\t5\t50%\n2\t生/VH 魚片/Na\t3\t30%\n3\t生_VH 巧克力_Na\t2\t20%\n', '生');
ok(r.hits === 10 && r.rows[0].w === '巧克力' && r.rows[0].freq === 7 && r.rows[1].w === '魚片', '中文表頭、帶詞類標記、相同組合合併');
r = O.parseBreakdown('1\t巧克力\t4\n2\t生活\t2\n', '生');
ok(r.rows.length === 2 && r.rows[1].w === '生活', '只有右邊一個詞時照原樣保留');
const C = '查詢 word="生" 傳回 100 筆\n1\t巧克力\t50\t9\t5\t3.2\t1\n';
r = O.parseBreakdown(C, '生'); ok(r.colloc, '認出搭配詞檔');
let e = ''; try { O.fromBreakdown(['生'], '書面語2026', [C]); } catch (x) { e = x.message; } ok(/Frequency breakdown/.test(e), '放錯成搭配詞檔時提示改下載');
const d = O.fromBreakdown(['漂亮', '美麗'], '書面語2026', [A.replace(/生/g, '漂亮'), A.replace(/生/g, '美麗')]);
ok(d.mode === 'frame' && d.lists.length === 2 && d.lists[1].rows[0].w === '巧克力', '兩個詞各自讀入');
e = ''; try { O.fromBreakdown(['好看'], '書面語2026', [A]); } catch (x) { e = x.message; } ok(/查的是「生」/.test(e), '檔案的詞不符時擋下');
if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
