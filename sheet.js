/* 互動學習單：每個學習階段是獨立的一頁（先猜、看一看、比一比、想一想、試一試、看結果）。
   平台預覽與匯出的單一 HTML 共用這個函式，因此不可引用外部變數。 */
function mountSheet(root, data, store) {
  const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const [A, B] = data.words, S = store.get() || {}, save = () => store.set(S);
  const num = (x) => (x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
  /* 各組作答另存在 S.it，避免題組代號（例如 pos）和頁碼 S.pos 等欄位互相覆蓋；舊格式自動搬移 */
  const st = (id) => { const it = (S.it ||= {}); if (!it[id] && S[id] && typeof S[id] === 'object' && S[id].a) { it[id] = S[id]; delete S[id]; } const s = (it[id] ||= { a: {}, q: {} }); s.a ||= {}; s.q ||= {}; return s; };
  /* 說明設定：漢字拼音（ruby）與母語解釋；拼音來自 data.py，只含這份學習單用到的字 */
  /* 說明設定不放進學習者的答案資料，獨立存在 localStorage，避免與答案鍵衝突 */
  const PREF_KEY = 'obs-sheet-prefs', savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs.v)); } catch (e) { /* 無法存取儲存空間時只保留本次設定 */ } };
  const prefs = () => { if (!prefs.v) { let o = null; try { o = JSON.parse(localStorage.getItem(PREF_KEY)); } catch (e) { o = null; } prefs.v = { py: true, lang: 'zh', ...(o || {}) }; } return prefs.v; };
  const PY = data.py || {};
  const rb = (s) => { const o = prefs(); return [...String(s)].map((c) => (o.py && PY[c] ? `<ruby>${E(c)}<rt>${E(PY[c])}</rt></ruby>` : E(c))).join(''); };
  const LANGS = [['zh', '中文'], ['en', 'English'], ['ja', '日本語'], ['vi', 'Tiếng Việt']];
  const l1 = (w, lang) => (lang === 'zh' || !w.l1 || !w.l1[lang] ? E(w.g) : E(w.l1[lang]));
  const NAME = { quiz: '預測', see: '觀察', compare: '觀察：比較', infer: '歸納', test: '應用', result: '回饋' };
  const CALL = { see: '觀察', compare: '比較', infer: '歸納', test: '應用', use: '用一用新詞' };
  const items = data.items, pages = [];
  items.forEach((p, i) => { p.n = i + 1; ['quiz', 'see', 'compare', 'infer', 'test', 'result'].forEach((k) => { if (k !== 'quiz' || p.quiz.length) pages.push({ i, k }); }); });
  pages.push({ i: -1, k: 'done' });
  let pos = Math.min(Math.max(+S.$page || 0, 0), pages.length - 1); /* 頁碼存在 $page，不與題目編號 pos 相衝 */

  /* ── 共用判斷與元件 ── */
  const show = (p) => p.hold || !p.quiz.length || st(p.id).fig || p.quiz.every((q, i) => st(p.id).q[i] != null);
  const news = (p) => (data.sf === 'off' ? [] : p.sc.words.filter((w) => w.g));
  const open = (p) => !!(st(p.id).a.infer || '').trim();
  const doneStage = (p, k) => (k === 'quiz' ? p.quiz.every((q, i) => st(p.id).q[i] != null) : k === 'result' ? !!st(p.id).seen : !!(st(p.id).a[k] || '').trim());
  const linesOf = (p) => [...p.lines, ...(st(p.id).mine || '').split('\n').filter((t) => t.trim()).map((t) => ({ t, reg: '我' }))];
  const side = () => { const b = root.querySelector('[data-s][aria-pressed=true]'); return b ? +b.dataset.s : 1; };

  const fig = (p) => {
    const nw = new Set(news(p).map((w) => w.w));
    if (p.groups) return p.groups.map((g, i) => `<div class="grp w${'ab'[i]}"><b>${E(g.word)}</b><ul>${g.items.map((x) => `<li${nw.has(x.w) ? ' class="new"' : ''}>${rb(x.w)}</li>`).join('')}</ul></div>`).join('');
    const m = Math.max(...p.bars.flatMap((b) => b.v));
    return `<p class="mute unit">${E(p.unit)}</p>` + p.bars.map((b) => `<div class="row"><div class="t">${E(b.label)}</div>${[0, 1].map((i) => `<div class="br ${'ab'[i]}"><i style="width:${Math.max(.4, 100 * b.v[i] / m)}%"></i><span>${b.less[i] ? '不到 ' : ''}${b.pct ? b.v[i].toFixed(1) + '%' : num(b.v[i])}</span></div>`).join('')}</div>`).join('');
  };
  const RGN = { '書': '書面', '口': '口語', '我': '自己的例句' };
  const kwic = (lines, sd) => {
    const W = [A, B].slice().sort((x, y) => y.length - x.length), R = [];
    /* 保留原句編號（例 n），排序後學生仍對得上提問裡的「看例 n」 */
    let n = 0;
    for (const L of lines) { const s = typeof L === 'string' ? L : (L && L.t) || '', rg = typeof L === 'string' ? '' : ((L && L.reg) || ''); if (!s.trim()) continue; n++; let i = 0; while (i < s.length) { const w = W.find((x) => s.startsWith(x, i)); if (w) { R.push([s.slice(0, i), w, s.slice(i + w.length), rg, n]); i += w.length; } else i++; } }
    const k = (r) => (sd ? r[2] : [...r[0]].reverse().join('')); R.sort((x, y) => x[1].localeCompare(y[1], 'zh-Hant') || k(x).localeCompare(k(y), 'zh-Hant'));
    return R.length ? `<div class="kx"><table>${R.map((r) => { const l = [...r[0]], t = [...r[2]]; return `<tr><td class="rg"><span class="mute" style="white-space:nowrap">例 ${r[4]}</span> ${r[3] ? `<span class="rg-b ${r[3] === '書' ? 'wr' : r[3] === '口' ? 'sp' : 'me'}">${RGN[r[3]]}</span>` : ''}</td><td>${rb(l.slice(-18, -1).join(''))}${l.length ? `<mark>${rb(l[l.length - 1])}</mark>` : ''}</td><td class="${r[1] === A ? 'wa' : 'wb'}">${rb(r[1])}</td><td>${t.length ? `<mark>${rb(t[0])}</mark>` : ''}${rb(t.slice(1, 18).join(''))}</td></tr>`; }).join('')}</table></div>` : `<p class="mute">還沒有句子。可以在下面貼上含「${E(A)}」或「${E(B)}」的句子。</p>`;
  };
  /* 開放題回饋：檢查說明是否完整，不判斷對錯 */
  const check = (p, k, t) => {
    const ev = (p.groups ? p.groups.flatMap((g) => g.items.map((x) => x.w)) : p.bars.map((b) => b.label.split('｜')[1] || '')).filter((w) => w && t.includes(w)), both = t.includes(A) && t.includes(B), yes = [], no = [];
    const put = (c, y, n) => (c ? yes : no).push(c ? y : n);
    if (k === 'use') { const u = p.sc.use.map((x) => x.w).filter((w) => t.includes(w)); put(u.length, `用了新詞（${u.join('、')}）`, '用一個新詞'); put(t.includes(A) || t.includes(B), `用了「${t.includes(A) ? A : B}」`, `也要用「${A}」或「${B}」`); return list(yes, no) + (no.length ? '' : '<p class="mute">句子說得對不對，請問老師或同學。</p>'); }
    put([...t].length >= 8, '寫得很清楚', '多寫一點，讓別人知道你在說什麼');
    if (k === 'see') put(ev.length || /「|例如|比如|像/.test(t), `說到了你看見的詞或例子${ev.length ? `（${ev.slice(0, 3).join('、')}）` : ''}`, '加上你看到的詞或句子');
    if (k === 'compare') put(both, '兩個詞都說到了', `兩個詞都要說到：「${A}」和「${B}」`);
    if (k === 'infer') { put(/因為|所以|由於|從.+來看|可見|表示/.test(t), '說出了為什麼', '說一說為什麼，可以用「因為……，所以……」'); put(ev.length || /圖|句子|語料|次/.test(t), '說到了圖、句子或詞', '你是從哪裡知道的？圖、句子，還是哪一個詞？'); }
    if (k === 'test') put(/可是|但是|不過|雖然|除了|例外|改|不一定|不見得|也可以|找不到/.test(t), '想到了不一樣的例子', '找一個和你的想法不一樣的例子，再想想要不要改');
    return list(yes, no);
  };
  const list = (yes, no) => `<ul class="fb">${yes.map((x) => `<li class="y">做到了：${E(x)}</li>`).join('')}${no.map((x) => `<li>試試看：${E(x)}</li>`).join('')}</ul>`;
  const answer = (p, i, v) => { const q = p.quiz[i], name = [`「${A}」`, `「${B}」`, '差不多'][q.a]; return `<p class="fb ${v === q.a ? 'y' : ''}"><b>${v === q.a ? '你想的和結果一樣。' : `結果是${name}。`}</b> ${E(q.why)}${v === q.a ? '' : ' 和你想的不一樣，可以再看幾個句子。'}</p>`; };
  const nwHTML = (p) => { const ws = news(p), lang = prefs().lang; return ws.length ? `<section class="nw"><h4>新詞</h4><dl>${ws.map((w) => `<div><dt>${rb(w.w)} <small>${w.py && !prefs().py ? E(w.py) : ''}</small></dt><dd>${l1(w, lang)}</dd></div>`).join('')}</dl></section>` : ''; };
  /* 三級提示：先自己想，再依序打開。第一級只提醒看哪裡；第二級在寫過自己的想法後才開，給句型框；第三級給語法例子。 */
  const HINT1 = { see: () => `先看「${A}」和「${B}」前後一個字。哪些字常常一起出現？`, compare: () => '兩個詞各找一個句子，對照看看哪裡不一樣。', infer: () => '想一想：這個詞後面接的是人、事情，還是東西？', test: () => '先換一個詞試試，再看句子通不通順。', use: () => `想一想，新詞的意思和「${A}」或「${B}」一樣嗎？` };
  const help = (p, name, gram) => {
    if (data.sf === 'off') return '';
    const k = Object.keys(CALL).find((x) => CALL[x] === name) || 'see';
    const fr = p.sc.frames.filter((f) => f.stepName === name), gr = gram ? p.sc.grammar : [];
    const s = st(p.id), lv = data.sf === 'open' ? 3 : (s.hint || 0), wrote = doneStage(p, k);
    const btn = (n, label, ok, why) => (lv >= n ? '' : `<p class="pair"><button data-hint="${n}" data-k="${k}" ${ok ? '' : 'disabled'}>${label}</button><span class="mute">${ok ? '' : why}</span></p>`);
    return `<section class="help hints" aria-label="提示"><h4>需要幫忙嗎？</h4>
      ${lv >= 1 ? `<p class="hint">提示一：${HINT1[k] ? HINT1[k](p) : ''}</p>` : btn(1, '看提示一：看哪裡', true, '')}
      ${fr.length ? (lv >= 2 ? `<h4>提示二：可以這樣說</h4><ul class="plain">${fr.map((x) => `<li>${E(x.text)}</li>`).join('')}</ul>` : btn(2, '看提示二：句型', lv >= 1 && wrote, lv < 1 ? '先看提示一。' : '先寫下自己的想法，再打開。')) : ''}
      ${gr.length ? (lv >= 3 ? `<h4>提示三：語法例子</h4><ul class="plain">${gr.map((g) => `<li><b>${E(g.name)}</b><br>${E(g.ex)}</li>`).join('')}</ul>` : btn(3, '看提示三：語法例子', lv >= 2, '先看提示二。')) : ''}
    </section>`;
  };
  const write = (p, k) => `<div class="write"><label class="ask" for="a-${k}">${E(p.ask[k])}</label><textarea id="a-${k}" data-a="${k}">${E(st(p.id).a[k] || '')}</textarea><div class="act"><button data-c="${k}">看看我寫得怎麼樣</button></div><div class="fbk" data-f="${k}" aria-live="polite"></div></div>`;
  const useBox = (p) => (p.sc.use.length ? `<div class="write"><label class="ask" for="a-use">用一用新詞</label><p>選一、兩個新詞，和「${E(A)}」或「${E(B)}」一起寫一個句子：${p.sc.use.map((x) => `<b>${E(x.w)}</b>`).join('、')}</p><textarea id="a-use" data-a="use">${E(st(p.id).a.use || '')}</textarea><div class="act"><button data-c="use">看看我寫得怎麼樣</button></div><div class="fbk" data-f="use" aria-live="polite"></div></div>` : '');

  /* ── 每個學習階段的頁面 ── */
  const quizPage = (p) => { const s = st(p.id); return p.quiz.map((q, i) => `<div class="qz"><p class="qq">${E(q.q)}</p><div class="pair" role="group" aria-label="${E(q.q)}">${[A, B, '差不多'].map((x, v) => `<button data-z="${i}" data-v="${v}" aria-pressed="${s.q[i] === v}">${E(x)}</button>`).join('')}</div><div class="fbk" data-r="${i}" aria-live="polite">${s.q[i] == null ? '' : answer(p, i, s.q[i])}</div></div>`).join(''); };
  /* 觀察：先對照紅藍搭配統計；有句子時再看對齊例句，沒有句子時以搭配對照呈現 */
  const seePage = (p) => `<p class="lead">先對照下面的搭配統計。紅色是「${E(A)}」，藍色是「${E(B)}」。有句子時，再看對齊的句子；還沒有句子時，就用搭配對照表找出規律。</p>${nwHTML(p)}<h4>搭配統計</h4><div class="figure">${fig(p)}</div>${linesOf(p).length ? `<h4>看句子</h4><p class="mute">句子前的標籤表示語料：「書面」來自書面語，「口語」來自口語。示範句若標示為自編，就不是語料原句。</p><div class="pair" role="group" aria-label="句子的對齊方式"><button data-s="1" aria-pressed="true">看後面的字</button><button data-s="0" aria-pressed="false">看前面的字</button></div><div data-kw>${kwic(linesOf(p), 1)}</div>` : `<h4>搭配對照表</h4><p class="mute">這次還沒有放入例句，先依統計對照兩個詞旁邊常出現的詞。</p><div class="figure">${fig(p)}</div>`}
      <details class="add"><summary>加入自己找到的句子</summary>${p.look.length ? `<div class="lk">到 <a href="https://bcoct.naer.edu.tw/cqpweb/" target="_blank" rel="noopener">COCT</a> 選 CQP syntax，貼上查詢式：${p.look.map((l) => `<div><code>${E(l.q)}</code><button data-q="${E(l.q)}">複製</button></div>`).join('')}</div>` : ''}<label for="m-${E(p.id)}" class="mute">一行貼一句</label><textarea id="m-${E(p.id)}" data-m>${E(st(p.id).mine || '')}</textarea></details>
      ${write(p, 'see')}${help(p, CALL.see, true)}`;
  const comparePage = (p) => `<p class="lead">觀察之後再比較：兩個詞都要說到：<span class="wa">${E(A)}</span>和<span class="wb">${E(B)}</span>。</p>${write(p, 'compare')}${help(p, CALL.compare, false)}`;
  const inferPage = (p) => `<p class="lead">依據剛才看到的搭配模式，自己歸納用法規律。說一說為什麼會這樣，可以用「因為……，所以……」。</p>${write(p, 'infer')}${help(p, CALL.infer, false)}`;
  const testPage = (p) => `<p class="lead">應用剛才歸納的規律。找一個例子檢查你的想法；如果例子不一樣，就想想要不要改。</p>${write(p, 'test')}${useBox(p)}${help(p, CALL.test, false)}`;
  const resultPage = (p) => {
    if (!open(p)) return `<p class="lead">先寫完「想一想」，才能看結果。</p><p><button data-go="infer">回到想一想</button></p>`;
    st(p.id).seen = 1; save();
    /* 看結果：先看自己的想法，再看統計摘要與結論，最後比較 */
    return `<h4>你的想法</h4><p class="quote">${E(st(p.id).a.infer)}</p><h4>摘要：語料的結果</h4><div class="figure">${fig(p)}</div><p class="result">${E(p.fb)}</p><p class="lead">哪裡一樣？哪裡要改？可以回到前面的頁面再修改。</p>`;
  };
  const donePage = () => `<h3 class="ptitle" id="pt" tabindex="-1">寫下你的想法</h3><p class="lead">三句都寫完，就可以複製起來交給老師。</p>
    ${[[`我會用「${A}」，如果……`, 'r1'], [`我會用「${B}」，如果……`, 'r2'], ['我還不清楚的是……', 'r3']].map(([t, k]) => `<div class="write"><label class="ask" for="${k}">${E(t)}</label><textarea id="${k}" data-rule="${k}">${E(S[k] || '')}</textarea></div>`).join('')}
    <div class="act"><button data-copy class="go">複製我的答案</button><span data-cs role="status" class="mute"></span></div>
    <h4 style="margin-top:26px">回到某一題</h4><ol class="jump">${items.map((p, i) => `<li><button data-go-item="${i}">${p.n}. ${E(p.title)}</button></li>`).join('')}</ol>`;

  const body = (pg) => {
    if (pg.k === 'done') return donePage();
    const p = items[pg.i], lead = pg.k === 'quiz' && pg.i === 0 ? `<p class="lead">先預測兩個詞在不同搭配中的差異，再觀察圖和句子，接著自己歸納，最後應用並看回饋。紅色是「${E(A)}」，藍色是「${E(B)}」。「書面語」是寫的時候用的話，「口語」是說話的時候用的話。</p>` : '';
    const part = { quiz: () => quizPage(p), see: () => seePage(p), compare: () => comparePage(p), infer: () => inferPage(p), test: () => testPage(p), result: () => resultPage(p) }[pg.k]();
    return `${lead}<h3 class="ptitle" id="pt" tabindex="-1">${p.n}. ${E(p.title)}</h3>${part}`;
  };

  function render() {
    const pg = pages[pos], cur = pg.i >= 0 ? pg.i : -1, pct = Math.round(100 * pages.slice(0, -1).filter((x) => doneStage(items[x.i], x.k)).length / (pages.length - 1));
    const rail = cur >= 0 ? `<ol class="rail" aria-label="這一題的步驟">${pages.map((x, j) => ({ x, j })).filter(({ x }) => x.i === cur).map(({ x, j }) => `<li><button data-pos="${j}" class="${doneStage(items[x.i], x.k) ? 'done' : ''}" ${j === pos ? 'aria-current="step"' : ''}>${NAME[x.k]}</button></li>`).join('')}</ol>` : '';
    const prev = pos > 0 ? `<button data-pos="${pos - 1}">上一頁</button>` : '<span></span>';
    const next = pos < pages.length - 1 ? `<button data-pos="${pos + 1}" class="go">下一頁：${pages[pos + 1].k === 'done' ? '寫下想法' : NAME[pages[pos + 1].k]}</button>` : '';
    root.innerHTML = `<section class="ws" aria-label="學習單">
      <header class="ws-top"><h2 class="ws-title"><span class="wa">${E(A)}</span> 和 <span class="wb">${E(B)}</span> 有什麼不同？</h2><p class="mute">第 ${pos + 1} 頁，共 ${pages.length} 頁</p></header>
      <div class="prog" aria-hidden="true"><i style="width:${pct}%"></i></div>${rail}
      <div class="tools" role="group" aria-label="說明設定"><button data-py aria-pressed="${prefs().py}">漢字拼音</button>${LANGS.map(([k, n]) => `<button data-lang="${k}" aria-pressed="${prefs().lang === k}">${n}</button>`).join('')}</div>
      <article class="page">${body(pg)}</article>
      <nav class="pager" aria-label="翻頁">${prev}${next}</nav>
      <footer><p>${E(data.credit)}</p></footer></section>`;
  }
  function goto(n) {
    pos = Math.min(Math.max(n, 0), pages.length - 1); S.$page = pos; save(); render();
    const h = root.querySelector('#pt'); if (h) h.focus({ preventScroll: false }); else root.querySelector('.ws-top').scrollIntoView({ block: 'start' });
  }
  const text = () => ['「' + A + '」和「' + B + '」我的答案', ...items.flatMap((x) => ['', x.title, ...['see', 'compare', 'infer', 'test', ...(x.sc.use.length ? ['use'] : [])].map((k) => `${CALL[k]}：${st(x.id).a[k] || '（沒有寫）'}`)]), '', `我會用「${A}」，如果：${S.r1 || ''}`, `我會用「${B}」，如果：${S.r2 || ''}`, `我還不清楚的是：${S.r3 || ''}`].join('\n');
  const flash = async (b, t) => { const o = b.dataset.o || (b.dataset.o = b.textContent); try { await navigator.clipboard.writeText(t); b.textContent = '已複製'; } catch { b.textContent = '無法複製，請手動選取'; } setTimeout(() => (b.textContent = o), 1600); };
  const cur = () => (pages[pos].i >= 0 ? items[pages[pos].i] : null);

  root.onclick = (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset, p = cur();
    if ('py' in d) { prefs().py = !prefs().py; savePrefs(); return render(); }
    if ('lang' in d) { prefs().lang = d.lang; savePrefs(); return render(); }
    if ('hint' in d && p) { st(p.id).hint = Math.max(st(p.id).hint || 0, +d.hint); save(); return render(); }
    if ('pos' in d) return goto(+d.pos);
    if ('go' in d && p) return goto(pages.findIndex((x) => x.i === pages[pos].i && x.k === d.go));
    if ('goItem' in d) return goto(pages.findIndex((x) => x.i === +d.goItem));
    if ('copy' in d) return flash(t, text());
    if ('q' in d) return flash(t, d.q);
    if (!p) return;
    if ('z' in d) { const i = +d.z, v = +d.v; st(p.id).q[i] = v; save(); t.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === t)); root.querySelector(`[data-r="${i}"]`).innerHTML = answer(p, i, v); return; }
    if ('figOpen' in d) { st(p.id).fig = 1; save(); return render(); }
    if ('s' in d) { t.parentNode.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', b === t)); root.querySelector('[data-kw]').innerHTML = kwic(linesOf(p), +d.s); return; }
    if ('c' in d) { const x = (st(p.id).a[d.c] || '').trim(); root.querySelector(`[data-f="${d.c}"]`).innerHTML = x ? check(p, d.c, x) : '<ul class="fb"><li>先寫下你的想法，再看一次。</li></ul>'; }
  };
  root.oninput = (e) => {
    const t = e.target, d = t.dataset, p = cur();
    if ('rule' in d) S[d.rule] = t.value;
    else if (p && 'a' in d) {
      st(p.id).a[d.a] = t.value;
      const hb = root.querySelector(`button[data-hint="2"][data-k="${d.a}"]`);
      if (hb) { hb.disabled = !doneStage(p, d.a); if (!hb.disabled) hb.nextElementSibling.textContent = ''; }
    }
    else if (p && 'm' in d) { st(p.id).mine = t.value; root.querySelector('[data-kw]').innerHTML = kwic(linesOf(p), side()); }
    save();
  };
  render();
}
if (typeof module !== 'undefined') module.exports = mountSheet;
