/* 華語 COCT 偵探社：觀察清單。依詞類選出固定的觀察面向，逐項算出證據、樣本與可信度。
   設計：docs/superpowers/specs/2026-12-25-observation-checklist-design.md
   只用程式能驗證的統計；需要判讀的面向交給 AI 逐句選固定標籤，由這裡統計。 */
(function (g) {
  const O = g.Obs || (typeof require === 'function' ? require('./engine.js') : null);
  const LB = g.LookLabels || (typeof require === 'function' ? require('./look_labels.js') : null);

  /* ── 分診：依例句的 CKIP 詞類標記決定子類；主要子類占 70% 以上才定類 ── */
  const SUB = [
    [/^(Na|Nb|Nc|Nd|Nv|Nh)/, '名詞'], [/^Nf/, '量詞'],
    [/^(VH|VI|VK|VL)/, '狀態動詞'], [/^(V|SHI)/, '動作動詞'],
    [/^D/, '副詞'], [/^P/, '介詞'], [/^C/, '連詞'], [/^(T|DE|Di|I)$/, '助詞'],
  ];
  const subOf = (tag) => { for (const [re, s] of SUB) if (re.test(tag)) return s; return null; };
  const CONTENT = new Set(['名詞', '量詞', '狀態動詞', '動作動詞']);
  const clsOf = (sub) => (sub ? (CONTENT.has(sub) ? '實詞' : '虛詞') : null);
  /* 查詢可能包含好幾個詞（例如「漂亮＋名詞」）：找出目標詞那一個；找不到時取最後一個 */
  const headTag = (r, word) => { const q = r && r.tok && r.tok.q; if (!q || !q.length) return null; const k = word ? q.findIndex((x) => x[0] === word) : -1; return (k >= 0 ? q[k] : q[q.length - 1])[1]; };
  function classify(rows, word) {
    const tags = (rows || []).map((r) => headTag(r, word)).filter(Boolean);
    if (!tags.length) return { cls: null, sub: null, dist: [] };
    const tc = new Map(), sc = new Map();
    for (const t of tags) { tc.set(t, (tc.get(t) || 0) + 1); const s = subOf(t); if (s) sc.set(s, (sc.get(s) || 0) + 1); }
    const dist = [...tc].map(([tag, n]) => ({ tag, pct: +(100 * n / tags.length).toFixed(1) })).sort((a, b) => b.pct - a.pct);
    const top = [...sc].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / tags.length >= 0.7) return { cls: clsOf(top[0]), sub: top[0], dist };
    return { cls: '跨類', sub: null, dist };
  }

  /* ── 可信度：高／中／無明顯差異／資料不足（門檻見設計文件第 9 節） ── */
  function confidence(s) {
    if (s.label) { const { n, top } = s.label; return n < 20 ? '資料不足' : top >= 0.7 ? '中' : '無明顯差異'; }
    const { a = 0, na = 0, b = 0, nb = 0 } = s, hi = Math.max(a, b);
    if (na < 100 || nb < 100 || hi < 10) return '資料不足';
    const g2 = O.G2(a, na, b, nb), lr = Math.abs(O.log2ratio(a, na, b, nb)), pd = Math.abs(a / na - b / nb) * 100;
    const texts = s.textsMax == null || s.textsMax >= 5;
    const high = hi >= 20 && texts && g2 >= 10.83 && (lr >= 1 || pd >= 10);
    if (high) return s.tagDep || s.flip ? '中' : '高';
    if (g2 >= 6.63 && lr >= 0.58) return '中';
    return a + b >= 20 ? '無明顯差異' : '資料不足';
  }

  /* ── 措辭：語料少見不等於不能用 ── */
  const soften = (t) => String(t == null ? '' : t).replace(/不能說|不可以用|不能用|不合語法|是錯誤的|錯誤/g, '本次樣本未見');


  /* ── 共用：一列（Row）的格式，見設計文件第 8 節 ── */
  const PUNCT = /CATEGORY$/;
  /* 面向名稱（使用者 2026-12-26 定稿）。desc 是原本較長的說明，列在名稱下方，也用來比對改名前的採用紀錄 */
  const NAMES = { A1: '右側環境', A2: '左側環境', A3: '搭配語義', A4: '句法分布', A5: '子類面向', A6: '用法分群', A7: '評價傾向', A8: '典型邊緣',
    B1: '句法位置', B2: '詞類共現', B3: '常見句型', B4: '語法功能', B5: '例句反例', B6: '句類分布', B7: '多詞連用',
    C1: '搭配對照', C2: '環境對比', C3: '虛詞對比', C4: '同框例句', C5: '評價對比', C6: '子類對比', C7: '混淆分析' };
  const mkRow = (dim, desc, must, method, x) => ({ dim, name: NAMES[dim], desc, must, method, seen: '', ev: { stats: [], lines: [] }, n: 0, conf: '資料不足', tagDep: false, limits: [], words: [], ...x });
  const tagged = (rows) => (rows || []).filter((r) => r && r.tok);
  /* 以目標詞為中心重排：查詢項目裡目標詞之前的詞歸左側，之後的詞歸右側 */
  const focus = (rows, word) => (rows || []).map((r, i) => (r && r.tok ? { ...r, _i: i } : null)).filter(Boolean).map((r) => { const q = r.tok.q, k = q.findIndex((x) => x[0] === word); if (k < 0 || q.length === 1) return r; return { ...r, tok: { b: [...r.tok.b, ...q.slice(0, k)], q: [q[k]], a: [...q.slice(k + 1), ...r.tok.a] } }; });
  /* 沒有例句或沒有詞類標記時，回傳說明列 */
  function lack(row, rows, needTag) {
    if (!rows || !rows.length) return { ...row, conf: '資料不足', seen: '需要例句檔（concordance.txt）' };
    if (needTag && !tagged(rows).length) return { ...row, conf: '資料不足', seen: '這批例句沒有詞類標記（示範資料只有自編句）' };
    return null;
  }
  const pct = (n, N) => (N ? +(100 * n / N).toFixed(1) : 0);
  const fmt = (st, k = 3) => st.slice(0, k).map((x) => `「${x.w}」（${x.n} 次，${x.pct}%）`).join('、');
  /* 計數：key 函式回傳一個或多個鍵；同時記下文本數 */
  function tally(rows, key) {
    const m = new Map();
    for (const r of rows) for (const k of [].concat(key(r) || [])) { const e = m.get(k) || { w: k, n: 0, texts: new Set() }; e.n++; e.texts.add(r.text); m.set(k, e); }
    return [...m.values()].sort((a, b) => b.n - a.n).map((e) => ({ w: e.w, n: e.n, pct: pct(e.n, rows.length), texts: e.texts.size }));
  }
  /* 單詞的可信度：最突出的一項和「平均分到每一種」比較 */
  /* 單詞的可信度：最突出的一項和前 10 項的平均比較（是否明顯突出） */
  const confTop = (st, N, x = {}) => { if (!st.length) return '資料不足'; const top = st.slice(0, 10), avg = top.reduce((a, y) => a + y.n, 0) / Math.max(2, top.length); return confidence({ a: st[0].n, na: N, b: avg, nb: N, textsMax: st[0].texts, ...x }); };

  /* A1 右側環境、A2 左側環境：前後兩個位置的詞（不含標點） */
  function env(rows, word, side) {
    const right = side === 'right', dim = right ? 'A1' : 'A2', name = right ? '右側環境：後面常接什麼' : '左側環境：前面常有什麼';
    const base = mkRow(dim, name, true, '算', { words: [] }), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), pick = (r) => (right ? r.tok.a.slice(0, 2) : r.tok.b.slice(-2).reverse()).filter((x) => !PUNCT.test(x[1])).map((x) => x[0]);
    const st = tally(T, (r) => [...new Set(pick(r))]).slice(0, 10);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, words: st.slice(0, 3).map((x) => x.w), conf: confTop(st, T.length),
      seen: soften(st.length ? `「${word}」${right ? '後面' : '前面'}最常見：${fmt(st)}` : '本次樣本看不出固定的前後詞'), limits: ['只看緊鄰的兩個詞'] };
  }
  const rightEnv = (rows, word) => env(rows, word, 'right'), leftEnv = (rows, word) => env(rows, word, 'left');

  /* A3 顯著搭配詞：取搭配詞檔前 12 個；分組命名交給 AI（註） */
  function colloc(D, i) {
    const base = mkRow('A3', '顯著搭配詞（依語義分組）', true, '註', { ai: { kind: 'note' } });
    const list = D.mode === 'single' ? (D.result && D.result.rows || []).map((x) => ({ w: x.w, n: x.freq }))
      : ((D.corpora && D.corpora[0] && D.corpora[0].win && D.corpora[0].win.both) || []).filter((x) => x[i + 1]).map((x) => ({ w: x[0], n: x[i + 1] })).sort((a, b) => b.n - a.n);
    const st = list.slice(0, 12).map((x) => ({ ...x, pct: null }));
    if (!st.length) return { ...base, seen: '需要搭配詞檔（collocations.txt）' };
    return { ...base, n: st.length, ev: { stats: st, lines: [] }, words: st.slice(0, 3).map((x) => x.w), conf: st[0].n >= 20 ? '高' : st[0].n >= 10 ? '中' : '資料不足',
      seen: `常一起出現：${st.slice(0, 6).map((x) => `「${x.w}」`).join('、')}`, limits: ['搭配詞檔的排序依 COCT 的搭配強度'] };
  }

  /* A4 句法環境（可觀察格式）：只數格式，不直接宣稱句法功能 */
  const W = (x) => (x ? x[0] : ''), Tg = (x) => (x ? x[1] : '');
  const FRAME_TEST = {
    'X的N': (b, a) => W(a[0]) === '的' && /^N/.test(Tg(a[1])),
    'N很X': (b) => W(b[b.length - 1]) === '很' && /^N/.test(Tg(b[b.length - 2])),
    'X地V': (b, a) => W(a[0]) === '地' && /^V/.test(Tg(a[1])),
    'V得X': (b) => W(b[b.length - 1]) === '得',
    '是X的': (b, a) => b.slice(-3).some((x) => W(x) === '是') && a.slice(0, 3).some((x) => W(x) === '的'),
    /* 把字句：目標詞要在「把」之後的動詞後面（補語位置），不只是「把」出現在左邊 */
    '把N V X': (b) => { const k = b.slice(-6).map(W).lastIndexOf('把'); if (k < 0) return false; const after = b.slice(-6).slice(k + 1); return after.some((x) => /^V/.test(Tg(x))) && /^(V|DE)/.test(Tg(b[b.length - 1])); },
    'XN': (b, a) => /^N[a-d]/.test(Tg(a[0])),
    'X了': (b, a) => W(a[0]) === '了', 'X過': (b, a) => W(a[0]) === '過', 'X著': (b, a) => W(a[0]) === '著',
    '不X': (b) => W(b[b.length - 1]) === '不', '沒X': (b) => ['沒', '沒有'].includes(W(b[b.length - 1])),
  };
  function frames(rows, word) {
    const base = mkRow('A4', '句法環境（可觀察格式）', true, '算', { tagDep: true }), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), none = { w: '其他／無法判定', n: 0, pct: 0, texts: 0 };
    const st = LB.FRAMES.map((f) => ({ w: f.id, note: f.note, n: 0, texts: new Set() }));
    for (const r of T) { let hit = false; st.forEach((f) => { if (FRAME_TEST[f.w](r.tok.b, r.tok.a)) { f.n++; f.texts.add(r.text); hit = true; } }); if (!hit) none.n++; }
    const out = st.filter((f) => f.n).map((f) => ({ w: f.w, note: f.note, n: f.n, pct: pct(f.n, T.length), texts: f.texts.size })).sort((a, b) => b.n - a.n);
    none.pct = pct(none.n, T.length);
    return { ...base, n: T.length, ev: { stats: [...out, none], lines: [] }, conf: confTop(out, T.length, { tagDep: true }),
      seen: out.length ? `最常見的格式：${out.slice(0, 3).map((x) => `「${x.w}」（${x.n} 次，${x.note}）`).join('、')}；其他或無法判定占 ${none.pct}%` : `本次樣本沒有出現這些格式（其他或無法判定占 ${none.pct}%）`,
      limits: ['依詞類標記與前後詞比對，標記可能有誤'] };
  }

  /* A5 子類專屬面向 */
  const has = (list, w) => list.includes(w);
  function subtype(rows, word, sub) {
    const NAME = { 名詞: '量詞搭配', 動作動詞: '賓語與補語類型', 狀態動詞: '程度修飾與重疊', 量詞: '前面的數詞、後面的名詞' };
    const base = mkRow('A5', `子類專屬：${NAME[sub] || '（這個詞類沒有專屬面向）'}`, true, '算', { tagDep: true });
    if (!NAME[sub]) return { ...base, seen: '這個詞類沒有專屬面向' };
    const no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), last = (r) => r.tok.b[r.tok.b.length - 1];
    let key;
    if (sub === '名詞') key = (r) => (Tg(last(r)) === 'Nf' ? W(last(r)) : null);
    else if (sub === '量詞') key = (r) => [/^Ne/.test(Tg(last(r))) ? '前：' + W(last(r)) : null, /^N[a-d]/.test(Tg(r.tok.a[0])) ? '後：' + W(r.tok.a[0]) : null].filter(Boolean);
    else if (sub === '狀態動詞') key = (r) => { const k = []; if (has(LB.DEGREE, W(last(r)))) k.push(W(last(r))); const c = word[0]; if (word.length === 1 ? r.t.includes(c + c) : r.t.includes(word[0] + word[0] + word[1] + word[1])) k.push('重疊'); return k; };
    else key = (r) => { const x = r.tok.a[0]; if (!x) return null; if (W(x) === '得') return 'V得（補語）'; if (has(LB.RESULT, W(x))) return '結果補語'; if (has(LB.DIRECTION, W(x))) return '趨向補語'; if (Tg(x) === 'Nh') return '代名詞賓語'; if (/^N[a-dv]/.test(Tg(x))) return '名詞賓語'; if (/^V/.test(Tg(x))) return '動詞或子句'; return null; };
    const st = tally(T, key).slice(0, 8);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, words: st.filter((x) => !/補語|賓語|子句|重疊/.test(x.w)).slice(0, 3).map((x) => x.w.replace(/^[前後]：/, '')), conf: confTop(st, T.length, { tagDep: true }),
      seen: soften(st.length ? `${NAME[sub]}：${fmt(st)}` : `本次樣本看不出${NAME[sub]}`), limits: ['依詞類標記判斷，標記可能有誤'] };
  }

  /* A6 用法分群（先請 AI 命名，再逐句標記）；A7 評價傾向（AI 逐句標記） */
  const usageGroups = (rows, word) => ({ ...mkRow('A6', '本批例句的用法分群', false, '標', { of: [word], ai: { kind: 'note-then-label' } }), seen: '尚未請 AI 分群', n: (rows || []).length });
  const evalOne = (rows, word) => ({ ...mkRow('A7', '評價傾向（正面／負面／中性）', false, '標', { of: [word], ai: { kind: 'label', labels: LB.EVAL } }), seen: '尚未請 AI 標記', n: (rows || []).length });

  /* A8／B5 典型例句與邊緣例：只含一次目標詞、30 字以內優先；邊緣例＝不含觀察詞的句子 */
  function typical(rows, word, keyWords = [], dim = 'A8') {
    const base = mkRow(dim, dim === 'B5' ? '典型例句與反例' : '典型例句與邊緣例', dim === 'B5', '算', { ev: { stats: [], lines: [], edge: [] } });
    if (!rows || !rows.length) return { ...base, seen: '需要例句檔（concordance.txt）' };
    const idx = rows.map((r, i) => ({ r, i })).filter((x) => x.r.t.split(word).length === 2).map((x) => ({ ...x, s: (x.r.t.length > 30 ? x.r.t.length - 30 + 10 : 0) + Math.abs(x.r.t.length - 18) / 4 + (x.r.t.includes('〔…〕') ? 4 : 0) })).sort((a, b) => a.s - b.s);
    const kw = keyWords.filter(Boolean), withK = (r) => kw.some((k) => r.t.replace(word, '').includes(k));
    const lines = (kw.length ? idx.filter((x) => withK(x.r)) : idx).slice(0, 5).map((x) => x.i), edge = idx.filter((x) => !lines.includes(x.i) && (!kw.length || !withK(x.r))).slice(0, 2).map((x) => x.i);
    return { ...base, n: rows.length, ev: { stats: [], lines, edge }, conf: lines.length >= 3 ? '中' : '資料不足', seen: lines.length ? `挑出 ${lines.length} 句典型句、${edge.length} 句邊緣例` : '本次樣本沒有合適的短句' };
  }

  /* ── B 虛詞 ── */
  const isP = (x) => PUNCT.test(Tg(x));
  const clauseL = (r) => { const b = r.tok.b; let i = b.length - 1; while (i >= 0 && !isP(b[i])) i--; return b.slice(i + 1); };
  const clauseR = (r) => { const a = r.tok.a, j = a.findIndex(isP); return j < 0 ? a : a.slice(0, j); };
  /* B1 分句內位置（以標點切分句；動詞＝V 開頭的標記） */
  function clausePos(rows, word) {
    const base = mkRow('B1', '分句內位置', true, '算', { tagDep: true }), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), key = (r) => { const L = clauseL(r), R = clauseR(r); if (!L.length) return '分句首'; if (/^V/.test(Tg(R[0]))) return '動詞前'; if (/^V/.test(Tg(L[L.length - 1]))) return '動詞後'; if (!R.length) return '分句尾'; return '其他'; };
    const st = tally(T, key);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, conf: confTop(st, T.length, { tagDep: true }), seen: `「${word}」最常在：${fmt(st)}`, limits: ['以標點切分句，動詞依詞類標記判斷'] };
  }
  /* B2 前後詞類與關鍵共現（前後三詞內的否定、體貌與情態） */
  function coOccur(rows, word) {
    const base = mkRow('B2', '前後詞類與否定、體貌、情態的共現', true, '算', { tagDep: true }), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), key = (r) => { const near = [...r.tok.b.slice(-3), ...r.tok.a.slice(0, 3)].map(W); return [...new Set(near.filter((w) => LB.NEG.includes(w) || LB.ASPECT.includes(w)))]; };
    const co = tally(T, key).slice(0, 6), pos = tally(T, (r) => [r.tok.b.length ? '前：' + Tg(r.tok.b[r.tok.b.length - 1]) : null, r.tok.a.length ? '後：' + Tg(r.tok.a[0]) : null].filter(Boolean)).slice(0, 5);
    return { ...base, n: T.length, ev: { stats: [...co, ...pos], lines: [] }, words: co.slice(0, 3).map((x) => x.w), conf: confTop(co.length ? co : pos, T.length, { tagDep: true }),
      seen: co.length ? `常一起出現：${fmt(co)}` : `前後最常見的詞類：${fmt(pos)}`, limits: ['只看前後三個詞'] };
  }
  /* B3 常見句型：預先定義的模式比對整句；名稱由 AI 補充（註） */
  function patterns(rows, word) {
    const base = mkRow('B3', '常見句型', true, '註', { ai: { kind: 'note' } });
    if (!rows || !rows.length) return { ...base, seen: '需要例句檔（concordance.txt）' };
    const P = [...(LB.PATTERNS[word] || []), ...LB.PATTERNS._].map(([n, re]) => [n, new RegExp(re)]);
    const st = tally(rows, (r) => P.filter(([, re]) => re.test(r.t)).map(([n]) => n));
    return { ...base, n: rows.length, ev: { stats: st, lines: [] }, conf: confTop(st, rows.length), seen: st.length ? `出現的句型：${fmt(st)}` : '本次樣本沒有預先定義的句型' };
  }
  /* B4 功能：程式先算線索，再請 AI 逐句選功能標籤 */
  function funcClues(rows, word) {
    const labels = LB.FUNC[word] || LB.FUNC_GENERIC, base = mkRow('B4', '功能（線索＋AI 標記）', true, '標', { of: [word], tagDep: true, ai: { kind: 'label', labels } });
    const no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), key = (r) => [r.tok.a.slice(0, 3).some((x) => /^Neu/.test(Tg(x))) ? '後面有數量詞' : null, r.tok.b.slice(-3).some((x) => /^Neu/.test(Tg(x))) ? '前面有數量詞' : null, r.tok.b.slice(-3).some((x) => Tg(x) === 'Nd') ? '前面有時間詞' : null, clauseR(r).some((x) => W(x) === '了') ? '同一分句有「了」' : null].filter(Boolean);
    const st = tally(T, key);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, seen: `線索：${st.length ? fmt(st) : '沒有明顯線索'}；尚未請 AI 標記功能` };
  }
  /* B6 句類分布（依句末標點與句首詞） */
  function sentType(rows) {
    const base = mkRow('B6', '句類分布', false, '算'); if (!rows || !rows.length) return { ...base, seen: '需要例句檔（concordance.txt）' };
    const key = (r) => { const t = r.t.replace(/〔…〕$/, ''); if (/[？?]$|嗎[。！]?$/.test(t)) return '疑問'; if (/^(請|別|不要|快|讓我們)/.test(t)) return '祈使'; if (/[！!]$/.test(t)) return '感嘆'; return '陳述'; };
    const st = tally(rows, key);
    return { ...base, n: rows.length, ev: { stats: st, lines: [] }, conf: confTop(st, rows.length), seen: fmt(st, 4) };
  }
  /* B7 多詞連用：和緊鄰的副詞連在一起（如「才剛」「就要」） */
  function chains(rows, word) {
    const base = mkRow('B7', '多詞連用', false, '算', { tagDep: true }), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), key = (r) => { const l = r.tok.b[r.tok.b.length - 1], x = r.tok.a[0]; return [l && /^D/.test(Tg(l)) ? W(l) + word : null, x && /^D/.test(Tg(x)) ? word + W(x) : null].filter(Boolean); };
    const st = tally(T, key).slice(0, 5);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, conf: confTop(st, T.length, { tagDep: true }), seen: st.length ? `常連用：${fmt(st)}` : '本次樣本沒有常見的連用' };
  }

  /* ── C 兩詞對比 ── */
  const RANK = { 高: 3, 中: 2, 無明顯差異: 1, 資料不足: 0 };
  const best = (cs) => cs.reduce((a, c) => (RANK[c] > RANK[a] ? c : a), '資料不足');
  /* 兩語體方向相反：書面語與口語各自的對數比符號不同，且兩邊都夠多 */
  function flipOf(rowsAB, has) {
    const by = (rows, reg) => rows.filter((r) => r.reg === reg), lr = (reg) => { const [x, y] = rowsAB.map((rows) => by(rows, reg)); const a = x.filter(has).length, b = y.filter(has).length; return x.length && y.length && a + b >= 5 ? O.log2ratio(a, x.length, b, y.length) : 0; };
    const s1 = lr('書'), s2 = lr('口'); return Math.abs(s1) >= 0.58 && Math.abs(s2) >= 0.58 && Math.sign(s1) !== Math.sign(s2);
  }
  /* 鄰近兩詞內出現某詞的句子 */
  const near = (r, k = 2) => [...r.tok.b.slice(-k), ...r.tok.a.slice(0, k)].filter((x) => !isP(x)).map(W);
  /* C1 搭配與環境偏好三欄表：甲明顯偏好／兩詞共有／乙明顯偏好 */
  function prefer(D, rowsAB) {
    const words = D.words, base = mkRow('C1', '搭配與環境偏好（甲偏好／共有／乙偏好）', true, '算', { src: 'partners' });
    const F = rowsAB.map((rows, i) => focus(rows, words[i])), N = F.map((x) => x.length);
    let items = [], flips = [];
    if (N[0] && N[1]) {
      const cand = new Set(); F.forEach((rows) => tally(rows, (r) => [...new Set(near(r))]).slice(0, 15).forEach((x) => cand.add(x.w)));
      items = [...cand].map((w) => { const hit = (r) => near(r).includes(w), A = F[0].filter(hit), B = F[1].filter(hit), tx = (x) => new Set(x.map((r) => r.text)).size, flip = flipOf(F, hit);
        if (flip) flips.push(w); return { w, a: A.length, b: B.length, conf: confidence({ a: A.length, na: N[0], b: B.length, nb: N[1], textsMax: A.length >= B.length ? tx(A) : tx(B), flip }), lr: O.log2ratio(A.length, N[0], B.length, N[1]) }; });
    } else {
      const both = (D.corpora && D.corpora[0] && D.corpora[0].win && D.corpora[0].win.both) || [], H = (D.corpora && D.corpora[0] && D.corpora[0].hits) || [0, 0];
      items = both.filter((x) => (x[1] || 0) + (x[2] || 0) >= 10).slice(0, 40).map(([w, a, b]) => ({ w, a: a || 0, b: b || 0, conf: confidence({ a: a || 0, na: H[0], b: b || 0, nb: H[1] }), lr: O.log2ratio(a || 0, H[0], b || 0, H[1]) }));
      N[0] = H[0]; N[1] = H[1];
    }
    if (!items.length) return { ...base, seen: '需要例句檔或搭配詞檔' };
    const strong = (x) => x.conf === '高' || x.conf === '中', cols = { a: [], both: [], b: [] };
    for (const x of items) { if (strong(x)) cols[x.lr > 0 ? 'a' : 'b'].push(x); else if (x.a && x.b && x.a + x.b >= 10) cols.both.push(x); }
    for (const k in cols) cols[k].sort((p, q) => q.a + q.b - (p.a + p.b)).splice(8);
    const nm = (l) => l.slice(0, 4).map((x) => `「${x.w}」`).join('、') || '（無）';
    return { ...base, n: N[0] + N[1], nAB: [N[0], N[1]], ev: { stats: items, cols, lines: [] }, words: [...cols.a.slice(0, 2), ...cols.b.slice(0, 2)].map((x) => x.w), conf: best(items.filter((x) => strong(x)).map((x) => x.conf).concat(items.length ? ['無明顯差異'] : [])),
      seen: soften(`「${words[0]}」明顯偏好：${nm(cols.a)}；兩詞共有：${nm(cols.both)}；「${words[1]}」明顯偏好：${nm(cols.b)}`),
      limits: ['只看前後兩個詞', '「偏好」指本批語料較常見，不表示另一個詞不能這樣用'].concat(flips.length ? [`「${flips.slice(0, 3).join('」「')}」兩語體方向相反`] : []) };
  }
  /* 兩詞並排：同一個單詞面向套到兩詞，逐項比較次數 */
  function side(fn, rowsAB, words, dim, name, must = true, extra) {
    const pair = rowsAB.map((rows, i) => fn(rows, words[i], extra)), base = mkRow(dim, name, must, '算', { tagDep: pair.some((x) => x.tagDep) });
    if (pair.every((x) => !x.n)) return { ...base, ev: { stats: [], pair, lines: [] }, seen: pair[0].seen };
    const keys = new Set(pair.flatMap((x) => x.ev.stats.map((y) => y.w))), get = (x, k) => (x.ev.stats.find((y) => y.w === k) || { n: 0, texts: 0 });
    const stats = [...keys].map((k) => { const a = get(pair[0], k), b = get(pair[1], k); return { w: k, a: a.n, b: b.n, conf: confidence({ a: a.n, na: pair[0].n, b: b.n, nb: pair[1].n, textsMax: Math.max(a.texts || 0, b.texts || 0), tagDep: base.tagDep }) }; }).sort((x, y) => y.a + y.b - (x.a + x.b));
    const diff = stats.filter((x) => x.conf === '高' || x.conf === '中');
    return { ...base, n: pair[0].n + pair[1].n, nAB: [pair[0].n, pair[1].n], ev: { stats, pair, lines: [] }, words: diff.slice(0, 3).map((x) => x.w).filter((w) => !/[XNV]|無法判定|首|尾|前|後/.test(w)), conf: best(diff.map((x) => x.conf).concat(stats.length ? ['無明顯差異'] : [])),
      seen: soften(diff.length ? diff.slice(0, 3).map((x) => `「${x.w}」：「${x.a >= x.b ? words[0] : words[1]}」較常見（${x.a} 比 ${x.b}）`).join('；') : '本批語料兩詞在這一面向沒有明顯差異'), limits: pair[0].limits };
  }
  /* C3 用的單詞面向：前後兩詞內的功能詞（否定、體貌、程度、的地得） */
  const FUNCW = () => new Set([...LB.NEG, ...LB.ASPECT, ...LB.DEGREE, '的', '地', '得']);
  function funcNear(rows, word) {
    const base = mkRow('C3', '前後功能詞', true, '算'), no = lack(base, rows, true); if (no) return no;
    const T = focus(rows, word), FW = FUNCW(), st = tally(T, (r) => [...new Set(near(r).filter((w) => FW.has(w)))]);
    return { ...base, n: T.length, ev: { stats: st, lines: [] }, seen: fmt(st), limits: ['只看前後兩個詞'] };
  }
  const funcPair = (rowsAB, words) => side(funcNear, rowsAB, words, 'C3', '前後功能詞並排');
  /* C4 同框對比例句：兩詞左一、右一的詞都相同的原句對；AI 只註解差異 */
  function sameFrame(rowsAB, words) {
    const base = mkRow('C4', '同框對比例句', true, '註', { ai: { kind: 'note' } });
    const F = rowsAB.map((rows, i) => focus(rows, words[i])); if (!F[0].length || !F[1].length) return { ...base, seen: '需要兩個詞的例句檔' };
    const k = (r) => { const l = r.tok.b[r.tok.b.length - 1], x = r.tok.a[0]; return l && x ? W(l) + '｜' + W(x) : null; }, m = new Map();
    F[1].forEach((r) => { const kk = k(r); if (kk && !m.has(kk)) m.set(kk, r); });
    const pairs = [], used = new Set(); for (const r of F[0]) { const kk = k(r); if (kk && m.has(kk) && !used.has(kk)) { used.add(kk); pairs.push([r._i, m.get(kk)._i]); if (pairs.length >= 4) break; } }
    if (!pairs.length) return { ...base, n: F[0].length + F[1].length, seen: '本次樣本沒有前後相同的句子' };
    return { ...base, n: F[0].length + F[1].length, ev: { stats: [], lines: pairs }, conf: pairs.length >= 2 ? '中' : '資料不足', seen: `找到 ${pairs.length} 組前後相同的句子，可以讓學生直接比較` };
  }
  const evalPair = (rowsAB, words) => ({ ...mkRow('C5', '評價傾向對比', true, '標', { of: words.slice(0, 2), ai: { kind: 'label', labels: LB.EVAL } }), seen: '尚未請 AI 標記', n: rowsAB.reduce((a, r) => a + (r ? r.length : 0), 0) });
  const confusion = (D) => ({ ...mkRow('C7', '常見混淆', false, '註', { ai: { kind: 'note' } }), seen: '尚未請 AI 說明', limits: ['推論，不是語料事實'] });

  /* ── 清單組裝 ── */
  const MUST_MAX = 6;
  /* 效果量是否夠大（條件升級用）：兩詞看 |LR| ≥ 1.5 或比例差 ≥ 20 個百分點；單詞看最突出一項比第二項多 20 個百分點 */
  function bigEffect(row) {
    const st = row.ev.stats || [], P = row.ev.pair;
    if (P && P.length === 2) return st.some((x) => x.a + x.b >= 10 && (Math.abs(O.log2ratio(x.a, P[0].n || 1, x.b, P[1].n || 1)) >= 1.5 || Math.abs(x.a / (P[0].n || 1) - x.b / (P[1].n || 1)) * 100 >= 20));
    if (row.ev.cols) return st.some((x) => Math.abs(x.lr) >= 1.5 && (x.conf === '高'));
    return st.length > 0 && st[0].pct != null && st[0].pct - (st[1] ? st[1].pct : 0) >= 20;
  }
  /* 必看在前、選看在後；選看中可信度高且效果量最大的升為必看最後一列（必看最多 6 列） */
  function order(rows) {
    const must = rows.filter((r) => r.must), opt = rows.filter((r) => !r.must);
    if (must.length < MUST_MAX) { const k = opt.findIndex((r) => r.conf === '高' && bigEffect(r)); if (k >= 0) { const [r] = opt.splice(k, 1); must.push({ ...r, must: true, upgraded: true }); } }
    return [...must, ...opt];
  }
  function checklist(D, concs, opt = {}) {
    const words = D.words, pick = opt.pick || {}, rowsOf = (i) => (concs && concs[i] && concs[i].rows) || [];
    const cls = words.map((w, i) => { const c = classify(rowsOf(i), w); if (pick[w]) return { ...c, cls: clsOf(pick[w]), sub: pick[w], picked: true }; return c; });
    const header_ = header(D, concs, opt), out = (mode, rows, note = '', mixed = false) => ({ header: header_, cls, mode, mixed, rows: order(rows.map((r) => ({ ...r, of: words.slice(0, 2) }))), note });
    if (words.length === 1) {
      const w = words[0], rows = rowsOf(0), c = cls[0];
      if (c.cls === '跨類') return out(null, [], `「${w}」是跨類詞（${c.dist.slice(0, 3).map((x) => `${x.tag} ${x.pct}%`).join('、')}），請先選一類`);
      const fn = c.cls === '虛詞' || (!c.cls && LB.FUNC[w]);
      if (fn) { const must = [clausePos(rows, w), coOccur(rows, w), patterns(rows, w), funcClues(rows, w)];
        return out('B', [...must, typical(rows, w, must.flatMap((r) => r.words).slice(0, 4), 'B5'), sentType(rows), chains(rows, w)], c.cls ? '' : '這批例句沒有詞類標記，暫用虛詞清單'); }
      const must = [rightEnv(rows, w), leftEnv(rows, w), colloc(D, 0), frames(rows, w), subtype(rows, w, c.sub)];
      return out('A', [...must, usageGroups(rows, w), evalOne(rows, w), typical(rows, w, must.flatMap((r) => r.words).slice(0, 4))], c.cls ? '' : '這批例句沒有詞類標記，暫用實詞清單');
    }
    const AB = [rowsOf(0), rowsOf(1)], big = cls.map((c) => (c.cls === '實詞' || c.cls === '虛詞' ? c.cls : null));
    const mixed = big[0] && big[1] && big[0] !== big[1], func = big[0] === '虛詞' && (!big[1] || big[1] === '虛詞');
    const cross = words.filter((w, i) => cls[i].cls === '跨類'), crossNote = cross.length ? `「${cross.join('」「')}」是跨類詞，可先選一類` : '';
    const C2 = side(func ? clausePos : frames, AB, words, 'C2', func ? '分句內位置並排' : '句法環境並排');
    const base = [prefer(D, AB), C2, funcPair(AB, words), sameFrame(AB, words)];
    if (mixed) return out('C', base, '兩詞詞類不同，只比較不分詞類的面向', true);
    const rows = [...base, evalPair(AB, words)];
    if (cls[0].sub && cls[0].sub === cls[1].sub) rows.push(side(subtype, AB, words, 'C6', `子類專屬面向並排（${cls[0].sub}）`, false, cls[0].sub));
    rows.push(confusion(D));
    return out('C', rows, crossNote);
  }
  /* 何時改用清單的發現點：教師勾過就用；沒勾過時，有帶標記的例句檔、且教師還沒採用原本的發現點才用 */
  const useList = ({ picked, tagged, adopted }) => (picked ? true : !!tagged && !adopted);
  /* 預設勾選：必看中可信度「高」的前 3 列，不足時補「中」 */
  const preselect = (list) => { const m = list.rows.filter((r) => r.must && r.method !== '標'); return [...m.filter((r) => r.conf === '高'), ...m.filter((r) => r.conf === '中')].slice(0, 3).map((r) => r.dim); };

  /* 轉成 DDL 發現點（與 Obs.analyse 的發現點同形） */
  const DESC = { A1: '後面常接什麼詞', A2: '前面常有什麼詞', A3: '常和哪些詞一起出現', A4: '常出現在什麼格式裡', A5: '常和哪些詞搭配', A6: '有哪幾種用法', A7: '用在好事還是壞事', A8: '用在什麼樣的句子裡',
    B1: '常放在句子的哪裡', B2: '前後常有什麼詞', B3: '常出現在什麼句型裡', B4: '表示什麼意思', B5: '用在什麼樣的句子裡', B6: '常用在哪種句子', B7: '常和哪些詞連在一起用',
    C1: '前後常有什麼詞', C2: '常出現在什麼格式裡', C3: '前後常有哪些小詞', C4: '換成另一個詞，句子有什麼不同', C5: '用在好事還是壞事', C6: '常和哪些詞搭配', C7: '容易用錯在哪裡' };
  /* 統計項目轉成學生找得到的觀察詞：「X的N」→「的」、「前：一」→「一」；「結果補語」這類名稱不是詞，不轉 */
  const cueOf = (name) => { const t = String(name).replace(/^[前後]：/, ''); if (/[XNV]/.test(t)) { const h = t.replace(/[XNV\s]/g, ''); return h && h.length <= 3 ? h.replace(/…/g, '') : null; } return /^[\u3400-\u9fff]{1,3}$/.test(t) && !/補語|賓語|子句|重疊|疑問|陳述|祈使|感嘆|正面|負面|中性|其他/.test(t) ? t : null; };
  function toPoint(row, D, P = [], opt = {}) {
    if (row.src) { const hit = (P || []).find((p) => String(p.id).split('-')[0] === row.src); if (hit) return hit; }
    const words = D.words, two = words.length === 2, tb = opt.tbcl || new Map(), max = opt.level || 7, nAB = row.nAB || [0, 0];
    const strong = (x) => x.conf === '高' || x.conf === '中';
    /* 觀察詞：先用列上的詞，再從差異明顯（或最常見）的統計項目轉 */
    const st = (row.ev.stats || []).filter((x) => x.w && x.w !== '其他／無法判定'), pool = [...st.filter(strong), ...st.filter((x) => !strong(x))];
    const cue = new Map(); for (const w of row.words || []) if (w && !words.includes(w)) cue.set(w, null);
    for (const x of pool) { if (cue.size >= 4) break; const c = cueOf(x.w); if (c && !words.includes(c) && !cue.has(c)) cue.set(c, x); }
    const sideOf = (w, x) => { const c = row.ev.cols; if (c) return c.b.some((y) => y.w === w) ? 1 : c.a.some((y) => y.w === w) ? 0 : 2; const y = x || st.find((z) => z.w === w); return y && y.a != null ? (y.b > y.a ? 1 : y.a > y.b ? 0 : 2) : 0; };
    const rate = (k, i) => (nAB[i] ? 100 * k / nAB[i] : 0);
    const bars = two ? [...cue].map(([w, x]) => { const y = x || st.find((z) => z.w === w); return y && y.a != null ? { label: `本批例句｜${w}`, v: [rate(y.a, 0), rate(y.b, 1)], less: [false, false], pct: true } : null; }).filter(Boolean) : [];
    const X = two ? `「${words[0]}」和「${words[1]}」` : `「${words[0]}」`, d = DESC[row.dim] || row.name;
    return { id: 'look-' + row.dim, type: row.name, title: row.name, stitle: row.name, sig: row.desc,
      words: [...cue].map(([w, x]) => { const l = tb.get(w) || null; return { w, level: l, tier: O.tierOf ? O.tierOf(l, max) : 'ask', side: two ? sideOf(w, x) : 0 }; }),
      grammar: [], skip: [], unit: '本批例句裡，每 100 句有幾句', bars, look: cue.size && O.slotQuery ? words.map((x) => ({ word: x, q: O.slotQuery(x, [...cue.keys()][0], 'both') })) : [],
      ask: { see: `看一看句子。${X}${d}？把它們找出來。`, compare: two ? '兩個詞一樣嗎？哪裡不一樣？' : '哪些地方常出現？哪些地方很少出現？', infer: '你覺得為什麼會這樣？', test: '找一個和你的想法不一樣的句子。你的想法要改嗎？' },
      teach: [soften(row.seen)], care: row.limits || [] };
  }


  /* ── AI 逐句標籤（label-sentences）與命名註解（ai-sample） ── */
  const PER = 20;
  /* 每詞最多 20 句：只含一次目標詞、依文本分散，句子縮到 80 字以內 */
  function labelRequest(row, rowsAB, words) {
    const ls = [...((row.ai && row.ai.labels) || [])]; if (ls.length < 2) return null;
    if (!ls.includes('其他') && !ls.includes('中性')) ls.push('其他');
    const sentences = [];
    rowsAB.forEach((rows, i) => {
      const w = words[i], c = (rows || []).map((r, k) => ({ r, k })).filter((x) => x.r && x.r.t && x.r.t.split(w).length === 2), seen = new Set(), pick = [];
      for (const x of c) { if (pick.length >= PER) break; if (!seen.has(x.r.text)) { seen.add(x.r.text); pick.push(x); } }
      for (const x of c) { if (pick.length >= PER) break; if (!pick.includes(x)) pick.push(x); }
      const k = Math.max(4, Math.floor((80 - w.length - 2) / 2));
      pick.forEach((x) => { const t = (x.r.t.length <= 80 ? x.r.t : O.snippet(x.r.t, [w], k) || x.r.t).slice(0, 80); sentences.push({ id: `${i}-${x.k}`, w, t }); });
    });
    return { dim: row.dim, words: words.slice(0, 2), labels: ls.slice(0, 8), sentences };
  }
  /* 套用：丟掉不存在的句號與不在選項內的標籤，統計比例；兩詞時並排並取較低的可信度 */
  function applyLabels(row, reply, rowsAB, words) {
    const rq = labelRequest(row, rowsAB, words || row.of || []), ls = (rq && rq.labels) || (row.ai && row.ai.labels) || [];
    const valid = new Set((rq ? rq.sentences : []).map((x) => x.id)), byId = new Map();
    for (const x of (reply && reply.labels) || []) if (x && valid.has(x.id) && ls.includes(x.label) && !byId.has(x.id)) byId.set(x.id, x.label);
    const side = (id) => +id.split('-')[0], two = rowsAB.length === 2;
    const cnt = (s) => { const m = new Map(ls.map((l) => [l, 0])); for (const [id, l] of byId) if (side(id) === s) m.set(l, m.get(l) + 1); return m; };
    const n = [0, 1].map((s) => [...byId.keys()].filter((id) => side(id) === s).length), all = n[0] + n[1];
    const lab = (s) => { const m = cnt(s), top = Math.max(0, ...m.values()); return { n: n[s], top: n[s] ? top / n[s] : 0 }; };
    let stats, conf;
    if (two) {
      const m0 = cnt(0), m1 = cnt(1);
      stats = ls.map((l) => ({ w: l, a: m0.get(l), b: m1.get(l), n: m0.get(l) + m1.get(l), pct: pct(m0.get(l) + m1.get(l), all) })).filter((x) => x.n);
      const cs = [confidence({ label: lab(0) }), confidence({ label: lab(1) })];
      conf = cs.reduce((a, c) => (RANK[c] < RANK[a] ? c : a), '高');
    } else {
      const m0 = cnt(0); stats = ls.map((l) => ({ w: l, n: m0.get(l), pct: pct(m0.get(l), n[0]) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
      conf = confidence({ label: lab(0) });
    }
    const top = (s) => { const m = [...cnt(s)].sort((a, b) => b[1] - a[1])[0]; return m && m[1] ? `「${m[0]}」（${m[1]}/${n[s]} 句）` : '（無）'; };
    const seen = !all ? 'AI 沒有回傳可用的標記' : two ? `「${(words || row.of || [])[0] || '甲'}」大多標為${top(0)}；「${(words || row.of || [])[1] || '乙'}」大多標為${top(1)}` : `大多標為：${top(0)}`;
    return { ...row, n: all, nAB: n, ev: { ...row.ev, stats, lines: [...byId.keys()] }, conf, seen: soften(seen), limits: [...(row.limits || []), 'AI 逐句標記，請教師抽查'] };
  }
  /* A6：AI 先命名 2–4 群，教師確認後變成固定標籤 */
  function setGroups(row, text) {
    const names = String(text || '').split(/[、,，；;\n]/).map((x) => x.trim().replace(/^[0-9０-９.)）\s]+/, '')).filter((x) => x && x.length <= 12);
    const ls = [...new Set(names.filter((x) => x !== '其他'))].slice(0, 4).concat('其他');
    return { ...row, ai: { kind: 'label', labels: ls }, seen: `用法分群：${ls.join('、')}（尚未逐句標記）` };
  }
  /* 命名與註解（A3、A6、B3、C4、C7）：固定說明在前，資料在後 */
  function notePrompt(row, D) {
    const ws = D.words.map((w) => `「${w}」`).join('和');
    const task = { A3: '把下面的搭配詞依意思分成 2–4 組，替每組取一個短名稱', A6: '讀下面的觀察結果，提出 2–4 個用法分群的名稱（用頓號分開）', B3: '說明下面每個句型的意思或用法', C4: '說明每組前後相同的句子，換了詞以後意思或語氣有什麼不同', C7: '說明學習者最容易把這兩個詞用錯的一種情況' }[row.dim] || '用一句話說明下面的觀察結果';
    const data = [row.seen, ...(row.ev.stats || []).slice(0, 12).map((x) => `${x.w}：${x.n != null ? x.n : ''}${x.a != null ? `（${x.a}/${x.b}）` : ''}`)].join('\n');
    return `你協助華語教師整理語料觀察結果。以臺灣華語和 COCT 語料為準，不要引用 HSK。只根據下面的資料，不要自己補例句。不要說「不能用」「不合語法」「錯誤」，改說「本次樣本未見」或「少見」。回覆用繁體中文，60 字以內。
任務：${task}。
詞：${ws}
資料：
${data}`;
  }

  /* 詞卡標頭：次數、每百萬詞、詞類分布、等級、候選語法點、樣本數 */
  function header(D, concs, opt = {}) {
    const tb = opt.tbcl || new Map(), gr = opt.grammar || {};
    const words = D.words.map((w, i) => {
      const hits = D.mode === 'single' ? [D.result && D.result.hits] : (D.corpora || []).map((c) => c.hits && c.hits[i]);
      const names = D.mode === 'single' ? [D.corpus && D.corpus.name] : (D.corpora || []).map((c) => c.name);
      const sizes = D.mode === 'single' ? [D.corpus && D.corpus.size] : (D.corpora || []).map((c) => { const k = Object.values(O.CORPORA || {}).find((x) => x.name === c.name); return k && k.size; });
      const rows = concs && concs[i] && concs[i].rows || [], c = classify(rows, w);
      return { w, hits, names, perM: hits.map((h, k) => (h && sizes[k] ? +(1e6 * h / sizes[k]).toFixed(1) : null)), cls: c.cls, sub: c.sub, dist: c.dist.slice(0, 4), level: tb.get(w) || null, grammar: gr[w] ? [gr[w].name] : [], n: rows.length };
    });
    return { words, note: '例句每詞隨機最多 1,000 句；統計只代表本次下載的樣本。' };
  }

  const api = { NAMES, classify, confidence, soften, subOf, mkRow, tally, rightEnv, leftEnv, colloc, frames, subtype, usageGroups, evalOne, typical, header, clausePos, coOccur, patterns, funcClues, sentType, chains, prefer, side, funcNear, funcPair, sameFrame, evalPair, confusion, checklist, preselect, useList, toPoint, labelRequest, applyLabels, setGroups, notePrompt };
  g.Look = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
