/* 華語 COCT 偵探社：解析需求、產生查詢式、偵測語料現象、產生引導提問。網頁與 Skill 共用。 */
(function (g) {
  /* 單一詞模式用 single.js；瀏覽器載入時為全域 Single，Node 測試時用 require */
  const SG = (typeof Single !== 'undefined' && Single) || (typeof require === 'function' ? require('./single.js') : null);
  /* 語料庫登錄：代號、COCT 網址代號、總詞數（取自 COCT 查詢頁的「搜尋範圍」，2026-12-18 讀取） */
  const CORPORA = {
    '書面語2026': { slug: 'yl_2014_2024', name: 'COCT 書面語語料庫2026', size: 365888129, texts: 4939 },
    '口語2026': { slug: 'da_spoken', name: 'COCT 口語語料庫 (2026彙整)', size: 44125306, texts: 12627 },
  };
  const LEX = {
    degree: { label: '程度詞', win: 'left', words: '很 非常 十分 最 太 真 好 更 特別 挺 蠻 相當 極 多麼 這麼 那麼 比較 有點 萬分 無比'.split(' ') },
    feel: { label: '感受動詞', win: 'left', words: '感到 覺得 感覺 感受 顯得 表示'.split(' ') },
    cause: { label: '使令動詞', win: 'left', words: '讓 使 令 叫 使得'.split(' ') },
    neg: { label: '否定詞', win: 'left', words: '不 沒 沒有 別 不要 並不'.split(' ') },
    de: { label: '後面的「的／地／得」', win: 'right', words: '的 地 得'.split(' ') },
    comp: { label: '後面的補充成分', win: 'right', words: '極了 不已 起來 不得了 死了 多了'.split(' ') },
  };
  const GRAM = new Set(('我 你 妳 他 她 它 您 我們 你們 他們 她們 咱們 大家 自己 人 這 那 這個 那個 這樣 那樣 這些 那些 什麼 怎麼 了 著 過 是 在 有 也 就 都 會 能 可以 要 想 說 到 去 來 又 還 再 才 只 很 與 和 跟 及 或 而 但 但是 因為 所以 如果 就是 還是 以 為 對 把 被 從 給 向 於 之 其 此 一 一個 個 啊 呢 嗎 吧 喔 哦 呀 啦 嘛 欸 哎 那麼 然後 其實 這種 一種 一點 時 時候 中 上 下 裡 所 並 且 更 卻 已 已經 非 可 地 的 得 位 種 兩 些 次 大 小 能夠 謝謝 一定 並不是 心 真的').split(' '));
  const POS = {
    VH: ['狀態不及物動詞', '說人或東西怎麼樣，後面不加別的'], VK: ['狀態及物動詞', '說人怎麼樣，後面可以加一件事'],
    Nv: ['名物化動詞', '像東西的名字一樣用'], Na: ['普通名詞', '是人或東西的名字'], VE: ['動作句賓動詞', '後面可以加一句話'],
    VC: ['動作及物動詞', '做一件事，後面加人或東西'], VA: ['動作不及物動詞', '做一件事，後面不加人或東西'], VJ: ['狀態及物動詞', '後面加人或東西'],
    VL: ['狀態謂賓動詞', '後面加要做的事'], VF: ['動作謂賓動詞', '後面加要做的事'], D: ['副詞', '放在要做的事前面'], A: ['非謂形容詞', '放在人或東西的名字前面'],
  };
  const isPunct = (w) => /^[\p{P}\p{S}\s]+$/u.test(w) || /^[A-Z]+$/.test(w);
  const ALL = new Set(Object.values(LEX).flatMap((x) => x.words));

  /* 先依明確分隔切開；遇到「和、跟、與、及」時，挑兩邊都是已知詞的位置切分，避免切壞「和平、跟隨」等詞 */
  const CONJ = /^(和|跟|與|及|或)$/;
  const knownWord = (w) => ALL.has(w) || !!(globalThis.TBCL && globalThis.TBCL.has(w));
  function splitConj(x) {
    if (knownWord(x) || !/[和跟與及或]/.test(x)) return [x];
    let best = null;
    for (let i = 1; i < x.length - 1; i++) {
      if (!/[和跟與及或]/.test(x[i])) continue;
      const a = x.slice(0, i), b = x.slice(i + 1), sc = knownWord(a) + knownWord(b);
      if (!best || sc > best.sc) best = { sc, parts: [a, b] };
    }
    return best ? best.parts : [x];
  }
  function splitWords(s) {
    return s.replace(/\s*(?:v\.?s\.?|還是|或是|對比|相比|對上)\s*/gi, '、')
      .split(/\s*(?:、|，|,|\/|／|;|；|\s)\s*/).map((x) => x.trim()).filter((x) => x && !CONJ.test(x)).flatMap(splitConj);
  }
  function parseRequest(text) {
    const t = String(text || '').trim();
    let words = [...t.matchAll(/[「『"“']([^「」『』"“”']{1,8})[」』"”']/g)].map((m) => m[1].trim());
    words = words.filter((w) => !['名詞', '形容詞', '動詞', '副詞'].includes(w));
    const quoted = words.length > 0;
    if (!quoted) {
      /* 比較說法可能接在詞後面（哪裡不一樣、怎麼分、分不清楚），或在前面（學生常搞混、同學分不清）：先拿掉 */
      let s = t.replace(/[？?。！!]/g, '')
        .replace(/^(我的)?(學生|同學|大家|學習者)?(們)?(常常|常|老是|總是|經常|容易)?(搞混|弄混|混淆|搞不清楚?|分不清楚?|分不出來?)/, '')
        .replace(/(要|該|應該)?(怎麼|如何)?(區分|分辨|分別|分)$/, '').replace(/(有什麼|有哪些|哪裡|在哪裡?)?不一樣(在哪裡?)?$/, '').replace(/(很難|常常|常)?(分不清楚?|分不出來?|搞混|弄混|混淆)$/, '').replace(/^(請問|請幫我|幫我|請|我想要|我想|想要|想)*(知道|了解|比較|分析|查詢|查|看看|看)*(一下)?/, '')
        .replace(/(這兩個詞|兩個詞|這三個詞)/g, '').replace(/(之間)?(的)?(用法|意思|搭配詞?|語義|語意)?(上)?(的)?(有什麼|有何|有哪些|差在|怎麼|如何|到底|哪裡|差|不同|差異|差別|區別|分別|一樣|用|嗎|呢|裡)+$/, '').replace(/的?(用法|意思|搭配詞?|差異|差別|區別)$/, '');
      words = splitWords(s);
    }
    words = [...new Set(words)];
    const issues = [];
    if (words.length === 0) issues.push('請輸入要查的詞');
    if (words.length > 2) issues.push('目前一次比較兩個詞，先取前兩個');
    if (words.some((w) => !/^[\u3400-\u9fff]{1,6}$/.test(w))) issues.push('請確認詞語是否正確');
    if (!quoted && words.length >= 2) issues.push('詞語沒有加引號，請確認切分是否正確');
    /* 一個詞：單一詞模式（搭配詞統計）；兩個詞：近義比較 */
    const mode = words.length === 1 ? 'single' : words.length >= 2 ? 'pair' : 'none';
    return { mode, words: words.slice(0, 2), issues };
  }

  /* 結構需求：「X」後面緊接名詞（含「名詞前形容詞X」「X後接名詞」）。使用者不需要寫查詢式，由這裡轉換。 */
  const POS_SET = { adj: ['VH', 'A'], verb: ['VA', 'VC', 'VE'], noun: ['Na', 'Nb', 'Nc'] };
  /* AI 判斷的名詞範圍（使用者不需要理解標記）；未指定時沿用 POS_SET.noun */
  const NOUN_SCOPE = { common: ['Na', 'Nv'], broad: ['Na', 'Nb', 'Nc', 'Nv'] };
  /* 詞類名稱（如「名詞」）只是描述位置，不是要查的詞 */
  const CATS = ['名詞', '形容詞', '動詞', '副詞'];
  function parseFrame(text) {
    const t = String(text || '');
    const qs = (t.match(/[「『"“'][^「」『』"“”']{1,8}[」』"”']/g) || []).filter((q) => !CATS.includes(q.slice(1, -1).trim()));
    if (qs.length !== 1 || !/名詞/.test(t)) return null;
    const m = qs[0].match(/[「『"“']([^「」『』"“”']{1,8})[」』"”']/);
    const targetPos = /形容詞|形容/.test(t) ? 'adj' : /動詞/.test(t) ? 'verb' : null;
    return { target: m[1].trim(), slot: 'next', nextPos: 'noun', targetPos };
  }
  /* 驗證 AI 回傳的規格：只接受本機支援的結構，其餘一律拒絕（AI 不得直接產生查詢式） */
  function validateSpec(spec) {
    const e = [];
    const cjk = /^[\u3400-\u9fff]{1,6}$/;
    if (!spec || typeof spec !== 'object') return { ok: false, errors: ['規格不是物件'], frame: null };
    if (!cjk.test(spec.target || '')) e.push('要查的詞必須是 1 到 6 個中文字');
    if (![null, 'adj', 'verb', 'noun'].includes(spec.pos_target)) e.push('目標詞的詞類不在允許範圍');
    if (!['書面語2026', '口語2026', 'both'].includes(spec.corpus)) e.push('語料庫不在允許範圍');
    if (!['next', 'none'].includes(spec.relation)) e.push('結構位置不在允許範圍');
    if (spec.relation === 'next' && spec.neighbor_pos !== 'noun') e.push('目前只支援「後面緊接名詞」的結構');
    if (spec.intent != null && !['single', 'compare', 'separate'].includes(spec.intent)) e.push('查詢意圖不在允許範圍');
    if (['compare', 'separate'].includes(spec.intent) && !cjk.test(spec.target2 || '')) e.push('比較或分別查需要第二個詞');
    if (spec.noun_scope != null && !['common', 'broad'].includes(spec.noun_scope)) e.push('名詞範圍不在允許範圍');
    if (spec.output != null && !['frequency_breakdown', 'collocation', 'sentences'].includes(spec.output)) e.push('輸出形式不在允許範圍');
    /* intent 是 AI 猜的最可能意思；無法判斷時為 null，頁面一律要使用者確認，不直接執行 */
    const frame = (e.length || spec.relation !== 'next') ? null
      : { target: spec.target, target2: spec.target2 || null, slot: 'next', nextPos: 'noun', targetPos: spec.pos_target, nounScope: spec.noun_scope || null, output: spec.output || null };
    return { ok: !e.length, errors: e, frame, intent: spec.intent || null, confirm: Array.isArray(spec.needs_confirmation) ? spec.needs_confirmation.slice(0, 5) : [] };
  }
  /* 把結構轉成 COCT 查詢式（使用者看不到）；查詢式會再經 checkQuery 檢核 */
  const frameQuery = (f) => `[word="${f.target}"${f.targetPos ? ` & pos="(${POS_SET[f.targetPos].join('|')})"` : ''}] [pos="(${(f.nounScope ? NOUN_SCOPE[f.nounScope] : POS_SET.noun).join('|')})"]`;
  /* 用白話說明要查什麼，讓使用者確認（不顯示查詢式） */
  /* 查詢公式 F1–F13（見 FORMULAS.md）：AI 或本機規則只選公式編號與槽位，查詢式一律由這裡組出，再經 checkQuery 檢核。F9（疊字）未開放。 */
  const FORMULA_OPEN = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F10', 'F11', 'F12', 'F13'];
  const VSET = { adj: POS_SET.adj, verb: POS_SET.verb };
  function formulaQuery(formula, slots = {}) {
    const e = [], cjk = (x) => typeof x === 'string' && /^[\u3400-\u9fff]{1,6}$/.test(x), int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
    const need = (...ks) => ks.forEach((k) => { if (!cjk(slots[k])) e.push(`「${k}」必須是 1 到 6 個中文字`); });
    const ns = slots.nset == null ? 'common' : slots.nset, nset = NOUN_SCOPE[ns];
    if (formula === 'F9') return { ok: false, errors: ['疊字查詢（F9）目前未開放'], query: null, text: '' };
    if (!FORMULA_OPEN.includes(formula)) return { ok: false, errors: ['公式編號不在允許範圍'], query: null, text: '' };
    if (['F1', 'F2', 'F3'].includes(formula) && !nset) e.push('名詞範圍只能是 common 或 broad');
    if (formula === 'F1' && slots.vset != null && !VSET[slots.vset]) e.push('詞類只能是 adj、verb 或不指定');
    const { t, t1, t2, c } = slots, N = (nset || []).join('|'), scope = ns === 'broad' ? '名詞（含專有名詞、地方名詞）' : '名詞';
    let q = '', text = '';
    switch (formula) {
      case 'F1': need('t'); q = `[word="${t}"${slots.vset && VSET[slots.vset] ? ` & pos="(${VSET[slots.vset].join('|')})"` : ''}] [pos="(${N})"]`; text = `我會查「${t}」${slots.vset === 'adj' ? '（形容詞）' : slots.vset === 'verb' ? '（動詞）' : ''}後面緊接的${scope}。`; break;
      case 'F2': need('t'); q = `[pos="(${N})"] [word="${t}"]`; text = `我會查「${t}」前面緊接的${scope}。`; break;
      case 'F3': need('t'); q = `[word="${t}"] []{0,2} [pos="(${N})"]`; text = `我會查「${t}」後面兩個詞以內出現的${scope}。`; break;
      case 'F4': need('t', 'c'); q = `[word="${t}"] [word="${c}"]`; text = `我會查「${t}」後面緊接「${c}」的句子。`; break;
      case 'F5': need('t1', 't2'); q = `[word="(${t1}|${t2})"]`; text = `我會一起算「${t1}」或「${t2}」出現的次數。只看次數，不分開比較。`; break;
      case 'F6': { const p = slots.pat; if (typeof p !== 'string' || !/^[\u3400-\u9fff.*]{2,8}$/.test(p) || !/[\u3400-\u9fff]/.test(p) || !/[.*]/.test(p)) e.push('詞形條件只能有中文字和 . *，且至少一個中文字'); q = `[word="${p}"]`; const h = String(p).replace(/[.*]/g, ''); text = /^[\u3400-\u9fff]+\.\*$/.test(p) ? `我會查「${h}」開頭的詞。` : /^\.\*[\u3400-\u9fff]+$/.test(p) ? `我會查「${h}」結尾的詞。` : `我會查符合「${p}」的詞（. 代表一個字，* 代表前一個可重複）。`; break; }
      case 'F7': need('t1', 't2'); if (!int(slots.n, 0, 5)) e.push('距離只能是 0 到 5'); q = `([word="${t1}"] []{0,${slots.n}} [word="${t2}"]) | ([word="${t2}"] []{0,${slots.n}} [word="${t1}"])`; text = `我會查「${t1}」和「${t2}」相隔 ${slots.n} 個詞以內一起出現的句子，前後不限。`; break;
      case 'F8': need('t'); q = `[word="${t}" & pos="Nv"]`; text = `我會查「${t}」當名詞用（名物化）的句子。`; break;
      case 'F10': need('t'); q = `a:[] [word="${t}"] b:[] :: a.word=b.word`; text = `我會查「${t}」前後是同一個詞的說法（像「是${t}是」）。`; break;
      case 'F11': need('t'); { const k = slots.cat == null ? 'N' : slots.cat; if (!['N', 'V'].includes(k)) e.push('詞類只能是 N 或 V'); q = `[word="${t}" & pos="${k}.*"]`; text = `我會查「${t}」當${k === 'V' ? '動詞' : '名詞'}用的句子，各種${k === 'V' ? '動詞' : '名詞'}標記都算。`; } break;
      case 'F12': need('t1', 't2'); if (!int(slots.min, 0, 5) || !int(slots.max, 0, 5) || slots.min > slots.max) e.push('中間詞數要在 0 到 5 之間，且最少不能大於最多'); q = `[word="${t1}"] []{${slots.min},${slots.max}} [word="${t2}"]`; text = `我會查「${t1}」在前、「${t2}」在後，中間有 ${slots.min} 到 ${slots.max} 個詞的句子。`; break;
      case 'F13': { const ws = slots.ws; if (!Array.isArray(ws) || ws.length < 2 || ws.length > 4 || !ws.every(cjk) || new Set(ws).size !== ws.length) e.push('要 2 到 4 個不同的中文詞'); else { q = `[word="(${ws.join('|')})"]`; text = `我會一起算「${ws.join('」「')}」任一個出現的次數。只看次數，不分開比較。`; } break; }
    }
    if (!e.length) { const k = checkQuery(q); if (!k.ok) e.push(...k.errors, ...k.load); }
    return { ok: !e.length, errors: e, query: e.length ? null : q, text: e.length ? '' : text, formula };
  }
  /* 整理 AI 給的槽位：只留公式用得到的鍵；兩詞公式缺 t1 時用 t 補；F13 只有兩個詞時改成 F5 */
  const FORMULA_KEYS = { F1: ['t', 'vset', 'nset'], F2: ['t', 'nset'], F3: ['t', 'nset'], F4: ['t', 'c'], F5: ['t1', 't2'], F6: ['pat'], F7: ['t1', 't2', 'n'], F8: ['t'], F10: ['t'], F11: ['t', 'cat'], F12: ['t1', 't2', 'min', 'max'], F13: ['ws'] };
  function tidySlots(formula, slots, spec = {}) {
    const s = Object.fromEntries(Object.entries(slots || {}).filter(([, v]) => v !== null && v !== undefined));
    if (['F5', 'F7', 'F12'].includes(formula)) { if (s.t1 == null) s.t1 = s.t != null ? s.t : spec.target; if (s.t2 == null && spec.target2) s.t2 = spec.target2; }
    if (['F1', 'F2', 'F3', 'F8', 'F10', 'F11'].includes(formula) && s.t == null && spec.target) s.t = spec.target;
    if (formula === 'F4' && s.c == null && spec.target2) s.c = spec.target2;
    /* F6：AI 有時用 ^ 或 $ 表示開頭、結尾，改成 . * 寫法 */
    if (formula === 'F6' && typeof s.pat === 'string') { let p = s.pat; if (p.startsWith('^')) { p = p.slice(1); if (!/[.*]/.test(p)) p += '.*'; } if (p.endsWith('$')) { p = p.slice(0, -1); if (!/[.*]/.test(p)) p = '.*' + p; } s.pat = p; }
    if (formula === 'F13' && Array.isArray(s.ws) && s.ws.length === 2) return { formula: 'F5', slots: { t1: s.ws[0], t2: s.ws[1] } };
    const keys = FORMULA_KEYS[formula];
    return { formula, slots: keys ? Object.fromEntries(keys.filter((k) => k in s).map((k) => [k, s[k]])) : s };
  }
  /* 需求裡有「好不好」「是不是」這類例子時，取中間的詞 */
  const abaMiddle = (text) => { const m = String(text || '').match(/([\u3400-\u9fff]{1,2})([\u3400-\u9fff])\1/); return m && m[2] !== m[1] ? m[2] : null; };
  /* 整理 AI 的規格：先整理槽位，再用固定規則改正 AI 常犯的錯（需求文字由網頁提供，不送出） */
  function reviseSpec(spec, text = '') {
    const s = { ...spec }, t = String(text);
    if (s.formula) Object.assign(s, tidySlots(s.formula, s.slots, s));
    /* 「名詞前的某詞」是看某詞後面接的名詞（F1），AI 常誤選 F2 */
    if (s.formula === 'F2' && /名詞前/.test(t) && !/前面/.test(t)) { s.formula = 'F1'; s.relation = 'next'; s.neighbor_pos = 'noun'; s.slots = { t: s.slots.t, vset: /形容詞/.test(t) ? 'adj' : /動詞/.test(t) ? 'verb' : null, nset: s.slots.nset || 'common' }; }
    if (s.formula === 'F10') { const m = abaMiddle(t); if (m) s.slots = { t: m }; }
    /* AI 只填了「後面緊接名詞」卻沒給公式時，依欄位補成 F1 */
    if (!s.formula && s.relation === 'next' && s.target) { s.formula = 'F1'; s.slots = { t: s.target, vset: ['adj', 'verb'].includes(s.pos_target) ? s.pos_target : null, nset: s.noun_scope === 'broad' ? 'broad' : 'common' }; }
    if (s.slots) s.slots = Object.fromEntries(Object.entries(s.slots).filter(([, v]) => v !== null && v !== undefined));
    return s;
  }
  /* 本機規則：在還沒接上 AI 之前，先認出常見的白話需求，轉成公式與槽位。認不出就回傳 null。 */
  function parseFormula(text) {
    const t = String(text || ''), qs = [...t.matchAll(/[「『"“]([\u3400-\u9fff]{1,6})[」』"”]/g)].map((m) => m[1]).filter((w) => !CATS.includes(w));
    const num = (s) => { const m = String(s).match(/[0-9０-９]+|[一二兩三四五零]/); if (!m) return null; const d = '零一二三四五'.indexOf(m[0]); return m[0] === '兩' ? 2 : d >= 0 ? d : +String(m[0]).replace(/[０-９]/g, (x) => x.charCodeAt(0) - 65296); };
    const mk = (formula, slots) => { const r = formulaQuery(formula, slots); return r.ok ? { formula, slots, ...r } : null; };
    /* 「不要／不含／排除專有名詞」時維持一般名詞 */
    const broad = /專有名詞|地名|地方/.test(t) && !/(不要|不含|不包括|排除|除了|去掉)[^，。；]{0,4}(專有名詞|地名|地方)/.test(t) ? 'broad' : 'common';
    if (qs.length && /前後.*(同一|一樣|相同)/.test(t)) return mk('F10', { t: abaMiddle(t) || [...qs].sort((x, y) => x.length - y.length)[0] });
    if (qs.length === 1) {
      const [w] = qs;
      if (/疊字|大大小小/.test(t)) return { formula: 'F9', slots: {}, ok: false, errors: ['疊字查詢（F9）目前未開放'] };
      if (/前後.*(同一|一樣|相同)/.test(t)) return mk('F10', { t: w });
      if (/開頭/.test(t)) return mk('F6', { pat: w + '.*' });
      if (/結尾/.test(t)) return mk('F6', { pat: '.*' + w });
      if (/名物化/.test(t)) return mk('F8', { t: w });
      if (/任何.*(名詞|動詞)|各種.*(名詞|動詞)|所有.*(名詞|動詞)|(名詞|動詞).*各種.*標記|標記都/.test(t)) return mk('F11', { t: w, cat: /動詞/.test(t) ? 'V' : 'N' });
      if (/前面.*名詞|名詞.*在.*前/.test(t) && !/名詞前/.test(t)) return mk('F2', { t: w, nset: broad });
      if (/附近|兩個(詞|字)內|兩個(詞|字)以內/.test(t) && /名詞/.test(t)) return mk('F3', { t: w, nset: broad });
      if (/名詞/.test(t)) return mk('F1', { t: w, vset: /形容詞|形容/.test(t) ? 'adj' : /動詞/.test(t) ? 'verb' : null, nset: broad });
      return null;
    }
    if (qs.length >= 2) {
      const [a, b] = qs;
      if (qs.length >= 3 || /任一|任何一個|其中一個/.test(t)) return qs.length <= 4 ? mk('F13', { ws: [...new Set(qs)] }) : null;
      if (/或|任一/.test(t) && !/比較|差/.test(t)) return mk('F5', { t1: a, t2: b });
      const r = t.match(/([0-9０-９一二兩三四五零])\s*(?:到|至|-|~)\s*([0-9０-９一二兩三四五零])\s*個/);
      if (r && /之間|中間/.test(t)) return mk('F12', { t1: a, t2: b, min: num(r[1]), max: num(r[2]) });
      const n = t.match(/(?:隔|相隔|距離)\s*([0-9０-９一二兩三四五零])\s*個/);
      if (n) return mk('F7', { t1: a, t2: b, n: num(n[1]) });
      if (new RegExp(`${a}」?\\s*(後面|之後)?\\s*(緊|直接)?接(著)?\\s*「?${b}`).test(t) && !/比較|差|不同/.test(t)) return mk('F4', { t: a, c: b });
    }
    return null;
  }
  const frameText = (f) => `我會查「${f.target}」${f.targetPos === 'adj' ? '（形容詞）' : f.targetPos === 'verb' ? '（動詞）' : ''}後面緊接的名詞。結果：「${f.target}＋名詞」的組合，依次數排序。`;

  /* 每個詞分開查詢，絕不合併成 (甲|乙) */
  const queries = (words) => words.map((w) => ({ word: w, simple: w, cqp: `[word="${w}"]` }));
  function slotQuery(word, c, win) {
    return win === 'right' ? `[word="${word}"] []{0,2} [word="${c}"]` : win === 'left' ? `[word="${c}"] []{0,2} [word="${word}"]` : `([word="${c}"] []{0,2} [word="${word}"]) | ([word="${word}"] []{0,2} [word="${c}"])`;
  }

  function checkQuery(q) {
    const e = [], load = [];
    if (/[“”‘’（）［］｛｝｜＆＝]/.test(q)) e.push('含全形符號，請改用半形');
    const bare = q.replace(/"[^"]*"/g, 'S');
    if ((q.match(/"/g) || []).length % 2) e.push('引號沒有成對');
    for (const [a, b] of ['[]', '()', '{}']) if (bare.split(a).length !== bare.split(b).length) e.push(`括號 ${a}${b} 沒有成對`);
    for (const m of bare.matchAll(/\[([^\]]*)\]/g)) {
      const s = m[1].trim();
      if (s && !/^!?\(*\s*(word|pos)\s*!?=\s*S(\s*%[cd]+)?\s*\)*(\s*[&|]\s*!?\(*\s*(word|pos)\s*!?=\s*S(\s*%[cd]+)?\s*\)*)*$/.test(s)) e.push('條件之間需要一個 & 或 |，且只能使用 word、pos');
    }
    for (const m of q.matchAll(/"([^"]*)"/g)) { try { new RegExp(m[1], 'u'); } catch { e.push(`「${m[1]}」不是完整的條件`); } if (/^\.[*+]$/.test(m[1])) load.push('會符合所有詞，範圍過大'); }
    if (/^\s*(\[\]\s*[*+]?\s*)+$/.test(q)) load.push('會符合所有詞，範圍過大');
    return { ok: !e.length && !load.length, errors: [...new Set(e)], load: [...new Set(load)] };
  }

  /* COCT 搭配詞下載檔（TSV） */
  function parseColloc(text) {
    const head = String(text).slice(0, 4000), h = head.match(/傳回\s*([\d,]+)\s*筆/) || head.match(/returned\s*([\d,]+)\s*matches/i);
    const n = (s) => +String(s).replace(/,/g, ''), rows = [];
    for (const ln of String(text).split(/\r?\n/)) {
      const p = ln.split('\t');
      if (p.length >= 7 && /^\d+$/.test(p[0].trim()) && p[1].trim() && isFinite(n(p[4]))) rows.push([p[1].trim(), n(p[4]), n(p[2])]);
    }
    /* 查詢詞：CQP 寫法取 word="…" 裡的詞，簡單查詢取引號內的詞；都不是中文詞就不判斷 */
    const ql = (head.match(/查詢[^\n]*/) || [''])[0], qm = ql.match(/word\s*=\s*"([\u3400-\u9fff]+)"/) || ql.match(/[“"「]([\u3400-\u9fff]+)[”"」]/), q = qm, total = new Map(rows.slice(0, 400).map((r) => [r[0], r[2]]));
    return { hits: h ? n(h[1]) : null, rows, word: q ? q[1].trim() : null, total };
  }
  /* 從下載檔判斷語料庫，使用者不必自己選：
     例句檔看網址裡的語料庫代號；頻率分析檔看開頭的「搜尋範圍共 N 詞次」；
     搭配詞檔用「全語料次數 × 傳回筆數 ÷ 期望次數」＝ 總詞數 ÷ 觀察範圍，觀察範圍應是 1 到 12 的整數。判斷不出就回傳 null */
  function corpusOf(text) {
    const s = String(text), head = s.slice(0, 6000), ids = Object.keys(CORPORA);
    const u = head.match(/cqpweb\/([a-z0-9_]+)\//); if (u) { const id = ids.find((k) => CORPORA[k].slug === u[1]); if (id) return id; }
    const r = head.match(/搜尋範圍共\s*([\d,]+)\s*詞次/) || head.match(/searched\s*([\d,]+)\s*words/i);
    if (r) { const n = +r[1].replace(/,/g, ''); const id = ids.find((k) => CORPORA[k].size === n); if (id) return id; }
    const h = head.match(/傳回\s*([\d,]+)\s*筆/) || head.match(/returned\s*([\d,]+)\s*matches/i); if (!h) return null;
    const hits = +h[1].replace(/,/g, '');
    for (const ln of s.split(/\r?\n/, 80)) {
      const p = ln.split('\t'); if (p.length < 7 || !/^\d+$/.test(p[0].trim())) continue;
      const tot = +String(p[2]).replace(/,/g, ''), ex = +String(p[3]).replace(/,/g, ''); if (!(tot > 0 && ex > 0)) continue;
      const per = tot * hits / ex; let best = null, gap = 0.08;
      for (const k of ids) { const w = CORPORA[k].size / per, d = Math.abs(w - Math.round(w)); if (w >= 0.9 && w <= 12.5 && d < gap) { best = k; gap = d; } }
      return best;
    }
    return null;
  }
  /* 例句檔（concordance）可能有幾十萬句、幾百 MB。逐行讀，隨機（固定種子，可重現）保留最多 cap 句，維持原來順序；
     total 是檔案裡的總句數。每詞最多 1000 句是本專案的規則 */
  function concSampler(cap = 1000, seed = 20261220) {
    let head = null, n = 0, s = seed >>> 0, slug = null; const keep = [];
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    return {
      add(ln) {
        if (!ln || !ln.trim()) return; if (head === null) { head = ln; return; }
        n++; if (!slug) { const m = ln.match(/cqpweb\/([a-z0-9_]+)\//); if (m) slug = m[1]; }
        if (keep.length < cap) keep.push([n, ln]); else { const j = Math.floor(rnd() * n); if (j < cap) keep[j] = [n, ln]; }
      },
      done() { keep.sort((a, b) => a[0] - b[0]); return { text: [head || '', ...keep.map((x) => x[1])].join('\n'), total: n, kept: keep.length, slug }; },
    };
  }
  /* COCT Frequency breakdown 下載檔：每列是一種「查詢詞＋名詞」組合與次數。欄位寫法依 CQPweb 常見格式，容許有無詞類標記、有無空格 */
  function parseBreakdown(text, target) {
    const s = String(text), head = s.slice(0, 4000), h = head.match(/傳回\s*([\d,]+)\s*筆/) || head.match(/returned\s*([\d,]+)\s*match/i);
    const num = (x) => +String(x).replace(/[,\s]/g, ''), strip = (x) => x.replace(/[\/_][A-Za-z][A-Za-z0-9]*(?=\s|$)/g, '').trim();
    const ql = (head.match(/查詢[^\n]*/) || head.match(/query[^\n]*/i) || [''])[0], qm = ql.match(/word\s*=\s*"([\u3400-\u9fff]+)"/);
    const colloc = parseColloc(s).rows.length > 0, lines = /Context before|Query item|Tagged query item/.test(head), m = new Map();
    if (lines) return { hits: null, rows: [], word: null, colloc, lines };
    for (const ln of s.split(/\r?\n/)) {
      const p = ln.split('\t').map((x) => x.trim()); if (p.length < 2) continue;
      const ti = p.findIndex((x) => /[\u3400-\u9fff]/.test(x) && !/傳回|查詢|語料庫|次數|百分比/.test(x)); if (ti < 0) continue;
      const ci = p.findIndex((x, j) => j > ti && /^[\d,]+$/.test(x)); if (ci < 0) continue;
      const toks = strip(p[ti]).split(/\s+/).filter(Boolean); if (!toks.length) continue;
      let w = toks.length > 1 ? (target && toks[0] === target ? toks.slice(1).join('') : toks[toks.length - 1]) : toks[0];
      if (!w || w === target) continue;
      m.set(w, (m.get(w) || 0) + num(p[ci]));
    }
    const rows = [...m].map(([w, freq]) => ({ w, freq })).sort((a, b) => b.freq - a.freq), sum = rows.reduce((a, r) => a + r.freq, 0);
    rows.forEach((r) => { r.pct = sum ? 100 * r.freq / sum : 0; });
    return { hits: h ? num(h[1]) : (sum || null), rows, word: qm ? qm[1] : null, colloc, lines };
  }
  /* 「某詞＋名詞」：讀入一或兩個詞的 Frequency breakdown 檔，只列組合與次數，不算搭配強度 */
  function fromBreakdown(words, code, texts) {
    const c = CORPORA[code];
    if (!c) throw new Error(`不認得的語料庫「${code}」。`);
    const lists = words.map((w, i) => {
      const r = parseBreakdown(texts[i], w);
      if (r.colloc) throw new Error(`「${w}」放的是搭配詞（Collocations）檔。這種查法請改在 COCT「選擇動作…」選「頻率分析」，再下載那一頁的檔案。`);
      if (r.lines) throw new Error(`「${w}」放的是例句檔。這種查法請改在 COCT「選擇動作…」選「頻率分析」，再下載那一頁的檔案。`);
      if (!r.rows.length) throw new Error(`讀不到「${w}」的組合與次數。請匯入 COCT「頻率分析」頁下載的文字檔全文。`);
      if (r.word && r.word !== w) throw new Error(`第 ${i + 1} 份檔案查的是「${r.word}」，不是「${w}」。請確認檔案沒有放錯。`);
      return { word: w, hits: r.hits, rows: r.rows };
    });
    return { mode: 'frame', words, source: 'COCT', queried: null, corpus: { code, ...c }, lists };
  }
  function fromPasted(words, corpusName, a, b, minFreq = 5) {
    const pa = parseColloc(a), pb = parseColloc(b);
    if (!pa.rows.length || !pb.rows.length) throw new Error('讀不到搭配詞資料。請貼上 COCT 搭配詞頁面下載的文字檔全文。');
    if (!pa.hits || !pb.hits) throw new Error('找不到「傳回 N 筆結果」這一行，請連同檔案開頭一起貼上。');
    [[pa, 0], [pb, 1]].forEach(([p, i]) => { if (p.word && /^[\u3400-\u9fff]+$/.test(p.word) && p.word !== words[i]) throw new Error(`第 ${i + 1} 份檔案查的是「${p.word}」，不是「${words[i]}」。請確認檔案沒有放錯。`); });
    const same = [...pa.total].filter(([w]) => pb.total.has(w)), diff = same.filter(([w, x]) => pb.total.get(w) !== x);
    if (same.length >= 5 && diff.length > same.length / 2) throw new Error('兩份檔案似乎來自不同的語料庫，不能放在一起比較。');
    const m = new Map();
    pa.rows.forEach(([w, x]) => m.set(w, [w, x, null])); pb.rows.forEach(([w, x]) => { const r = m.get(w) || [w, null, null]; r[2] = x; m.set(w, r); });
    return { words, source: 'COCT', queried: null, minFreq, corpus: CORPORA[corpusName] ? { code: corpusName, ...CORPORA[corpusName] } : null, corpora: [{ id: 'user', name: CORPORA[corpusName] ? CORPORA[corpusName].name : corpusName, hits: [pa.hits, pb.hits], perMillion: null, pos: null, win: { both: [...m.values()] } }] };
  }

  /* 一個或兩個語料庫（書面語在前、口語在後）的搭配詞檔；兩個都有時，analyse 會加做語體比較 */
  function fromCollocSets(words, sets, minFreq = 5) {
    if (!sets.length) throw new Error('沒有可以分析的搭配詞檔。');
    const cs = sets.map(({ code, a, b }) => {
      const C = CORPORA[code]; if (!C) throw new Error(`不認得的語料庫「${code}」。`);
      const c = fromPasted(words, code, a, b, minFreq).corpora[0];
      return { ...c, id: C.slug, name: C.name, perMillion: c.hits.map((h) => (1e6 * h) / C.size) };
    });
    return { words, source: 'COCT', queried: null, minFreq, user: true, corpus: { code: sets[0].code, ...CORPORA[sets[0].code] }, parts: sets.map((x) => ({ code: x.code, ...CORPORA[x.code] })), corpora: mergeCorpora(cs) };
  }
  /* 書面語與口語不分開分析（使用者 2026-12-23）：兩個語料庫的次數相加成一組，一起歸納兩個詞的差異；例句另外標語體。
     某詞在一個語料庫未達最低頻次（null）時只加已知的次數，兩邊都未達才保留 null。 */
  function mergeCorpora(cs) {
    if (cs.length < 2) return cs;
    const win = {};
    for (const k of [...new Set(cs.flatMap((c) => Object.keys(c.win || {})))]) {
      const m = new Map();
      for (const c of cs) for (const [w, x, y] of (c.win[k] || [])) { const r = m.get(w) || [w, null, null]; if (x != null) r[1] = (r[1] || 0) + x; if (y != null) r[2] = (r[2] || 0) + y; m.set(w, r); }
      win[k] = [...m.values()];
    }
    const hits = [0, 1].map((i) => cs.reduce((a, c) => a + c.hits[i], 0)), size = cs.reduce((a, c) => a + ((Object.values(CORPORA).find((k) => k.slug === c.id) || {}).size || 0), 0);
    const pos = cs.every((c) => c.pos) ? [0, 1].map((i) => { const o = {}; cs.forEach((c) => Object.entries(c.pos[i]).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; })); return o; }) : null;
    return [{ id: 'merged', name: 'COCT 書面語＋口語', hits, perMillion: size ? hits.map((h) => (1e6 * h) / size) : null, pos, win, parts: cs.map((c) => ({ id: c.id, name: c.name, hits: c.hits })) }];
  }

  const G = (a, A, b, B) => { const N = A + B, t = a + b, f = (o, e) => (o > 0 ? o * Math.log(o / e) : 0); return 2 * (f(a, t * A / N) + f(b, t * B / N) + f(A - a, (N - t) * A / N) + f(B - b, (N - t) * B / N)); };
  /* 未列出＝少於最低頻次；保守地以「最低頻次減 1」計算，不當成 0 */
  function measure(c, win, w, minFreq) {
    const r = (c.win[win] || c.win.both || []).find((x) => x[0] === w); if (!r) return null;
    const cap = minFreq - 1, obs = [r[1], r[2]], v = obs.map((x) => x ?? cap), H = c.hits;
    return { w, corpus: c.name, obs, rate: v.map((x, i) => 1000 * x / H[i]), lr: Math.log2((v[0] / H[0]) / (v[1] / H[1])), g2: G(Math.min(v[0], H[0]), H[0], Math.min(v[1], H[1]), H[1]) };
  }
  const FLOOR = 5; /* 每 1,000 次至少一個詞達 5 次，才值得學生觀察 */
  const strong = (m, lr = 1) => m && Math.max(...m.rate) >= FLOOR && m.g2 >= 15.13 && Math.abs(m.lr) >= lr && Math.max(...m.obs.map((x) => x || 0)) >= 20;
  const r1 = (x) => (x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(2));

  function analyse(d, opt = {}) {
    const [A, B] = d.words, tb = opt.tbcl || new Map(), gr = opt.grammar || {}, max = opt.level || 7, cs = d.corpora, main = cs[0], out = [];
    const lv = (w) => tb.get(w) || null;
    /* 詞表不用來刪證據，只分工：已學（不超過學生級別）、下一級（這次要學）、更難（關鍵才放，附解釋）、詞表沒有（教師確認） */
    const isVs = main.pos ? main.pos.every((p) => { const t = Object.values(p).reduce((a, b) => a + b, 0); return ((p.VH || 0) + (p.VK || 0) + (p.VHC || 0) + (p.VJ || 0)) / t > .5; }) : null;
    const unit = (w) => (gr[w] ? Math.min(gr[w].level, lv(w) || 9) : lv(w)), tier = (w) => tierOf(unit(w), max), word = (w, side) => ({ w, level: unit(w), tier: tier(w), side });
    const points = (ws) => { const seen = new Set(); return ws.map((w) => gr[w]).filter((x) => x && x.level <= max && !seen.has(x.id) && seen.add(x.id)).filter((x) => !x.vs || isVs !== false).map((x) => ({ ...x, unsure: !!x.vs && isVs === null })).sort((a, b) => a.level - b.level); };
    const say = (m) => `${m.corpus}每 1,000 次中，「${m.w}」在「${A}」附近出現${m.obs[0] == null ? '不到 ' : '約 '}${r1(m.rate[0])} 次，在「${B}」附近${m.obs[1] == null ? '不到 ' : '約 '}${r1(m.rate[1])} 次`;
    const bars = (ms) => ms.map((m) => ({ label: `${m.corpus}｜${m.w}`, v: m.rate, less: m.obs.map((x) => x == null) }));

    /* 一、功能位置的差異 */
    for (const k in LEX) {
      const L = LEX[k];
      const c = L.words.filter((w) => !d.words.includes(w)).map((w) => ({ w, ms: cs.map((x) => measure(x, L.win, w, d.minFreq)).filter(Boolean) })).filter((x) => x.ms.some((m) => strong(m)));
      if (!c.length) continue;
      c.sort((x, y) => Math.max(...y.ms.map((m) => m.g2)) - Math.max(...x.ms.map((m) => m.g2)));
      const easy = c.filter((x) => !['hard', 'ask'].includes(tier(x.w))); if (!easy.length) continue; /* 觀察詞都超過學生級別（例如第 3 級看「令」），這一題先不出 */
      const top = easy.slice(0, 3), skip = c.filter((x) => !top.includes(x)).slice(0, 6).map((x) => word(x.w)), ms = top.flatMap((x) => x.ms), st = ms.filter((m) => strong(m));
      const flip = top.filter((x) => x.ms.length > 1 && x.ms.every((m) => Math.abs(m.lr) > .3) && Math.sign(x.ms[0].lr) !== Math.sign(x.ms[1].lr)).map((x) => x.w);
      const names = top.map((x) => `「${x.w}」`).join('、'), right = L.win === 'right', w0 = top[0].w;
      out.push({
        id: 'slot-' + k, type: '前後成分', grammar: points(top.map((x) => x.w)), words: top.map((x) => word(x.w)), skip, title: `${L.label}：${names}`, stitle: `${right ? '後面' : '前面'}的${names}`, score: st[0].g2, bars: bars(ms), unit: '每用 1,000 次，附近有幾次',
        look: [A, B].map((x) => ({ word: x, q: slotQuery(x, w0, main.win[L.win] ? L.win : 'both') })),
        ask: {
          see: `看一看句子。「${A}」和「${B}」${right ? '後面' : '前面'}常常是什麼詞？把它們找出來。`,
          compare: `哪一個詞後面（或前面）常接的詞比較多？找出來的詞一樣嗎？`,
          infer: { de: `${names}後面是什麼？是人、東西，還是做一件事？兩個詞一樣嗎？`,
            comp: `加上${names}以後，意思有什麼不同？為什麼有一個詞比較常這樣說？`,
            neg: `這些句子說的是「沒做」「不是」，還是「不要做」？兩個詞一樣嗎？`,
            cause: `${names}前面是誰，或是什麼事？後面的人怎麼了？兩個詞一樣嗎？`,
            degree: `沒有${names}，句子還能說嗎？意思有什麼不同？兩個詞一樣嗎？`,
            feel: `這是說話的人自己覺得，還是別人看到的？兩個詞一樣嗎？` }[k],
          test: `找一個和你的想法不一樣的句子。你的想法要改嗎？怎麼改？`,
        },
        teach: st.slice(0, 4).map(say),
        care: ['數字是前後三個詞以內的共同出現次數，不等於兩個詞緊鄰。請用例句確認。'].concat(flip.length ? [`「${flip.join('」「')}」在書面語和口語的方向不同，不宜合併說明。`] : []),
      });
    }

    /* 代名詞、量詞、方位與時間名詞不算虛詞，不放進這一組 */
    const NOTFN = new Set('我 你 妳 他 她 它 您 我們 你們 他們 她們 咱們 大家 自己 人 一 一個 個 位 種 些 次 兩 大 小 時 時候 中 上 下 裡 這 那 這個 那個 這些 那些 這種 一種 一點 說 想 心 去 來 到 要 有'.split(' '));
    /* 一之二、虛詞：被濾除的功能詞（被、還、了、卻……）若明顯偏向一個詞，也是重要線索（例：被認為、還以為）。
       不限詞類，任何一組詞都適用；上面固定位置已列的詞不重複 */
    for (const c of cs) {
      const fn = (c.win.both || []).filter((r) => GRAM.has(r[0]) && !NOTFN.has(r[0]) && !ALL.has(r[0]) && !d.words.includes(r[0])).map((r) => measure(c, 'both', r[0], d.minFreq)).filter((m) => strong(m));
      const side = [1, -1].map((g) => fn.filter((m) => m.lr * g > 0).sort((x, y) => y.g2 - x.g2).slice(0, 3)), ms = [...side[0], ...side[1]];
      if (!ms.length) continue;
      const names = ms.map((m) => `「${m.w}」`).join('、'), w0 = ms[0].w;
      out.push({
        id: 'func-' + c.id, type: '虛詞搭配', grammar: points(ms.map((m) => m.w)), words: ms.map((m) => word(m.w)), skip: [], title: `${c.name}：常一起出現的虛詞 ${names}`, stitle: `附近的${names}`, score: ms[0].g2, bars: bars(ms), unit: '每用 1,000 次，附近有幾次',
        look: [A, B].map((x) => ({ word: x, q: slotQuery(x, w0, 'both') })),
        ask: {
          see: `看一看句子。「${A}」和「${B}」附近有沒有${names}？把它們畫出來。`,
          compare: `哪一個詞比較常和${names}一起用？從哪幾句看出來的？`,
          infer: `${names}在句子裡做什麼？加上它，意思有什麼不同？兩個詞一樣嗎？`,
          test: `找一個和你的想法不一樣的句子。你的想法要改嗎？怎麼改？`,
        },
        teach: ms.slice(0, 4).map(say),
        care: ['虛詞很常見，數字是前後三個詞以內的共同出現，可能跨越句子結構。請用例句確認它真的和目標詞有關（例如「被認為」是一個結構，「了」可能屬於後面的子句）。'],
      });
    }

    /* 二、詞類 */
    if (main.pos) {
      const tot = cs.map((c) => c.pos.map((p) => Object.values(p).reduce((s, x) => s + x, 0))), tags = new Set(cs.flatMap((c) => c.pos.flatMap(Object.keys)));
      const rows = [...tags].map((t) => ({ t, v: cs.map((c, i) => c.pos.map((p, j) => 100 * (p[t] || 0) / tot[i][j])) })).filter((x) => x.v.some((v) => Math.abs(v[0] - v[1]) >= 3) && POS[x.t]);
      if (rows.length) out.push({
        id: 'pos', type: '詞類分佈', grammar: rows.some((x) => x.t === 'VH' || x.t === 'VK') ? points(['的']) : [], words: [], skip: [], title: '兩個詞在句子裡的身分不同', stitle: '兩個詞在句子裡怎麼用', score: 45000, unit: '每用 100 次，有幾次這樣用',
        bars: rows.flatMap((x) => cs.map((c, i) => ({ label: `${c.name}｜${POS[x.t][1]}`, tag: x.t, v: x.v[i], less: [0, 0], pct: 1 }))),
        look: [A, B].flatMap((w) => rows.filter((x) => x.v[0][[A, B].indexOf(w)] >= 1).slice(0, 2).map((x) => ({ word: w, q: `[word="${w}" & pos="${x.t}"]` }))),
        ask: {
          see: `看一看句子。「${A}」和「${B}」前面有什麼？後面有什麼？`,
          compare: `這些句子可以分幾種？哪一種兩個詞都有？哪一種有一個詞比較多？`,
          infer: `這個詞說的是人怎麼樣，還是一個可以得到、可以找的東西？請用句子說一說。`,
          test: `把兩個詞換一換。哪些句子還可以說？哪些不可以？再找幾個句子看看。`,
        },
        teach: rows.map((x) => `${POS[x.t][0]}（${x.t}）：${cs.map((c, i) => `${c.name}「${A}」${x.v[i][0].toFixed(1)}%、「${B}」${x.v[i][1].toFixed(1)}%`).join('；')}`),
        care: ['詞類是自動標記，沒有逐筆人工校正。VH 與 VK 的差別常來自詞典設定，應以例句確認實際用法。'],
      });
    }

    /* 三、各自常見的夥伴：讓學生自己分類 */
    const raw = (c) => (c.win.both || []).filter((r) => !isPunct(r[0]) && !GRAM.has(r[0]) && !ALL.has(r[0]) && !d.words.some((w) => r[0].includes(w))).map((r) => measure(c, 'both', r[0], d.minFreq));
    const content = (c) => raw(c).filter((m) => lv(m.w) !== null);
    for (const c of cs) {
      /* 較難的詞只有排在該詞前四名（關鍵證據）才放進學習單 */
      const all = raw(c).filter((m) => strong(m)), rank = [1, -1].map((g) => all.filter((m) => m.lr * g > 0 && lv(m.w) !== null).sort((x, y) => y.g2 - x.g2));
      const good = rank.map((x) => x.filter((m, i) => lv(m.w) <= max + 1 || i < 4)), [pa, pb] = good.map((x) => x.slice(0, 8));
      const skip = [...rank.flatMap((x, i) => x.slice(0, 8).filter((m) => !good[i].includes(m)).map((m) => word(m.w, i))), ...[1, -1].flatMap((g, i) => all.filter((m) => m.lr * g > 0 && lv(m.w) === null).sort((x, y) => y.g2 - x.g2).slice(0, 4).map((m) => ({ w: m.w, level: null, tier: 'ask', side: i })))];
      if (pa.length < 3 || pb.length < 3) continue;
      out.push({
        id: 'partners-' + c.id, type: '高頻搭配', grammar: points([...pa, ...pb].map((m) => m.w)), words: [pa, pb].flatMap((x, i) => x.map((m) => ({ w: m.w, level: lv(m.w), tier: tierOf(lv(m.w), max), side: i }))), skip, title: `${c.name}：各自常和哪些詞在一起`, stitle: cs.length > 1 ? `${c.name}：常常一起用的詞` : '兩個詞旁邊常常有哪些詞', score: 5e4 - out.length, hold: (good.flatMap((x) => x.filter((m) => lv(m.w) <= max).filter((m) => !pa.includes(m) && !pb.includes(m)).slice(0, 2)).map((m) => ({ w: m.w, corpus: m.corpus, v: m.rate, less: m.obs.map((o) => o == null) }))), groups: [pa, pb].map((x, i) => ({ word: d.words[i], items: x.map((m) => ({ w: m.w, level: lv(m.w), n: m.obs[i] })) })),
        look: [[A, pa[0].w], [B, pb[0].w]].map(([x, y]) => ({ word: x, q: slotQuery(x, y, 'both') })),
        ask: {
          see: `讀一讀兩個詞的句子，看看它們旁邊常有哪些詞。不懂的詞，可以點一下。`,
          compare: `哪些詞可以放在一起？為什麼？兩邊有什麼不同？`,
          infer: `什麼時候用「${A}」？什麼時候用「${B}」？請用「因為……，所以……」說一說。`,
          test: `從「${B}」那邊選一個詞，和「${A}」放在一起。你找得到這樣的句子嗎？找不到，就是不能說嗎？`,
        },
        teach: [pa, pb].map((x, i) => `「${d.words[i]}」較突出：${x.map((m) => `${m.w}（${m.obs[i].toLocaleString()} 次）`).join('、')}`),
        care: c.id === 'da_spoken' ? ['口語語料含節目內容，開場、訪談等固定說法可能偏多。'] : ['這裡只比較兩個詞的差異；兩個詞都常搭配的詞，列在「共同搭配」。'],
      });
    }

    /* 四、兩個詞都可以：近義之處 */
    const both = cs.flatMap((c) => [...content(c), ...['feel', 'cause', 'degree'].flatMap((k) => LEX[k].words.filter((w) => !d.words.includes(w)).map((w) => measure(c, LEX[k].win, w, d.minFreq)).filter(Boolean))]).filter((m) => tier(m.w) === 'known' && m.obs.every((x) => x >= 20) && Math.abs(m.lr) < .9).sort((x, y) => Math.min(...y.rate) - Math.min(...x.rate)).filter((m, i, a) => a.findIndex((z) => z.w === m.w) === i).slice(0, 3);
    if (both.length) out.push({
      id: 'shared', type: '共同搭配', grammar: points(both.map((m) => m.w)), words: both.map((m) => word(m.w)), skip: [], stitle: '哪些詞跟兩個詞都一起用？', title: `兩個詞都常見：${[...new Set(both.map((m) => `「${m.w}」`))].join('、')}`, score: 4e4, bars: bars(both), unit: '每用 1,000 次，附近有幾次',
      look: [A, B].map((x) => ({ word: x, q: slotQuery(x, both[0].w, 'left') })),
      ask: {
        see: `找一找，哪些詞跟兩個詞都一起用？每個詞找兩個句子，寫下來。`,
        compare: `把「${A}」和「${B}」換一換。哪些句子還可以說？`,
        infer: `都可以說的時候，意思一樣嗎？有什麼不同？`,
        test: `問兩位同學。他們的想法和你一樣嗎？不一樣的話，再找幾個句子。`,
      },
      teach: both.map(say), care: ['兩個詞都常見，只表示都能和這些詞一起用，不表示意思相同。'],
    });

    /* 五、書面語與口語 */
    if (cs.length > 1 && main.perMillion) {
      const x = cs[0], y = cs[1];
      const only = content(y).filter((m) => strong(m) && tier(m.w) === 'known').map((m) => ({ m, o: measure(x, 'both', m.w, d.minFreq), i: m.lr > 0 ? 0 : 1 })).filter((z) => !z.o || z.m.rate[z.i] / Math.max(z.o.rate[z.i], .01) >= 4).sort((p, q) => q.m.g2 - p.m.g2).slice(0, 4);
      out.push({
        id: 'register', type: '語體分佈', grammar: [], words: [], skip: [], title: '在文章裡和說話時，一樣常見嗎', stitle: '寫和說話的時候，一樣常用嗎', score: 3e4, unit: '每 100 萬個詞裡有幾次',
        bars: cs.map((c) => ({ label: c.name, v: c.perMillion, less: [0, 0] })),
        look: only.slice(0, 2).map((z) => ({ word: d.words[z.i], q: slotQuery(d.words[z.i], z.m.w, 'both') })),
        ask: {
          see: `看一看寫的句子和說的句子。兩個詞在哪一類句子裡比較多？`,
          compare: `在寫的句子和說的句子裡，哪一個詞用得比較多？你是怎麼看出來的？`,
          infer: `大家都這樣說，還是有一些時候才這樣說？你怎麼知道？`,
          test: `朋友聊天的時候，也會這樣嗎？你還想找什麼句子？`,
        },
        teach: cs.map((c) => `${c.name}每 100 萬詞：「${A}」${c.perMillion[0].toFixed(1)} 次，「${B}」${c.perMillion[1].toFixed(1)} 次`).concat(only.length ? [`口語明顯較多：${only.map((z) => `${d.words[z.i]}＋${z.m.w}（${z.m.obs[z.i]} 次）`).join('、')}`] : []),
        care: ['口語語料的來源會影響結果。這一題的目的，是讓學生判斷證據能說到哪裡。'],
      });
    }
    return out.sort((a, b) => b.score - a.score).map((p, i) => ({ ...p, n: i + 1 }));
  }

  /* DDL 鷹架：新詞只列超過學生級別而且教師已有解釋的詞；句型不超過學生級別 */
  function scaffold(d, p, opt = {}) {
    const tb = opt.tbcl || new Map(), max = opt.level || 7, fr = (opt.grammar || {}).frames || [], gl = p.gl || opt.gloss || {};
    const ws = (p.words || []).filter((x) => x.tier !== 'known' && x.tier !== 'drop').filter((x, i, a) => a.findIndex((y) => y.w === x.w) === i);
    return {
      words: ws.map((x) => ({ w: x.w, py: ((tb.pinyin && tb.pinyin.get(x.w)) || '').split(/\s+\(/)[0], g: gl[x.w] || '', l1: (opt.l1 || {})[x.w] || null })), use: p.groups ? (p.words || []).filter((x) => x.tier === 'target').map((x) => ({ w: x.w, side: x.side })) : [], grammar: p.grammar,
      frames: STEPS.flatMap(([k, , n]) => fr.filter((f) => f.step === k && f.level <= max && (d.words.length > 1 || !/乙/.test(f.text))).sort((a, b) => b.level - a.level).slice(0, 2).map((f) => ({ ...f, stepName: n, text: f.text.replace(/甲/g, d.words[0]).replace(/乙/g, d.words[1]) }))),
    };
  }
  /* 用詞表檢查文字：切成詞表裡的詞，列出超過學生級別的詞與詞表沒有的字 */
  const tierOf = (l, max) => (l == null ? 'ask' : l <= max ? 'known' : l === max + 1 && max < 7 ? 'target' : 'hard');
  /* 詞表沒收、或詞表收的是另一個意思的基本詞（例如助詞「著」：詞表的「著」是動詞、第 6 級） */
  const PLAIN = { 後面: 1, 上面: 1, 下面: 1, 裡面: 1, 左邊: 1, 哪些: 1, 這些: 1, 那些: 1, 兩個: 1, 這個: 1, 那個: 1, 一個: 1, 了: 1, 著: 1, 第: 1, 不要: 1, 是不是: 1, 一看: 1, 一說: 1, 一換: 3, 這樣: 2, 怎麼了: 1, 幾種: 2, 看看: 1, 想想: 1, 試試: 2, 書面語: 0, 口語: 0, 紅色: 2, 藍色: 2, 新詞: 3, 每個: 1, 一些: 1, 句子: 1, 裡: 1 };
  /* 切成詞表裡的詞，依原文順序傳回 [詞, 級別]；詞表沒有的字，級別是 null */
  function cutTB(text, opt, skip = []) {
    const tb = opt.tbcl || new Map(), res = [];
    for (const run of String(text).replace(/「[^」]*」/g, opt.quoted ? (x) => x.slice(1, -1) : '｜').match(/[\u3400-\u9fff]+/g) || []) {
      const n = run.length, best = [[0, null]], part = []; const L = (w) => (skip.includes(w) ? 0 : w in PLAIN ? PLAIN[w] : tb.get(w));
      for (let i = 1; i <= n; i++) { best[i] = [best[i - 1][0] + 4, i - 1, run[i - 1], null]; for (let k = 1; k <= Math.min(7, i); k++) { const w = run.slice(i - k, i), l = L(w); if (l == null) continue; const c = best[i - k][0] + 1 + l * .02; if (c < best[i][0]) best[i] = [c, i - k, w, l]; } }
      for (let i = n; i > 0; i = best[i][1]) part.unshift([best[i][2], best[i][3]]);
      res.push(...part);
    }
    return res;
  }
  function over(text, opt, skip = []) {
    const max = opt.level || 7, ws = cutTB(text, opt, skip), out = new Map(), miss = new Set();
    for (const [w, l] of ws) { if (l == null) miss.add(w); else if (l > max) out.set(w, l); }
    return { over: [...out].map(([w, level]) => ({ w, level })), miss: [...miss] };
  }
  /* 看得懂的比例（估計）：級別以內的詞數 ÷ 全句詞數。重複的詞每次都算；目標詞算看得懂；詞表沒有的詞算不在級別以內。
     無條件捨去，有一個難詞就不會顯示 100%。只給教師看 */
  function cover(text, opt, skip = []) {
    const max = opt.level || 7, ws = cutTB(String(text).replace(/〔…〕/g, '，'), { ...opt, quoted: 1 }, skip), ok = ws.filter(([, l]) => l != null && l <= max).length;
    return { n: ws.length, ok, pct: ws.length ? Math.floor(100 * ok / ws.length) : null };
  }
  /* 給學生的回饋：預測題的答案來自語料比率；差距不明顯的不出題 */
  /* 一個詞在兩個目標詞附近的出現比率（每次）；統計裡沒有就回傳 null */
  function rateOf(d, w) {
    const n = [0, 0], h = [0, 0]; let hit = false;
    for (const c of d.corpora || []) { const r = ((c.win && c.win.both) || []).find((x) => x[0] === w); [0, 1].forEach((i) => { h[i] += c.hits[i] || 0; if (r && r[i + 1] != null) { n[i] += r[i + 1]; hit = true; } }); }
    return hit && h[0] && h[1] ? [n[0] / h[0], n[1] / h[1]] : null;
  }
  /* 詞彙差異的猜一猜：觀察詞各偏向哪一個目標詞，以語料統計為準；兩邊各取兩個，順序打散，不能靠位置猜 */
  function quizDiff(d, p) {
    const [A, B] = d.words, seen = new Set(), LR = (w) => { const r = rateOf(d, w); return r ? Math.log2((r[0] || 1e-6) / (r[1] || 1e-6)) : null; };
    /* 兩邊差不多的詞不拿來猜，免得答案和這一點的重點不合 */
    const all = (p.words || []).filter((x) => x.side != null && !seen.has(x.w) && seen.add(x.w) && !(Math.abs(LR(x.w) ?? 9) < .6));
    return [0, 1].flatMap((i) => all.filter((x) => x.side === i).slice(0, 2)).sort((x, y) => x.w.codePointAt(0) - y.w.codePointAt(0)).map((x) => {
      const r = rateOf(d, x.w), lr = LR(x.w), a = lr == null ? x.side : lr > 0 ? 0 : 1, f = (i) => r1(1000 * r[i]);
      return { w: x.w, q: `你覺得哪一個詞比較常和「${x.w}」一起用？`, a, n: '', why: r ? `每用 1,000 次，「${x.w}」在「${A}」附近約 ${f(0)} 次，在「${B}」附近約 ${f(1)} 次。` : '統計裡沒有這個詞的次數，答案依差異說明的例子。' };
    });
  }
  /* 沒有觀察詞可以猜時，拿觀察句挖空：每個詞一句，猜原句用哪一個詞 */
  function quizCloze(d, lines) {
    const [A, B] = d.words; if (!B) return [];
    return [A, B].map((w, i) => { const l = lines.filter((x) => x.t.split(w).length === 2 && !x.t.includes(i ? A : B)).sort((x, y) => x.t.length - y.t.length)[0]; return l && { w: '', q: `你覺得空格裡會用哪一個詞？${l.t.replace(w, '＿＿')}`, a: i, s: 1, why: `原句用「${w}」。` }; }).filter(Boolean);
  }
  const quizOf = (d, p, lines) => { const q = p.type === '詞彙差異' ? quizDiff(d, p) : quiz(d, p); return q.length ? q : quizCloze(d, lines); };
  function quiz(d, p) {
    const src = p.hold && p.hold.length ? p.hold : (p.bars || []).map((b) => ({ w: b.label.split('｜')[1] || '', corpus: b.label.split('｜')[0], v: b.v, less: b.less, pct: b.pct }));
    const seen = new Set(), out = [];
    for (const x of src) {
      const k = x.w + x.corpus, lr = Math.log2((x.v[0] || .01) / (x.v[1] || .01)), a = lr >= 1 ? 0 : lr <= -1 ? 1 : Math.abs(lr) < .6 ? 2 : -1; if (a < 0 || seen.has(k)) continue; seen.add(k);
      const f = (i) => `${x.less[i] ? '不到' : '大概'} ${x.pct ? x.v[i].toFixed(1) : r1(x.v[i])} 次`;
      out.push({ w: x.w, n: `${x.corpus}${p.type === '語體分佈' ? '' : `的「${x.w}」`}：「${d.words[0]}」${f(0)}，「${d.words[1]}」${f(1)}`, q: p.type === '語體分佈' ? `在${x.corpus}裡，哪一個詞比較常用？` : x.pct ? `你覺得哪一個詞比較常這樣用：${x.w}？` : `你覺得哪一個詞比較常和「${x.w}」一起用？`, a,
        why: `${x.corpus}：「${d.words[0]}」${f(0)}，「${d.words[1]}」${f(1)}（${x.pct ? '每用 100 次' : p.type === '語體分佈' ? '每 100 萬個詞裡' : '每用 1,000 次'}）。` });
      if (out.length >= (p.hold && p.hold.length ? 4 : 3)) break;
    }
    return out;
  }
  function feedback(d, p) {
    const [A, B] = d.words, end = '這是說哪一個比較常用，不是說另一個一定不對。';
    if (p.groups) return `「${A}」比較常和${p.groups[0].items.slice(0, 5).map((x) => `「${x.w}」`).join('')}一起用；「${B}」比較常和${p.groups[1].items.slice(0, 5).map((x) => `「${x.w}」`).join('')}一起用。你分的和別人不一樣也可以，請用句子說一說為什麼。`;
    if (p.type === '共同搭配') return `這些詞和「${A}」「${B}」都常一起用，所以只看這些詞，不知道兩個詞有什麼不同。請再看一看整個句子的意思。`;
    const t = quiz(d, p).filter((x) => x.a < 2).map((x) => x.n); if (p.type === '語體分佈' && !t.length) return '寫和說話的時候，兩個詞的多少差不多。所以要再看一看，它們常和什麼詞一起用。'; return (t.length ? `${t.join('；')}。` : '') + end;
  }
  /* 教師核對：rev[id] = { st:'ok'|'no', src, ask:{see..}, drop:[語法點 id], keep:[...], note } */
  const sign = (p) => (p.sig || p.title) + '|' + Object.values(p.ask).join('|');
  const status = (p, rev) => { const r = rev[p.id]; return !r || !r.st ? 'todo' : r.src !== sign(p) ? 'stale' : r.st; };
  /* 教師可改每個詞的用途與解釋；選「不放」的詞從學生的兩組詞中拿掉 */
  function fitWords(p, r, gloss = {}) {
    const ws = [...(p.words || []), ...(p.skip || []).filter((x) => r.tier && r.tier[x.w] && r.tier[x.w] !== 'drop')].map((x) => ({ ...x, tier: (r.tier && r.tier[x.w]) || x.tier })), drop = new Set(ws.filter((x) => x.tier === 'drop').map((x) => x.w)), gl = {};
    ws.forEach((x) => { const g = r.gl && x.w in r.gl ? r.gl[x.w] : gloss[x.w]; if (g && g.trim()) gl[x.w] = g.trim(); });
    return { words: ws, gl, ...(p.groups ? { groups: p.groups.map((g, i) => ({ ...g, items: [...g.items, ...ws.filter((x) => x.side === i && !p.words.some((y) => y.w === x.w && y.side === i)).map((x) => ({ w: x.w }))].filter((x) => !drop.has(x.w)) })) } : {}) };
  }
  function merged(p, rev, gloss) { const r = rev[p.id] || {}, ok = r.src === undefined || r.src === sign(p); return { ...p, ask: { ...p.ask, ...(ok ? r.ask : {}) }, fb: ok && r.fb ? r.fb : undefined, lines: r.lines || '', test: r.test || '', n: +r.n || null, ...fitWords(p, r, gloss), grammar: p.grammar.filter((x) => (r.gram && x.id in r.gram ? r.gram[x.id] : !x.unsure)), note: r.note || '' }; }
  /* 例句檢查：把舊版學習單的五類問題（Q2、Q4、Q7、Q11、Q12）變成自動提醒，由教師判斷 */
  /* 每句後面可標語體：〔書面語〕或〔口語〕。檢查句子時不算標籤 */
  const TAG = /\s*〔(書面語|口語)〕\s*$/;
  const tagged = (t) => { const m = String(t).match(TAG); return { t: String(t).replace(TAG, '').trim(), reg: m ? (m[1] === '口語' ? '口' : '書') : '' }; };
  const tagLine = (t, reg) => t + (reg === '口' ? '〔口語〕' : reg === '書' ? '〔書面語〕' : '');
  const splitTagged = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean).map(tagged).filter((x) => x.t);
  const splitLines = (t) => splitTagged(t).map((x) => x.t);
  const keyWords = (p) => (/^(slot|func)-/.test(p.id) ?(p.words || []).map((x) => x.w) : []);
  /* COCT 例句檔（選擇動作「下載…」）：每列有前文、查詢詞、後文，詞與詞之間以空格隔開。
     接回原句時只去掉分詞空格（英數詞之間保留空格），不改字；前後只取到句子邊界，切不到邊界處標〔…〕 */
  const joinToks = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).reduce((a, x) => a + (a && /[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(x) ? ' ' : '') + x, '');
  function sentenceOf(before, item, after) {
    let b = joinToks(before), a = joinToks(after), pre = '', post = '';
    const bi = Math.max(...[...'。！？!?；;'].map((c) => b.lastIndexOf(c)));
    if (bi >= 0) b = b.slice(bi + 1).replace(/^[」』）)”’]+/, ''); else if (b) pre = '〔…〕';
    const am = a.match(/^[^。！？!?；;]*[。！？!?；;][」』）)”’]*/);
    if (am) a = am[0]; else if (a) post = '〔…〕';
    return pre + b + joinToks(item) + a + post;
  }
  /* 詞類標記（「詞_標記」以空白分隔）：切成 [詞, 標記]，前後文只留與目標詞同一句的部分（規則同 sentenceOf）；沒有標記時回傳 null */
  const tagToks = (x) => { const ws = String(x || '').trim().split(/\s+/).filter(Boolean); if (ws.some((w) => w.lastIndexOf('_') <= 0)) return null; return ws.map((w) => { const i = w.lastIndexOf('_'); return [w.slice(0, i), w.slice(i + 1)]; }); };
  const END = /^[。！？!?；;]$/, CLOSE = /^[」』）)”’]+$/;
  function tagSent(b, q, a) {
    const B = tagToks(b), Q = tagToks(q), A = tagToks(a); if (!Q || !Q.length || !B || !A) return null;
    let i = B.length - 1; while (i >= 0 && !END.test(B[i][0])) i--; let bb = B.slice(i + 1); while (bb.length && CLOSE.test(bb[0][0])) bb = bb.slice(1);
    let j = A.findIndex((x) => END.test(x[0])), aa = A; if (j >= 0) { j++; while (j < A.length && CLOSE.test(A[j][0])) j++; aa = A.slice(0, j); }
    return { b: bb, q: Q, a: aa };
  }
  function parseConcordance(text) {
    const ls = String(text).split(/\r?\n/), h = (ls[0] || '').split('\t').map((x) => x.trim());
    const ib = h.indexOf('Context before'), iq = h.indexOf('Query item'), ia = h.indexOf('Context after'), it = h.indexOf('Text ID');
    const tb = h.indexOf('Tagged context before'), tq = h.indexOf('Tagged query item'), ta = h.indexOf('Tagged context after');
    if (iq < 0 || ib < 0 || ia < 0) return { rows: [], word: null };
    const rows = [], seen = new Set(), freq = new Map();
    for (const ln of ls.slice(1)) {
      const p = ln.split('\t'); if (p.length <= Math.max(ib, iq, ia)) continue;
      const item = joinToks(p[iq]), t = sentenceOf(p[ib], p[iq], p[ia]); if (!item || seen.has(t)) continue;
      seen.add(t); const w0 = String(p[iq]).trim().split(/\s+/)[0]; freq.set(w0, (freq.get(w0) || 0) + 1);
      rows.push({ t, item, text: it >= 0 ? String(p[it]).trim() : '', tok: tq >= 0 && tb >= 0 && ta >= 0 ? tagSent(p[tb], p[tq], p[ta]) : null });
    }
    const word = [...freq].sort((x, y) => y[1] - x[1])[0];
    return { rows, word: word ? word[0] : null };
  }
  /* AI 挑句前先在本機縮小範圍：每題、每個詞只留含觀察詞、只含一次目標詞、長度適中的句子，較難的詞少者優先 */
  function exampleCandidates(d, P, concs, opt = {}) {
    /* per 可以是數字或依題目決定的函式；同一句只給一題（不同題組不用同一句，也少送重複的句子） */
    const perOf = typeof opt.per === 'function' ? opt.per : () => opt.per || 6, max = opt.max || 120, out = [], hard = opt.hard || (() => 0), used = new Set();
    const core = (x, w) => x.replace(/〔…〕/g, '').replace(w, '').replace(/[\p{P}\s]/gu, '').length;
    const key = (t) => t.replace(/[\p{P}\s]/gu, ''), lists = [];
    P.forEach((p) => {
      const kw = (p.words || []).map((x) => x.w).filter((w) => w && !d.words.includes(w)); if (!kw.length && !p.any) return;
      d.words.forEach((w, i) => {
        const c = concs[i]; if (!c || !c.rows.length) return;
        const other = d.words[1 - i];
        const fit0 = (r, n, need) => r.t.split(w).length === 2 && !(other && r.t.includes(other)) && (!need || kw.some((k) => r.t.replace(w, '').includes(k))) && core(r.t, w) >= 6 && r.t.length <= n;
        /* 60 字內找不到時放寬到 90 字（書面語長句多）；含觀察詞的句子都找不到時，改用只含目標詞的句子，並標記 loose，免得發現點沒有例句 */
        const strict = kw.length > 0 && c.rows.some((r) => fit0(r, 90, true)), loose = kw.length > 0 && !strict, fit = (r, n) => fit0(r, n, strict);
        const rs = (c.rows.some((r) => fit(r, 60)) ? c.rows.filter((r) => fit(r, 60)) : c.rows.filter((r) => fit(r, 90)))
          .map((r) => ({ r, s: Math.abs(r.t.length - 24) + 8 * hard(r.t) + (r.t.includes('〔…〕') ? 6 : 0) + (String(p.id).startsWith('look-') ? 3 * Math.max(0, r.t.length - 30) : 0) }))
          .sort((x, y) => x.s - y.s);
        lists.push({ p, w, loose, rs, at: 0, n: 0, per: perOf(p) });
      });
    });
    /* 各發現點、各詞輪流挑一句；同一句只給一題，不讓排前面的點把句子用光 */
    for (let more = true; more;) {
      more = false;
      lists.forEach((L) => {
        if (L.n >= L.per) return;
        while (L.at < L.rs.length && used.has(key(L.rs[L.at].r.t))) L.at++;
        if (L.at >= L.rs.length) return;
        const x = L.rs[L.at++]; used.add(key(x.r.t)); L.n++; more = true;
        out.push({ id: '', point: L.p.id, word: L.w, t: x.r.t, reg: x.r.reg || '', ...(L.loose ? { loose: true } : {}) });
      });
    }
    /* 依發現點、詞排好，編號 */
    const order = new Map(lists.map((L, k) => [L.p.id + '\u0000' + L.w, k]));
    out.sort((a, b) => order.get(a.point + '\u0000' + a.word) - order.get(b.point + '\u0000' + b.word)).forEach((c, k) => { c.id = 's' + k; });
    if (out.length <= max) return out;
    /* 超過上限時，各發現點輪流取，不讓排在後面的點沒有候選句 */
    const by = new Map(); out.forEach((c) => { if (!by.has(c.point)) by.set(c.point, []); by.get(c.point).push(c); });
    const qs = [...by.values()], keep = []; for (let i = 0; keep.length < max && qs.some((q) => q[i]); i++) qs.forEach((q) => { if (q[i] && keep.length < max) keep.push(q[i]); });
    return keep;
  }
  /* 搭配詞的上下文：從使用者放入的 COCT 例句檔，替每個搭配詞找同時含目標詞與搭配詞、兩者距離近的原句。
     只挑不改字；目標詞只出現一次、長度適中、少刪節的句子優先。找不到就不列。 */
  function collocContext(word, rows, ws, opt = {}) {
    const per = opt.per || 2, near = opt.near || 12, out = [];
    if (!word || !rows || !rows.length) return out;
    for (const w of ws || []) {
      if (!w || w === word || word.includes(w)) continue;
      const hit = [];
      for (const r of rows) {
        const t = r.t, i = t.indexOf(word); if (i < 0 || t.indexOf(word, i + 1) >= 0) continue;
        let j = t.indexOf(w), dist = Infinity;
        while (j >= 0) { const inside = j < i + word.length && j + w.length > i; if (!inside) dist = Math.min(dist, j < i ? i - (j + w.length) : j - (i + word.length)); j = t.indexOf(w, j + 1); }
        if (dist > near) continue;
        hit.push({ t, s: dist * 2 + Math.abs(t.length - 26) + (t.includes('〔…〕') ? 6 : 0) + (t.length > 70 ? 40 : 0) });
      }
      const lines = [...new Set(hit.sort((x, y) => x.s - y.s).map((x) => x.t))].slice(0, per);
      if (lines.length) out.push({ w, lines, n: hit.length });
    }
    return out;
  }
  function lineIssues(d, p, text, others = []) {
    const [A, B] = d.words, ls = splitLines(text), used = new Set(others.flatMap(splitLines)), cnt = (x, w) => (w ? x.split(w).length - 1 : 0), kw = keyWords(p);
    const lines = ls.map((x) => {
      const a = cnt(x, A), b = cnt(x, B), n = [];
      if (!a && !b) n.push(B ? `沒有「${A}」或「${B}」` : `沒有「${A}」`);
      if (a + b > 1) n.push('目標詞出現不只一次，可能是幾段話連在一起，請只留一句');
      if (a && b) n.push('兩個詞在同一句，學生不易看出差別');
      if ((a || b) && x.replace(A, '').replace(B || A, '').replace(/[\p{P}\s]/gu, '').length < 6) n.push('句子太短，語境不夠，兩個詞可能都說得通');
      if (kw.length && (a || b) && !kw.some((w) => x.includes(w))) n.push(`沒有這題要觀察的「${kw.join('」「')}」`);
      if (used.has(x)) n.push('其他題也用了這一句，學生可能已經看過答案');
      return n;
    });
    const card = [], hasA = ls.some((x) => x.includes(A)), hasB = ls.some((x) => x.includes(B));
    if (B && ls.length && !(hasA && hasB)) card.push(`只有「${hasA ? A : B}」的句子。「比一比」和「試一試」需要兩個詞的句子，請補上「${hasA ? B : A}」的對照句`);
    return { lines, card };
  }
  /* 送給 AI 的例句片段：只取關鍵詞前後各 10 字 */
  const snippet = (x, ws, k = 10) => { const i = Math.min(...ws.map((w) => x.indexOf(w)).filter((j) => j >= 0)); if (!isFinite(i)) return null; const w = ws.find((y) => x.startsWith(y, i)); return (i > k ? '…' : '') + x.slice(Math.max(0, i - k), i + w.length + k) + (i + w.length + k < x.length ? '…' : ''); };
  /* 讀取 AI 回覆：只收已知題組與字串欄位。平台把它放成初稿，系統原題保留可還原；教師審核前不會給學生 */
  /* AI 重寫提問：老師改過的（或還原成系統原題的）保留，其餘換成新的初稿。回傳換了幾個提問 */
  function mergeAI(r, a) {
    const old = r.ai || {}, own = r.own || {}; r.ask ||= {}; let n = 0;
    for (const k of ['see', 'compare', 'infer', 'test']) { if (own[k] || (r.ask[k] && r.ask[k] !== old[k]) || !a[k]) continue; r.ask[k] = a[k]; n++; }
    if (a.ref && (!r.fb || r.fb === old.ref)) r.fb = a.ref;
    r.ai = a; return n;
  }
  /* 例句增刪或換順序後，提問裡的「例 n」跟著改；句子被刪掉的編號拿掉，全拿掉時改寫成「例句」。同一位置換一句時編號不變 */
  function remapRefs(text, before, after) {
    const to = (k) => { const x = before[k - 1]; if (x == null) return k; const i = after.indexOf(x); return i >= 0 ? i + 1 : before.length === after.length ? k : 0; };
    return String(text || '').replace(/例\s*\d+(?:\s*[、，,和及與]\s*(?:例\s*)?\d+)*/g, (m) => { const ns = [...new Set(m.match(/\d+/g).map((x) => to(+x)).filter(Boolean))]; return ns.length ? '例 ' + ns.join('、例 ') : '例句'; });
  }
  /* 挑好的句子怎麼分：先留 3 句觀察、2 句驗一驗，其餘才補滿觀察句，最後補驗一驗 */
  function allot(list, room, testRoom) {
    let n = list.length, o = Math.min(n, 3, room); n -= o; let t = Math.min(n, 2, testRoom); n -= t; const m = Math.min(n, room - o); o += m; n -= m; t += Math.min(n, testRoom - t);
    return { obs: list.slice(0, o), test: list.slice(o, o + t) };
  }
  function readAI(text, ps) {
    const t = String(text), i = t.indexOf('['), j = t.lastIndexOf(']'); let a;
    try { a = JSON.parse(t.slice(i, j + 1)); } catch { throw new Error('讀不懂這段回覆。請確認貼上的是完整的 JSON 陣列。'); }
    const ids = new Map(ps.map((p) => [p.id, p])), out = {};
    for (const x of Array.isArray(a) ? a : []) { const p = x && ids.get(x.id); if (!p) continue; const o = {}; for (const k of ['see', 'compare', 'infer', 'test', 'ref', 'comment', 'drop']) if (typeof x[k] === 'string' && x[k].trim() && x[k].trim() !== p.ask[k]) o[k] = x[k].trim().slice(0, 400); const gs = Object.entries(x.gloss && typeof x.gloss === 'object' ? x.gloss : {}).filter(([w, g]) => typeof g === 'string' && g.trim() && [...(p.words || []), ...(p.skip || [])].some((y) => y.w === w)).map(([w, g]) => [w, g.trim().slice(0, 60)]); if (gs.length) o.gloss = Object.fromEntries(gs); if (Object.keys(o).length) out[p.id] = o; }
    if (!Object.keys(out).length) throw new Error('沒有找到可以對應的修改建議。請確認這是同一組詞的回覆。');
    return out;
  }
  /* 高頻詞預警（採用研究助理第二階段的警戒清單與門檻設計） */
  const HOT = new Set('是 的 了 在 有 我 你 他 她 它 不 也 就 都 和 這 那 要 會 說 著 得 地 人 一 到 上 來 去 沒 沒有 可以 兩 很'.split(' '));
  const loadAdvice = (words) => { const h = words.filter((w) => HOT.has(w)); return h.length ? `「${h.join('」「')}」是高頻詞，結果可能很多。請先用 Word lookup 查次數：超過 10 萬筆，建議先用 Thin 抽樣；超過 50 萬筆，先縮小範圍或抽樣，再算 Collocations。兩個詞要用相同的做法。` : ''; };
  const adopted = (ps, rev, gloss) => ps.filter((p) => status(p, rev) === 'ok').map((p, i) => ({ ...merged(p, rev, gloss), n: i + 1 }));
  function record(d, ps, rev) {
    const N = { ok: '採用', no: '不用', todo: '尚未核對', stale: '內容已變動，須重新核對' }, c = (k) => ps.filter((p) => status(p, rev) === k).length;
    return [`# 「${d.words.join('／')}」教師核對紀錄`, '', `系統依語料統計擬出 ${ps.length} 組提問初稿${Object.values(rev).some((r) => r.ai) ? '，並由 AI 提供修改建議' : ''}。教師採用 ${c('ok')} 組，不用 ${c('no')} 組，待核對 ${c('todo') + c('stale')} 組。`, '', ...ps.flatMap((p) => {
      const m = merged(p, rev), gone = p.grammar.filter((x) => !m.grammar.some((y) => y.id === x.id));
      return [`## ${p.title}`, '', `- 決定：${N[status(p, rev)]}`, ...STEPS.flatMap(([k, n]) => { const ai = ((rev[p.id] || {}).ai || {})[k], c = m.ask[k] !== p.ask[k]; return ai || c ? [`- ${n}，系統初稿：${p.ask[k]}`, ...(ai ? [`- ${n}，AI 建議：${ai}`] : []), `- ${n}，教師定稿：${m.ask[k]}${ai && m.ask[k] === ai ? '（採用 AI 建議）' : c ? '（教師修改）' : '（維持初稿）'}`] : []; }), ...((rev[p.id] || {}).ai && rev[p.id].ai.comment ? [`- AI 說明：${rev[p.id].ai.comment}`] : []), ...((rev[p.id] || {}).tier ? [`- 教師調整的詞：${Object.entries(rev[p.id].tier).map(([w, t]) => `${w}（${{ known: '已學過', target: '這次要學', hard: '只附解釋', drop: '不放' }[t]}）`).join('、')}`] : []), ...(gone.length ? [`- 未採用的語法點：${gone.map((x) => x.name).join('、')}`] : []), ...(m.note ? [`- 教師說明：${m.note}`] : []), ''];
    }), credit(d)].join('\n');
  }
  function aiPrompt(d, ps, known = [], L = 3, lines = {}) {
    /* 編號沿用教師輸入的行序（與學生頁的「例 n」一致），沒有目標詞的行不送但保留號碼 */
    const SN = (p) => splitLines(lines[p.id]).map((x, i) => [i + 1, snippet(x, d.words)]).filter(([, s]) => s).slice(0, 12);
    return [`你是華語教學助理。最後會附上兩個詞的語料統計、例句片段，以及系統依固定題型擬的提問。請依語料重新設計每一組的提問，你寫的提問會直接成為初稿，由教師逐題審核、修改後才給學生。`, '',
      '要求：', '1. 針對這兩個詞的實際差異，讓「觀察、比較、推論、驗證」更具體。', '2. 不要在提問中透露答案。', '3. 不要編造語料例句、次數或出處；自己寫的句子要標「自編示例」。', '4. 指出哪些現象可能只是斷詞、語料來源或統計造成的，建議不用。', '5. 判斷列出的 TBCL 語法點是否恰當，理由寫在 comment。', `6. 學生是 TBCL 第 ${L} 級。提問和詞語解釋都只用第 ${L} 級以內的詞，句子要短。`, '7. 列出的「新詞」請在 gloss 寫一句簡單解釋，並配合這組搭配的意思；不可用原詞解釋原詞。',
      '四種提問在學習單的位置：see 放在「看例句」最上面，告訴學生要注意什麼；compare 放在點選題前面，引導比較兩個詞的句子；infer 請學生用自己的話寫規則；test 放在「驗一驗」最上面，請學生用自己的規則判斷沒看過的新句子。四種都要寫。', '另外在 ref 寫「參考說法」：把這組的證據改寫成兩、三句學生看得懂的話，分別說明兩個詞較常怎麼用，用「較常」「多半」，不寫數字；學生自己寫完規則後才會看到。',
      '8. 有例句的題組，提問要依「觀察、比較、推論、驗證」的步驟扣住這些例句，並寫出用到的例句編號，例如「看例 2、例 5」。題數依現象決定，不必湊數；不適合的步驟可以建議刪去，寫在 comment。',
      '9. 例句檢查（舊版學習單出過的問題）：例句要真的出現這題要觀察的搭配；一句只放一次目標詞；語境太少、兩個詞都說得通的句子不要用來判斷對錯，改成開放討論；不同題組不要用同一句；要學生比較或找反例時，兩個詞都要有例句。', '', '只回覆一個 JSON 陣列，不要加其他文字。每組一個物件，id 照抄，不需修改的欄位留空字串：', '[{"id":"","see":"","compare":"","infer":"","test":"","ref":"","comment":"","drop":"","gloss":{"新詞":"解釋"}}]', '這組現象不值得讓學生觀察（例如只是斷詞或語料來源造成）時，在 drop 寫理由，其他欄位留空。',, '',
      `比較的詞：「${d.words.join('」和「')}」`, '',
      ...(known.length ? ['教師已核對的歸納，請讓提問引導學生自己發現這些重點：', ...known.map((x) => `- ${x}`), ''] : []),
      ...ps.flatMap((p) => [`【${p.title}】id：${p.id}`, ...p.teach.map((t) => `證據：${t}`), ...STEPS.map(([k, n]) => `${n}：${p.ask[k]}`), ...SN(p).map(([n, x]) => `例 ${n}：${x}`), ...p.grammar.map((x) => `語法點：${x.name}（第 ${x.level} 級）`), ...((ws) => (ws.length ? [`新詞：${ws.map((x) => `${x.w}（${x.level ? `第 ${x.level} 級` : '詞表沒有'}）`).join('、')}`] : []))((p.words || []).filter((x) => x.tier !== 'known')), ''])].join('\n');
  }
  /* 學習單資料：只含教師採用的內容，供平台預覽與匯出的 HTML 共用 */
  /* 學習單資料附上所需漢字的拼音（只取這份學習單用到的字，讓匯出的 HTML 可以離線顯示） */
  function withPy(o) { const PC = globalThis.PYCHAR || {}, src = JSON.stringify(o), py = {}; for (const c of src) if (PC[c]) py[c] = PC[c]; return { ...o, py }; }
  /* 切詞：目標詞固定成一個詞，其餘用詞典做最長比對（最多 4 字）；不在詞典的字單獨成詞 */
  const HAN = /^[\u3400-\u9fff\uf900-\ufaff]+$/;
  function segment(t, keep, isWord) {
    const out = []; let i = 0; keep = (keep || []).filter(Boolean).sort((x, y) => y.length - x.length);
    while (i < t.length) {
      if (t.startsWith('〔…〕', i)) { out.push(['〔…〕', 0]); i += 3; continue; }
      let k = keep.find((w) => t.startsWith(w, i));
      if (!k) for (let n = 4; n >= 2; n--) { const w = t.slice(i, i + n); if (w.length === n && HAN.test(w) && isWord(w)) { k = w; break; } }
      if (!k) k = t[i];
      out.push([k, HAN.test(k) ? 1 : 0]); i += k.length;
    }
    return out;
  }
  /* 每一題要學生找的詞（觀察詞），各偏向哪一個目標詞：0＝第一個詞，1＝第二個詞，2＝兩個都常見 */
  function cues(d, p) {
    if (p.groups) return p.groups.flatMap((g, i) => g.items.map((x) => ({ w: x.w, side: i })));
    if (p.words && p.words.length && p.bars && p.bars.length) return [...new Set(p.words.map((x) => x.w))].map((w) => { const b = p.bars.filter((x) => x.label.split('｜')[1] === w), v = [0, 1].map((i) => b.reduce((a, x) => a + x.v[i], 0)); return { w, side: p.type === '共同搭配' ? 2 : v[0] >= v[1] ? 0 : 1 }; });
    if (p.words && p.words.length) return p.words.map((x) => ({ w: x.w, side: x.side == null ? 2 : x.side }));
    return [];
  }
  /* 觀察詞要在目標詞附近（12 字以內，約前後三個詞）才算 */
  const nearBy = (t, a, w, n = 12) => { const i = t.indexOf(a); if (i < 0) return false; let j = t.indexOf(w); while (j >= 0) { const inA = j < i + a.length && j + w.length > i; if (!inA && (j < i ? i - (j + w.length) : j - (i + a.length)) <= n) return true; j = t.indexOf(w, j + 1); } return false; };
  /* 逐步提問：選項與答案都從「學生看到的句子」算出來，學生可以在句子裡對照，不用看統計 */
  function guide(d, p, lines) {
    const [A, B] = d.words, only = (w, o) => lines.filter((l) => l.t.includes(w) && !l.t.includes(o)), la = only(A, B), lb = only(B, A);
    const where = p.id.startsWith('slot-') && LEX[p.id.slice(5)] ? (LEX[p.id.slice(5)].win === 'right' ? '後面' : '前面') : '旁邊';
    const ex = (ls, w, a) => ls.map((l) => lines.indexOf(l) + 1).filter((n) => nearBy(lines[n - 1].t, a, w));
    /* 兩個詞的觀察詞各取最多 4 個、交錯排列，選項不偏向一邊，也不能靠位置猜答案 */
    const all = cues(d, p).map((x) => ({ w: x.w, side: x.side, ea: ex(la, x.w, A), eb: ex(lb, x.w, B) })).filter((x) => x.ea.length + x.eb.length > 0 && !d.words.includes(x.w));
    const sides = [0, 1, 2].map((k) => all.filter((x) => x.side === k).slice(0, 4)), opts = [];
    for (let i = 0; i < 4; i++) sides.forEach((x) => { if (x[i]) opts.push(x[i]); });
    if (opts.length < 2) return null;
    const ga = opts.filter((x) => x.ea.length > x.eb.length), gb = opts.filter((x) => x.eb.length > x.ea.length);
    return {
      where, opts: opts.map((x) => ({ w: x.w, ea: x.ea, eb: x.eb })),
      a: ga.map((x) => x.w), b: gb.map((x) => x.w),
      cmp: opts.filter((x) => x.ea.length !== x.eb.length).sort((x, y) => Math.abs(y.ea.length - y.eb.length) - Math.abs(x.ea.length - x.eb.length)).slice(0, 2).map((x) => ({ w: x.w, ans: x.ea.length > x.eb.length ? 0 : 1 })),
    };
  }
  /* 參考說法：學生寫完自己的規則後才看到；不放統計數字。教師可改寫 */
  function reference(d, p, g) {
    const [A, B] = d.words, q = (ws) => ws.slice(0, 4).map((w) => `「${w}」`).join('、');
    if (p.type === '共同搭配') return `「${A}」和「${B}」${g ? `${g.where}都可以有${q(g.opts.map((x) => x.w))}` : '都可以和這些詞一起用'}。所以只看這些詞，看不出兩個詞的不同，要再看整個句子的意思。`;
    /* 發現點來自詞彙差異說明：用教師確認過的說明當參考說法 */
    if (p.say) return `${p.teach.map((x) => x.replace(/[。\s]+$/, '')).join('。')}。這是說哪一個比較常見，不是說另一個一定不能用。`;
    if (!g || (!g.a.length && !g.b.length)) return '這一題沒有固定的答案。把你的說法和同學的比一比，再用新的句子驗一驗。';
    return [g.a.length ? `「${A}」的句子裡，${g.where}常有${q(g.a)}。` : '', g.b.length ? `「${B}」的句子裡，${g.where}常有${q(g.b)}。` : '', '這是說哪一個比較常見，不是說另一個一定不能用。'].join('');
  }
  /* 每個詞放幾句觀察句：預設 10 句，老師可以改成 5–10 句；另放 3 句給「驗一驗」與最後的「用一用」 */
  const lineCount = (d, p, tb, r) => { const n = r && +r.n; return n >= 5 && n <= 10 ? n : 10; };
  function sheetData(d, ps, rev, opt, sf) { return withPy(sheetDataRaw(d, ps, rev, opt, sf)); }
  /* 書面語與口語的夥伴題合併為一組，句子標註語料來源，學生在同一頁比較兩類語料 */
  const REG = (id) => (/yl_/.test(id) ? '書' : /da_spoken/.test(id) ? '口' : '');
  const MERGED = {
    title: '兩個詞旁邊常出現哪些詞？',
    ask: {
      see: '找出兩個詞旁邊常一起用的詞。寫的句子和說的句子各看一看，寫下你注意到的一個規律。',
      compare: '哪些詞只跟其中一個詞一起用？在寫的句子和說的句子裡，這個差別一樣嗎？',
      infer: '同一個詞在寫的句子和說的句子裡的用法一樣嗎？如果不一樣，你覺得原因是什麼？請用「因為……，所以……」說一說。',
      test: '各找一句寫的句子和一句說的句子，把兩個詞換一換。哪一句換了還通順？哪一句不行？',
    },
  };
  function mergePartners(items) {
    const parts = items.filter((x) => x.id.startsWith('partners-'));
    if (!parts.length) return items;
    const first = parts[0], rest = items.filter((x) => !x.id.startsWith('partners-'));
    const uniq = (arr, key) => [...new Map(arr.map((x) => [key(x), x])).values()];
    const groups = first.groups.map((g, i) => {
      const all = parts.flatMap((p) => (p.groups[i] ? p.groups[i].items.map((x) => ({ ...x, reg: REG(p.id) })) : []));
      const byW = new Map();
      for (const x of all) { const old = byW.get(x.w); byW.set(x.w, old ? { ...old, reg: [...new Set(`${old.reg}${x.reg}`)].join('') } : x); }
      return { word: g.word, items: [...byW.values()] };
    });
    const merged = {
      ...first, id: 'partners-merged', title: MERGED.title, stitle: MERGED.title, ask: MERGED.ask, groups,
      lines: parts.flatMap((p) => p.lines),
      look: uniq(parts.flatMap((p) => p.look), (x) => x.q),
      fb: parts.map((p) => p.fb).filter(Boolean).join('\n'),
      sc: { ...first.sc, words: uniq(parts.flatMap((p) => p.sc.words), (x) => x.w), use: uniq(parts.flatMap((p) => p.sc.use), (x) => x.w) },
      hold: parts.some((p) => p.hold),
    };
    const at = items.findIndex((x) => x.id.startsWith('partners-'));
    return [...rest.slice(0, at), merged, ...rest.slice(at)];
  }
  function sheetDataRaw(d, ps, rev, opt, sf) {
    const items = adopted(ps, rev, opt.gloss).map((p) => {
      const lines = splitTagged(p.lines), test = splitTagged(p.test), g = guide(d, p, lines);
      return { id: p.id, title: p.stitle, ask: p.ask, look: p.look, lines, test, guide: g, cues: cues(d, p).map((x) => x.w), quiz: quizOf(d, p, lines).map(({ w, q, a, s }) => ({ w, q, a, ...(s ? { s } : {}) })), ref: p.fb || reference(d, p, g), sc: scaffold(d, p, opt) };
    });
    return { words: d.words, sf, credit: credit(d), items };
  }
  /* 查詢結果摘要 */
  const summary = (d) => d.corpora.map((c) => ({ name: c.name, hits: c.hits, pm: c.perMillion, top: [0, 1].map((i) => (c.win.both || []).filter((r) => r[i + 1] != null && !isPunct(r[0]) && !GRAM.has(r[0]) && !d.words.includes(r[0])).sort((a, b) => b[i + 1] - a[i + 1]).slice(0, 10).map((r) => [r[0], r[i + 1]])) }));

  /* 查詢結果的歸納。證據一律來自統計，不含例句；AI 只能引用編號 */
  const FULL = (o) => ({ ...o, level: 7 });
  function evidence(d, opt = {}) {
    const ps = analyse(d, FULL(opt)), cn = (p) => (p.groups ? (d.corpora.find((c) => p.id === 'partners-' + c.id) || {}).name + '中，' : '');
    return ps.flatMap((p) => p.teach.map((t) => ({ pid: p.id, text: cn(p) + t }))).map((e, i) => ({ id: 'E' + (i + 1), ...e }));
  }
  /* 系統整理：只有各語料庫方向一致、相差兩倍以上的詞才列入 */
  function outline(d, opt = {}) {
    const ps = analyse(d, FULL(opt)), side = [[], []];
    for (const p of ps.filter((x) => x.id.startsWith('slot-'))) {
      const by = new Map(); p.bars.forEach((b) => { const w = b.label.split('｜')[1]; by.set(w, [...(by.get(w) || []), Math.log2(b.v[0] / b.v[1])]); });
      [0, 1].forEach((i) => { const ws = [...by].filter(([, l]) => l.every((x) => (i ? -x : x) >= 1)).map(([w]) => w); if (ws.length) side[i].push({ t: LEX[p.id.slice(5)].win === 'right' ? '後面較常有' : '前面較常有', ws }); });
    }
    const pt = ps.filter((p) => p.groups); [0, 1].forEach((i) => { const ws = [...new Set(pt.flatMap((p) => p.groups[i].items.slice(0, 6).map((x) => x.w)))]; if (ws.length) side[i].unshift({ t: '常見的夥伴', ws }); });
    /* 兩邊都出現的詞方向不一，不列；同一位置合併 */
    const all = side.map((x) => new Set(x.flatMap((y) => y.ws)));
    [0, 1].forEach((i) => { const m = new Map(); side[i].forEach((y) => m.set(y.t, [...(m.get(y.t) || []), ...y.ws.filter((w) => !all[1 - i].has(w))])); side[i] = [...m].filter(([, ws]) => ws.length).map(([t, ws]) => ({ t, ws })); });
    const sh = ps.find((p) => p.id === 'shared');
    return { side, both: sh ? [...new Set(sh.bars.map((b) => b.label.split('｜')[1]))] : [] };
  }
  /* 兩詞對比的面向名稱（使用者 2026-12-26 定稿）；觀察清單與詞彙差異說明共用 */
  const DIM_C = { C1: '搭配對照', C2: '語境對比', C3: '虛詞對比', C4: '同框例句', C5: '評價對比', C6: '子類對比', C7: '混淆分析' };
  /* 詞彙差異說明的每一點都要屬於一個面向。AI 沒標、標錯，或以前存的紀錄沒有標時，依主題對應；
     都對不上時，有搭配詞例子的算 C1，其餘是沒有直接證據的推論，算 C7。AI 只看統計、沒看例句，所以不收 C4 */
  const DIM_RE = [['C5', /評價|褒|貶|情感|感情|正面|負面/], ['C3', /程度詞|否定|虛詞|功能詞|助詞|體貌/], ['C6', /量詞|賓語|補語|重疊|子類/], ['C7', /混淆|誤用|易錯/], ['C2', /語體|口語|書面|場合|句式|句型|句法|位置|詞類(?!型)|語法|環境|語境/], ['C1', /搭配|語意|語義|意思|焦點|對象/]];
  const dimOf = (x) => {
    const m = /^\s*(C[1-7])(?!\d)/i.exec(String(x.dim || '')), c = m && m[1].toUpperCase(), all = `${x.topic || ''} ${x.a || ''} ${x.b || ''}`; if (c === 'C6' && !/量詞|補語|重疊/.test(all) && /動詞|名詞|搭配/.test(all)) return 'C1'; if (c && c !== 'C4') return c;
    const hit = (t) => (DIM_RE.find(([, re]) => re.test(t)) || [])[0];
    return hit(String(x.topic || '')) || ([...(x.egA || []), ...(x.egB || [])].length ? 'C1' : hit(`${x.a || ''} ${x.b || ''}`) || 'C7');
  };
  const diffDims = (diff) => { if (diff && Array.isArray(diff.items)) diff.items.forEach((x) => { x.dim = dimOf(x); }); return diff || null; };
  const dimLabel = (x) => `${x.dim} ${DIM_C[x.dim]}`;
  function digestPrompt(d, ev) {
    /* 固定的說明放最前面、這次的詞與數據放最後：開頭相同時 OpenAI 會自動快取，輸入 token 打折 */
    return ['你是協助華語教師的語料分析助理。最後會附上兩個詞的語料統計。請先完成語料分析，再依分析結果提出 DDL 學習設計要點，供教師核對。', '',
      '要求：', '1. 只能使用下面的證據，每一點都要在 ev 寫出證據編號陣列，例如 ["E1","E3"]。不可加入證據中沒有的數字。', '2. 分開寫三件事：res 是語料結果，只說統計看到什麼；read 是可能的解釋，用「可能」；teach 是給教師的教學建議。', '3. 「較突出」「較常」不等於「只能」。不可說「沒有」或「不能用」。', '4. 數字是左右 3 詞內的共同出現次數，不等於兩個詞緊鄰。', '5. 可能只是斷詞、語料來源或固定說法造成的現象，寫在 limits。', '6. 不要編造語料例句；自己寫的例子標「（自編示例）」。', '7. 用臺灣繁體中文和簡單的句子，寫 3 到 5 點。',
      '9. diff 是給教師看的「詞彙差異說明」：shared 寫兩詞共同的意思；items 列 1～3 個差異點（證據只夠 2 點就寫 2 點，不要湊數；一個搭配詞只能放在一個點），每點先在 dim 填觀察面向的編號，只能從這六個選：C1 搭配對照（常搭配的詞不同，以及從搭配詞看出的語意重點）、C2 語境對比（出現的句式、位置、詞類，或書面語、口語的場合不同）、C3 虛詞對比（前後的程度詞、否定詞、「了、過、著、的、地、得」不同）、C5 評價對比（用在好事或壞事、情感強弱不同）、C6 子類對比（只用於搭配的量詞、補語或重疊不同；附近的動詞、名詞不同一律算 C1）、C7 混淆分析（學習者容易混淆的地方）。選證據最支持的面向，各點的 dim 不要重複；topic 再用 8 個字以內說這一點具體比什麼，不要重複面向名稱，a、b 各寫一句 20 字以內的短話，用「較凸顯」或「較常用於」開頭，不要重複目標詞、不要舉例（例如「較凸顯照顧、保護，避免損壞或浪費」），egA、egB 各舉 2～3 個目標詞和搭配詞合起來的例子，照自然的語序寫（例如「很高興」「快樂時光」），搭配詞要在這個詞附近較常出現，搭配詞只能用證據裡出現的詞；also 最多兩句其他差異。最重要的差異放第一點。用「較」「多半」，不要說「只能」「不能」。', '8. 另外寫出：semantic（核心語義差異）、pragmatic（語用／場合差異）、collocations（顯著搭配詞與詞性對照）、tbcl（詞彙與語法分級摘要）、confusion（學習者常見混淆點與教學建議）、ddl（預測、觀察、歸納、應用與回饋四階段的教學提示）。這些欄位同樣只能根據證據，不可編造語料原句。', '',
      '只回覆一個 JSON 物件，不要加其他文字：', '{"core":"一句話說明主要差異","diff":{"shared":"","items":[{"dim":"C1","topic":"","a":"","b":"","egA":[""],"egB":[""]}],"also":[""]},"semantic":"","pragmatic":"","collocations":"","tbcl":"","confusion":[""],"ddl":{"predict":"","observe":"","induce":"","apply":""},"points":[{"res":"","read":"","teach":"","ev":["E1"]}],"limits":[""]}', '',
      '', `比較的詞：「${d.words.join('」和「')}」`, `總次數：${d.corpora.map((c) => `${c.name}「${d.words[0]}」${c.hits[0].toLocaleString()} 次，「${d.words[1]}」${c.hits[1].toLocaleString()} 次`).join('；')}`, ...ev.map((e) => `${e.id}：${e.text}`)].join('\n');
  }
  /* 檢查歸納：證據編號要存在，語料結果中的數字和「詞語」要能在證據裡找到 */
  const nums = (t) => (String(t).replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(\.\d+)?/g) || []);
  function verify(d, pt) {
    const src = pt.ev.map((e) => e.text).join(' '), ok = new Set([...nums(src), ...d.corpora.flatMap((c) => c.hits.map(String))]), w = [];
    const n = nums(pt.res).filter((x) => !ok.has(x) && !ok.has(String(+x))), q = [...String(pt.res).matchAll(/「([^」]+)」/g)].map((m) => m[1]).filter((x) => !d.words.includes(x) && !src.includes(x));
    if (n.length) w.push(`證據中找不到數字 ${[...new Set(n)].join('、')}`); if (q.length) w.push(`證據中找不到「${[...new Set(q)].join('」「')}」`);
    if (/(沒有人|不能|不可以|只能|一定要|從來不)/.test(pt.res)) w.push('說法可能太絕對'); return w;
  }
  /* AI 回覆的證據編號可能寫成 "E1"、"e1"、1、"E1、E3"、"E1：……"，或放在 evidence 欄位；一律整理成 E 編號 */
  const evIds = (p) => {
    const raw = p.ev ?? p.evidence ?? p.ids ?? [], out = [];
    for (const x of Array.isArray(raw) ? raw : [raw]) {
      if (typeof x === 'number' && Number.isInteger(x)) out.push('E' + x);
      else if (typeof x === 'string') { const m = [...x.matchAll(/E\s*(\d+)/gi)]; if (m.length) m.forEach((k) => out.push('E' + k[1])); else if (/^\s*\d+\s*$/.test(x)) out.push('E' + x.trim()); }
      else if (x && typeof x === 'object' && (x.id || x.ev)) out.push(...evIds({ ev: x.id || x.ev }));
    }
    return [...new Set(out)];
  };
  function readDigest(text, d, ev) {
    const t = String(text), bad = new Error('讀不懂這段回覆。請確認貼上的是完整的 JSON 物件。'); let a;
    try { a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { throw bad; }
    const s = (x, n = 300) => (typeof x === 'string' ? x.trim().slice(0, n) : ''), by = new Map(ev.map((e) => [e.id, e]));
    const points = (Array.isArray(a && a.points) ? a.points : []).slice(0, 8).map((p) => p && ({ res: s(p.res), read: s(p.read), teach: s(p.teach), ev: evIds(p).map((i) => by.get(i)).filter(Boolean) })).filter((p) => p && p.res && p.ev.length);
    if (!points.length) throw new Error('回覆中沒有附上語料證據的歸納，所以沒有放入。請再試一次。');
    const ddlIn = a && a.ddl && typeof a.ddl === 'object' ? a.ddl : {};
    /* 詞彙差異說明：例子只收「目標詞＋證據裡出現的搭配詞」；舊格式（a、b 各一句）轉成一個差異點 */
    const evText = ev.map((e) => e.text).join(' '), df = a && a.diff && typeof a.diff === 'object' ? a.diff : null;
    const egs = (x, w) => (Array.isArray(x) ? x : []).map((y) => s(y, 16)).filter((y) => y && y.includes(w) && y.replace(w, '') && evText.includes(y.replace(w, '')));
    /* 例子要放在對的一邊：搭配詞在另一個詞附近反而較常出現時不收 */
    const side = (ys, i) => { const w = d.words[i], ok = ys.filter((y) => { const r = rateOf(d, y.replace(w, '')); return !r || r[i] >= r[1 - i]; }); return { eg: ok.slice(0, 3), cut: ys.length - ok.length }; };
    const raw = !df ? [] : Array.isArray(df.items) ? df.items : df.a && df.b ? [{ topic: '', a: df.a.say, b: df.b.say, egA: df.a.eg, egB: df.b.eg }] : [];
    const items = raw.filter((x) => x && typeof x === 'object').map((x) => ({ dim: x.dim, topic: s(x.topic, 24), a: s(x.a, 160), b: s(x.b, 160), ...((p, q) => ({ egA: p.eg, egB: q.eg, ...(p.cut + q.cut ? { cut: p.cut + q.cut } : {}) }))(side(egs(x.egA, d.words[0]), 0), side(egs(x.egB, d.words[1]), 1)) })).filter((x) => x.a && x.b).slice(0, 3);
    const diff = items.length ? tidyDiff(d.words, { shared: s(df.shared, 160), items, also: (Array.isArray(df.also) ? df.also : []).map((x) => s(x, 160)).filter(Boolean).slice(0, 2) }) : null;
    return {
      core: s(a.core), points, diff, limits: (Array.isArray(a.limits) ? a.limits : []).map((x) => s(x)).filter(Boolean).slice(0, 6),
      semantic: s(a.semantic, 400), pragmatic: s(a.pragmatic, 400), collocations: s(a.collocations, 500), tbcl: s(a.tbcl, 400),
      confusion: (Array.isArray(a.confusion) ? a.confusion : []).map((x) => s(x, 240)).filter(Boolean).slice(0, 6),
      ddl: { predict: s(ddlIn.predict, 240), observe: s(ddlIn.observe, 240), induce: s(ddlIn.induce, 240), apply: s(ddlIn.apply, 240) },
    };
  }
  /* 詞彙差異說明 → DDL 發現點：每個勾選的差異點一題，觀察詞取例子裡的搭配詞 */
  const egWords = (x, i, w) => [...new Set(((x.kw && x.kw[i]) || ((i ? x.egB : x.egA) || []).map((e) => e.replace(w, ''))).filter(Boolean))];
  /* 例句佐證：例句檔裡，每個例子（目標詞＋附近的搭配詞）各有幾句，附最多 2 句。沒有例句檔時該詞回傳 null。
     例句先用完整短句、書面語優先；沒有完整短句時，只截目標詞和搭配詞前後一小段（只刪不改，刪掉的地方標〔…〕） */
  const CUT = '〔…〕', whole = (t) => !t.includes(CUT) && /[。！？!?]["」』）)”’]*$/.test(t) && t.length <= 30;
  const messy = (t, w) => (t.includes('不' + w) ? 2 : 0) + (/[ㄅ-ㄩA-Za-z0-9]/.test(t) ? 1 : 0) + (t.split(w).length > 2 ? 1 : 0);
  const wordEdges = (x) => (typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('zh-TW', { granularity: 'word' }).segment(x)].map((y) => y.index).concat(x.length) : Array.from({ length: x.length + 1 }, (_, i) => i));
  function clip(t, w, k) {
    if (whole(t)) return t;
    const x = t.split(CUT).join(''), i = x.indexOf(w); if (i < 0 || x.length <= 24) return t;
    let j = -1; for (let at = x.indexOf(k); at >= 0; at = x.indexOf(k, at + 1)) if (j < 0 || Math.abs(at - i) < Math.abs(j - i)) j = at;
    if (j < 0) j = i;
    const lo = Math.min(i, j), hi = Math.max(i + w.length, j + k.length), E = wordEdges(x);
    let a = Math.max(0, lo - 8), b = Math.min(x.length, hi + 8);
    a = E.find((e) => e >= a && e <= lo) ?? lo; b = [...E].reverse().find((e) => e <= b && e >= hi) ?? hi;
    const head = x.slice(a, lo), p = Math.max(...[...'，。！？!?；;,'].map((c) => head.lastIndexOf(c))); if (p >= 0) a += p + 1;
    const tail = x.slice(hi, b), end = tail.search(/[。！？!?]/), mid = tail.search(/[，,；;]/); if (end >= 0 && (mid < 0 || end < mid)) b = hi + end + 1; else if (mid >= 0) b = hi + mid;
    return (a > 0 || t.startsWith(CUT) ? CUT : '') + x.slice(a, b) + (b < x.length || t.endsWith(CUT) ? CUT : '');
  }
  function support(words, x, rows) {
    return words.map((w, i) => {
      const rs = rows[i]; if (!rs || !rs.length) return null;
      const kw = egWords(x, i, w), has = (r, k) => nearBy(r.t, w, k, k.length > 1 ? 12 : 3), hit = new Set(), tier = (r) => (whole(r.t) ? 0 : 2) + (r.reg === '口' || r.reg === '口語' ? 1 : 0), score = (r) => tier(r) * 1000 + messy(r.t, w) * 100 + Math.abs(r.t.length - 18), cands = [];
      const by = kw.map((k) => { const h = rs.filter((r) => has(r, k)); h.forEach((r) => hit.add(r)); h.map((r) => ({ r, k, s: score(r) })).sort((a, b) => a.s - b.s).slice(0, 20).forEach((c) => cands.push(c)); return [k, h.length]; });
      cands.sort((a, b) => a.s - b.s);
      const pick = [], seen = new Set(), used = new Set();
      while (pick.length < 2) {
        const left = cands.filter((c) => !seen.has(c.r.t)); if (!left.length) break;
        const c = left.find((y) => !used.has(y.k) && tier(y.r) === tier(left[0].r)) || left[0];
        seen.add(c.r.t); used.add(c.k); pick.push({ ...c.r, t: clip(c.r.t, w, c.k) });
      }
      return { word: w, total: rs.length, n: hit.size, by, lines: pick };
    });
  }
  /* 每格一句短話：去掉重複的詞名和「如……」的舉例（例子另外列在下面） */
  function tidySay(say, w) {
    let t = String(say || '').trim().replace(new RegExp('^[「『]?' + w + '[」』]?\\s*'), '');
    t = t.split(/(?<=[。！？])/)[0].replace(/[，,](如|例如|像是)[^。]*/, '').replace(/[。；;]+$/, '');
    if (t.length > 32) { const i = t.lastIndexOf('，', 32); if (i >= 10) t = t.slice(0, i); }
    return t;
  }
  /* 差異說明整理：每個面向只留一點；一個搭配詞只出現在一點；有例句檔時，例子要在語料裡照樣找得到（語序反了就照語料的語序） */
  function tidyDiff(words, diff, rows) {
    if (!diff || !Array.isArray(diff.items)) return diff || null;
    diffDims(diff);
    const taken = new Set(), dims = new Set(), has = (rs) => !!(rs && rs.length), count = (rs, s) => { let n = 0; for (const r of rs) if (r.t.includes(s) && ++n >= 2) break; return n; };
    const items = diff.items.map((x) => {
      if (dims.has(x.dim)) return null;
      const before = words.map((w, i) => egWords(x, i, w)), kw = before.map((ks) => ks.filter((k) => !taken.has(k)));
      if (before.some((k) => k.length) && !kw.some((k) => k.length)) return null;
      const eg = words.map((w, i) => {
        const old = ((i ? x.egB : x.egA) || []).filter((e) => kw[i].includes(e.replace(w, ''))), rs = rows && rows[i];
        if (!has(rs)) return old;
        return [...new Set(old.map((e) => { const k = e.replace(w, ''); return [e, w + k, k + w].find((s) => count(rs, s) >= 2); }).filter(Boolean))];
      });
      /* 兩邊的例子在語料裡都找不到：這一點沒有例句可撐，整點不放 */
      if (((x.egA || []).length || (x.egB || []).length) && !eg[0].length && !eg[1].length) return null;
      dims.add(x.dim); kw.forEach((ks) => ks.forEach((k) => taken.add(k)));
      const y = { ...x, a: tidySay(x.a, words[0]), b: tidySay(x.b, words[1]), egA: eg[0], egB: eg[1] };
      /* 例子拿掉後，附近詞仍要能數例句：和例子對不上時另外記下 */
      delete y.kw;
      if (kw.some((ks, i) => ks.join() !== egWords(y, i, words[i]).join())) y.kw = kw;
      return y;
    }).filter(Boolean);
    return { ...diff, items, v: rows && rows.some(has) ? 2 : 1 };
  }
  function diffPoints(d, diff, picks, opt = {}) {
    const [A, B] = d.words, tb = opt.tbcl || new Map(), max = opt.level || 7, items = (diffDims(diff) || {}).items || [], use = (picks || []).filter((i) => items[i]);
    return use.map((i) => {
      const x = items[i], seen = new Set(), words = [];
      [[A, 0], [B, 1]].forEach(([w, side]) => egWords(x, side, w).forEach((c) => { if (c && !seen.has(c) && !d.words.includes(c)) { seen.add(c); const l = tb.get(c) || null; words.push({ w: c, level: l, tier: tierOf(l, max), side }); } }));
      /* 教師看到「編號 面向：主題」；學生只看到面向名稱，免得主題先說出答案。sig 是改名前的標題，用來比對舊的採用紀錄 */
      const same = use.filter((j) => items[j].dim === x.dim), sig = x.topic || `「${A}」${x.a}；「${B}」${x.b}`.slice(0, 40);
      const title = dimLabel(x) + (x.topic ? `：${x.topic}` : ''), stitle = DIM_C[x.dim] + (same.length > 1 ? `（${'一二三'[same.indexOf(i)]}）` : '');
      return { id: 'dif-' + i, type: '詞彙差異', title, stitle, sig, words, grammar: [], skip: [], unit: '', bars: [], say: true,
        look: words.length ? [A, B].map((w) => ({ word: w, q: slotQuery(w, words[0].w, 'both') })) : [],
        ask: { see: `看一看句子。「${A}」和「${B}」各和哪些詞一起出現？把它們圈出來。`, compare: '兩個詞的句子哪裡一樣？哪裡不一樣？', infer: `你覺得「${A}」比較強調什麼？「${B}」呢？`, test: '用你的想法判斷：新的句子該用哪一個詞？' },
        teach: [[A, x.a, x.egA], [B, x.b, x.egB]].map(([w, say, eg]) => `「${w}」${say.replace(new RegExp('^「?' + w + '」?'), '')}${eg.length ? `（例如：${eg.join('、')}）` : ''}`),
        any: !words.length, care: ['這是 AI 根據統計推論的差異，請用例句確認。', '「較凸顯」「較常」不等於「只能」。'] };
    });
  }
  /* 內建初稿以文字比對證據 */
  const fromAdvice = (a, ev) => ({ diff: a.diff || null, core: a.core, limits: a.limits, points: a.points.map(({ find, ...p }) => ({ ...p, ev: ev.filter((e) => find.some((f) => e.text.includes(f))) })), semantic: a.core, pragmatic: (a.points[0] && a.points[0].read) || '', confusion: a.points.map((p) => p.teach).filter(Boolean) });
  function digestText(d, g) {
    const N = { ok: '教師已採用', no: '教師不採用' }, pts = g.points.filter((p) => p.st !== 'no');
    return [`# 「${d.words.join('」和「')}」的用法歸納`, '', g.core, '', ...pts.flatMap((p, i) => [`## ${i + 1}. ${p.res}`, '', `- 可能的解釋：${p.read}`, `- 教學建議：${p.teach}`, ...p.ev.map((e) => `- 證據：${e.text}`), `- 核對：${N[p.st] || '尚未核對'}`, '']), ...(g.limits.length ? ['## 還不能確定的事', '', ...g.limits.map((x) => `- ${x}`), ''] : []), 'AI 依語料統計歸納，由教師核對。', credit(d)].join('\n');
  }
  const digestRecord = (g) => ['## 查詢結果歸納', '', `- 主要差異：${g.core}`, ...g.points.map((p) => `- ${{ ok: '採用', no: '不用' }[p.st] || '尚未核對'}：${p.res}${p.ed ? '（教師修改）' : ''}`), ''].join('\n');
  const STEPS = [['see', '觀察', '看一看'], ['compare', '比較', '比一比'], ['infer', '推論', '想一想'], ['test', '驗證', '試一試']];
  const credit = (d) => `${d.corpus ? corpusCredit(d) : `語料來源：國家教育研究院「臺灣華語文語料庫」（COCT）${d.queried ? `，查詢日期 ${d.queried}` : ''}。`}能力分級：國家教育研究院《TBCL華語文詞表2026修訂版》與《臺灣華語文能力基準語法點表》112-01-04（CC BY 4.0，語法點例句節錄自原表；語法點與語料現象的對應由本工具整理）。語料著作權屬國家教育研究院或原權利人所有。`;
  function worksheet(d, ps, teacher, opt) {
    return [`# 「${d.words.join('」和「')}」有什麼不同？${teacher ? '（教師版）' : ''}`, '', ...ps.flatMap((p) => [`## ${p.n}. ${teacher ? p.title : p.stitle}`, '',
      ...(p.groups ? p.groups.map((x) => `- ${x.word}：${x.items.map((i) => i.w).join('、')}`) : p.bars.map((b) => `- ${b.label}：${d.words[0]} ${b.less[0] ? '不到 ' : ''}${b.pct ? b.v[0].toFixed(1) + '%' : r1(b.v[0])}，${d.words[1]} ${b.less[1] ? '不到 ' : ''}${b.pct ? b.v[1].toFixed(1) + '%' : r1(b.v[1])}`)), '',
      ...p.grammar.map((x) => `- 語法：${x.name}｜例子：${x.ex}`), ...p.look.map((l) => `- 找例句：\`${l.q}\``), '', ...STEPS.map(([k, n, m]) => `- **${teacher ? n : m}**：${p.ask[k]}`), '',
      ...(opt ? ((s) => ['**需要幫忙的時候**', '', ...(s.words.length ? [`- 新詞：${s.words.map((x) => `${x.w}（${[x.py, x.g].filter(Boolean).join('，')}）`).join('、')}`] : []), ...(s.use.length ? [`- 用一用：選一、兩個詞寫句子：${s.use.map((x) => x.w).join('、')}`] : []), ...s.frames.map((f) => `- ${f.stepName}可以說：${f.text}`), ''])(scaffold(d, p, opt)) : []),
      ...(teacher ? [...p.teach.map((t) => `> 證據：${t}`), ...p.care.map((t) => `> 注意：${t}`), ...((p.skip || []).length ? [`> 沒有放進學習單的詞：${p.skip.map((x) => `${x.w}（${x.level ? `第 ${x.level} 級` : '詞表沒有'}）`).join('、')}`] : []), ''] : [])]),
    '## 我的規則', '', `- 我會用「${d.words[0]}」，當……`, `- 我會用「${d.words[1]}」，當……`, '- 我還不確定的是……', '', credit(d)].join('\n');
  }
  /* 單一詞模式：讀入一個詞的 COCT 搭配詞檔，只做統計（次數、比率、顯著搭配詞），不套用兩詞比較的框架 */
  function fromPastedSingle(word, code, text, minFreq = 5) {
    const c = CORPORA[code];
    if (!c) throw new Error(`不認得的語料庫「${code}」。`);
    if (!SG) throw new Error('單一詞模組沒有載入。');
    const r = SG.single(text, { corpusSize: c.size, minFreq, top: 30 });
    if (r.word && r.word !== word) throw new Error(`這個檔案查的是「${r.word}」，不是「${word}」。請確認檔案沒有放錯。`);
    return { mode: 'single', words: [word], source: 'COCT', queried: null, minFreq, corpus: { code, ...c }, result: r };
  }
  /* 單一詞結果：提供畫面與學習單共用的資料，只含統計數字與搭配詞 */
  function singleReport(d) {
    const r = d.result;
    return { mode: 'single', word: d.words[0], corpus: d.corpus.name, hits: r.hits, perMillion: r.perMillion, minFreq: r.minFreq, rows: r.rows.map((x) => ({ w: x.w, freq: x.freq, per1000: x.per1000, g2: x.g2 })), note: r.note, credit: corpusCredit(d) };
  }
  /* 來源說明：寫明語料代號、COCT 網址代號與總詞數，方便日後核對版本 */
  function corpusCredit(d) {
    if (d.parts && d.parts.length > 1) return `語料來源：國家教育研究院「臺灣華語文語料庫」，${d.parts.map((c) => `${c.name}（網址代號 ${c.slug}，總詞數 ${c.size.toLocaleString('en-US')}）`).join('、')}，兩者合併分析${d.queried ? `，查詢日期 ${d.queried}` : ''}。`;
    const c = d.corpus;
    return c ? `語料來源：國家教育研究院「臺灣華語文語料庫」，${c.name}（網址代號 ${c.slug}，總詞數 ${c.size.toLocaleString('en-US')}）${d.queried ? `，查詢日期 ${d.queried}` : ''}。` : '';
  }
  /* 結構化語料分析：統計完成後產出教師可讀的分析結果，再交給 DDL 設計。不含語料原句。 */
  const DDL_STAGES = [['predict', '猜一猜', '還沒看語料，先憑感覺選一選'], ['observe', '看例句', '讀教師挑好的語料原句，目標詞置中對齊，每句標書面語或口語'], ['induce', '逐步提問', '先點選找到的詞、再比較兩個詞，最後用自己的話寫出規則，再看參考說法'], ['apply', '驗一驗、用一用', '用沒看過的原句檢查規則；全部發現點做完後，一起做填空與造句']];
  function posSummary(d) {
    const c = d.corpora && d.corpora[0]; if (!c || !c.pos) return [];
    const tot = c.pos.map((p) => Object.values(p).reduce((s, x) => s + x, 0) || 1);
    const tags = [...new Set(c.pos.flatMap(Object.keys))].filter((t) => POS[t]);
    return tags.map((t) => ({ tag: t, name: POS[t][0], plain: POS[t][1], pct: c.pos.map((p, i) => +(100 * (p[t] || 0) / tot[i]).toFixed(1)) })).filter((x) => Math.max(...x.pct) >= 1).sort((a, b) => Math.max(...b.pct) - Math.max(...a.pct)).slice(0, 6);
  }
  function analysisReport(d, opt = {}, digest = null) {
    const [A, B] = d.words, o = outline(d, opt), sm = summary(d), ps = analyse(d, { ...opt, level: opt.level || 7 }), tb = opt.tbcl || new Map();
    const partners = (i) => [...new Set((o.side[i] || []).flatMap((x) => x.ws))].slice(0, 8);
    const vocabMap = new Map();
    for (const p of ps) for (const w of p.words || []) if (!vocabMap.has(w.w)) vocabMap.set(w.w, { w: w.w, level: w.level || tb.get(w.w) || null, tier: w.tier });
    const grammar = [];
    for (const p of ps) for (const g of p.grammar || []) if (!grammar.some((x) => x.id === g.id)) grammar.push({ id: g.id, name: g.name, level: g.level });
    const points = digest && digest.points ? digest.points : [];
    const confusion = (digest && digest.confusion && digest.confusion.length ? digest.confusion.map((x) => ({ point: x, teach: x, read: '' })) : points.map((p) => ({ point: p.res, teach: p.teach, read: p.read }))).slice(0, 6);
    const core = (digest && digest.core) || `「${A}」和「${B}」在常見搭配與用法場合上有可觀察的差異，適合讓學生先猜、再對照統計。`;
    return {
      words: d.words,
      diff: (digest && digest.diff) || null,
      core: {
        semantic: (digest && digest.semantic) || core,
        pragmatic: (digest && digest.pragmatic) || (points[0] && points[0].read) || `請對照「${A}」和「${B}」常用的場合，看是一時的情況，還是較長的狀態或固定說法。`,
      },
      collocations: {
        a: partners(0), b: partners(1), both: o.both || [],
        pos: posSummary(d),
        top: sm.map((c) => ({ name: c.name, a: c.top[0].slice(0, 6), b: c.top[1].slice(0, 6) })),
        note: (digest && digest.collocations) || '',
      },
      tbcl: {
        level: opt.level || 3,
        vocab: [...vocabMap.values()].slice(0, 16),
        grammar: grammar.slice(0, 8),
        summary: (digest && digest.tbcl) || `學習單用詞以 TBCL 第 ${opt.level || 3} 級為上限；較難的搭配詞只在作為關鍵證據時放入，並附簡單解釋。`,
      },
      confusion: confusion.length ? confusion : ps.slice(0, 4).map((p) => ({ point: p.title, teach: (p.care && p.care[0]) || '請用統計與例句確認，不要把「較常」說成「只能」。', read: (p.teach && p.teach[0]) || '' })),
      limits: (digest && digest.limits) || ['統計只能說明常見程度，不能單獨決定一句話對不對。', '詞類與斷詞為自動標記，教學前請教師核對。'],
      source: digest ? (digest.by || 'analysis') : 'statistics',
      note: '本分析只使用詞頻、搭配與詞類統計，不含語料庫原句。',
    };
  }
  /* 依分析結果設計四階段 DDL 學習任務。提問為教學自編，不是語料原句。 */
  function ddlFromAnalysis(d, report, opt = {}) {
    const [A, B] = d.words, r = report || analysisReport(d, opt), aTop = (r.collocations.a || []).slice(0, 3), bTop = (r.collocations.b || []).slice(0, 3);
    const mix = [...aTop, ...bTop].slice(0, 4), hint = (r.confusion[0] && (r.confusion[0].teach || r.confusion[0].point)) || r.core.semantic;
    const custom = opt.custom || {};
    return {
      words: d.words,
      note: '以下提問是教師可修改的教學設計，依據語料統計與分析結果撰寫，不是 COCT 語料原句。',
      stages: [
        { id: 'predict', title: DDL_STAGES[0][1], goal: DDL_STAGES[0][2], prompt: custom.predict || `還沒看例句前，先猜：哪一個詞比較常和「${aTop[0] || '…'}」一起用？「${bTop[0] || '…'}」呢？`, hint: '猜錯沒關係。答案到「驗一驗」才揭曉，不給統計數字。' },
        { id: 'observe', title: DDL_STAGES[1][1], goal: DDL_STAGES[1][2], prompt: custom.observe || `讀「${A}」和「${B}」的語料原句（目標詞置中對齊）。不懂的詞，滑鼠停在詞上或點一下看英文。`, evidence: { a: aTop, b: bTop, both: r.collocations.both, pos: r.collocations.pos }, hint: '學生只看句子，不看統計圖表；每句後面標書面語或口語，不分開歸納。' },
        { id: 'induce', title: DDL_STAGES[2][1], goal: DDL_STAGES[2][2], prompt: custom.induce || `先在句子裡找出「${A}」旁邊常有的詞（例如${aTop.map((w) => `「${w}」`).join('') || '……'}），再找「${B}」的，接著比一比，最後用自己的話寫規則。`, hint: `教師要學生歸納的方向：${hint}`, review: true },
        { id: 'apply', title: DDL_STAGES[3][1], goal: DDL_STAGES[3][2], prompt: custom.apply || `用沒看過的原句填空：選「${A}」還是「${B}」？看原句用的是哪一個，再想想規則要不要改。最後用兩個詞各寫一個句子。`, hint: '原句用了某個詞，不表示另一個詞一定不能用；回饋會提醒學生比較意思或語氣。', feedback: true },
      ],
    };
  }
  function analysisText(d, report) {
    const r = report || analysisReport(d);
    return [`# 「${d.words.join('」和「')}」AI 語料分析結果`, '', `## 核心語義／語用差異`, r.core.semantic, r.core.pragmatic, '', `## 顯著搭配詞與詞性對照`, `「${d.words[0]}」較突出：${r.collocations.a.join('、') || '（無）'}`, `「${d.words[1]}」較突出：${r.collocations.b.join('、') || '（無）'}`, ...r.collocations.pos.map((x) => `${x.name}：${d.words[0]} ${x.pct[0]}%、${d.words[1]} ${x.pct[1]}%`), '', `## TBCL 詞彙／語法分級摘要`, r.tbcl.summary, ...r.tbcl.vocab.map((x) => `- ${x.w}${x.level ? `（第 ${x.level} 級）` : ''}`), ...r.tbcl.grammar.map((x) => `- ${x.name}（第 ${x.level} 級）`), '', `## 學習者常見混淆點與教學建議`, ...r.confusion.map((x, i) => `${i + 1}. ${x.point}${x.teach && x.teach !== x.point ? `｜建議：${x.teach}` : ''}`), '', r.note].join('\n');
  }
  const G2 = (a, na, b, nb) => G(a, na, b, nb), log2ratio = (a, na, b, nb) => Math.log2(((a || 0.5) / na) / ((b || 0.5) / nb));
  const api = { tidySay, tidyDiff, cover, cutTB, quizOf, rateOf, mergeAI, remapRefs, allot, support, DIM_C, diffDims, dimLabel, diffPoints, G2, log2ratio, tierOf, FORMULA_OPEN, formulaQuery, tidySlots, reviseSpec, parseFormula, lineIssues, snippet, validateSpec, parseFrame, frameQuery, frameText, parseRequest, queries, slotQuery, checkQuery, parseColloc, parseBreakdown, parseConcordance, corpusOf, concSampler, sentenceOf, exampleCandidates, collocContext, segment, guide, reference, cues, tagged, tagLine, lineCount, mergeCorpora, fromBreakdown, fromPasted, fromCollocSets, fromPastedSingle, singleReport, corpusCredit, CORPORA, measure, analyse, worksheet, scaffold, sign, status, merged, adopted, record, aiPrompt, readAI, loadAdvice, quiz, feedback, sheetData, over, summary, evidence, outline, digestPrompt, readDigest, verify, fromAdvice, digestText, digestRecord, STEPS, DDL_STAGES, analysisReport, ddlFromAnalysis, analysisText, credit, r1 };
  g.Obs = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
