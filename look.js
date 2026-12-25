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
  const mkRow = (dim, name, must, method, x) => ({ dim, name, must, method, seen: '', ev: { stats: [], lines: [] }, n: 0, conf: '資料不足', tagDep: false, limits: [], words: [], ...x });
  const tagged = (rows) => (rows || []).filter((r) => r && r.tok);
  /* 以目標詞為中心重排：查詢項目裡目標詞之前的詞歸左側，之後的詞歸右側 */
  const focus = (rows, word) => tagged(rows).map((r) => { const q = r.tok.q, k = q.findIndex((x) => x[0] === word); if (k < 0 || q.length === 1) return r; return { ...r, tok: { b: [...r.tok.b, ...q.slice(0, k)], q: [q[k]], a: [...q.slice(k + 1), ...r.tok.a] } }; });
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
    '把N V X': (b) => b.slice(-6).some((x) => W(x) === '把'),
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
  const usageGroups = (rows, word) => ({ ...mkRow('A6', '本批例句的用法分群', false, '標', { ai: { kind: 'note-then-label' } }), seen: '尚未請 AI 分群', n: (rows || []).length });
  const evalOne = (rows, word) => ({ ...mkRow('A7', '評價傾向（正面／負面／中性）', false, '標', { ai: { kind: 'label', labels: LB.EVAL } }), seen: '尚未請 AI 標記', n: (rows || []).length });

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
    const labels = LB.FUNC[word] || LB.FUNC_GENERIC, base = mkRow('B4', '功能（線索＋AI 標記）', true, '標', { tagDep: true, ai: { kind: 'label', labels } });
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

  const api = { classify, confidence, soften, subOf, mkRow, tally, rightEnv, leftEnv, colloc, frames, subtype, usageGroups, evalOne, typical, header, clausePos, coOccur, patterns, funcClues, sentType, chains };
  g.Look = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
