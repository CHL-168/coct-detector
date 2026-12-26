/* 互動學習單（DDL）：用教師挑好的語料原句，引導學生一步步自己歸納兩個詞的用法差異。
   每個發現點走一輪：猜一猜 → 看例句 → 逐步提問 → 驗一驗；全部做完，最後一起「用一用」。
   學生只看句子，不看統計數字。例句後面標書面語或口語，兩類句子放在一起觀察。
   不懂的詞：滑鼠停在詞上、鍵盤移到詞上，或點一下，顯示拼音與英文簡譯（data.gl，只收這份學習單用到的詞）。
   平台預覽與匯出的單一 HTML 共用這個函式，因此不可引用外部變數。 */
function mountSheet(root, data, store) {
  const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const [A, B] = data.words, ONE = !B, S = store.get() || {}, save = () => store.set(S);
  const st = (id) => { const it = (S.it ||= {}); const s = (it[id] ||= {}); s.q ||= {}; s.n ||= {}; s.c ||= {}; s.a ||= {}; s.v ||= {}; return s; };
  /* 說明設定不放進答案資料，獨立存在 localStorage */
  const PREF_KEY = 'obs-sheet-prefs', savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs.v)); } catch (e) { /* 無法存取儲存空間時只保留本次設定 */ } };
  const prefs = () => { if (!prefs.v) { let o = null; try { o = JSON.parse(localStorage.getItem(PREF_KEY)); } catch (e) { o = null; } prefs.v = { py: false, lang: 'en', ...(o || {}) }; if (prefs.v.lang === 'zh') prefs.v.lang = 'en'; } return prefs.v; };
  const PY = data.py || {}, GL = data.gl || {};
  const rb = (s) => { const o = prefs(); return [...String(s)].map((c) => (o.py && PY[c] ? `<ruby>${E(c)}<rt>${E(PY[c])}</rt></ruby>` : E(c))).join(''); };
  const REG = { '書': ['書面語', 'wr'], '口': ['口語', 'sp'] };

  /* 切詞：目標詞固定成一個詞，其餘用這份學習單的詞表做最長比對 */
  const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
  const tok = (s) => {
    let h = '', i = 0; s = String(s);
    while (i < s.length) {
      if (s.startsWith('〔…〕', i)) { h += '〔…〕'; i += 3; continue; }
      const t = [A, B].filter(Boolean).sort((x, y) => y.length - x.length).find((w) => s.startsWith(w, i));
      if (t) { h += `<b class="${t === A ? 'wa' : 'wb'}">${rb(t)}</b>`; i += t.length; continue; }
      let w = ''; for (let n = 4; n >= 1; n--) { const x = s.slice(i, i + n); if (x.length === n && GL[x]) { w = x; break; } }
      if (w) { h += `<span class="tk" tabindex="0" data-g="${E(w)}">${rb(w)}</span>`; i += w.length; continue; }
      h += HAN.test(s[i]) ? rb(s[i]) : E(s[i]); i++;
    }
    return h;
  };
  const tag = (l) => (l.reg && REG[l.reg] ? `<span class="rg-b ${REG[l.reg][1]}">${REG[l.reg][0]}</span>` : '');

  /* 例句：目標詞置中對齊（KWIC）。保留原句編號，提問裡的「例 n」對得上；可依後面或前面的字排序 */
  const kwic = (lines, sd) => {
    const W = [A, B].filter(Boolean).sort((x, y) => y.length - x.length), R = [];
    lines.forEach((L, j) => { const s = L.t; let i = 0; while (i < s.length) { const w = W.find((x) => s.startsWith(x, i)); if (w) { R.push([s.slice(0, i), w, s.slice(i + w.length), L, j + 1]); i += w.length; } else i++; } });
    if (sd != null) { const k = (r) => (sd ? r[2] : [...r[0]].reverse().join('')); R.sort((x, y) => x[1].localeCompare(y[1], 'zh-Hant') || k(x).localeCompare(k(y), 'zh-Hant')); }
    return R.length ? `<div class="kx"><table><tbody>${R.map((r) => { const l = [...r[0]], t = [...r[2]]; return `<tr><td class="no">例 ${r[4]}</td><td class="l">${l.length > 20 ? '…' : ''}${tok(l.slice(-20).join(''))}</td><td class="k ${r[1] === A ? 'wa' : 'wb'}">${rb(r[1])}</td><td class="r">${tok(t.slice(0, 20).join(''))}${t.length > 20 ? '…' : ''}</td><td class="rg">${tag(r[3])}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mute">老師還沒有放句子。</p>';
  };
  const sortBar = () => `<div class="pair" role="group" aria-label="句子的排法"><button data-s="1" aria-pressed="${S.$sort !== 0}">照後面的字排</button><button data-s="0" aria-pressed="${S.$sort === 0}">照前面的字排</button></div>`;
  const sentences = (p) => `${sortBar()}<div data-kw>${kwic(p.lines, S.$sort === 0 ? 0 : 1)}</div>`;
  const TIP = '不懂的詞，把滑鼠停在詞上，或點一下，看拼音和英文。';

  /* 驗一驗與用一用的句子：只含一個目標詞的新句子，每個詞前 2 句給這一題，第 3 句留到最後 */
  const pool = (p) => { if (ONE) return [p.test.filter((l) => l.t.includes(A)), []]; const by = [[], []]; p.test.forEach((l) => { const a = l.t.includes(A), b = l.t.includes(B); if (a !== b) by[a ? 0 : 1].push(l); }); return by; };
  const checks = (p) => { const [a, b] = pool(p), out = []; for (let i = 0; i < 2; i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); } return out; };
  const finals = () => items.flatMap((p) => pool(p).map((x) => x[2]).filter(Boolean).map((l) => ({ p, l })));
  /* 只有一個詞：沒有「選哪一個詞」，改問這句的用法和自己的規則一樣嗎（沒有標準答案） */
  const judge = (l, key, v) => `<div class="qz cz"><p class="qq">${tok(l.t)} ${tag(l)}</p>
      <div class="pair" role="group" aria-label="這句的用法和你歸納的規則一樣嗎？">${['一樣', '不一樣'].map((x, j) => `<button data-cz="${E(key)}" data-v="${j}" aria-pressed="${v === j}">${x}</button>`).join('')}</div>
      <div class="fbk" aria-live="polite">${v == null ? '' : `<p class="fb">${v === 0 ? '很好。再找一找：句子裡哪些詞讓你這樣想？' : '想一想：是規則要改，還是這一句比較特別？把想法寫在下面。'}</p>`}</div></div>`;
  const cloze = (l, key, v) => {
    if (ONE) return judge(l, key, v);
    const ans = l.t.includes(A) ? 0 : 1, w = ans ? B : A, i = l.t.indexOf(w), done = v != null;
    return `<div class="qz cz"><p class="qq">${tok(l.t.slice(0, i))}<b class="blank" aria-label="空格">${done ? rb(w) : '＿＿'}</b>${tok(l.t.slice(i + w.length))} ${tag(l)}</p>
      <div class="pair" role="group" aria-label="選一個詞">${[A, B].map((x, j) => `<button data-cz="${E(key)}" data-v="${j}" aria-pressed="${v === j}">${E(x)}</button>`).join('')}</div>
      <div class="fbk" aria-live="polite">${done ? `<p class="fb ${v === ans ? 'y' : ''}">${v === ans ? `對，原句用的是「${E(w)}」。` : `原句用的是「${E(w)}」。想一想：這一句跟你的規則一樣嗎？`} <span class="mute">另一個詞不一定錯，換了以後，意思或語氣可能不一樣。</span></p>` : ''}</div></div>`;
  };

  /* 逐步提問：先在句子裡找詞（點選），再比一比，最後用自己的話寫規則，寫完才看參考說法 */
  const steps = (p) => {
    if (ONE) return [{ k: 'no', q: p.ask.compare || p.ask.see || `看「${A}」的句子，有什麼共同的地方？寫下你看到的。` }, { k: 'in', q: p.ask.infer || `什麼時候用「${A}」？用你自己的話說一說。` }];
    const g = p.guide, out = [];
    if (g && g.a.length) out.push({ k: 'na', w: A, side: 'ea', ans: g.a, q: `看「${A}」的句子。「${A}」${g.where}常有哪些詞？（可以選很多個）` });
    if (g && g.b.length) out.push({ k: 'nb', w: B, side: 'eb', ans: g.b, q: `再看「${B}」的句子。「${B}」${g.where}常有哪些詞？（可以選很多個）` });
    if (g && g.cmp.length) out.push({ k: 'cm', q: p.ask.compare || '比一比：這些詞比較常跟哪一個詞在一起？' });
    /* 「比較」的提問：有點選題時放在點選題前面，沒有時請學生寫下來 */
    if (!g || !g.cmp.length) out.push({ k: 'no', q: p.ask.compare || p.ask.see || `「${A}」和「${B}」的句子，有什麼不一樣？寫下你看到的。` });
    out.push({ k: 'in', q: p.ask.infer || `什麼時候用「${A}」？什麼時候用「${B}」？用你自己的話說一說。` });
    return out;
  };
  const evOf = (g, w, side) => { const o = g.opts.find((x) => x.w === w); return o ? o[side] : []; };
  const exs = (ns) => ns.slice(0, 3).map((n) => `例 ${n}`).join('、');
  const stepHTML = (p, x, cur) => {
    const s = st(p.id), g = p.guide;
    if (x.k === 'na' || x.k === 'nb') {
      const pick = s.n[x.k] || [], done = !!s.c[x.k], ok = (w) => x.ans.includes(w);
      return `<fieldset class="step"><legend>${E(x.q)}</legend><div class="opts">${g.opts.map((o) => `<label class="opt ${done ? (ok(o.w) ? 'right' : pick.includes(o.w) ? 'wrong' : '') : ''}"><input type="checkbox" data-n="${x.k}" value="${E(o.w)}" ${pick.includes(o.w) ? 'checked' : ''} ${done ? 'disabled' : ''}> ${tok(o.w)}</label>`).join('')}</div>
        ${done ? `<ul class="fb">${g.opts.filter((o) => ok(o.w) || pick.includes(o.w)).map((o) => { const ev = evOf(g, o.w, x.side); return ok(o.w) ? `<li class="${pick.includes(o.w) ? 'y' : ''}">${pick.includes(o.w) ? '找到了' : '還有'}「${E(o.w)}」：看${exs(ev)}。</li>` : `<li>「${E(o.w)}」在「${E(x.w)}」的句子裡不多${ev.length ? `（只有${exs(ev)}）` : ''}，再看一看。</li>`; }).join('')}</ul>` : `<div class="act"><button data-chk="${x.k}" ${pick.length ? '' : 'disabled'}>對一對</button></div>`}</fieldset>`;
    }
    if (x.k === 'cm') return `<fieldset class="step"><legend>${E(x.q)}</legend><p class="mute">先從這幾個詞開始比，選一選。</p>${g.cmp.map((c, i) => { const v = s.c['cm' + i], ev = evOf(g, c.w, c.ans ? 'eb' : 'ea'); return `<div class="qz"><p class="qq">「${tok(c.w)}」比較常跟哪一個詞在一起？</p><div class="pair" role="group">${[A, B].map((w, j) => `<button data-cm="${i}" data-v="${j}" aria-pressed="${v === j}">${E(w)}</button>`).join('')}</div>${v == null ? '' : `<p class="fb ${v === c.ans ? 'y' : ''}">${v === c.ans ? '對。' : '再看一看。'}「${E(c.w)}」常跟「${E(c.ans ? B : A)}」在一起：看${exs(ev)}。</p>`}</div>`; }).join('')}</fieldset>`;
    const t = s.a[x.k] || '', wrote = [...t.trim()].length >= 8, w = g ? g.where : '旁邊';
    return `<div class="write step"><label class="ask" for="a-${x.k}">${E(x.q)}</label>
      ${x.k === 'in' && s.hint ? `<p class="hint">可以這樣說：${ONE ? `「${E(A)}」${E(w)}常常有……，所以……` : `「${E(A)}」${E(w)}常常有……；「${E(B)}」${E(w)}常常有……。所以……`}</p>` : ''}
      <textarea id="a-${x.k}" data-a="${x.k}">${E(t)}</textarea>
      ${x.k === 'in' ? `<div class="act">${s.hint ? '' : '<button data-hint>給我一點提示</button>'}<button data-ref ${wrote ? '' : 'disabled'}>寫好了，看參考說法</button><span class="mute" data-need>${wrote ? '' : '先寫下你自己的說法（至少一句）。'}</span></div>
      ${s.ref ? `<h4>參考說法</h4><p class="result">${E(p.ref)}</p><p class="lead">你的說法和參考說法，哪裡一樣？哪裡不一樣？下一頁用新的句子驗一驗。</p>` : ''}` : `<div class="act"><button data-next ${wrote ? '' : 'disabled'}>寫好了</button></div>`}</div>`;
  };
  const stepDone = (p, x) => { const s = st(p.id); return x.k === 'cm' ? p.guide.cmp.every((c, i) => s.c['cm' + i] != null) : x.k === 'in' ? !!s.ref : x.k === 'no' ? !!s.c.no : !!s.c[x.k]; };

  /* ── 頁面 ── */
  const items = data.items, NAME = { guess: '猜一猜', see: '看例句', ask: '逐步提問', check: '驗一驗', use: '用一用' }, pages = [];
  items.forEach((p, i) => { p.n = i + 1; if (p.quiz.length) pages.push({ i, k: 'guess' }); pages.push({ i, k: 'see' }, { i, k: 'ask' }); if (checks(p).length) pages.push({ i, k: 'check' }); });
  pages.push({ i: -1, k: 'use' });
  let pos = Math.min(Math.max(+S.$page || 0, 0), pages.length - 1);
  const doneStage = (p, k) => { const s = st(p.id); return k === 'guess' ? p.quiz.every((q, i) => s.q[i] != null) : k === 'see' ? !!s.seen : k === 'ask' ? steps(p).every((x) => stepDone(p, x)) : k === 'check' ? checks(p).every((l, i) => s.v[i] != null) : false; };

  const guessPage = (p) => { const s = st(p.id); return `<p class="lead">還沒看句子，先憑感覺選一選。猜錯沒關係，答案在「驗一驗」揭曉。</p>${p.quiz.map((q, i) => `<div class="qz"><p class="qq">${E(q.q)}</p><div class="pair" role="group" aria-label="${E(q.q)}">${[A, B, q.s ? '都可以' : '差不多'].map((x, v) => `<button data-z="${i}" data-v="${v}" aria-pressed="${s.q[i] === v}">${E(x)}</button>`).join('')}</div></div>`).join('')}`; };
  const seePage = (p) => { st(p.id).seen = 1; save(); return `<p class="lead">${E(p.ask.see || (ONE ? `讀一讀「${A}」的句子。` : `讀一讀「${A}」和「${B}」的句子。`))}</p><p class="mute">${TIP}句子後面的「書面語」表示來自寫的文章，「口語」表示來自說的話。</p>${sentences(p)}`; };
  const askPage = (p) => {
    const s = st(p.id), ss = steps(p); let cur = ss.findIndex((x) => !stepDone(p, x)); if (cur < 0) cur = ss.length - 1;
    return `<details class="ex" open><summary>例句（${p.lines.length} 句）</summary><p class="mute">${TIP}</p>${sentences(p)}</details>
      <ol class="qsteps">${ss.slice(0, cur + 1).map((x, i) => `<li class="${i < cur ? 'done' : ''}">${stepHTML(p, x, i === cur)}</li>`).join('')}</ol>`;
  };
  const checkPage = (p) => {
    const s = st(p.id), ls = checks(p), all = ls.every((l, i) => s.v[i] != null);
    return `${p.ask.test ? `<p class="ask">${E(p.ask.test)}</p>` : ''}<p class="lead">${ONE ? `這些是你還沒看過的句子。每一句的「${E(A)}」，用法和你歸納的規則一樣嗎？` : '這些是你還沒看過的句子。用你的規則選一選：句子裡原本用的是哪一個詞？'}</p>${ls.map((l, i) => cloze(l, p.id + ':' + i, s.v[i])).join('')}
      ${all && p.quiz.length ? `<h4>回頭看看你一開始猜的</h4><ul class="fb">${p.quiz.map((q, i) => { const mine = s.q[i], name = (v) => (v == null ? '沒有選' : v === 2 ? (q.s ? '都可以' : '差不多') : `「${v ? B : A}」`); return `<li class="${mine === q.a ? 'y' : ''}">${E(q.q)} 你猜${E(name(mine))}；${q.s ? `原句用的是${E(name(q.a))}` : `在語料裡，${q.a === 2 ? '兩個詞差不多' : `比較常見的是${E(name(q.a))}`}`}。</li>`; }).join('')}</ul>` : ''}
      ${all ? `<div class="write"><label class="ask" for="a-fix">看完這些句子，你的規則要改嗎？怎麼改？</label><textarea id="a-fix" data-a="fix">${E(s.a.fix || '')}</textarea></div>` : '<p class="mute">全部選完，再回頭看看你一開始猜的。</p>'}`;
  };
  const usePage = () => {
    const U = (S.use ||= { v: {} }), fs = finals();
    const own = (k, w) => { const t = U[k] || ''; return `<div class="write"><label class="ask" for="u-${k}">用「${E(w)}」寫一個句子</label><textarea id="u-${k}" data-u="${k}">${E(t)}</textarea>${t.trim() ? `<p class="fb ${t.includes(w) ? 'y' : ''}">${t.includes(w) ? `用了「${E(w)}」。想一想：符合你寫的規則嗎？句子說得對不對，可以問老師或同學。` : `句子裡還沒有「${E(w)}」。`}</p>` : ''}</div>`; };
    return `<h3 class="ptitle" id="pt" tabindex="-1">用一用</h3><p class="lead">全部的發現都做完了。最後用學過的規則，做填空，再自己寫句子。</p>
      ${fs.length ? `<h4>選一選</h4>${fs.map((x, i) => cloze(x.l, 'u:' + i, U.v[i])).join('')}` : ''}
      <h4>寫一寫</h4>${own('a', A)}${ONE ? '' : own('b', B)}
      <h4>我的規則</h4>${[[`我會用「${A}」，如果……`, 'r1'], ...(ONE ? [] : [[`我會用「${B}」，如果……`, 'r2']]), ['我還不清楚的是……', 'r3']].map(([t, k]) => `<div class="write"><label class="ask" for="${k}">${E(t)}</label><textarea id="${k}" data-rule="${k}">${E(S[k] || '')}</textarea></div>`).join('')}
      ${store.submit ? `<div class="hand"><h4>交給老師</h4><label class="ask" for="s-name">座號或暱稱（不要寫真實姓名）</label><input id="s-name" type="text" maxlength="20" data-name value="${E(S.$name || '')}" autocomplete="off"><div class="act"><button data-submit class="go">交給老師</button><span data-ss role="status" class="mute">${S.$sent ? `已在 ${E(S.$sent)} 交給老師。修改後可以再交一次。` : ''}</span></div></div>` : ''}<div class="act"><button data-copy ${store.submit ? '' : 'class="go"'}>複製我的答案</button><span data-cs role="status" class="mute"></span></div>
      <h4 style="margin-top:26px">回到某一個發現</h4><ol class="jump">${items.map((p, i) => `<li><button data-go-item="${i}">${p.n}. ${E(p.title)}</button></li>`).join('')}</ol>`;
  };
  const body = (pg) => {
    if (pg.k === 'use') return usePage();
    const p = items[pg.i], part = { guess: guessPage, see: seePage, ask: askPage, check: checkPage }[pg.k](p);
    const lead = pg.i === 0 && pg.k === pages[0].k ? `<p class="lead">這份學習單有 ${items.length} 個發現。每個發現都是：先猜一猜，再看例句，一步一步回答問題，自己說出規則，最後用新的句子驗一驗。</p>` : '';
    return `${lead}<h3 class="ptitle" id="pt" tabindex="-1">發現 ${p.n}：${E(p.title)}<small class="mute"> · ${NAME[pg.k]}</small></h3>${part}`;
  };

  function render() {
    const pg = pages[pos], cur = pg.i, real = pages.filter((x) => x.k !== 'use'), pct = Math.round(100 * real.filter((x) => doneStage(items[x.i], x.k)).length / Math.max(1, real.length));
    const rail = cur >= 0 ? `<ol class="rail" aria-label="這個發現的步驟">${pages.map((x, j) => ({ x, j })).filter(({ x }) => x.i === cur).map(({ x, j }) => `<li><button data-pos="${j}" class="${doneStage(items[x.i], x.k) ? 'done' : ''}" ${j === pos ? 'aria-current="step"' : ''}>${NAME[x.k]}</button></li>`).join('')}</ol>` : '';
    const prev = pos > 0 ? `<button data-pos="${pos - 1}">上一頁</button>` : '<span></span>';
    const nx = pages[pos + 1], next = nx ? `<button data-pos="${pos + 1}" class="go">下一頁：${nx.k === 'use' ? '用一用' : nx.i !== cur ? `發現 ${nx.i + 1}` : NAME[nx.k]}</button>` : '';
    root.innerHTML = `<section class="ws" aria-label="學習單">
      <header class="ws-top"><h2 class="ws-title">${ONE ? `<span class="wa">${E(A)}</span> 怎麼用？` : `<span class="wa">${E(A)}</span> 和 <span class="wb">${E(B)}</span> 有什麼不同？`}</h2><p class="mute">第 ${pos + 1} 頁，共 ${pages.length} 頁</p></header>
      <div class="prog" aria-hidden="true"><i style="width:${pct}%"></i></div>${rail}
      <div class="tools" role="group" aria-label="說明設定"><button data-py aria-pressed="${prefs().py}">漢字拼音</button><span class="mute">不懂的詞，點一下看拼音和英文。</span></div>
      <article class="page">${body(pg)}</article>
      <nav class="pager" aria-label="翻頁">${prev}${next}</nav>
      <footer><p>${E(data.credit)}</p></footer></section><div class="gpop" role="tooltip" hidden></div>`;
  }
  function goto(n) {
    pos = Math.min(Math.max(n, 0), pages.length - 1); S.$page = pos; save(); render();
    const h = root.querySelector('#pt'); if (h) h.focus({ preventScroll: false });
  }
  const text = () => [ONE ? '「' + A + '」我的答案' : '「' + A + '」和「' + B + '」我的答案', ...items.flatMap((x) => { const s = st(x.id); return ['', `發現 ${x.n}：${x.title}`, `我的規則：${s.a.in || '（沒有寫）'}`, ...(s.a.no ? [`我看到的：${s.a.no}`] : []), ...(s.a.fix ? [`驗一驗後的修改：${s.a.fix}`] : []), ONE ? `驗一驗：${checks(x).filter((l, i) => s.v[i] === 0).length}／${checks(x).length} 句和我的規則一樣` : `驗一驗：${checks(x).filter((l, i) => s.v[i] === (l.t.includes(A) ? 0 : 1)).length}／${checks(x).length} 句和原句一樣`]; }),
    '', `用「${A}」寫的句子：${(S.use || {}).a || ''}`, ...(ONE ? [] : [`用「${B}」寫的句子：${(S.use || {}).b || ''}`]), '', `我會用「${A}」，如果：${S.r1 || ''}`, ...(ONE ? [] : [`我會用「${B}」，如果：${S.r2 || ''}`]), `我還不清楚的是：${S.r3 || ''}`].join('\n');
  /* 交給老師的摘要：每個發現的規則、修改與驗一驗答對數，老師端用來彙整 */
  const summary = () => ({ items: items.map((x) => { const s = st(x.id), ls = checks(x); return { n: x.n, title: x.title, rule: s.a.in || '', seen: s.a.no || '', fix: s.a.fix || '', ok: ls.filter((l, i) => s.v[i] === (ONE ? 0 : l.t.includes(A) ? 0 : 1)).length, done: ls.filter((l, i) => s.v[i] != null).length, total: ls.length }; }), r1: S.r1 || '', r2: S.r2 || '', r3: S.r3 || '', use: { a: (S.use || {}).a || '', b: (S.use || {}).b || '' } });
  async function handIn(b) {
    const m = root.querySelector('[data-ss]'), name = String(S.$name || '').trim();
    if (!name) { m.textContent = '請先寫座號或暱稱。'; root.querySelector('[data-name]').focus(); return; }
    if (!S.$tok) { S.$tok = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join(''); save(); }
    b.disabled = true; m.textContent = '正在交給老師……';
    try { const ans = Object.fromEntries(Object.entries(S).filter(([k]) => !k.startsWith('$'))); await store.submit({ token: S.$tok, name, answers: ans, summary: summary(), text: text() }); S.$sent = new Date().toLocaleString('zh-TW', { hour12: false }); save(); m.textContent = `已在 ${S.$sent} 交給老師。修改後可以再交一次。`; }
    catch (x) { m.textContent = x && x.message ? x.message : '沒有交出去，請檢查網路後再按一次，或改用「複製我的答案」。'; }
    b.disabled = false;
  }
  const flash = async (b, t) => { const o = b.dataset.o || (b.dataset.o = b.textContent); try { await navigator.clipboard.writeText(t); b.textContent = '已複製'; } catch { b.textContent = '無法複製，請手動選取'; } setTimeout(() => (b.textContent = o), 1600); };
  const curItem = () => (pages[pos].i >= 0 ? items[pages[pos].i] : null);

  /* 英文簡譯小框 */
  let pinned = null;
  const pop = () => root.querySelector('.gpop');
  const showGloss = (el) => {
    const w = el.dataset.g, g = GL[w], P = pop(); if (!g || !P) return;
    const tr = g.en || '';
    P.innerHTML = `<b lang="zh-Hant">${E(w)}</b>${g.py ? ` <span class="py">${E(g.py)}</span>` : ''}<span class="en" lang="en">${E(tr)}</span>`;
    P.hidden = false; const r = el.getBoundingClientRect();
    P.style.left = Math.max(8, Math.min(r.left, innerWidth - P.offsetWidth - 8)) + 'px';
    P.style.top = (r.bottom + 6 + P.offsetHeight > innerHeight ? r.top - P.offsetHeight - 6 : r.bottom + 6) + 'px';
  };
  const hideGloss = () => { const P = pop(); if (P) P.hidden = true; pinned = null; };
  root.addEventListener('mouseover', (e) => { const t = e.target.closest('.tk'); if (t && !pinned) showGloss(t); });
  root.addEventListener('mouseout', (e) => { if (!pinned && e.target.closest('.tk')) { const P = pop(); if (P) P.hidden = true; } });
  root.addEventListener('focusin', (e) => { const t = e.target.closest('.tk'); if (t) showGloss(t); });
  root.addEventListener('focusout', (e) => { if (!pinned && e.target.closest('.tk')) { const P = pop(); if (P) P.hidden = true; } });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideGloss(); });
  addEventListener('scroll', () => { if (!pinned) { const P = pop(); if (P) P.hidden = true; } }, { passive: true });

  root.onclick = (e) => {
    const tk = e.target.closest('.tk');
    if (tk) { if (pinned === tk) return hideGloss(); pinned = tk; showGloss(tk); return; }
    if (!e.target.closest('.gpop')) hideGloss();
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset, p = curItem();
    if ('py' in d) { prefs().py = !prefs().py; savePrefs(); return render(); }
    if ('pos' in d) return goto(+d.pos);
    if ('goItem' in d) return goto(pages.findIndex((x) => x.i === +d.goItem));
    if ('copy' in d) return flash(t, text());
    if ('submit' in d) return handIn(t);
    if ('s' in d) { S.$sort = +d.s; save(); return render(); }
    if ('cz' in d) { const [id, i] = d.cz.split(':'); if (id === 'u') (S.use ||= { v: {} }).v[i] = +d.v; else st(id).v[i] = +d.v; save(); return render(); }
    if (!p) return;
    const s = st(p.id);
    if ('z' in d) { s.q[d.z] = +d.v; save(); return render(); }
    if ('chk' in d) { s.c[d.chk] = 1; save(); return render(); }
    if ('cm' in d) { s.c['cm' + d.cm] = +d.v; save(); return render(); }
    if ('hint' in d) { s.hint = 1; save(); return render(); }
    if ('ref' in d) { s.ref = 1; save(); return render(); }
    if ('next' in d) { s.c.no = 1; save(); return render(); }
  };
  root.oninput = (e) => {
    const t = e.target, d = t.dataset, p = curItem();
    if ('name' in d) S.$name = t.value.slice(0, 20);
    else if ('rule' in d) S[d.rule] = t.value;
    else if ('u' in d) (S.use ||= { v: {} })[d.u] = t.value;
    else if (p && 'n' in d) { const s = st(p.id), set = new Set(s.n[d.n] || []); if (t.checked) set.add(t.value); else set.delete(t.value); s.n[d.n] = [...set]; const b = root.querySelector(`[data-chk="${d.n}"]`); if (b) b.disabled = !set.size; }
    else if (p && 'a' in d) {
      st(p.id).a[d.a] = t.value; const ok = [...t.value.trim()].length >= 8;
      const b = root.querySelector(d.a === 'in' ? '[data-ref]' : '[data-next]'), m = root.querySelector('[data-need]');
      if (b && d.a !== 'fix') b.disabled = !ok; if (m && d.a === 'in') m.textContent = ok ? '' : '先寫下你自己的說法（至少一句）。';
    }
    save();
  };
  render();
}
if (typeof module !== 'undefined') module.exports = mountSheet;
