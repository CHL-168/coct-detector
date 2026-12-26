/* 資訊圖表的互動：分頁（一次看一格）、選一個、滑桿、TBCL 級別。沒有 JavaScript 時，所有內容直接列出 */
(function () {
  const Q = (r, s) => [...r.querySelectorAll(s)];
  /* data-ix：裡面的 [data-t] 是按鈕，[data-pn] 是對應的一格 */
  Q(document, '[data-ix]').forEach((box, bi) => {
    const own = (s) => Q(box, s).filter((e) => e.closest('[data-ix]') === box), ts = own('[data-t]'), ps = own('[data-pn]'), nav = own('.ix-nav')[0]; let at = 0;
    const list = ts[0] && ts[0].closest('ol,ul'); if (list) { list.setAttribute('role', 'tablist'); Q(list, 'li').forEach((l) => l.setAttribute('role', 'presentation')); }
    const show = (i, focus) => {
      at = Math.max(0, Math.min(ps.length - 1, i));
      ts.forEach((t, k) => { t.setAttribute('aria-selected', k === at); t.tabIndex = k === at ? 0 : -1; }); ps.forEach((p, k) => { p.hidden = k !== at; });
      if (nav) { const [a, b] = Q(nav, 'button'); a.disabled = at === 0; b.disabled = at === ps.length - 1; Q(nav, 'span')[0].textContent = `${at + 1}／${ps.length}`; }
      if (focus) ts[at].focus();
    };
    ts.forEach((t, k) => {
      t.setAttribute('role', 'tab'); t.id ||= `ix${bi}t${k}`; if (ps[k]) { ps[k].id ||= `ix${bi}p${k}`; ps[k].setAttribute('role', 'tabpanel'); ps[k].setAttribute('aria-labelledby', t.id); t.setAttribute('aria-controls', ps[k].id); }
      t.onclick = () => show(k); t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show((k + d + ts.length) % ts.length, true); } };
    });
    if (nav) { const [a, b] = Q(nav, 'button'); nav.hidden = false; a.onclick = () => show(at - 1); b.onclick = () => show(at + 1); }
    show(0);
  });
  /* data-deck：一站有好幾張圖，前後翻頁會走到下一站；網址帶 #段落 時直接翻到那一張 */
  Q(document, '[data-deck]').forEach((box) => {
    const ts = Q(box, '[data-t]'), ps = Q(box, '[data-s]'), nav = Q(box, '.ix-nav')[0], [a, b] = Q(nav, 'button'), of = (k) => ps.filter((p) => +p.dataset.s === k); let at = 0;
    const show = (i) => {
      at = Math.max(0, Math.min(ps.length - 1, i)); const k = +ps[at].dataset.s, g = of(k);
      ps.forEach((p, j) => { p.hidden = j !== at; }); ts.forEach((t, j) => { t.setAttribute('aria-selected', j === k); });
      a.disabled = at === 0; b.disabled = at === ps.length - 1; Q(nav, 'span')[0].textContent = `${ts[k].textContent.trim()}　${g.indexOf(ps[at]) + 1}／${g.length}`;
    };
    const go = (d) => { show(at + d); const y = box.getBoundingClientRect().top; if (y < 0) box.scrollIntoView(); };
    ts.forEach((t, k) => { t.setAttribute('role', 'tab'); t.onclick = () => show(ps.indexOf(of(k)[0])); });
    const list = ts[0].closest('ol'); list.setAttribute('role', 'tablist'); Q(list, 'li').forEach((l) => l.setAttribute('role', 'presentation'));
    nav.hidden = false; a.onclick = () => go(-1); b.onclick = () => go(1);
    const hash = () => { const e = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), i = ps.findIndex((p) => e && p.contains(e)); if (i >= 0) { show(i); box.scrollIntoView(); } return i >= 0; };
    show(0); hash(); addEventListener('hashchange', hash);
  });
  /* 選一個 */
  const pick = (box, f) => { const bs = Q(box, '.ix-pick button'), go = (i) => { bs.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); f(i, bs[i]); }; bs.forEach((b, i) => (b.onclick = () => go(i))); go(Math.max(0, bs.findIndex((b) => b.hasAttribute('data-first')))); };
  Q(document, '[data-files]').forEach((box) => pick(box, (i) => {
    let n = 0; Q(box, '.ix-f').forEach((f) => { const k = +f.dataset.n.split(',')[i]; n += k; f.classList.toggle('off', !k); Q(f, 'i')[0].textContent = k ? `×${k}` : '這次不用'; });
    Q(box, '.ix-sum b')[0].textContent = n;
  }));
  Q(document, '[data-dims]').forEach((box) => pick(box, (i) => Q(box, '.ix-dims').forEach((u, k) => { u.hidden = k !== i; })));
  Q(document, '[data-cls]').forEach((box) => {
    const r = Q(box, 'input')[0], m = Q(box, '.ix-meter')[0], say = Q(box, '.ix-say')[0];
    (r.oninput = () => { const v = +r.value, ok = v >= 70; m.style.setProperty('--p', v + '%'); m.style.setProperty('--mc', ok ? 'var(--c-t)' : 'var(--c-w)'); Q(m, 'b')[0].textContent = `動詞 ${v}%`; say.textContent = ok ? '超過 70%：就當「動詞」來看。' : '不到 70%：是「跨類詞」，請老師選這次要看哪一類。'; })();
  });
  /* TBCL：選級別，看哪些詞在級別以內、每句看得懂的比例（data-w：每個詞的級別，由 tests/docs.test.js 核對） */
  Q(document, '[data-tbcl]').forEach((box) => pick(box, (i, b) => {
    const L = +b.dataset.l; Q(box, '.ix-lv li').forEach((x, k) => { x.className = k + 1 <= L ? 'ok' : k === L ? 'new' : ''; });
    Q(box, '.ix-lk')[0].style.setProperty('--g', `${L}fr 1fr ${6 - L ? `${6 - L}fr` : ''}`); Q(box, '.ix-lk span')[2].hidden = L === 6;
    Q(box, '.ix-sen li').forEach((li) => { const ws = Q(li, '[data-w]'); let ok = 0; ws.forEach((w) => { const y = +w.dataset.w <= L; ok += y; w.innerHTML = y ? w.textContent : `<u${+w.dataset.w > L + 1 ? ' class="x"' : ''}>${w.textContent}</u>`; }); const p = Math.floor(100 * ok / ws.length); Q(li, 'i')[0].style.setProperty('--p', p + '%'); Q(li, 'b')[0].textContent = p + '%'; });
  }));
})();
