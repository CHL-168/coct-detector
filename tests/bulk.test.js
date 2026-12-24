/* 書面語＋口語搭配詞檔一起分析：由示範統計合成檔案格式測試（詞改成「開心／愉快」） */
const path = require('path'), dir = path.resolve(process.argv[2] || '.');
const O = require(path.join(dir, 'engine.js')); require(path.join(dir, 'demo.js')); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('失敗：' + m); } else console.log('通過：' + m); };
const D = globalThis.DEMO, W = ['開心', '愉快'], SIZE = { yl_2014_2024: 365888129, da_spoken: 44125306 };
const file = (c, i) => { const h = c.hits[i]; let t = `There are 9 types (查詢“[word="${W[i]}"]"傳回 ${h.toLocaleString('en-US')} 筆結果)\n__\n\nNo.\tWord\tTotal\tExpected\tObserved\tTexts\tLL\n\n`; let n = 0;
  for (const r of c.win.both) { const o = r[1 + i]; if (o == null) continue; n++; const tot = 50000 + [...r[0]].reduce((s, ch) => s + ch.charCodeAt(0), 0) * (c.id === 'da_spoken' ? 1 : 7); t += `${n}\t${r[0]}\t${tot}\t${(tot * h * 6 / SIZE[c.id]).toFixed(3)}\t${o}\t1\t1\n`; } return t; };
const [w, s] = D.corpora, code = { yl_2014_2024: '書面語2026', da_spoken: '口語2026' };
ok(O.corpusOf(file(w, 0)) === '書面語2026' && O.corpusOf(file(s, 1)) === '口語2026', '合成的搭配詞檔認得出語料庫');
const one = O.fromCollocSets(W, [{ code: '書面語2026', a: file(w, 0), b: file(w, 1) }]);
const two = O.fromCollocSets(W, [w, s].map((c) => ({ code: code[c.id], a: file(c, 0), b: file(c, 1) })));
ok(one.user && one.corpora.length === 1 && Math.abs(one.corpora[0].perMillion[0] - 1e6 * w.hits[0] / SIZE.yl_2014_2024) < 1e-9, '只有書面語：一個語料庫，算出每百萬詞次數');
const p1 = O.analyse(one).map((x) => x.id), p2 = O.analyse(two).map((x) => x.id);
ok(!p1.includes('register') && !p2.includes('register'), '不做書面語與口語的語體比較（使用者 2026-12-23）');
ok(two.corpora.length === 1 && two.corpora[0].hits[0] === w.hits[0] + s.hits[0] && two.corpora[0].hits[1] === w.hits[1] + s.hits[1], '書面語與口語的次數相加，一起分析');
ok(!p2.some((x) => /yl_|da_spoken/.test(x)), '不再各自分出書面語題、口語題');
ok(O.credit(two).includes('書面語') && O.credit(two).includes('口語'), '出處同時列出兩個語料庫');
const t = O.tagged('他很開心。〔口語〕'); ok(t.t === '他很開心。' && t.reg === '口' && O.tagLine('一句。', '書') === '一句。〔書面語〕', '例句後面標語體，讀回來時分開文字與標籤');
if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
