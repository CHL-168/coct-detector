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
  const headTag = (r) => (r && r.tok && r.tok.q && r.tok.q.length ? r.tok.q[r.tok.q.length - 1][1] : null);
  function classify(rows) {
    const tags = (rows || []).map(headTag).filter(Boolean);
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

  const api = { classify, confidence, soften, subOf };
  g.Look = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
