/* 例句檔讀取與候選句：用自編的短句測試格式（不含 COCT 語料） */
const path = require('path'), dir = path.resolve(process.argv[2] || '.');
const O = require(path.join(dir, 'engine.js')); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('失敗：' + m); } else console.log('通過：' + m); };
const H = 'Number of hit\tText ID\tContext before\tQuery item\tContext after\tTagged context before\tTagged query item\tTagged context after\tURL\tMatch-begin corpus position\tMatch-end corpus position\n';
const row = (n, b, q, a) => `${n}\tT${n}\t${b}\t${q}\t${a}\tx\tx\tx\tu\t1\t2\n`;
const C = H + row(1, '昨天 下雨 。 他 買 了', '高興 的', '事 給 她 。 後來') + row(2, '我 很', '高興', '見到 你 。') + row(3, '我 很', '高興', '見到 你 。') + row(4, '他 用 iPhone 13 拍', '高興', '的 照片') + row(5, '', '高興', '。');
const c = O.parseConcordance(C);
ok(c.word === '高興' && c.rows.length === 4, '讀入例句、去掉重複句');
ok(c.rows[0].t === '他買了高興的事給她。', '前後只取到句子邊界，去掉分詞空格');
ok(c.rows[2].t === '〔…〕他用iPhone 13拍高興的照片〔…〕', '切不到邊界處標〔…〕，英數詞之間保留空格');
ok(O.sentenceOf('他 說 ： 「 好 。 」 我', '高興', '。') === '我高興。', '句末引號歸前一句');
const P = [{ id: 'slot-de', words: [{ w: '事' }] }, { id: 'gram-1', words: [] }];
const k = O.exampleCandidates({ words: ['高興', '快樂'] }, P, [c, null]);
ok(k.length === 1 && k[0].point === 'slot-de' && k[0].word === '高興' && k[0].t === '他買了高興的事給她。', '只留含觀察詞、長度夠的候選句');
ok(O.parseConcordance('No.\tSearch result\tNo. of occurrences\tPercent\n1\t高興 事\t3\t1%\n').rows.length === 0, '不把頻率分析檔當成例句檔');
if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
