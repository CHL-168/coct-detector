/* 單一詞模式：讀入一個詞的 COCT 搭配詞下載檔，列出次數、比率與顯著的搭配詞。
   只做統計，不呼叫外部服務。與兩詞比較的 engine.js 互不影響。 */
(function (root) {
  const FUNC = new Set(['的', '了', '是', '在', '和', '不', '我', '你', '他', '她', '它', '這', '那', '也', '就', '都', '而', '與', '及', '或', '吧', '嗎', '呢', '啊', '哦', '喔', '著', '過', '地', '得', '個', '一個', '這樣', '那樣', '怎麼', '怎麼了', '第', '會', '能', '要', '有', '沒有', '到', '對', '把', '被', '讓', '給', '從', '向', '於', '又', '還', '才', '並']);
  const isPunct = (w) => /^[\s\p{P}\p{S}\d]+$/u.test(w);
  const parse = (text) => {
    const head = String(text).slice(0, 4000), h = head.match(/傳回\s*([\d,]+)\s*筆/) || head.match(/returned\s*([\d,]+)\s*matches/i);
    const n = (s) => +String(s).replace(/,/g, ''), rows = [];
    for (const ln of String(text).split(/\r?\n/)) {
      const p = ln.split('\t');
      if (p.length >= 7 && /^\d+$/.test(p[0].trim()) && p[1].trim() && isFinite(n(p[4]))) rows.push({ w: p[1].trim(), freq: n(p[4]), total: n(p[2]) });
    }
    /* CQP 寫法取 word="…" 裡的詞，簡單查詢取引號內的詞（與 engine.js 的 parseColloc 相同） */
    const ql = (head.match(/查詢[^\n]*/) || [''])[0], q = ql.match(/word\s*=\s*"([\u3400-\u9fff]+)"/) || ql.match(/[“"「]([\u3400-\u9fff]+)[”"」]/);
    return { word: q ? q[1].trim() : null, hits: h ? n(h[1]) : null, rows };
  };
  /* 2×2 對數似然比（G²）：搭配詞在節點詞附近 vs 語料其他位置 */
  const G2 = (a, node, c, N) => {
    const e = (o, x) => (o > 0 ? o * Math.log(o / x) : 0), E1 = node * c / N, E2 = node * (N - c) / N;
    const b = c - a, d = (N - node) - b, E3 = (N - node) * c / N, E4 = (N - node) * (N - c) / N;
    return 2 * (e(a, E1) + e(node - a, E2) + e(b, E3) + e(d, E4));
  };
  /* 主函式。corpusSize＝該語料庫總詞數；minFreq＝COCT 的最低頻次（預設 5） */
  function single(text, opt = {}) {
    const P = parse(text), minFreq = opt.minFreq || 5, N = opt.corpusSize, node = P.hits;
    if (!P.rows.length || !node) throw new Error('讀不到搭配詞資料，請貼上 COCT 下載的文字檔全文。');
    if (!N) throw new Error('缺少語料庫總詞數，無法計算比率。');
    const seen = new Set(), list = [];
    for (const r of P.rows) {
      if (seen.has(r.w) || FUNC.has(r.w) || isPunct(r.w) || r.w === P.word) continue; seen.add(r.w);
      if (r.freq < minFreq || !r.total) continue;
      list.push({ w: r.w, freq: r.freq, total: r.total, per1000: 1000 * r.freq / node, g2: G2(r.freq, node, r.total, N), expected: node * r.total / N });
    }
    /* 排序：先看顯著性，再看共現率高於期望的才列為「較常一起出現」 */
    const sig = list.filter((x) => x.g2 >= 15.13 && x.freq > x.expected).sort((a, b) => b.g2 - a.g2);
    return { word: P.word, hits: node, perMillion: 1e6 * node / N, minFreq, rows: sig.slice(0, opt.top || 20), skippedFunction: P.rows.length - list.length, note: '未列出的搭配詞，表示少於最低頻次，只能寫「未進入前 100 名」，不能寫「沒有」。' };
  }
  const api = { parse, single, G2, FUNC };
  if (typeof module !== 'undefined') module.exports = api; else root.Single = api;
})(typeof window !== 'undefined' ? window : globalThis);
