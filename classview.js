/* 線上學習單的老師端：彙整全班交的答案（依發現點），以及請 AI 歸納全班的提示詞。
   送給 AI 的只有座號或暱稱與學生寫的文字，不送交卷時間或其他資料。 */
(function (g) {
  const t = (x) => String(x || '').trim();
  function aggregate(rows) {
    const items = new Map(), rules = { r1: [], r2: [], r3: [] }, use = [];
    for (const r of rows || []) {
      const s = r && r.summary; if (!s || !Array.isArray(s.items)) continue;
      for (const it of s.items) {
        const k = it.n + '|' + it.title; if (!items.has(k)) items.set(k, { n: it.n, title: it.title, rows: [], ok: 0, done: 0 });
        const o = items.get(k); o.ok += +it.ok || 0; o.done += +it.done || 0;
        o.rows.push({ name: r.name, rule: t(it.rule), seen: t(it.seen), fix: t(it.fix), ok: +it.ok || 0, done: +it.done || 0, total: +it.total || 0 });
      }
      for (const k of ['r1', 'r2', 'r3']) if (t(s[k])) rules[k].push({ name: r.name, text: t(s[k]) });
      const u = s.use || {}; if (t(u.a) || t(u.b)) use.push({ name: r.name, a: t(u.a), b: t(u.b) });
    }
    const list = [...items.values()].sort((a, b) => a.n - b.n).map((o) => ({ ...o, acc: o.done ? Math.round(100 * o.ok / o.done) : null }));
    return { n: (rows || []).length, items: list, rules, use };
  }
  function prompt(words, points, agg) {
    const [A, B] = words, two = !!B;
    const head = ['你是協助華語教師的助理。最後附上全班學生在 DDL 學習單寫下的規則（只有座號或暱稱）。請幫老師歸納全班的學習情形。', '',
      '要求：', '1. 用臺灣華語、繁體中文。不要引用 HSK。', '2. 分三段，每段用「■」開頭：■ 全班多數的說法；■ 常見的誤解或說不清楚的地方（和參考說法比較，舉出是哪幾位）；■ 下一堂課可以補充的地方（具體可做的活動）。',
      '3. 只根據學生寫的內容，不要編造。學生寫得太少時直接說明。', '4. 不要評價學生個人，只說明現象。', '5. 全部 400 字以內。', ''];
    const ref = ['參考說法（教師核對過的發現點）：', ...(points || []).map((p, i) => `發現 ${i + 1}：${t(p.title)}｜${(p.teach || []).map(t).join('；')}`), ''];
    const body = ['學生答案：', ...agg.items.flatMap((it) => [`〈發現 ${it.n}：${it.title}〉`, ...it.rows.map((r) => `${r.name}：規則「${r.rule || '（沒寫）'}」${r.fix ? `；驗一驗後修改「${r.fix}」` : ''}`)]),
      '〈最後的規則〉', ...agg.rules.r1.map((r) => `${r.name}：我會用「${A}」，如果${r.text}`), ...(two ? agg.rules.r2.map((r) => `${r.name}：我會用「${B}」，如果${r.text}`) : []), ...agg.rules.r3.map((r) => `${r.name}：還不清楚的是${r.text}`)];
    return [...head, `目標詞：「${words.filter(Boolean).join('」和「')}」`, '', ...ref, ...body].join('\n');
  }
  /* 截止日（yyyy-mm-dd，依瀏覽器所在時區） */
  const dueIn = (days, from = new Date()) => { const d = new Date(from.getTime() + days * 864e5); return d.toISOString().slice(0, 10); };
  const api = { aggregate, prompt, dueIn };
  g.ClassView = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
