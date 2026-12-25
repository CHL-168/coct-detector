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
const HT = H + `1\tT1\t昨天 下雨 。 我 很\t高興\t見到 你 。 後來\t昨天_Nd 下雨_VA 。_PERIODCATEGORY 我_Nh 很_Dfa\t高興_VH\t見到_VC 你_Nh 。_PERIODCATEGORY 後來_Nd\tu\t1\t2\n`;
const ct = O.parseConcordance(HT).rows[0];
ok(ct.tok && JSON.stringify(ct.tok.q) === '[["高興","VH"]]' && ct.tok.b.length === 2 && ct.tok.b[1][1] === 'Dfa' && ct.tok.a.length === 3 && ct.tok.a[0][0] === '見到', '保留詞類標記，只取同一句');
ok(O.parseConcordance(C).rows[0].tok === null, '沒有標記欄時 tok 為 null');
ok(Math.abs(O.G2(30, 1000, 5, 1000) - 20.13) < 0.05 && O.log2ratio(20, 1000, 10, 1000) === 1 && O.log2ratio(5, 100, 0, 100) > 3, '匯出 G2 與對數比（0 次用 0.5 平滑）');
/* 觀察清單的發現點：30 字以內的句子排前面 */
{ const long = '今天大家聚在一起吃飯聊天，我覺得非常高興的事情就是能和老朋友見面。', short = '我很高興的事情是見面了。';
  const rows = [long, short].map((t) => ({ t, text: 'X' })), pt = [{ id: 'look-C2', words: [{ w: '的' }] }];
  const lk = O.exampleCandidates({ words: ['高興', '快樂'] }, pt, [{ rows }, null], { per: 1 });
  ok(lk.length === 1 && lk[0].t === short, 'look-* 發現點：30 字以內的句子優先'); }
if (bad) { console.log(bad + ' 項失敗'); process.exit(1); } console.log('全部通過');
