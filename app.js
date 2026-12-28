/* 華語 COCT 偵探社：平台介面。分析在 engine.js，學生學習單在 sheet.js。 */
{
const $ = (i) => document.getElementById(i), E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* 內建詞組也把書面語與口語合併分析 */
const merge1 = (d) => (d.corpora.length > 1 ? { ...d, parts: d.corpora.map((c) => ({ ...(Object.values(Obs.CORPORA).find((k) => k.slug === c.id) || {}), id: c.id, name: c.name })), corpora: Obs.mergeCorpora(d.corpora) } : d);
/* 示範只放高興／快樂。more.js 的另外兩組只有統計、沒有例句，做不出學習單，先不載入 */
const SETS = [DEMO].map(merge1), KEY = 'obs-v2', FACES = ['query', 'ddl', 'help'], TABS = ['teacher', 'student', 'answers', 'record'], F = ['req', 'w1', 'w2', 't1', 't2', 'cn', 'lv', 'sf'];
let WORDS = ['', ''], D = SETS[0], P = [], face = 'query', tab = 'teacher', ready = true, cap = {}, S = { rev: {}, ans: {} };
/* 兩種模式、五個步驟的狀態（說明見檔尾） */
let HPOP = false, HK = '', CUR = 0, EDIT = false, TOUR = true, TD = 0, SUB = 1, CONF = false, AV2 = false, AV3 = false, WASREADY = false, MINE = null, DFM = false, W4O = null, RETRY = null, FBUSY = false, VER = 'A', RESTORED = '';
const WS = { t: 1, m: 1 }, WZN = ['提出需求', '檢索語料', '匯入檔案', '檢視結果', '設計任務'];
const LENS = '<svg class="lz" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 15.5L22 22" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
const SCT = { 1: ['您想查哪個詞？', '用一句話說出來，系統先整理成查詢需求，您確認後才去查。'], 2: ['到 COCT 檢索例句', '複製查詢式，貼到 COCT 的查詢框。'], 3: ['匯入找到的資料', '系統會把例句對齊，讓要看的詞排成一欄。'], 4: ['從例句看出差別', '先看差在哪裡，再回到例句核對。'], 5: ['換學生自己找規則', '挑好要教的差異，做成學生觀察例句的學習單。'], help: ['怎麼用這個網站', '五個步驟，從提出需求到學生自己找出規則。'] };
const isUser = () => !!(D.user || (D.corpora && D.corpora[0] && D.corpora[0].id === 'user'));
const key = () => D.words.join('/') + (isUser() ? '/' + D.corpora.map((c) => c.name).join('+') : ''), rkey = () => key() + (ver() === 'B' ? '#B' : ''), rev = () => (S.rev[rkey()] ||= {}), opt = () => ({ tbcl: TBCL, grammar: GRAMMAR, level: lvNow(), gloss: GLOSS[D.words.join('/')] || {}, l1: (globalThis.GLOSS_L1 || {})[D.words.join('/')] || {} });
/* 兩種級別的版本：B 版的核對紀錄另存一份（紀錄名稱加 #B，_lv 是級別，_on 是有沒有在用），同一套程式依 VER 讀寫 A 或 B。
   只有「DDL 學習」頁分版本；AI 還在做的時候不能換版本，也不會寫錯地方 */
function recB() { return S.rev[key() + '#B']; }
function twoOn() { const b = recB(); return !!(b && b._on); }
function ver() { return VER === 'B' && (FBUSY || face === 'ddl') && twoOn() ? 'B' : 'A'; }
function lvOf(v) { return v === 'B' ? recB()._lv : +$('lv').value; }
function lvNow() { return lvOf(ver()); }
/* 暫時換成某一版來計算（例如一次發兩版），做完換回來 */
function asVer(v, f) { const o = [VER, P]; VER = v; P = points(); try { return f(); } finally { [VER, P] = o; } }
const save = () => { if (!TOUR && ready && S.saved && D && D.words && isUser() && S.saved[key()]) S.saved[key()].t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} push(); };
const demoSup = () => D && D.words.join('/') === '高興/快樂' && !isUser() && !lkConcs().some(Boolean);
const guestDemo = () => !window.SB_SESSION && !window.claude && D && D.words && D.words.join('/') === '高興/快樂' && !isUser();
const demoL = () => ((ver() === 'B' ? globalThis.DEMO_LINES_B : globalThis.DEMO_LINES) || {})[D.words.join('/')];
/* 訪客示範：只放有示範例句的發現點，讓評審走完整個流程 */
const previewRev = () => { const R = { ...rev() }, L = demoL(); P.forEach((p) => { const o = R[p.id] || {}; if (Obs.status(p, R) !== 'ok' && (!L || L[p.id])) R[p.id] = { ...o, st: 'ok', src: Obs.sign(p), lines: o.lines || '' }; }); return R; };
/* 沒有例句的發現點不放進學生頁（否則學生會看到空的「看例句」） */
const noEmpty = (d) => ({ ...d, items: d.items.filter((x) => x.lines.length) });
const sheet = () => noEmpty(withGloss(Obs.sheetData(D, P, guestDemo() && tab === 'student' && !Obs.adopted(P, rev()).length ? previewRev() : rev(), opt(), $('sf').value)));
/* 學習單的英文簡譯：只收這份學習單句子裡用到的詞（拼音以 TBCL 為準），匯出的單一 HTML 不必帶整本詞典。
   詞典還沒載入時先不放，載入後重畫。 */
function withGloss(data) {
  if (!globalThis.CEDICT) { if (!GL.failed) loadDict(() => { if (globalThis.CEDICT && face === 'ddl' && tab === 'student') draw(); }); return { ...data, gl: {} }; }
  const gl = {};
  for (const it of data.items) for (const l of [...it.lines, ...it.test]) for (const [w, h] of Obs.segment(l.t, data.words, isWord)) {
    if (!h || gl[w] || data.words.includes(w)) continue; const g = glossOf(w); if (!g.en) continue;
    gl[w] = { py: g.py, en: g.en };
  }
  return { ...data, gl };
}
/* 雲端同步：在 GitHub Pages 登入後，核對紀錄也存到 Supabase（資料表 analyses，只限本人讀寫）。其他環境只存在這個瀏覽器。 */
let cloudT = null;
const AIN = () => cap.ai || 'Claude';
const cloud = () => (window.SB && window.SB_SESSION ? window.SB : null), setCloud = (m) => { const el = $('cloud'); if (el) el.textContent = m; };
function push() {
  const sb = cloud(); if (!sb || !D || !D.words) return;
  const k = key(), mine = (S.saved || {})[k], pick = (f) => (S[f] || {})[k], data = isUser() ? { ...D, _ws: { dig: pick('dig'), look: pick('look'), dfuse: pick('dfuse'), dfp: pick('dfp'), P: mine && mine.P, lk: mine && mine.lk } } : null;
  const rows = [k, k + '#B'].filter((x) => (S.rev[x] && Object.keys(S.rev[x]).length) || (x === k && isUser() && mine)).map((x) => ({ key: x, title: D.words.join('／') + (x === k ? '' : '（B 版）'), review: S.rev[x] || {}, data })); if (!rows.length) return;
  clearTimeout(cloudT);
  cloudT = setTimeout(async () => {
    const { error } = await sb.from('analyses').upsert(rows, { onConflict: 'owner,key' });
    setCloud(error ? '雲端儲存失敗，紀錄仍保存在這個瀏覽器。' : `已存到雲端（${new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}）`);
  }, 800);
}
async function pull() {
  const sb = cloud(); if (!sb) return;
  const { data, error } = await sb.from('analyses').select('key,review,data,updated_at');
  if (error) return setCloud('讀不到雲端紀錄，先使用這個瀏覽器的紀錄。');
  let n = 0;
  for (const row of data) { const loc = S.rev[row.key]; if ((!loc || !Object.keys(loc).length) && row.review && Object.keys(row.review).length) { S.rev[row.key] = row.review; n++; }
    /* 別台電腦存的學習單：放進「我的學習單」清單 */
    const d = row.data; if (!d || !d.words || d.words.length < 2 || row.key.endsWith('#B') || (S.saved ||= {})[row.key]) continue;
    const { _ws, ...D0 } = d, w = _ws || {}; S.saved[row.key] = { D: D0, P: w.P, lk: w.lk, t: Date.parse(row.updated_at) || 0 }; for (const f of ['dig', 'look', 'dfuse', 'dfp']) if (w[f] != null && !(S[f] ||= {})[row.key]) S[f][row.key] = w[f]; n++; }
  if (n) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} if (typeof draw === 'function') draw(); }
  setCloud(`已登入，雲端有 ${data.length} 組核對紀錄。`);
  push();
}
window.addEventListener('sb-ready', () => { if (P.length) draw(); pull(); });
/* 複製：先用剪貼簿 API；被瀏覽器或內嵌頁擋下時，改用選取文字後複製的舊方法 */
const copyOld = (t) => { const x = document.createElement('textarea'); x.value = t; x.setAttribute('readonly', ''); x.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(x); x.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} x.remove(); return ok; };
const copy = async (b, t) => { const o = b.dataset.o || (b.dataset.o = b.textContent); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { ok = copyOld(t); } b.textContent = ok ? '已複製' : '無法複製，請手動選取'; setTimeout(() => (b.textContent = o), 1600); };
const fullRecord = () => { const g = (S.dig || {})[key()], r = Obs.record(D, P, rev()); return g && g.src === stamp() ? r.replace(/\n\n## /, `\n\n${Obs.digestRecord(g)}\n## `) : r; };
const n0 = (x) => Math.round(x).toLocaleString();

/* ── 介面一：動口查 COCT ── */
const stamp = () => JSON.stringify(D.mode === 'single' ? [D.result && D.result.hits] : (D.corpora || []).map((c) => c.hits));
let EV = [];
/* 歸納一次只顯示一點：PT 是目前顯示的點，平板上逐點核對，不必一次捲過整頁 */
let PT = 0;
function ptNav(g) {
  const n = g.points.length;
  if (!n) return '';
  PT = Math.min(Math.max(PT, 0), n - 1);
  return `<nav class="ptnav" aria-label="逐點看歸納">
    <button type="button" data-pt="${PT - 1}" ${PT === 0 ? 'disabled' : ''}>上一點</button>
    <span class="ptdots">${g.points.map((x, i) => `<button type="button" class="dot" data-pt="${i}" aria-label="第 ${i + 1} 點" ${i === PT ? 'aria-current="step"' : ''}></button>`).join('')}</span>
    <span class="mute" aria-live="polite">第 ${PT + 1}／${n} 點</span>
    <button type="button" data-pt="${PT + 1}" ${PT === n - 1 ? 'disabled' : ''}>下一點</button>
  </nav>`;
}
function digest() { const k = key(), g = (S.dig ||= {})[k]; if (g && g.src === stamp()) { Obs.diffDims(g.diff); return g; } const a = ADVICE[D.words.join('/')]; return a && !isUser() ? { ...Obs.fromAdvice(a, EV), src: stamp(), by: 'Claude 預先歸納' } : null; }
const keep = (g) => { (S.dig ||= {})[key()] = g; save(); };
const known = () => { const g = digest(); return g ? g.points.filter((x) => x.st === 'ok' || x.ed) : []; };
const FLD = [['res', '語料結果'], ['read', '可能的解釋'], ['teach', '教學建議']];
function reportNow() { return Obs.analysisReport(D, opt(), digest()); }
/* ── 觀察清單（詳細分析的第 3 個小分頁）：依詞類列出固定的觀察面向，教師勾選最多 3 項成為學習單的發現點 ── */
const lk = () => { const L = ((S.look ||= {})[key()] ||= {}); if (!Array.isArray(L.picked)) L.picked = null; L.judge ||= {}; L.pick ||= {}; L.ai ||= {}; L.note ||= {}; return L; };
const lkConcs = () => (CONC.k === D.words.join('/') ? CONC.c : [null, null]).slice(0, D.words.length);
const lkStamp = () => lkConcs().map((c) => (c ? c.rows.length : 0)).join('+');
const lkTagged = () => lkConcs().some((c) => c && c.rows.some((r) => r.tok));
let LKC = { sig: '', list: null }, P0 = [], LKUSED = false;
function lkList() {
  const L = lk(), sig = [key(), lkStamp(), JSON.stringify(L.pick), JSON.stringify(L.ai), stamp()].join('|');
  if (LKC.sig === sig) return LKC.list;
  const list = Look.checklist(D, lkConcs(), { tbcl: TBCL, grammar: GRAMMAR, pick: L.pick });
  list.rows = list.rows.map((r) => { const a = L.ai[r.dim]; return a && a.src === lkStamp() ? { ...r, ...a } : r; });
  LKC = { sig, list }; return list;
}
const lkPicked = (list) => { const L = lk(); return L.picked ? L.picked.filter((d) => list.rows.some((r) => r.dim === d)) : Look.preselect(list); };
/* 學習單的發現點：教師勾過，或放了帶詞類標記的例句檔時，改用清單；示範資料與只有搭配詞檔時沿用原本的發現點 */
function lookPoints(base) {
  const L = lk(); LKUSED = false; if (!Look.useList({ picked: L.picked, tagged: lkTagged(), adopted: base.filter((p) => Obs.status(p, rev()) === 'ok').length })) return base;
  const list = lkList(), seen = new Set(), pts = lkPicked(list).map((d) => list.rows.find((r) => r.dim === d)).filter(Boolean)
    .map((r) => Look.toPoint(r, D, base, { tbcl: TBCL, level: lvNow() })).filter((p) => !seen.has(p.id) && seen.add(p.id));
  if (!pts.length) return base; LKUSED = true; return pts;
}
const CFC = { 高: 'hi', 中: 'mid', 無明顯差異: 'lo', 資料不足: 'na' }, SUBN = ['名詞', '動作動詞', '狀態動詞', '量詞', '副詞', '介詞', '連詞', '助詞'], JUDGE = ['可用', '可用但少見', '不自然', '不可用'];
/* 證據：統計項目和例句原文（例句只取原句，不改字） */
function lkEvidence(r) {
  const cs = lkConcs(), rowsOf = (i) => (cs[i] ? cs[i].rows : []), ws = D.words, out = [];
  const st = (r.ev.stats || []).slice(0, 8);
  if (st.length) out.push(`<ul class="lkst">${st.map((x) => `<li>${E(x.w)}${x.note ? `<small>（${E(x.note)}）</small>` : ''}：${x.a != null ? ws.map((w, i) => `${E(w)} ${[x.a, x.b][i]}`).join('，') : `${x.n} 次${x.pct != null ? `（${x.pct}%）` : ''}`}${x.conf ? ` <span class="cf ${CFC[x.conf]}">${E(x.conf)}</span>` : ''}</li>`).join('')}</ul>`);
  const lines = [];
  if (r.dim === 'C4') (r.ev.lines || []).forEach(([i, j]) => { const a = rowsOf(0)[i], b = rowsOf(1)[j]; if (a && b) lines.push(a.t, b.t); });
  else if ((r.ev.lines || []).length && typeof r.ev.lines[0] === 'string') r.ev.lines.slice(0, 4).forEach((id) => { const [i, k] = id.split('-').map(Number), x = rowsOf(i)[k]; if (x) lines.push(x.t); });
  else if ((r.ev.lines || []).length) [...r.ev.lines, ...(r.ev.edge || [])].slice(0, 6).forEach((k) => { const x = rowsOf(0)[k]; if (x) lines.push(x.t); });
  else st.slice(0, 3).forEach((x) => { const c = String(x.w).replace(/^[前後]：/, '').replace(/[XNV\s]/g, ''); if (!c || c.length > 4) return; ws.forEach((w, i) => { const y = rowsOf(i).find((z) => z.t.split(w).length === 2 && z.t.replace(w, '').includes(c) && z.t.length <= 40); if (y) lines.push(y.t); }); });
  if (lines.length) out.push(`<ol class="lkex">${[...new Set(lines)].slice(0, 6).map((t) => `<li>${E(t)}</li>`).join('')}</ol>`);
  /* 本次樣本未見或很少見的，附全語料查詢式，讓教師自己到 COCT 確認 */
  if (ws.length === 2) st.filter((x) => x.a != null && Math.min(x.a, x.b) <= 1 && Math.max(x.a, x.b) >= 5 && /^[\u3400-\u9fff]{1,4}$/.test(x.w)).slice(0, 2).forEach((x) => { const w = ws[x.a <= 1 ? 0 : 1], q = Obs.slotQuery(w, x.w, 'both'); out.push(`<p class="lkq">「${E(w)}」配「${E(x.w)}」${x.a + x.b ? '少見' : '本次樣本未見'}，可到 COCT 查全語料：<code>${E(q)}</code> <button type="button" data-lk-q="${E(q)}">複製</button></p>`); });
  return out.join('') || '<p class="mute">沒有可列的證據。</p>';
}
function lookHTML() {
  const L = lk(), list = lkList(), picked = lkPicked(list), login = !!cloud(), hd = list.header;
  const card = (w, i) => { const c = list.cls[i] || {}, cross = c.cls === '跨類' || c.picked; return `<div class="lkcard"><h4>${E(w.w)}</h4><p>${w.hits.map((h, k) => (h ? `${E(w.names[k] || '')} ${n0(h)} 次${w.perM[k] ? `（每 100 萬詞 ${w.perM[k]}）` : ''}` : '')).filter(Boolean).join('；') || '<span class="mute">沒有次數資料</span>'}</p>
    <p>詞類：${c.sub ? E(c.sub) : c.cls === '跨類' ? '跨類' : '<span class="mute">例句沒有詞類標記</span>'}${c.dist && c.dist.length ? `<small class="mute">（${c.dist.map((x) => `${E(x.tag)} ${x.pct}%`).join('、')}）</small>` : ''}${w.level ? `｜TBCL 第 ${w.level} 級` : ''}｜例句 ${n0(w.n)} 句</p>
    ${cross ? `<label class="lksub">這次當作：<select data-lk-sub="${E(w.w)}"><option value="">請選一類</option>${SUBN.map((x) => `<option ${L.pick[w.w] === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}</div>`; };
  const aiBtn = (r) => { if (!r.ai || (r.method === '標' && r.conf !== '資料不足' && r.ai.kind === 'label')) return ''; const lab = r.ai.kind === 'label' ? '請 AI 標記這些句子' : r.ai.kind === 'note-then-label' ? '請 AI 分群命名' : '請 AI 命名／註解'; return `<p class="lkai"><button type="button" data-lk-ai="${r.dim}" ${login ? '' : 'disabled title="登入後才能使用"'}>${lab}</button>${login ? '' : '<small class="mute">登入後才能使用</small>'}<span data-lk-st role="status"></span></p>`; };
  const row = (r) => `<tr data-dim="${r.dim}" class="${r.must ? 'lk-m' : 'lk-o'}"><th scope="row"><span class="lkt ${r.must ? 'lk-m' : 'lk-o'}">${r.must ? (r.upgraded ? '升為必看' : '必看') : '選看'}</span><span class="lkn">${E(r.dim)} ${E(r.name)}</span>${r.desc && r.desc !== r.name ? `<small class="lkd">${E(r.desc)}</small>` : ''}</th>
    <td>${E(Look.soften(r.seen))}${L.note[r.dim] ? `<p class="infer"><span class="lkt">推論</span>${E(L.note[r.dim])}</p>` : ''}${aiBtn(r)}</td>
    <td><details><summary>證據</summary>${lkEvidence(r)}</details></td><td>${n0(r.n)}</td><td><span class="cf ${CFC[r.conf]}">${E(r.conf)}</span></td><td>${r.tagDep ? '高' : '低'}</td><td>${(r.limits || []).map(E).join('；') || '—'}</td>
    <td><select data-lk-judge="${r.dim}" aria-label="${E(r.dim)} 教師語感"><option value="">—</option>${JUDGE.map((x) => `<option ${L.judge[r.dim] === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>${DFM ? '' : `<td><input type="checkbox" data-lk-pick="${r.dim}" aria-label="把 ${E(r.dim)} 放進學習單" ${picked.includes(r.dim) ? 'checked' : ''}></td>`}</tr>`;
  return `<section id="look" aria-label="觀察清單"><h3>觀察清單</h3><p class="mute">依詞類列出固定要看的面向。「必看」每一項都看過。${DFM ? '這裡是分析的依據；要放進學習單的差異，請在最上面的「詞彙差異說明」勾選。' : '勾選最多 3 項放進學習單。'}${E(hd.note)}</p>
  <div class="lkcards">${hd.words.map(card).join('')}</div>${list.note ? `<p class="band lknote">${E(list.note)}</p>` : ''}
  ${list.rows.length ? `<div class="lkwrap"><table class="look"><colgroup><col style="width:150px"><col style="width:230px"><col style="width:240px"><col style="width:60px"><col style="width:92px"><col style="width:66px"><col style="width:150px"><col style="width:112px">${DFM ? '' : '<col style="width:64px">'}</colgroup><thead><tr><th>面向</th><th>語料看到什麼</th><th>證據</th><th>樣本</th><th>可信度</th><th>標記依賴度</th><th>限制</th><th>教師語感</th>${DFM ? '' : '<th>放進學習單</th>'}</tr></thead><tbody>${list.rows.map(row).join('')}</tbody></table></div>` : ''}
  ${DFM ? '' : `<p id="lkmsg" role="status" class="mute">已勾 ${picked.length}／3 項${L.picked ? '' : '（系統預設，可以改）'}。</p>`}</section>`;
}
async function lkAI(dim, b) {
  const L = lk(), row = lkList().rows.find((r) => r.dim === dim), st = b.parentNode.querySelector('[data-lk-st]'), sb = cloud();
  if (!row || !row.ai) return; if (!sb) { st.textContent = '這項 AI 功能要登入後才能使用。'; return; }
  b.disabled = true; st.innerHTML = waitHTML('AI 正在分析中，請稍候'); busy('lk', true);
  try {
    if (row.ai.kind === 'label') {
      const AB = lkConcs().map((c) => (c ? c.rows : [])), rq = Look.labelRequest(row, AB, D.words);
      if (!rq || !rq.sentences.length) throw new Error('沒有可以標記的句子，請先匯入例句檔。');
      const { data, error } = await sb.functions.invoke('label-sentences', { body: rq }); if (error) throw new Error('目前無法標記，請稍後再試。');
      const got = Look.applyLabels(row, data, AB, D.words); L.ai[dim] = { src: lkStamp(), ev: got.ev, conf: got.conf, seen: got.seen, n: got.n, nAB: got.nAB, limits: got.limits };
    } else {
      if (!cap.sample) throw new Error('這項 AI 功能要登入後才能使用。');
      const r = await cap.sample(Look.notePrompt(row, D)), t = String((r && r.text) || '').trim().slice(0, 200);
      if (!t) throw new Error('AI 沒有回覆，請再試一次。');
      if (row.ai.kind === 'note-then-label') { const g = Look.setGroups(row, t); L.ai[dim] = { src: lkStamp(), ai: g.ai, seen: g.seen }; } else L.note[dim] = Look.soften(t);
    }
    busy('lk', false); save(); draw();
  } catch (x) { busy('lk', false); st.textContent = (x && x.message) || '目前無法使用 AI，請稍後再試。'; b.disabled = false; }
}
$('res').addEventListener('change', (e) => {
  const t = e.target, L = lk();
  if (t.dataset.lkPick) {
    const list = lkList(); if (!L.picked) L.picked = lkPicked(list);
    if (t.checked) { if (L.picked.includes(t.dataset.lkPick)) return; if (L.picked.length >= 3) { t.checked = false; $('lkmsg').textContent = '最多 3 項。請先取消一項，再勾這一項。'; return; } L.picked.push(t.dataset.lkPick); }
    else L.picked = L.picked.filter((d) => d !== t.dataset.lkPick);
    save(); P = lookPoints(P0); $('lkmsg').textContent = `已勾 ${L.picked.length}／3 項。`; return;
  }
  if (t.dataset.lkJudge) { L.judge[t.dataset.lkJudge] = t.value; save(); return; }
  if ('lkSub' in t.dataset) { if (t.value) L.pick[t.dataset.lkSub] = t.value; else delete L.pick[t.dataset.lkSub]; L.picked = null; save(); draw(); }
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-lk-back]'); if (!b) return; SUB = 3; W4O = true; go('query'); const w = document.querySelector('#wz [data-w="4"]'); if (w && !w.disabled) w.click(); const t = document.querySelector('[data-sub="3"]'); if (t) t.click(); $('look')?.scrollIntoView(); });
function analysisHTML() {
  const r = reportNow(), demo = guestDemo();
  const pos = r.collocations.pos.length ? `<table class="sg"><thead><tr><th>詞在句子裡的用法</th><th class="wa">${E(D.words[0])}</th><th class="wb">${E(D.words[1])}</th></tr></thead><tbody>${r.collocations.pos.map((x) => `<tr><td>${E(x.name)}<br><small>${E(x.plain)}</small></td><td>${x.pct[0]}%</td><td>${x.pct[1]}%</td></tr>`).join('')}</tbody></table>` : '<p class="mute">這組資料沒有詞類統計。</p>';
  return `<section id="airep" aria-label="AI 語料分析結果"><h3>${r.source === 'statistics' ? '語料分析結果<small class="mute">（系統依統計整理，尚未使用 AI）</small>' : demo ? '語料分析結果<small class="mute">（示範：預先寫好的分析）</small>' : 'AI 語料分析結果'}</h3>
  <article class="core1"><h4>核心語義／語用差異</h4><p>${E(r.core.semantic)}</p><p>${E(r.core.pragmatic)}</p></article>
  <details class="how" style="margin-top:12px"><summary>看完整分析：搭配詞與詞性、TBCL 分級、教學建議</summary>
  <p class="mute">${demo ? '示範模式顯示的是依「高興／快樂」統計預先寫好的分析，不是即時呼叫 AI。' : `${E(r.source)}。`} ${E(r.note)}</p>
  <div class="rep">
    <article><h4>顯著搭配詞與詞性對照</h4><p><span class="wa">「${E(D.words[0])}」較突出：</span>${r.collocations.a.map(E).join('、') || '（無）'}</p><p><span class="wb">「${E(D.words[1])}」較突出：</span>${r.collocations.b.map(E).join('、') || '（無）'}</p>${r.collocations.both.length ? `<p><span class="mute">兩個詞都常見：</span>${r.collocations.both.map(E).join('、')}</p>` : ''}${pos}</article>
    <article><h4>TBCL 詞彙／語法分級摘要</h4><p>${E(r.tbcl.summary)}</p><p>${r.tbcl.vocab.slice(0, 10).map((x) => `${E(x.w)}${x.level ? `（第 ${x.level} 級）` : ''}`).join('、') || '（尚無分級詞）'}</p>${r.tbcl.grammar.length ? `<ul>${r.tbcl.grammar.map((x) => `<li>${E(x.name)}（第 ${x.level} 級）</li>`).join('')}</ul>` : ''}</article>
    <article><h4>學習者常見混淆點與教學建議</h4><ol>${r.confusion.map((x) => `<li>${E(x.point)}${x.teach && x.teach !== x.point ? `<br><small>建議：${E(x.teach)}</small>` : ''}</li>`).join('')}</ol></article>
  </div>
  ${r.limits.length ? `<p class="mute">還不能確定的事：${r.limits.map(E).join('；')}</p>` : ''}</details></section>`;
}
const lvSel = () => `<label class="lvs">學生的級別 <select data-lv2>${[...$('lv').options].map((o) => `<option value="${o.value}" ${o.value === $('lv').value ? 'selected' : ''}>${E(o.textContent)}</option>`).join('')}</select></label>`;
document.addEventListener('change', (e) => { if (e.target.dataset && 'lv2' in e.target.dataset) { $('lv').value = e.target.value; draw(); } });
/* 「設計任務」頁：只有一個主要按鈕，名稱直接說明下一步會發生什麼；四階段說明收起來 */
function w5HTML() {
  const g = digest(), d = g && g.diff, pk = d ? dfPicks(d) : [], st = P.map((q) => Obs.status(q, rev())), ok = st.filter((x) => x === 'ok').length;
  const started = P.some((q) => { const r = rev()[q.id]; return r && (r.st || r.lines); }), all = P.length && st.every((x) => x !== 'todo');
  const hasC = concs(D.words)[0] || concs(D.words)[1], ai = cap.sample && !guestDemo();
  let body;
  if (started && all && ok) body = `<p class="w5st">✓ 初稿已完成，${P.length} 個發現點都確認了（採用 ${ok} 個）。</p><p><button type="button" class="go big" data-w5="next">預覽並發給學生</button></p>`;
  else if (started) body = `<p class="w5st">學習單初稿：已確認 ${st.filter((x) => x !== 'todo').length}／${P.length} 點（採用 ${ok} 點）。</p><p><button type="button" class="go big" data-w5="go">繼續確認</button></p>`;
  else {
    const list = d ? `<p>這次勾選的差異：${pk.length ? pk.map((i) => `<span class="w5pk">☑ ${E(Obs.dimLabel(d.items[i]))}${d.items[i].topic ? `：${E(d.items[i].topic)}` : ''}</span>`).join('') : '<b class="bad">（還沒有勾選）</b>'} <button type="button" class="linkb" data-df-back>回去修改勾選</button></p>` : '';
    const why = !hasC ? '請先在「匯入檔案」匯入兩個詞的例句檔（concordance），AI 才能挑例句。' : !cap.sample ? '登入後才能請 AI 做初稿。' : guestDemo() ? '這是示範資料，按下會直接放入示範用的例句和提問。' : d && !pk.length ? '請至少勾選一個差異。' : '';
    body = `${list}<p>${lvSel()} <small class="mute">AI 依這個級別挑例句、寫提問。</small></p><p><button type="button" class="go big" data-w5="ai" ${(!hasC || !cap.sample || (d && !pk.length)) && !guestDemo() ? 'disabled' : ''}>請 AI 做學習單初稿</button></p>
    <p class="mute">${why ? E(why) : 'AI 會依勾選的差異先挑例句、再寫提問，約需 30 秒。完成後一次確認一個發現點：留下或換例句、看學生畫面、按「採用」。'}</p>
    <p class="mute">不用 AI 也可以：<button type="button" class="linkb" data-w5="go">自己動手確認</button></p>`;
  }
  return `<section class="w5go" aria-label="設計任務"><h3>設計任務：做 DDL 學習單</h3>${body}</section>
  <details class="w5how"><summary>學生會經歷的四個階段（說明）</summary>${ddlPlanHTML()}</details>`;
}
function ddlPlanHTML() {
  const plan = Obs.ddlFromAnalysis(D, reportNow(), opt());
  return `<section id="ddlplan-box" aria-label="學生會經歷的四個階段"><p class="mute">${E(plan.note)}</p><ol class="ddl4">${plan.stages.map((s, i) => `<li><b>${i + 1}. ${E(s.title)}</b><p>${E(s.prompt)}</p><small>${E(s.hint)}</small></li>`).join('')}</ol></section>`;
}
function digestHTML() {
  const g = digest(), started = P.some((q) => (rev()[q.id] || {}).lines) && !guestDemo();
  return `<section id="dg" aria-label="AI 協助歸納"><h3>AI 歸納重點</h3><p class="mute">${g ? `${E(g.by)}。文字可以直接修改，改過的內容會提供給 AI 寫提問時參考。` : '分析會依這次的統計，說明主要差異、可能的解釋和教學建議。每一點都要附語料證據。'}</p>
  ${g ? `<textarea class="core" data-core aria-label="主要差異">${E(g.core)}</textarea>${ptNav(g)}${g.points.map((x, i) => { if (i !== PT) return ''; const w = Obs.verify(D, x); return `<div class="pt" data-p="${i}">${FLD.map(([k, n]) => `<div><label for="d-${i}-${k}">${n}</label><textarea id="d-${i}-${k}" data-f="${k}">${E(x[k])}</textarea></div>`).join('')}<p class="f bad" data-w ${w.length ? '' : 'hidden'}>請核對：${E(w.join('；'))}</p><details class="f"><summary>看語料證據（${x.ev.length} 項）</summary><ul>${x.ev.map((e) => `<li>${E(e.text)}</li>`).join('')}</ul></details></div>`; }).join('')}${g.limits.length ? `<div class="pt"><div class="f"><strong>還不能確定的事</strong><ul>${g.limits.map((x) => `<li>${E(x)}</li>`).join('')}</ul></div></div>` : ''}` : ''}
  <p class="pair" style="margin-top:12px"><button id="dga" class="${g ? '' : 'go'}" ${started ? 'data-warn="1"' : ''} ${cap.sample ? '' : 'hidden'}>${g ? `請 ${AIN()} 重新歸納` : `請 ${AIN()} 歸納`}</button>${g ? '<button id="dgc">複製歸納</button>' : ''}<span id="dgs" role="status">${DGRUN && DGRUN === key() + stamp() ? waitHTML(`${AIN()} 正在分析中，請稍候`) : ''}</span></p>
  <details ${g || cap.sample ? '' : 'open'}><summary>改用其他 AI</summary><p class="mute">只會送出統計，不含語料例句。把提示詞貼到您的 AI 工具，再把回覆貼回來。</p><p class="pair" style="margin:8px 0"><button id="dgp">複製提示詞</button></p><textarea id="dgr" aria-label="其他 AI 的回覆" style="border-color:var(--ink);background:var(--bg);margin:0;min-height:80px"></textarea><button id="dgg" style="margin-top:8px">放入歸納</button></details></section>`;
}
function result() {
  if (!ready) { $('res').innerHTML = ''; return; }
  EV = Obs.evidence(D, opt()); const o = Obs.outline(D, opt()), sm = Obs.summary(D), grp = (xs) => xs.map((x) => `<dt>${x.t}</dt><dd>${x.ws.map(E).join('、')}</dd>`).join(''),
    col = (i) => `<div class="ol w${'ab'[i]}"><h4>${E(D.words[i])}</h4><dl>${grp(o.side[i].slice(0, 1)) || '<dd>沒有明顯較突出的詞</dd>'}</dl></div>`,
    more = o.side.some((x) => x.length > 1) || o.both.length;
  /* 第 4 步「檢視結果」分四個小分頁；第 5 步「設計任務」另成一頁 */
  const more4 = W4O == null ? !(digest() || {}).diff : W4O, SUBS = ['次數與常見夥伴', '放回句子看', '觀察清單', 'AI 歸納重點'], pan = (i, h) => `<div class="subp" data-subp="${i}" ${SUB === i ? '' : 'hidden'}>${h}</div>`;
  $('res').innerHTML = `<div id="w4"><h3>檢視結果</h3>${diffHTML()}<details id="w4more" class="w4more" ${more4 ? 'open' : ''}><summary>詳細分析<small>看依據：次數、例句、觀察清單、AI 歸納重點</small></summary><nav class="subt" aria-label="詳細分析的小分頁">${SUBS.map((t, i) => `<button type="button" data-sub="${i + 1}" aria-pressed="${SUB === i + 1}">${i + 1}. ${t}</button>`).join('')}</nav>
  ${pan(1, `${sm.map((c) => `<p class="hit"><b>${E(c.name)}</b>${[0, 1].map((i) => `<span class="w${'ab'[i]}">${E(D.words[i])} <span class="n">${n0(c.hits[i])}</span> 次${c.pm ? ` <small>每 100 萬詞 ${c.pm[i].toFixed(1)} 次</small>` : ''}</span>`).join('')}</p>${((v) => { const m = Math.max(...v) || 1; return `<div class="hb" aria-hidden="true">${[0, 1].map((i) => `<div class="br ${'ab'[i]}"><i style="width:${Math.max(1, 100 * v[i] / m)}%"></i><span></span></div>`).join('')}</div>`; })(c.pm || c.hits)}`).join('')}
  <div class="two" style="margin-top:22px">${col(0)}${col(1)}</div>${more ? `<details class="how" style="margin-top:12px"><summary>看更多：前面、後面常有的詞</summary><div class="two" style="margin:0">${[0, 1].map((i) => `<div class="ol w${'ab'[i]}"><h4>${E(D.words[i])}</h4><dl>${grp(o.side[i].slice(1)) || '<dd>（沒有）</dd>'}</dl></div>`).join('')}</div>${o.both.length ? `<p><span class="mute">兩個詞都常見：</span>${o.both.map(E).join('、')}</p>` : ''}</details>` : ''}<p class="mute">這些是比較常見的詞，不表示另一個詞不能這樣用。</p>
  ${FD ? `<details class="how" style="margin-top:18px"><summary>後面緊接的詞（頻率分析檔）</summary>${frameHTML(FD, '詞')}</details>` : ''}
  <details style="margin-top:18px"><summary>看附近最常見的詞和次數</summary><p class="mute">左右 3 詞內的共同出現次數，已略去「我、這、了」等功能詞。</p>${sm.map((c) => `<div class="sum"><h4>${E(c.name)}</h4><div class="two" style="margin:0">${[0, 1].map((i) => `<div><b class="w${'ab'[i]}">${E(D.words[i])}</b><p style="font-size:16px">${c.top[i].map(([w, k]) => `${E(w)} <small>${n0(k)}</small>`).join('　')}</p></div>`).join('')}</div></div>`).join('')}</details>`)}
  ${pan(2, `<p class="mute">把常見的夥伴放回句子裡看，才知道它們怎麼用。</p>${ctxBox(D.words.map((w, i) => ({ word: w, rows: CONC.k === D.words.join('/') && CONC.c[i] ? CONC.c[i].rows : null, ws: [...new Set([...o.side[i].flatMap((x) => x.ws), ...o.both])].slice(0, 12) })), true)}`)}
  ${pan(3, `${lookHTML()}<details class="how" style="margin-top:18px"><summary>看文字摘要（依統計整理）</summary>${analysisHTML()}</details>`)}
  ${pan(4, digestHTML() + alsoHTML())}</details></div>
  <div id="w5">${w5HTML()}</div>`; segAll(); autoDigest();
}
/* 等 AI 的進度條。AI 不回報做到幾成，寬度依經過時間估算、做完前最多到九成；畫面重畫時接著走，不從頭來 */
const WAITS = {}, BUSY = new Set(), WLENS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M15.5 15.5 22 22"/></svg>';
function waitHTML(text, { from = 4, to = 90, secs = 20, slow = 30 } = {}) {
  const id = `${text}|${from}`, s = (Date.now() - (WAITS[id] ||= Date.now())) / 1000;
  return `<span class="wbar" style="--from:${from}%;--to:${to}%;--d:${secs}s;--at:-${s.toFixed(1)}s;--slow:${Math.max(0, slow - s).toFixed(1)}s"><span class="wtxt">${E(text)}</span><span class="wtrack" aria-hidden="true"><i class="wfill">${WLENS}</i></span><span class="wslow">比平常久，仍在處理中</span></span>`;
}
/* 等待期間，會呼叫 AI 的按鈕一律鎖住，避免重複點選 */
const AIBTN = '#dga,#wdgo,#dfgo,#xgo,#aic,#ansai,#say button.go,[data-redo],[data-retry],[data-relevel],[data-lk-ai]';
function lockAI() {
  const on = BUSY.size > 0;
  document.querySelectorAll(AIBTN).forEach((b) => { if (on) { if (!b.disabled) { b.disabled = true; b.dataset.wl = '1'; } } else if (b.dataset.wl) { b.disabled = false; delete b.dataset.wl; } });
}
function busy(name, on) { if (on) BUSY.add(name); else BUSY.delete(name); if (!BUSY.size) Object.keys(WAITS).forEach((x) => delete WAITS[x]); lockAI(); }
/* 請 AI 歸納（AI 歸納重點的按鈕、詞彙差異說明的按鈕與自動分析共用） */
async function runDigest() {
  const k = key() + stamp(), say = (m) => { if ($('dgs')) $('dgs').textContent = m; if ($('wdst')) $('wdst').textContent = m; }, wait = () => ['dgs', 'wdst'].forEach((id) => { if ($(id)) $(id).innerHTML = waitHTML(`${AIN()} 正在分析中，請稍候`); });
  if (!EV.length) { say('這組統計沒有找到明顯的差異，沒有可以讓 AI 引用的證據，所以不做歸納。可以換一組詞，或再匯入口語檔再試。'); return; }
  if ($('dga')) $('dga').disabled = true; if ($('wdgo')) $('wdgo').disabled = true; wait(); let m = '';
  DGRUN = k; DGERR = null; busy('digest', true);
  try { const r = await cap.sample(Obs.digestPrompt(D, EV)); if (k !== key() + stamp()) m = '您已換了一組詞，這次的歸納沒有放入。'; else if (r.truncated) m = '回覆太長，沒有完整收到。請再試一次。'; else putDigest(r.text, `${AIN()} 歸納`); }
  catch (x) { m = x && x.code === 'not_granted' ? '沒有取得同意。可以改用其他 AI。' : x && x.code ? '目前無法歸納，請稍後再試，或改用其他 AI。' : x.message; }
  if ($('dga')) $('dga').disabled = false; if ($('wdgo')) { $('wdgo').disabled = false; $('wdgo').hidden = false; }
  if (DGRUN === k) DGRUN = ''; if (m) DGERR = { k, m }; busy('digest', false); if (face === 'ddl') draw(); if (m) say(m);
}
/* 詞彙差異說明：查詢後放在「檢視結果」最上面。登入時自動請 AI 分析一次（同一組詞、同一份資料只分析一次，結果存起來） */
let AUTODG = '', DGRUN = '', DGERR = null;
/* 進到「設計任務」時，還沒有例句的發現點自動挑例句、寫提問；每一點只自動做一次，不成功時由「再試一次」或「重挑例句」接手 */
const AUTOF = new Set();
const waiting = () => FBUSY || (!!DGRUN && DGRUN === key() + stamp());
function autoFill() {
  if (FBUSY || TOUR || !ready || face !== 'ddl' || tab !== 'teacher' || D.mode === 'frame' || guestDemo() || !(concs(D.words)[0] || concs(D.words)[1])) return;
  const tag = (p) => [rkey(), p.id, lvNow(), Obs.sign(p)].join('|');
  const need = P.filter((p) => { const r = rev()[p.id]; return !AUTOF.has(tag(p)) && (!r || (r.st !== 'no' && r.lines === undefined) || (String(p.id).startsWith('dif-') && r.src && r.src !== Obs.sign(p))); });
  if (!need.length) return;
  if (waiting()) { const m = 'AI 正在分析中，請稍候'; if (FLOW !== m) { FLOW = m; draw(); } return; }
  need.forEach((p) => AUTOF.add(tag(p)));
  runFlow({ ids: need.map((p) => p.id), auto: true });
}
const dfOn = () => !!((S.dfuse || {})[key()]);
/* 有詞彙差異說明時，學習單只依「放進學習單」的勾選；以前已用觀察清單採用過發現點的，維持原樣 */
const diffMode = () => { const g = digest(); return !!(g && g.diff) && (dfOn() || !Object.entries(rev()).some(([id, r]) => r && r.st === 'ok' && !id.startsWith('dif-'))); };
document.addEventListener('click', (e) => { const m = e.target.closest && e.target.closest('#w4more>summary'); if (m) W4O = !m.parentNode.open; });
/* 例句佐證：每個差異點附例句檔裡的原句和支持的句數 */
function supHTML(s) {
  if (!s) return '<p class="sup mute">匯入例句檔後，這裡會附原句。</p>';
  if (!s.by.length) return '<p class="sup mute">這一邊沒有舉出搭配詞的例子，請打開「詳細分析」看例句再決定。</p>';
  const mark = (r) => { const k = s.by.map((x) => x[0]).filter((x) => r.t.includes(x)); return ctxLine(r.t, s.word, k[0] || ''); };
  return `<p class="sup ${s.n ? '' : 'bad'}">${s.n ? `例句檔 ${n0(s.total)} 句中，有 <b>${n0(s.n)}</b> 句支持<small>（${s.by.filter((x) => x[1]).map(([k, c]) => `${E(k)} ${n0(c)}`).join('、')}）</small>` : `例句檔 ${n0(s.total)} 句中，沒有找到支持的句子，請小心使用。`}</p>${s.lines.length ? `<ul class="supl">${s.lines.slice(0, 2).map((r) => `<li>${mark(r)}</li>`).join('')}</ul>` : ''}`;
}
function supRows() {
  return lkConcs().map((c) => (c ? c.rows : null));
}
const dfPicks = (d) => { const v = (S.dfp || {})[key()]; return Array.isArray(v) ? v.filter((i) => d.items[i]) : d.items.map((_, i) => i); };
/* 之前存下的差異說明也照現在的規則整理一次（有例句檔時再核對例子） */
function tidyStored(g) {
  const d = g && g.diff; if (!d || guestDemo() || demoSup() || d.v === 2) return;
  const rows = supRows(); if (d.v && !rows.some((r) => r && r.length)) return;
  g.diff = Obs.tidyDiff(D.words, d, rows); if (S.dfp) delete S.dfp[key()]; keep(g);
}
function diffHTML() {
  const g = digest(); tidyStored(g); const d = g && g.diff, [A, B] = D.words;
  if (d) { const pk = dfPicks(d), rows = supRows(), pre = demoSup() && (globalThis.DEMO_SUPPORT || {})[D.words.join('/')];
    return `<section id="wdiff" class="wdiff" aria-label="詞彙差異說明"><h3>詞彙差異說明<small class="mute">（${E(g.by || 'AI')}。這是依統計的推論，請用下面的原句核對）</small></h3>${d.shared ? `<p class="shared">${E(d.shared)}</p>` : ''}
    <div class="dfs"><div class="dfr dfh"><h4 class="l">${E(A)}</h4><b class="m">差在哪裡</b><h4 class="r">${E(B)}</h4></div>
    ${d.items.map((x, i) => { const cell = (w, say, eg, k) => `<div class="${k}"><b class="who">${E(w)}</b><p>${E(say)}</p>${eg.length ? `<p class="eg">例如：${eg.map(E).join('、')}</p>` : ''}${supHTML(sp[k === 'l' ? 0 : 1])}</div>`, sp = (pre && pre[i]) || Obs.support(D.words, x, rows);
      return `<div class="dfr dfi">${cell(A, x.a, x.egA, 'l')}<div class="m"><b>${E(Obs.dimLabel(x))}</b>${x.topic ? `<span class="dft">${E(x.topic)}</span>` : ''}<label class="dfk"><input type="checkbox" data-dfp="${i}" ${pk.includes(i) ? 'checked' : ''}> 放進學習單</label>${x.cut ? `<small class="cutn">有 ${x.cut} 個例子和統計不符，已拿掉</small>` : ''}</div>${cell(B, x.b, x.egB, 'r')}</div>`; }).join('')}</div>
    <p class="dfgo">${lvSel()}<button type="button" id="dfgo" class="go" ${pk.length ? '' : 'disabled'}>用勾選的差異設計 DDL 學習單</button> <small class="mute">${cap.sample && !guestDemo() ? 'AI 會先挑例句、再寫提問，完成後您逐點確認。' : '登入後，AI 會依勾選的差異挑例句、寫提問。'}</small></p></section>`; }
  const run = DGRUN === key() + stamp(), err = !run && DGERR && DGERR.k === key() + stamp() ? DGERR.m : '';
  const why = err ? err : !EV.length ? '這組統計看不出明顯差異，AI 沒有證據可以比較。可以再匯入口語檔，或換一組詞。' : !cap.sample ? '登入後，AI 會依這次的統計寫出兩個詞的差異說明。' : g ? '這份歸納沒有差異說明，可以請 AI 重新分析。' : '';
  return `<section id="wdiff" class="wdiff" aria-label="詞彙差異說明"><h3>詞彙差異說明</h3><p id="wdst" role="status" class="mute">${why ? E(why) : waitHTML(`${AIN()} 正在分析中，請稍候`)}</p>${cap.sample && EV.length ? `<p><button type="button" id="wdgo" ${why ? '' : 'hidden'}>請 AI 分析差異</button></p>` : ''}</section>`;
}
/* 零碎的觀察放在「詳細分析」，不擠在差異表下面 */
const alsoHTML = () => { const a = ((digest() || {}).diff || {}).also || []; return a.length ? `<h4>其他零碎觀察<small class="mute">（還沒有放進差異表，使用前請核對）</small></h4><ul class="also">${a.map((x) => `<li>${E(x)}</li>`).join('')}</ul>` : ''; };
/* 一鍵初稿：勾選的差異 → 發現點 → AI 挑例句 → AI 寫提問；老師再逐點確認 */
let FLOW = '', FLOWK = '', FSTEP = {};
const flowSay = (m) => { FLOW = m; if ($('flowst')) $('flowst').textContent = m; };
const aiOn = () => !guestDemo() && !!(cloud() || (window.claude && cap.sample));
/* kind：all＝補齊例句和提問；redo＝例句重挑、提問重寫；ask＝只重寫提問；pick＝只重挑例句 */
async function runFlow(o = {}) {
  if (FBUSY) return; const first = !o.ids; RETRY = null;
  if (first) { if (diffMode()) (S.dfuse ||= {})[key()] = true; CUR = 0; save(); face = 'ddl'; tab = 'teacher'; draw(); scrollTo(0, 0); }
  const k = key(), kind = o.kind || 'all', has = concs(D.words)[0] || concs(D.words)[1];
  if (guestDemo()) { FLOW = '示範的例句和提問已經放好。請逐點看左邊的例句和右邊的學生畫面，再按「採用，下一點」。'; return draw(); }
  const ids = o.ids || P.filter((p) => { const r = rev()[p.id] || {}; return Obs.status(p, rev()) !== 'ok' && !(r.lines && r.ai); }).map((p) => p.id);
  if (!ids.length) { FLOW = '初稿已經做好了，請繼續確認。'; return draw(); }
  const full = ids.every((id) => (rev()[id] || {}).lines); /* 沒有例句檔、但句子已經有了（示範或老師自己貼的）：只寫提問 */
  if (!has && kind !== 'ask' && !full) { FLOW = '還沒有例句檔，AI 無法挑例句。請在「匯入檔案」匯入兩個詞的例句檔（concordance），再回來做初稿。'; return draw(); }
  const bad = [], two = has && (kind === 'all' || kind === 'redo'); FBUSY = true; busy('flow', true);
  try {
    if (kind !== 'ask' && has) {
      FLOW = 'AI 正在整理例句，請稍候'; FSTEP = two ? { to: 50, secs: 15 } : {}; draw();
      const r = await pickExamples(true, { ids, replace: kind !== 'all' }); if (k !== key()) return;
      if (r.err) bad.push(['pick', `例句：AI 沒有完成（${r.err}），先放了系統依句長和難詞數挑的句子。`]); else if (!r.n && !r.full) bad.push(['', `例句沒有放入：${r.why || '候選句都不太合適。'}`]);
    }
    if (kind !== 'pick' && cap.sample) {
      FLOW = 'AI 正在整理例句，請稍候'; FSTEP = two ? { from: 50, slow: 35 } : {}; draw();
      const r = await designQs(ids); if (k !== key()) return;
      if (!r.ok) bad.push(['ask', `提問：AI 沒有完成（${r.err}），目前是系統原題。`]);
    }
  } finally { FBUSY = false; busy('flow', false); if (k !== key()) FLOW = ''; }
  const re = bad.map((x) => x[0]).filter(Boolean);
  if (re.length) RETRY = { k, ids, kind: re.length > 1 ? 'redo' : re[0] };
  FLOW = bad.length ? `有一部分沒有完成。${bad.map((x) => x[1]).join('')}` : first || o.auto ? '初稿完成。請逐點看左邊的例句（不合適就按「換一句」），右邊是學生會看到的樣子；確認後按「採用，下一點」。' : kind === 'ask' ? '提問已重寫，您改過的部分保留。請再確認一次。' : '例句已重挑，提問也依新的例句重寫。請再確認一次。';
  draw();
}
/* 重做某些點：內容換了，要老師再確認一次 */
function redo(ids, kind) { ids.forEach((id) => { const p = P.find((x) => x.id === id); if (p) delete entry(p).st; }); save(); return runFlow({ ids, kind }); }
document.addEventListener('change', (e) => { const t = e.target; if (t.dataset && t.dataset.dfp != null) { const g = digest(); if (!g || !g.diff) return; const v = [...document.querySelectorAll('[data-dfp]')].filter((x) => x.checked).map((x) => +x.dataset.dfp); (S.dfp ||= {})[key()] = v; save(); if ($('dfgo')) $('dfgo').disabled = !v.length; } });
document.addEventListener('click', (e) => { if (e.target.id === 'dfgo') runFlow(); const t = e.target.closest && e.target.closest('[data-redo],[data-retry],[data-relevel]'); if (!t || FBUSY) return;
  if ('retry' in t.dataset) { if (RETRY) runFlow({ ids: RETRY.ids, kind: RETRY.kind }); } else if ('relevel' in t.dataset) redo(P.map((p) => p.id), 'redo'); else if (P[CUR]) redo([P[CUR].id], t.dataset.redo); });
function autoDigest() { const g = digest(), k = key() + stamp(); if (g || !cap.sample || !EV.length || AUTODG === k || guestDemo()) return; AUTODG = k; runDigest(); }
/* 重新歸納時，保留教師已採用的點 */
const putDigest = (t, by) => {
  const n = Obs.readDigest(t, D, EV), o = digest(), k = o ? o.points.filter((x) => x.st === 'ok' || x.ed) : [], R = rev();
  /* 差異說明換新時，舊的勾選和依舊差異做的初稿都不再適用 */
  if (JSON.stringify(o && o.diff) !== JSON.stringify(n.diff)) { if (S.dfp) delete S.dfp[key()]; [R, recB() || {}].forEach((X) => Object.keys(X).forEach((id) => { if (id.startsWith('dif-')) delete X[id]; })); FLOW = ''; RETRY = null; }
  if (n.diff) n.diff = Obs.tidyDiff(D.words, n.diff, supRows());
  keep({ ...n, core: o && o.ced ? o.core : n.core, ced: !!(o && o.ced), points: [...k, ...n.points], limits: n.limits, src: stamp(), by }); draw();
  if ($('dgs')) $('dgs').textContent = `已歸納 ${n.points.length} 點${k.length ? `，並保留您改過的 ${k.length} 點` : ''}。`;
};
$('res').oninput = (e) => { const t = e.target, g = digest(); if (!g || !(t.dataset.f || 'core' in t.dataset)) return; if (t.dataset.f) { const c = t.closest('[data-p]'), x = g.points[c.dataset.p]; x[t.dataset.f] = t.value; x.ed = true; const w = Obs.verify(D, x), b = c.querySelector('[data-w]'); b.hidden = !w.length; b.textContent = '請核對：' + w.join('；'); } else { g.core = t.value; g.ced = true; } keep(g); };
$('res').onclick = async (e) => {
  const b = e.target;
  if (b.dataset.lkQ) return copy(b, b.dataset.lkQ);
  if (b.dataset.lkAi) return lkAI(b.dataset.lkAi, b);
  if (b.dataset.pt !== undefined && b.closest('.ptnav') && !b.disabled) { PT = +b.dataset.pt; result(); $('res').querySelector('.ptdots [aria-current=step]')?.focus(); return; }
  if (b.id === 'mk') { return go('ddl'); }
  if (b.dataset.w5 === 'ai') return runFlow();
  if (b.dataset.w5 === 'go' || b.dataset.w5 === 'next') { tab = 'teacher'; return go('ddl'); }
  if ('dfBack' in b.dataset) return toDiff();
  if (b.id === 'dgp') copy(b, Obs.digestPrompt(D, EV)); if (b.id === 'dgc') copy(b, Obs.digestText(D, digest()));
  if (b.id === 'dgg') { try { putDigest($('dgr').value, '其他 AI 歸納'); } catch (x) { $('dgs').textContent = x.message; } }
  if (b.id === 'dga' && !EV.length) { $('dgs').textContent = '這組統計沒有找到明顯的差異，沒有可以讓 AI 引用的證據，所以不做歸納。可以換一組詞，或再匯入口語檔再試。'; return; }
  if (b.id === 'dga' && b.dataset.warn && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = '再按一次確定'; $('dgs').textContent = '重新歸納會換掉詞彙差異說明，已經做好的學習單初稿要重做。'; return; }
  if (b.id === 'dga' || b.id === 'wdgo') return runDigest();
};
/* 一個詞：單一詞模式（只看搭配詞）；兩個詞：近義比較。第二格只在比較時顯示 */
const setMode = (single) => { if ($('w2').closest('label')) $('w2').closest('label').hidden = single; $('dropB').hidden = single; $('l2').hidden = single; };
const COCT_URL = 'https://bcoct.naer.edu.tw/cqpweb/';
/* 生成查詢式後，告訴使用者在 COCT 哪裡按、怎麼設定、怎麼下載（按鈕名稱以 COCT 目前畫面為準） */
/* COCT 結果頁右上「選擇動作…」選單可做的事與下載檔。依需求（AI 判斷的 output 或本機關鍵詞）決定這次要用哪一項 */
const ACTS = {
  breakdown: { act: '頻率分析', file: '頻率分析檔', what: '每種組合（例如「漂亮 衣服」）出現幾次' },
  colloc: { act: '搭配詞…', file: '搭配詞檔', what: '常一起出現的詞與搭配強度' },
  lines: { act: '下載…', file: '例句檔', what: '一句一句的例句' },
};
const FILE = { breakdown: 'query-freq-breakdown.txt', colloc: 'collocations.txt', lines: 'concordance.txt' };
const OUT = { frequency_breakdown: 'breakdown', collocation: 'colloc', sentences: 'lines' };
let NEED = null; /* 這次要下載的檔：breakdown／colloc／lines */
const needFrom = (txt, out) => OUT[out] || (/例句|句子/.test(txt) ? 'lines' : /搭配/.test(txt) ? 'colloc' : null);
const coctGuide = (kind, back) => { const a = ACTS[kind], all = back && kind !== 'lines', frame = kind === 'breakdown';
  const keys = (xs, sep = '<i>›</i>') => `<span class="keys">${xs.map((x) => `<span class="k">${x}</span>`).join(sep)}</span>`;
  const row = (name, xs, file, note, sep) => `<li><b>${name}</b>${keys(xs, sep)}${file ? `<code>${file}</code>` : ''}${note ? `<small>${note}</small>` : ''}</li>`;
  const get = (k, name, from) => row(name, [...(from ? [from] : []), ACTS[k].act, '執行！', '下載'], FILE[k], k === 'colloc' ? '左 3・右 3，至少 5' : '');
  const other = frame ? 'breakdown' : 'colloc', two = !frame && WORDS.filter(Boolean).length === 1;
  return `<section class="card coct-guide"><h3>到 COCT 檢索與下載</h3>
<p class="need"><strong>${all ? `${two ? '下載' : '每個詞下載'} 2 個檔：${FILE.lines}、${FILE[other]}` : `下載：${a.file}`}</strong></p>
<p><a class="go" href="${COCT_URL}" target="_blank" rel="noopener">前往 COCT（新分頁開啟）</a></p>
<ol class="steps flow">
${row('登入', ['Standard query'])}
${row('查詢', ['CQP syntax', '貼上查詢式', '開始查詢'])}
${all ? get('lines', '例句') + get(other, frame ? '頻率分析' : '搭配詞', '回結果頁') + row('各做一次', ['書面語2026', '口語2026'], '', '', '') : get(kind, a.file.replace('檔', ''))}
${back ? row('匯入', ['回本頁', '檔案全部拖進來']) : row('看結果', ['在 COCT 頁面看次數與句子'])}
</ol></section>`; };
function confirm0() {
  FD = null; FX = null;
  if (MODE === 'formula' && FORM) {
    WORDS = []; ready = false; AV2 = true; AV3 = false;
    $('msg').textContent = `已產生查詢式（公式 ${FORM.formula}），請複製到 COCT 查詢。這類查詢在 COCT 的結果頁直接看次數和句子，不需要匯入檔案。`;
    $('qs').innerHTML = `<div class="card wa"><h3>${E(FORM.text)}</h3><code>${E(FORM.query)}</code><button data-q="${E(FORM.query)}">複製查詢式</button></div>` + coctGuide(NEED || 'breakdown', false);
    $('hot').hidden = true; go('query'); return;
  }
  const single = !$('w2').value.trim(), w = single ? [$('w1').value.trim()] : [$('w1').value.trim(), $('w2').value.trim()];
  if (!single && !MODE) { $('msg').textContent = '請重新描述，說明要比較還是分別查。'; return; }
  if (w.some((x) => !/^[\u3400-\u9fff]{1,6}$/.test(x)) || (!single && w[0] === w[1])) { $('msg').textContent = '請填入中文詞：一個詞查搭配詞，兩個不同的詞做比較。'; return; }
  setMode(single);
  if (single) {
    $('w2').value = ''; WORDS = w; D = { mode: 'single', words: w, corpora: [] }; ready = false; AV2 = AV3 = true;
    $('msg').textContent = FRAME ? '已產生查詢式，請複製到 COCT 查詢。' : `單一詞模式：查「${w[0]}」的搭配詞。`;
    const qq = FRAME ? [{ simple: Obs.frameQuery(FRAME) }] : Obs.queries(w), hd = FRAME ? `「${E(w[0])}」＋名詞` : `「${E(w[0])}」`;
    $('qs').innerHTML = qq.map((q) => `<div class="card wa"><h3>${hd}</h3><code>${E(q.cqp || q.simple)}</code><button data-q="${E(q.cqp || q.simple)}">複製查詢式</button></div>`).join('') + coctGuide(FRAME ? 'breakdown' : 'colloc', true);
    $('hot').textContent = Obs.loadAdvice(w); $('hot').hidden = !$('hot').textContent; $('l1').textContent = `「${w[0]}」的下載檔`; $('t1').value = ''; BIG[1] = BIG[2] = null; resetBulk(); fileStatus(1);
    go('query'); return;
  }
  /* 示範資料只給示範導覽用：「開始查詢」一定要匯入自己的檔案，查高興／快樂也一樣，畫面上不出現示範內容 */
  const d = FRAME || !TOUR ? null : SETS.find((x) => [...x.words].sort().join() === [...w].sort().join()); WORDS = w; ready = !!d; AV2 = AV3 = true;
  if (d) D = d;
  {
    $('msg').textContent = d ? '' : '這組詞還沒有結果，請按「下一步」到 COCT 查詢。'; /* 兩個詞都查「後面接名詞」時，各組一個查詢式 */
    const qq = FRAME ? w.map((x) => ({ simple: Obs.frameQuery({ ...FRAME, target: x }) })) : Obs.queries(w);
    $('qs').innerHTML = qq.map((q, i) => `<div class="card w${'ab'[i]}"><h3>「${E(w[i])}」${FRAME ? '＋名詞' : ''}</h3><code>${E(q.cqp || q.simple)}</code><button data-q="${E(q.cqp || q.simple)}">複製查詢式</button></div>`).join('') + coctGuide(FRAME ? 'breakdown' : 'colloc', true);
    $('hot').textContent = Obs.loadAdvice(w); $('hot').hidden = !$('hot').textContent; $('l1').textContent = `「${w[0]}」的下載檔`; $('l2').textContent = `「${w[1]}」的下載檔`; resetBulk(); [1, 2].forEach((i) => { $('t' + i).value = ''; fileStatus(i); });
  }
  draw();
}
let FRAME = null, MODE = null, FORM = null;
/* 已有資料的詞組：按一下直接檢視結果，不必到 COCT 檢索 */
$('pre').insertAdjacentHTML('beforeend', SETS.map((d, i) => `<button type="button" data-i="${i}">${E(d.words.join('／'))}</button>`).join(''));
$('pre').onclick = (e) => { const i = e.target.dataset.i; if (i == null) return; TD = +i; [...$('pre').querySelectorAll('[data-i]')].forEach((x) => x.setAttribute('aria-pressed', x.dataset.i === i)); const w = SETS[i].words; $('req').value = `${w[0]}和${w[1]}有什麼不同？`; $('w1').value = w[0]; $('w2').value = w[1]; FRAME = null; FORM = null; MODE = 'compare'; $('plan').textContent = `我會比較「${w[0]}」和「${w[1]}」的用法差異。`; setOk(true); confirm(); };
const INTENT = /比較|差異|差別|不同|一樣|相同|有什麼差|對比|對照|比一比|比比|區別|區分|分辨|怎麼分|搞混|弄混|混淆|分不清|分不出/;
/* 還沒輸入需求前，不顯示「確認／重新描述」，畫面少一點東西 */
const setOk = (on) => { $('ok').disabled = !on; document.querySelector('.confirmrow').hidden = !on && !$('req').value.trim(); };
const INTRO = '';
const parse = () => {
  const txt = $('req').value, fm = Obs.parseFormula(txt);
  FORM = null; FRAME = null; MODE = null; NEED = needFrom(txt); setOk(true);
  /* 先用公式表（F1–F13）認需求；F1 走原本「後面緊接名詞」流程，其他公式只產生查詢式，到 COCT 直接看結果 */
  if (fm && !fm.ok) { $('plan').textContent = fm.errors.join('；') + '。請換一種說法，或重新描述。'; $('msg').textContent = ''; setOk(false); return; }
  if (fm && fm.formula !== 'F1') { FORM = fm; MODE = 'formula'; $('w1').value = ''; $('w2').value = ''; $('plan').textContent = fm.text; $('msg').textContent = ''; return; }
  const f = fm ? { target: fm.slots.t, slot: 'next', nextPos: 'noun', targetPos: fm.slots.vset || null, nounScope: fm.slots.nset || 'common' } : Obs.parseFrame(txt);
  FRAME = f;
  if (f) { $('w1').value = f.target; $('w2').value = ''; setMode(true); MODE = 'single'; $('plan').textContent = fm ? `${fm.text}結果：「${f.target}＋名詞」的組合，依次數排序。` : Obs.frameText(f); $('msg').textContent = ''; return; }
  const r = Obs.parseRequest(txt), lost = /名詞|形容詞|動詞/.test(txt), odd = r.words.some((w) => w.length > 4 || /什麼|怎麼|哪|不一樣|學生|同學|搞混|請|幫/.test(w));
  /* 本機認不出、或看不出意圖時，已登入就請 AI 判斷（只送這句需求文字） */
  if (cloud() && (lost || odd || !r.words.length || (r.words.length >= 2 && !INTENT.test(txt)))) return askAI(txt);
  if (odd) { $('w1').value = ''; $('w2').value = ''; $('plan').textContent = `看不太出要查哪個詞（我讀到「${r.words.join('」「')}」）。請把詞加上「」，例如：「愛惜」和「珍惜」有什麼不同。登入後也可以請 AI 判斷。`; $('msg').textContent = ''; setOk(false); return; }
  $('w1').value = r.words[0] || ''; $('w2').value = r.words[1] || ''; setMode(r.words.length === 1);
  const [a, b] = r.words;
  if (r.words.length === 1) { MODE = 'single'; $('plan').textContent = `我會查「${a}」的搭配詞。`; }
  else if (r.words.length >= 2 && INTENT.test(txt)) { MODE = 'compare'; $('plan').textContent = `我會比較「${a}」和「${b}」的用法差異。`; }
  else if (r.words.length >= 2) { MODE = 'compare'; $('plan').textContent = `我會比較「${a}」和「${b}」的用法差異。如果是要分別查兩個詞的搭配詞，請改說「分別查」。`; }
  else { $('plan').textContent = ''; setOk(false); }
  $('msg').textContent = lost ? '這個句子的條件較多，需要 AI 協助判斷；登入後才能使用。請先用「「生」後面接名詞」這樣的寫法，或重新描述。' : (r.issues.join('；') || '');
};
/* AI 判斷：只把需求文字送到 Supabase 函式（再轉給 OpenAI）。回來的規格要通過 validateSpec 和公式檢核，才給使用者確認 */
async function askAI(txt) {
  setOk(false); $('w1').value = ''; $('w2').value = ''; $('plan').innerHTML = waitHTML('AI 正在分析中，請稍候', { secs: 6, slow: 15 }); $('msg').textContent = ''; busy('parse', true);
  let spec;
  try {
    const { data, error } = await cloud().functions.invoke('parse-request', { body: { request: txt } });
    let why = data && data.error; if (error && !why && error.context && error.context.json) { try { why = (await error.context.json()).error; } catch { /* 讀不到原因 */ } }
    if (error || !data || !data.spec) throw new Error(why || '');
    spec = data.spec;
    busy('parse', false);
  } catch (x) { busy('parse', false); $('plan').textContent = `AI 暫時無法判斷${x.message ? `（${x.message}）` : ''}。請換一種說法，或用「「生」後面接名詞」這樣的寫法。`; return; }
  if ($('req').value !== txt) { $('plan').textContent = ''; return; }
  const ok1 = (w) => typeof w === 'string' && /^[\u3400-\u9fff]{1,6}$/.test(w);
  const notes = Array.isArray(spec.needs_confirmation) ? spec.needs_confirmation.filter((x) => typeof x === 'string').slice(0, 5) : [];
  const ask = notes.length ? '請確認：' + notes.join('；') : '';
  spec = Obs.reviseSpec(spec, txt); NEED = needFrom(txt, spec.output);
  if (spec.formula) {
    const f = Obs.formulaQuery(spec.formula, spec.slots || {});
    if (!f.ok) { $('plan').textContent = `AI 的判斷沒有通過檢核（${f.errors.join('；')}）。請換一種說法。`; $('msg').textContent = ask; return; }
    const two = spec.formula === 'F1' && ok1(spec.target2) && spec.target2 !== spec.slots.t;
    if (spec.formula === 'F1') { FRAME = { target: spec.slots.t, slot: 'next', nextPos: 'noun', targetPos: spec.slots.vset || null, nounScope: spec.slots.nset || 'common' }; MODE = two ? 'compare' : 'single'; $('w1').value = FRAME.target; $('w2').value = two ? spec.target2 : ''; setMode(!two); $('plan').textContent = two ? `${f.text}「${spec.target2}」也用同樣的查法。結果：兩個詞各自的「詞＋名詞」組合${spec.intent === 'compare' ? '，再比較差異' : ''}。` : `${f.text}結果：「${FRAME.target}＋名詞」的組合，依次數排序。`; }
    else { FORM = { ...f, slots: spec.slots }; MODE = 'formula'; $('w1').value = ''; $('w2').value = ''; $('plan').textContent = f.text; }
    $('msg').textContent = ask;
    setOk(true); return;
  }
  if (ok1(spec.target) && ok1(spec.target2) && spec.intent === 'compare') { MODE = 'compare'; $('w1').value = spec.target; $('w2').value = spec.target2; setMode(false); $('plan').textContent = `我會比較「${spec.target}」和「${spec.target2}」的用法差異。`; }
  else if (ok1(spec.target) && !spec.target2) { MODE = 'single'; $('w1').value = spec.target; $('w2').value = ''; setMode(true); $('plan').textContent = `我會查「${spec.target}」的搭配詞。`; }
  else { $('plan').textContent = ask || '看不出要查哪個詞，請重新描述。'; $('msg').textContent = ''; return; }
  $('msg').textContent = ask; setOk(true);
}
$('say').onsubmit = (e) => { e.preventDefault(); parse(); }; $('ok').onclick = confirm;
$('redo').onclick = () => { $('req').value = ''; FRAME = null; MODE = null; FORM = null; setOk(false); $('plan').textContent = INTRO; $('msg').textContent = ''; $('req').focus(); };
$('run').onclick = () => { if (BULK.length) return runBulk(); if (!autoCorpus()) return; try { FD = null; FX = null; const single = !$('w2').value.trim(); D = FRAME ? Obs.fromBreakdown(single ? [$('w1').value.trim()] : [$('w1').value.trim(), $('w2').value.trim()], $('cn').value, [src(1), src(2)]) : single ? Obs.fromPastedSingle($('w1').value.trim(), $('cn').value, src(1)) : Obs.fromPasted([$('w1').value.trim(), $('w2').value.trim()], $('cn').value, src(1), src(2)); ready = true; S.last = { req: $('req').value, words: [...WORDS] }; save(); $('err').textContent = ''; $('msg').textContent = '已讀取結果。'; if (!TOUR) WS.m = 4; draw(); $('wz').scrollIntoView(); } catch (e) { $('err').textContent = e.message; } };
/* 大檔處理：下載檔超過 20 萬字時不放進文字框（文字框放不下、會卡住），只存在記憶體裡。
   例句檔（concordance）逐段讀、隨機留 1000 句，幾百 MB 也不會卡住；放錯到這一格時，自動改放到「例句檔」。 */
const BIG = [null, null, null], src = (i) => (BIG[i] != null ? BIG[i] : $('t' + i).value);
const isConc = (t) => /Context before|Query item|Tagged query item/.test(t);
async function readConcFile(f, prog) {
  const sm = Obs.concSampler(1000), rd = f.stream().getReader(), dec = new TextDecoder('utf-8');
  let rest = '', got = 0, last = 0;
  for (;;) {
    const { value, done } = await rd.read(); if (done) break;
    got += value.byteLength; const parts = (rest + dec.decode(value, { stream: true })).split(/\r?\n/); rest = parts.pop();
    for (const l of parts) sm.add(l);
    if (prog && f.size > 5e6 && Date.now() - last > 300) { last = Date.now(); prog(Math.min(99, Math.round((got / f.size) * 100))); }
  }
  rest += dec.decode(); if (rest) sm.add(rest);
  return sm.done();
}
/* 檔案放置區（一個大格子）：使用者把這次下載的檔案全部拖進來，網頁看內容分類（哪一種檔、哪個詞、書面語或口語），列出檢查表。
   頻率分析與搭配詞檔存全文；例句檔逐段讀、隨機留 1000 句。書面語必有一列；放了口語檔才多一列口語，兩個語料庫都齊才做語體比較。 */
let BULK = [], FD = null, FX = null; /* FX：頻率分析查法時，各詞的例句（放在名詞底下） */
const KINDS = [['breakdown', '頻率分析'], ['colloc', '搭配詞'], ['lines', '例句']], CORP = ['書面語2026', '口語2026'];
const resetBulk = () => { BULK = []; FD = null; $('bf').value = ''; checklist(); };
async function ingest(f, prog) {
  const e = { name: f.name }, head = await f.slice(0, 8192).text();
  if (isConc(head)) {
    const r = await readConcFile(f, prog), c = Obs.parseConcordance(r.text);
    Object.assign(e, { kind: 'lines', word: c.word, corpus: Obs.corpusOf(r.text), conc: c, total: r.total, kept: r.kept, n: c.rows.length });
    if (!c.rows.length) e.err = '讀不到例句';
  } else {
    const t = await f.text(), co = Obs.parseColloc(t), bd = co.rows.length ? null : Obs.parseBreakdown(t);
    if (co.rows.length) Object.assign(e, { kind: 'colloc', word: co.word, hits: co.hits, text: t });
    else if (bd && bd.rows.length) Object.assign(e, { kind: 'breakdown', word: bd.word, hits: bd.hits, text: t });
    else e.err = '看不出是 COCT 的頻率分析、搭配詞或例句檔';
    e.corpus = Obs.corpusOf(t);
  }
  if (!e.err && !e.word && WORDS.length === 1) e.word = WORDS[0];
  if (!e.err && !e.word) e.err = '看不出查的是哪個詞';
  if (!e.err && !WORDS.includes(e.word)) e.err = `查的是「${e.word}」，不是這次的詞（${WORDS.join('、')}）`;
  return e;
}
/* 判斷不出語料庫的檔案：其他檔案都是同一個語料庫就跟著用，否則當書面語 */
const regOf = (c) => (/口語/.test(c || '') ? '口' : /書面/.test(c || '') ? '書' : '');
const tagRows = (e) => e.conc.rows.map((r) => ({ ...r, reg: regOf(corpusOfEntry(e)) }));
const corpusOfEntry = (e) => e.corpus || (((k) => (k.length === 1 ? k[0] : '書面語2026'))([...new Set(BULK.filter((x) => x.corpus).map((x) => x.corpus))]));
const corpora = () => { const k = new Set(BULK.filter((e) => !e.err).map(corpusOfEntry)); return CORP.filter((c) => k.has(c) || (!k.size && c === '書面語2026')); };
const getF = (k, w, c) => BULK.find((e) => !e.err && e.kind === k && e.word === w && corpusOfEntry(e) === c);
const needKind = () => (FRAME ? 'breakdown' : 'colloc');
function checklist() {
  const el = $('chk'); if (!BULK.length) { el.innerHTML = ''; return; }
  const need = needKind(), one = !FRAME && WORDS.length === 1, cs = corpora(), ok = cs.filter((c) => WORDS.every((w) => getF(need, w, c) && (!one || getF('lines', w, c)))), KS = KINDS.filter(([k]) => k === need || k === 'lines');
  const cell = (k, w, c) => { const e = getF(k, w, c); if (e) return `<td class="yes">✓ ${k === 'lines' ? `${n0(e.n)} 句${e.total > e.kept ? `<small>（共 ${n0(e.total)}，隨機取 ${n0(e.kept)}）</small>` : ''}` : `${e.hits ? n0(e.hits) + ' 筆' : ''}`}</td>`;
    return k === need || one ? `<td class="no">✗ 缺少${k === 'lines' ? '（這次要放例句檔 concordance.txt）' : ''}</td>` : `<td class="opt">未放（${FRAME ? '看例句要用' : '做學習單要用'}）</td>`; };
  const rows = WORDS.flatMap((w, i) => cs.map((c) => `<tr><th class="w${'ab'[i]}">${E(w)}</th><td>${c.replace('2026', '')}</td>${KS.map(([k]) => cell(k, w, c)).join('')}</tr>`)).join('');
  const extra = BULK.filter((e) => !e.err && !KS.some(([k]) => k === e.kind));
  const bad = BULK.filter((e) => e.err), dup = BULK.length - bad.length - new Set(BULK.filter((e) => !e.err).map((e) => [e.kind, e.word, corpusOfEntry(e)].join())).size;
  const st = ok.length ? `可以分析：${ok.map((c) => c.replace('2026', '')).join('和')}${ok.length === 2 ? '（會加做語體比較）' : ''}。${cs.length > ok.length ? `${cs.filter((c) => !ok.includes(c)).map((c) => c.replace('2026', '')).join('、')}的檔案還不齊，這次先不用。` : ''}` : one && cs.some((c) => getF(need, WORDS[0], c)) ? '這次要放例句檔（concordance.txt）：只查一個詞時，要用例句做觀察清單和 DDL。' : `還缺${need === 'breakdown' ? '頻率分析' : '搭配詞'}檔，請看表中的 ✗。`;
  el.innerHTML = `<table class="ck"><thead><tr><th>詞</th><th>語料庫</th>${KS.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
<p class="chk ${ok.length ? 'ok' : 'err'}">${st}</p>${bad.length ? `<p class="chk err">${bad.map((e) => `${E(e.name)}：${E(e.err)}`).join('<br>')}</p>` : ''}${extra.length ? `<p class="mute">這次不需要${extra.map((e) => E(e.name)).join('、')}（${KINDS.find(([k]) => k === extra[0].kind)[1]}檔），不影響分析。</p>` : ''}${dup > 0 ? '<p class="mute">同一個詞、同一種檔放了不只一次，用最後放的那份。</p>' : ''}`;
  $('run').disabled = one && !ok.length;
}
async function addFiles(fs) {
  const el = $('chk');
  for (const f of fs) {
    el.innerHTML = `<p class="chk">讀取 ${E(f.name)}…</p>`;
    const e = await ingest(f, (p) => { el.innerHTML = `<p class="chk">讀取 ${E(f.name)}… ${p}%</p>`; });
    if (!e.err) BULK = BULK.filter((x) => x.err || !(x.kind === e.kind && x.word === e.word && corpusOfEntry(x) === corpusOfEntry(e)));
    BULK.push(e);
  }
  checklist();
}
$('bf').onchange = (e) => { if (e.target.files.length) addFiles([...e.target.files]); };
['dragover', 'dragenter'].forEach((t) => $('bulk').addEventListener(t, (e) => { e.preventDefault(); $('bulk').classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => $('bulk').addEventListener(t, () => $('bulk').classList.remove('over')));
$('bulk').addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
function runBulk() {
  try {
    const need = needKind(), ok = corpora().filter((c) => WORDS.every((w) => getF(need, w, c)));
    if (!ok.length) throw new Error(`還缺${need === 'breakdown' ? '頻率分析' : '搭配詞'}檔，請看檢查表。`);
    const T = (k, c) => WORDS.map((w) => getF(k, w, c).text); FD = null; FX = null;
    if (FRAME) { D = Obs.fromBreakdown(WORDS, ok[0], T('breakdown', ok[0])); FX = WORDS.map((w) => BULK.filter((e) => !e.err && e.kind === 'lines' && e.word === w).flatMap(tagRows)); }
    else if (WORDS.length === 1) { const ls = BULK.filter((e) => !e.err && e.kind === 'lines' && e.word === WORDS[0]); if (!ls.length) throw new Error('這次要放例句檔（concordance.txt）：只查一個詞時，要用例句做觀察清單和 DDL。'); D = Obs.fromPastedSingle(WORDS[0], ok[0], T('colloc', ok[0])[0]); concs(WORDS)[0] = { word: WORDS[0], rows: ls.flatMap(tagRows) }; }
    else {
      D = Obs.fromCollocSets(WORDS, ok.map((c) => ({ code: c, a: T('colloc', c)[0], b: T('colloc', c)[1] })));
      if (WORDS.every((w) => getF('breakdown', w, ok[0]))) { try { FD = Obs.fromBreakdown(WORDS, ok[0], T('breakdown', ok[0])); } catch { FD = null; } }
      const cs = concs(WORDS); WORDS.forEach((w, i) => { const ls = BULK.filter((e) => !e.err && e.kind === 'lines' && e.word === w); if (ls.length) cs[i] = { word: w, rows: ls.flatMap(tagRows) }; });
    }
    $('cn').value = ok[0]; ready = true; S.last = { req: $('req').value, words: [...WORDS] }; save(); $('err').textContent = ''; $('msg').textContent = '已讀取結果。'; if (!TOUR) WS.m = 4; draw(); $('wz').scrollIntoView();
  } catch (x) { $('err').textContent = x.message; }
}
/* 語料庫由檔案自動判斷（例句檔看網址、頻率分析檔看搜尋範圍、搭配詞檔看期望次數），使用者不必選 */
function autoCorpus() {
  const k = [1, 2].map((i) => { const t = src(i); return t && t.trim() ? Obs.corpusOf(t) : null; }).filter(Boolean);
  if (k.length === 2 && k[0] !== k[1]) { $('err').textContent = '兩個檔案來自不同語料庫（一個書面語、一個口語）。請兩個詞都在同一個語料庫查。'; return false; }
  if (k[0]) $('cn').value = k[0];
  $('cnl').textContent = k[0] ? `語料庫：${Obs.CORPORA[k[0]].name}（由檔案自動判斷）` : '匯入檔案後，網頁會自動認出是書面語還是口語。';
  return true;
}
/* 每個下載檔放入後立即檢查：是不是 COCT 的檔案、是不是這個詞、同一個語料庫 */
function fileStatus(i) {
  const txt = src(i).trim(), el = $('st' + i), w = WORDS[i - 1], other = WORDS[2 - i];
  const say = (m, ok) => { el.textContent = m; el.className = 'chk ' + (ok === undefined ? '' : ok ? 'ok' : 'err'); };
  if (!txt) return say(`還沒有匯入「${w}」的檔案。`);
  try {
    if (FRAME) {
      const b = Obs.parseBreakdown(txt, w);
      if (b.colloc) throw new Error('這是搭配詞（Collocations）檔。這種查法請改在 COCT「選擇動作…」選「頻率分析」，再下載那一頁的檔案。');
      if (b.lines) throw new Error('這是例句檔。這種查法請改在 COCT「選擇動作…」選「頻率分析」，再下載那一頁的檔案。');
      if (!b.rows.length) throw new Error('讀不到組合與次數。請確認是 COCT「頻率分析」頁下載的文字檔。');
      if (b.word && b.word !== w) throw new Error(b.word === other ? `這是「${other}」的檔案，請放到另一格。` : `這個檔案查的是「${b.word}」，不是「${w}」。`);
      return say(`已讀入：共 ${b.hits ? b.hits.toLocaleString() : '—'} 筆，後面的名詞 ${b.rows.length} 種。`, true);
    }
    const r = Obs.parseColloc(txt);
    if (!r.rows.length && Obs.parseBreakdown(txt, w).lines) throw new Error('這是例句檔。這種查法請改在 COCT「選擇動作…」選「搭配詞」，再下載那一頁的檔案。');
    if (!r.rows.length && Obs.parseBreakdown(txt, w).rows.length) throw new Error('這像是頻率分析檔。這種查法請改在 COCT「選擇動作…」選「搭配詞」，再下載那一頁的檔案。');
    if (!r.rows.length) throw new Error('讀不到搭配詞資料。請確認是 COCT 下載的文字檔。');
    if (r.word && r.word !== w) throw new Error(r.word === other ? `這是「${other}」的檔案，請放到另一格。` : `這個檔案查的是「${r.word}」，不是「${w}」。`);
    say(`已讀入：傳回 ${r.hits ? r.hits.toLocaleString() : '—'} 筆，搭配詞 ${r.rows.length} 個。`, true);
  } catch (x) { say(x.message, false); }
}
[1, 2].forEach((i) => {
  $('t' + i).oninput = () => { BIG[i] = null; $('t' + i).placeholder = '或貼上下載檔全文'; fileStatus(i); autoCorpus(); };
});

/* 語音：平台內用 dictation，其他網站用瀏覽器語音辨識；都沒有就不顯示 */
function voice(d) {
  const b = $('mic'); let on = false, base = ''; b.hidden = false;
  const set = (x, m) => { on = x; b.setAttribute('aria-pressed', x); b.textContent = x ? '說完了' : '用說的'; $('live').textContent = m || (x ? '請說，例如「以為和認為有什麼不同」' : ''); }, done = (t) => { base += String(t || '').replace(/[，。？！、,.?!\s]+$/g, '').replace(/\s+/g, ''); $('req').value = base.trim(); parse(); };
  if (d) { d.onPartial(({ text }) => { if (on) $('live').textContent = '聽到：' + text; }); d.onFinal(({ text }) => { done(text); $('live').textContent = `聽到：「${$('req').value}」。如果有字聽錯，請直接在框裡修改，再按 Enter。`; }); d.onState(({ state }) => { if (state === 'idle' && on) set(false); }); b.onclick = () => { if (on) { d.stop(); set(false); return; } base = ''; d.start().then(() => set(true)).catch((x) => { if (x && x.code === 'not_granted') b.hidden = true; $('live').textContent = '沒有開啟麥克風，請直接輸入。'; }); }; return; }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition, r = new R(); r.lang = 'zh-TW'; r.interimResults = true;
  let heard = '', err = '';
  const ERR = { 'not-allowed': '瀏覽器沒有允許使用麥克風。請按網址列左邊的圖示允許麥克風，再按一次「用說的」；也可以直接打字。', 'service-not-allowed': '這個瀏覽器不提供語音辨識（Safari 需在系統設定開啟聽寫）。建議改用 Chrome，或直接打字。', 'no-speech': '沒有聽到聲音。請靠近麥克風再說一次，或直接打字。', 'audio-capture': '找不到麥克風。請確認麥克風已接上，或直接打字。', network: '語音辨識要連到瀏覽器的語音服務，目前連不上。請稍後再試，或直接打字。', aborted: '' };
  r.onresult = (e) => { const x = e.results[e.results.length - 1], t = x[0].transcript; heard = t; if (x.isFinal) { done(t); heard = ''; } else $('live').textContent = '聽到：' + t; };
  r.onend = () => { if (heard) { done(heard); heard = ''; } set(false, err || ($('req').value ? `聽到：「${$('req').value}」。如果有字聽錯，請直接在框裡修改，再按 Enter。` : '')); err = ''; };
  r.onerror = (e) => { err = ERR[e.error] != null ? ERR[e.error] : `語音辨識沒有成功（${e.error}）。請再試一次，或直接打字。`; };
  b.onclick = () => { if (on) r.stop(); else { base = ''; try { r.start(); set(true); } catch { set(false, '請直接輸入。'); } } };
}

/* ── 介面二：DDL 學習 ── */
const bars = (p) => { const m = Math.max(...p.bars.flatMap((b) => b.v)); return `<p class="mute" style="margin-bottom:10px">${E(p.unit)}</p>` + p.bars.map((b) => `<div class="row"><div class="t">${E(b.label)}${b.tag ? ` <small>${E(b.tag)}</small>` : ''}</div>${[0, 1].map((i) => `<div class="br ${'ab'[i]}"><i style="width:${Math.max(.4, 100 * b.v[i] / m)}%"></i><span>${b.less[i] ? '不到 ' : ''}${b.pct ? b.v[i].toFixed(1) + '%' : Obs.r1(b.v[i])}</span></div>`).join('')}</div>`).join(''); };
const groups = (p) => p.groups.map((g, i) => `<div class="grp w${'ab'[i]}"><b>${E(g.word)}</b><ul>${g.items.map((x) => `<li>${E(x.w)}</li>`).join('')}</ul></div>`).join('');
const TIER = { known: '學生已學過', target: '這次要學', hard: '太難，只附解釋', drop: '不放', ask: '詞表沒有，請選擇' };
const lvT = (l) => (l == null ? '詞表沒有' : `第 ${l} 級`);
const ovText = (t) => { const r = Obs.over(t, opt(), D.words); return r.over.length || r.miss.length ? `較難的詞：${[...r.over.map((x) => `${E(x.w)}（第 ${x.level} 級）`), ...r.miss.map((w) => `${E(w)}（詞表沒有）`)].join('、')}` : `都在第 ${opt().level} 級以內`; };
const fitted = (p) => Obs.merged(p, rev(), opt().gloss);
const ovLines = (t, p) => t.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const r = Obs.over(Obs.tagged(x).t.replace(/（[^）]*）/g, ''), { ...opt(), quoted: 1 }, [...D.words, ...Object.keys(fitted(p).gl)]); return { x, h: [...r.over.map((y) => `${y.w}（${y.level}）`), ...r.miss] }; });
const otherLines = (p) => P.filter((q) => q.id !== p.id).map((q) => (rev()[q.id] || {}).lines || '');
const issueHTML = (t, p) => { const r = Obs.lineIssues(D, p, t, otherLines(p)), bad = r.lines.map((n, i) => [i, n]).filter(([, n]) => n.length); return r.card.length || bad.length ? `<div class="tc" style="margin-top:8px"><strong>例句檢查</strong><ul>${r.card.map((x) => `<li class="wa">${E(x)}</li>`).join('')}${bad.map(([i, n]) => `<li class="wa">第 ${i + 1} 句：${E(n.join('；'))}</li>`).join('')}</ul></div>` : (t.trim() ? '<p class="mute" style="margin-top:8px">例句檢查：沒有發現問題。</p>' : ''); };
const lineHTML = (t, p) => issueHTML(t, p) + _lineHTML(t, p);
const _lineHTML = (t, p) => { const a = ovLines(t, p); return a.length ? `<p class="mute" style="margin-top:8px">每句最好只有一個較難的詞（已附解釋的新詞不算）。${a.filter((y) => y.h.length < 2).length}／${a.length} 句符合。人名、地名也可能算進去，請您判斷。</p><ol class="le">${a.map((y) => `<li class="${y.h.length < 2 ? '' : 'wa'}">${y.h.length ? `較難：${E(y.h.join('、'))}` : '沒有較難的詞'}</li>`).join('')}</ol><button data-sort>把容易的句子排前面</button>${(rev()[p.id] || {}).ai ? ' <small class="mute">排序後，提問裡的「例 n」會跟著更新。</small>' : ''}` : ''; };
/* 教師看詞表分工；學生頁不顯示級別 */
function wordHTML(p, m, ai) {
  const all = m.words.filter((x, i, a) => a.findIndex((y) => y.w === x.w) === i); if (!all.length && !p.skip.length) return ''; const id = E(p.id), R = rev()[p.id] || {}, hard = all.filter((x) => x.tier !== 'known'), ok = all.filter((x) => x.tier === 'known'), rest = p.skip.filter((x) => !all.some((y) => y.w === x.w));
  const row = (x) => `<li data-w="${E(x.w)}"><b class="${x.side == null ? '' : 'w' + 'ab'[x.side]}">${E(x.w)}</b><small>${lvT(x.level)}</small><select data-tr aria-label="「${E(x.w)}」的用途">${Object.entries(TIER).filter(([k]) => k !== 'ask' || x.tier === 'ask').filter(([k]) => k !== 'drop' || p.groups).map(([k, n]) => `<option value="${k}" ${x.tier === k ? 'selected' : ''}>${n}</option>`).join('')}</select><span><input type="text" data-gl aria-label="「${E(x.w)}」的簡單解釋" placeholder="寫一句簡單解釋，空白就不顯示" value="${E(m.gl[x.w] || '')}">${ai.gloss && ai.gloss[x.w] && ai.gloss[x.w] !== m.gl[x.w] ? `<div class="sug"><span><b>AI 建議：</b>${E(ai.gloss[x.w])}</span><button data-ug>套用</button></div>` : ''}</span></li>`;
  return `<div class="full wd"><strong>用詞表安排新詞</strong><p class="mute">${all.length} 個詞中，${all.length - hard.length} 個不超過學生級別。下面的解釋是 AI 初稿，按「採用」後學生才看得到。</p>${hard.length ? `<ul>${hard.map(row).join('')}</ul>` : ''}
  ${ok.length || rest.length ? `<details><summary>調整其他詞${rest.length ? `（另有 ${rest.length} 個詞沒有放進學習單）` : ''}</summary>${ok.length ? `<p><span class="mute">學生已學過，按一下改成「這次要學」：</span> ${ok.map((x) => `<button data-mv="${E(x.w)}" data-to="target">${E(x.w)}</button>`).join(' ')}</p>` : ''}${rest.length ? `<p style="margin-top:8px"><span class="mute">沒有放進學習單${p.groups ? '，按一下放入並附解釋' : ''}：</span> ${rest.map((x) => (p.groups ? `<button data-mv="${E(x.w)}" data-to="hard">${E(x.w)} <small>${lvT(x.level)}</small></button>` : `${E(x.w)} <small>${lvT(x.level)}</small>`)).join(' ')}</p>` : ''}</details>` : ''}</div>`;
}
/* 參考說法的預設：依觀察句算出的逐步提問整理，不含統計數字 */
const refOf = (p) => { const m = Obs.merged(p, rev(), opt().gloss), ls = String(m.lines || '').split('\n').map((x) => x.trim()).filter(Boolean).map(Obs.tagged); return Obs.reference(D, m, Obs.guide(D, m, ls)); };
function tCard(p) {
  const R = rev()[p.id] || {}, st = Obs.status(p, rev()), m = Obs.merged(p, rev(), opt().gloss), ai = R.ai || {}, id = E(p.id), qz = Obs.quizOf(D, p, Obs.tagged ? String(m.lines || '').split('\n').filter(Boolean).map(Obs.tagged) : []), kn = known().filter((x) => x.ev.some((e) => e.pid === p.id));
  return `<article class="band ph ${st}" data-id="${id}"><header><span class="mute">${E(p.type)}</span><h3>${E(p.title)}</h3></header>
  <div>${p.groups ? groups(m) : bars(p)}<div class="tc ev"><strong>語料證據</strong><ul>${p.teach.map((t) => `<li>${E(t)}</li>`).join('')}</ul><strong>解讀時注意</strong><ul>${p.care.map((t) => `<li>${E(t)}</li>`).join('')}</ul>${kn.length ? `<strong>您採用的歸納</strong><ul>${kn.map((x) => `<li>${E(x.res)}${E(x.read)}</li>`).join('')}</ul>` : ''}${ai.drop ? `<strong class="wa">AI 建議不用這組</strong><ul><li>${E(ai.drop)}</li></ul>` : ''}${ai.comment ? `<strong>AI 說明</strong><ul><li>${E(ai.comment)}</li></ul>` : ''}</div></div>
  <div class="st">${Obs.STEPS.map(([k, n]) => `<div><label for="q-${id}-${k}">${n}</label><textarea id="q-${id}-${k}" data-k="${k}">${E(m.ask[k])}</textarea><small class="ov" data-ov="${k}">${ovText(m.ask[k])}</small>${ai[k] ? (m.ask[k] === ai[k] ? `<div class="sug"><span><b>AI 初稿</b>，請審核。系統原題：${E(p.ask[k])}</span><button data-undo="${k}">還原系統原題</button></div>` : `<div class="sug"><span><b>AI 初稿：</b>${E(ai[k])}</span><button data-use="${k}">改用 AI 初稿</button></div>`) : ''}</div>`).join('')}
  <div><label for="b-${id}">參考說法（學生自己寫完規則後才看到）</label><textarea id="b-${id}" data-fb>${E(m.fb || refOf(p))}</textarea><small class="ov" data-ov="fb">${ovText(m.fb || refOf(p))}</small></div></div>
  ${wordHTML(p, m, ai)}
  <div class="full"><details ${m.lines ? 'open' : ''}><summary>學生觀察用的語料原句</summary>
  <p class="pair" style="margin:6px 0"><label for="mn-${id}">每個詞放幾句（改完按「重挑例句」）</label><select id="mn-${id}" data-many><option value="">10 句（預設）</option>${[9, 8, 7, 6, 5].map((n) => `<option value="${n}" ${m.n === n ? 'selected' : ''}>${n} 句</option>`).join('')}</select></p>
  <label for="e-${id}" class="mute">一行一句，句子後面標〔書面語〕或〔口語〕。學生看到的是目標詞置中對齊的句子，不看統計。請確認您有權使用；匯出的學習單會包含這些句子。</label><textarea id="e-${id}" data-ln>${E(m.lines)}</textarea><div data-le>${lineHTML(m.lines, p)}</div>
  <label for="v-${id}" class="mute" style="display:block;margin-top:10px"><b>驗一驗用的新句子</b>：${D.words.length > 1 ? `學生歸納完規則後，把句子裡的「${E(D.words[0])}／${E(D.words[1])}」遮起來讓他選。每個詞 3 句，前 2 句用在這一題，第 3 句留到最後「用一用」。` : `學生歸納完規則後，判斷每一句的「${E(D.words[0])}」用法和自己的規則一不一樣。前 2 句用在這一題，第 3 句留到最後「用一用」。`}</label><textarea id="v-${id}" data-tl>${E(m.test)}</textarea><div class="lk">${p.look.map((l) => `<div><code>${E(l.q)}</code><button data-q="${E(l.q)}">複製</button></div>`).join('')}</div></details>
  ${qz.length ? `<details><summary>猜一猜（${qz.length} 題，依語料自動產生；學生看不到下面的數字）</summary><ul>${qz.map((q) => `<li>${E(q.q)}<br><small>${E(q.why)}</small></li>`).join('')}</ul></details>` : ''}
  ${p.grammar.length ? `<strong>語法點鷹架</strong> <small>系統自動對應，勾選後學生才看得到</small><ul class="gp">${p.grammar.map((g) => `<li><label><input type="checkbox" data-g="${g.id}" ${m.grammar.some((x) => x.id === g.id) ? 'checked' : ''}><span><b>${E(g.name)}</b> <small>第 ${g.level} 級</small><br>${E(g.ex)}${g.unsure ? '<br><small>這個語法點只適用狀態動詞，請確認。</small>' : ''}</span></label></li>`).join('')}</ul>` : ''}</div>
  <div class="dec full"><input type="text" data-note id="n-${id}" aria-label="修改或不用的理由" placeholder="修改或不用的理由（選填）" value="${E(m.note)}"></div></article>`;
}
function count() { const k = P.filter((p) => Obs.status(p, rev()) === 'ok').length; $('exp').hidden = !(k || guestDemo()) || !cap.save; }
/* 單一詞結果：次數、每百萬詞、顯著搭配詞與來源版本；不產生學習單 */
function singleHTML(rep) {
  const rows = rep.rows.map((x) => `<tr><td>${E(x.w)}</td><td>${n0(x.freq)}</td><td>${x.per1000.toFixed(1)}</td></tr>`).join('');
  return `<h3>搭配詞統計：「${E(rep.word)}」</h3><p class="hit"><b>${E(rep.corpus)}</b><span class="wa">${E(rep.word)} <span class="n">${n0(rep.hits)}</span> 次 <small>每 100 萬詞 ${rep.perMillion.toFixed(1)} 次</small></span></p>
  ${rep.rows.length ? `<table class="sg"><thead><tr><th>搭配詞</th><th>共現次數</th><th>每千次</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="mute">沒有達到顯著門檻的搭配詞。</p>'}
  ${rep.rows.length ? ctxBox([{ word: rep.word, rows: CONC.k === rep.word && CONC.c[0] ? CONC.c[0].rows : null, ws: rep.rows.slice(0, 12).map((x) => x.w) }]) : ''}
  <p class="mute">${E(rep.note)}</p><p class="mute">${E(rep.credit)}</p>
  ${lkConcs()[0] ? `${lookHTML()}<p class="pair" style="margin-top:16px"><button id="mk" class="go" style="font-size:19px;padding:10px 24px">到「DDL 學習」逐點確認</button></p>` : '<p class="band lknote">匯入例句檔（concordance.txt）後，才會列出觀察清單，也才能做 DDL 學習。</p>'}`;
}
function drawSingle() {
  FACES.forEach((f) => { $(f).hidden = f !== face; $('f-' + f).setAttribute('aria-pressed', f === face); });
  $('res').innerHTML = ready && D.result ? singleHTML(Obs.singleReport(D)) : ''; segAll();
  $('cr').textContent = D.result ? Obs.corpusCredit(D) : ''; $('cr').parentNode.hidden = !D.result;
}
/* 搭配詞的上下文：每個搭配詞列出例句檔中同時有目標詞與搭配詞的原句（不改字） */
const GLOSS_TIP = '滑鼠停在詞上（手機點一下）可看拼音、TBCL 級別與英文簡譯。';
const ctxLine = (t, a, b) => `<span class="ctx" data-k="${E(a)}|${E(b || '')}">${E(t).split(E(a)).map((p) => (b ? p.split(E(b)).join(`<span class="kc">${E(b)}</span>`) : p)).join(`<span class="kt">${E(a)}</span>`)}</span>`;
function ctxBox(list, open) {
  /* 還沒放例句檔：示範資料改用示範學習單那批 COCT 原句；使用者自己的詞只留一行說明，收起來 */
  let demo = false;
  if (!list.some((x) => x.rows && x.rows.length)) {
    const L = guestDemo() && (globalThis.DEMO_LINES || {})[D.words.join('/')];
    if (!L) return `<details class="how ctxbox" style="margin-top:18px"><summary>點開看：這些搭配詞放回句子裡</summary><p class="mute">要看原句，請到 COCT 下載${list.map((x) => `「${E(x.word)}」`).join('和')}的例句檔（concordance.txt），放進步驟 3「匯入檔案」的「檔案放置區」，這裡就會列出每個搭配詞的原句。</p></details>`;
    const all = Object.values(L).flatMap((x) => [...x.lines, ...x.test]);
    list = list.map((x) => ({ ...x, rows: all.map((t) => Obs.tagged(t).t).filter((t) => t.includes(x.word)).map((t) => ({ t })) })); demo = true;
  }
  const col = (x, i) => { const it = Obs.collocContext(x.word, x.rows, x.ws).slice(0, 8);
    return `<div class="w${'ab'[i]}"><h4>「${E(x.word)}」</h4>${it.length ? `<dl class="ctxl">${it.map((c) => `<dt>${E(c.w)}${demo ? '' : ` <small>例句檔中 ${n0(c.n)} 句</small>`}</dt>${c.lines.map((l) => `<dd>${ctxLine(l, x.word, c.w)}</dd>`).join('')}`).join('')}</dl>`
      : `<p class="mute">${demo ? '示範挑的句子裡沒有這些搭配詞。' : '例句檔裡沒有找到這些搭配詞的句子。例句檔只隨機取 1,000 句，次數少的搭配詞可能剛好沒抽到。'}</p>`}</div>`; };
  return `<details class="how ctxbox"${open ? ' open' : ''} style="margin-top:18px"><summary>點開看：這些搭配詞放回句子裡（${demo ? '示範：挑選過的 COCT 原句' : 'COCT 原句'}）</summary><p class="mute">上面列出的搭配詞，放回句子裡看：<span class="kt">目標詞</span>和<span class="kc">搭配詞</span>標了顏色。${GLOSS_TIP}</p><div class="${list.length > 1 ? 'two' : ''}" style="margin:0">${list.map(col).join('')}</div><p class="mute">英文簡譯取自 CC-CEDICT（CC BY-SA 4.0），是詞的常見意思，不一定是這一句的意思。</p></details>`;
}
/* 英文簡譯：詞典第一次用到才載入（約 2 MB）；句子用詞典最長比對切詞，目標詞與搭配詞固定成一個詞 */
const GL = { st: 0, cb: [] };
function loadDict(cb) {
  if (globalThis.CEDICT) return cb(); GL.cb.push(cb); if (GL.st) return; GL.st = 1;
  const s = document.createElement('script'); s.src = 'vendor/cedict.js';
  s.onload = () => GL.cb.splice(0).forEach((f) => f());
  s.onerror = () => { GL.st = 0; GL.failed = true; s.remove(); popMsg('英文簡譯載入失敗，請稍後再試。'); GL.cb.splice(0).forEach((f) => f()); };
  document.head.appendChild(s);
}
const HAN = /^[\u3400-\u9fff\uf900-\ufaff]+$/;
const isWord = (w) => !!((globalThis.CEDICT && w in globalThis.CEDICT) || (globalThis.TBCL && globalThis.TBCL.has(w)));
const segment = (t, keep) => Obs.segment(t, keep, isWord);
function segLine(el) {
  const [a, b] = el.dataset.k.split('|'), keep = [a, b].filter(Boolean).sort((x, y) => y.length - x.length);
  el.innerHTML = segment(el.textContent, keep).map(([w, g]) => (g ? `<span class="tk${w === a ? ' kt' : w === b ? ' kc' : ''}" data-g="${E(w)}">${E(w)}</span>` : E(w))).join('');
  el.dataset.seg = '1';
}
const segAll = () => { if (globalThis.CEDICT) document.querySelectorAll('.ctx:not([data-seg])').forEach(segLine); };
const POP = document.createElement('div'); POP.id = 'gpop'; POP.setAttribute('role', 'tooltip'); POP.hidden = true; document.body.appendChild(POP);
let pinned = null;
function glossOf(w) {
  const c = globalThis.CEDICT && globalThis.CEDICT[w], [py, en] = c ? c.split('\t') : ['', ''];
  const T = globalThis.TBCL, tp = T && T.pinyin && T.pinyin.get(w), lv = T && T.get(w);
  return { py: tp ? tp.split(/\s*\(變\)/)[0].trim() : py, en, lv };
}
function popAt(el, html) {
  POP.innerHTML = html; POP.hidden = false;
  const r = el.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
  POP.style.maxWidth = w + 'px';
  POP.style.left = Math.max(8, Math.min(scrollX + r.left, scrollX + innerWidth - POP.offsetWidth - 8)) + 'px';
  POP.style.top = (scrollY + r.bottom + 6) + 'px';
}
function popWord(el) {
  const w = el.dataset.g, g = glossOf(w);
  popAt(el, `<b lang="zh-Hant">${E(w)}</b>${g.py ? ` <span class="py">${E(g.py)}</span>` : ''} <small>${g.lv ? `TBCL 第 ${g.lv} 級` : 'TBCL 詞表未收'}</small><span class="en" lang="en">${g.en ? E(g.en) : '詞典沒有收錄這個詞；可能要和前後的字合起來看。'}</span>`);
}
let lastEl = null; const popMsg = (m) => { if (lastEl) popAt(lastEl, `<span class="en">${E(m)}</span>`); };
const hidePop = () => { POP.hidden = true; pinned = null; };
document.addEventListener('mouseover', (e) => {
  const tk = e.target.closest && e.target.closest('.tk');
  if (tk) { if (!pinned) popWord(tk); return; }
  const c = e.target.closest && e.target.closest('.ctx:not([data-seg])');
  if (c) { lastEl = c; if (!globalThis.CEDICT) popAt(c, '<span class="en">正在載入英文簡譯……</span>'); loadDict(() => { segAll(); if (!pinned) POP.hidden = true; }); }
});
document.addEventListener('mouseout', (e) => { if (!pinned && e.target.closest && e.target.closest('.tk, .ctx')) POP.hidden = true; });
document.addEventListener('click', (e) => {
  const tk = e.target.closest && e.target.closest('.tk');
  if (tk) { if (pinned === tk) return hidePop(); pinned = tk; popWord(tk); return; }
  const c = e.target.closest && e.target.closest('.ctx:not([data-seg])');
  if (c) { lastEl = c; popAt(c, '<span class="en">正在載入英文簡譯……</span>'); loadDict(() => { segAll(); popAt(c, '<span class="en">已載入。請點句子裡的詞。</span>'); pinned = c; }); return; }
  if (!e.target.closest || !e.target.closest('#gpop')) hidePop();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePop(); });
/* 「某詞＋名詞」結果：每個詞列出後面接的名詞與次數；兩個詞時另列共同與各自獨有的名詞 */
function frameHTML(d, lab = '名詞') {
  const tb = (l) => `<table class="sg"><thead><tr><th>後面的${lab}</th><th>次數</th><th>占比</th></tr></thead><tbody>${l.rows.slice(0, 50).map((x) => `<tr><td>${E(x.w)}</td><td>${n0(x.freq)}</td><td>${x.pct.toFixed(1)}%</td></tr>`).join('')}</tbody></table>${l.rows.length > 50 ? `<p class="mute">只列前 50 種，共 ${l.rows.length} 種。</p>` : ''}`;
  const ex = (l, i) => { const rs = d === D && FX && FX[i]; if (!rs || !rs.length) return ''; const top = l.rows.slice(0, 5).map((x) => [x.w, rs.filter((r) => r.item.replace(/\s+/g, '') === l.word + x.w).slice(0, 2)]).filter((x) => x[1].length);
    return top.length ? `<details class="how"><summary>例句（前 5 個${lab}，各 2 句）</summary><p class="mute">${GLOSS_TIP}</p><dl>${top.map(([w, s]) => `<dt>${E(l.word + w)}</dt>${s.map((r) => `<dd>${ctxLine(r.t, l.word, w)}</dd>`).join('')}`).join('')}</dl></details>` : ''; };
  const L = d.lists, col = (l, i) => `<div class="w${'ab'[i]}"><h4>「${E(l.word)}」＋${lab} <small>共 ${n0(l.hits)} 筆</small></h4>${tb(l)}${ex(l, i)}</div>`;
  let cmp = '';
  if (L.length === 2) {
    const A = new Set(L[0].rows.map((x) => x.w)), B = new Set(L[1].rows.map((x) => x.w)), top = (l, f) => l.rows.filter((x) => f(x.w)).slice(0, 15).map((x) => E(x.w)).join('、') || '（無）';
    cmp = `<h4>比較</h4><ul><li>兩個詞都接：${top(L[0], (w) => B.has(w))}</li><li>只有「${E(L[0].word)}」接：${top(L[0], (w) => !B.has(w))}</li><li>只有「${E(L[1].word)}」接：${top(L[1], (w) => !A.has(w))}</li></ul>`;
  }
  return `<h3>後面接的${lab}：${L.map((l) => '「' + E(l.word) + '」').join('、')}</h3><p class="hit"><b>${E(d.corpus.name)}</b></p><div class="frame-cols">${L.map(col).join('')}</div>${cmp}<p class="mute">次數來自 COCT「頻率分析」下載檔，未計算搭配強度。</p>`;
}
function drawFrame() {
  if (face === 'ddl') face = 'query';
  FACES.forEach((f) => { $(f).hidden = f !== face; $('f-' + f).setAttribute('aria-pressed', f === face); });
  $('res').innerHTML = ready ? frameHTML(D) : ''; segAll();
  $('cr').textContent = Obs.corpusCredit(D); $('cr').parentNode.hidden = false;
}
/* 確認發現點：一次一個。左邊例句（AI 理由、換一句），右邊學生預覽；其他設定收進「進階」 */

const verName = (v) => `${v} 版`, vTag = () => (twoOn() ? `（${verName(ver())}）` : '');
/* 每一版的進度 */
function verStat(v) { return asVer(v, () => { const st = P.map((q) => Obs.status(q, rev())); return { n: P.length, done: st.filter((x) => x !== 'todo').length, ok: st.filter((x) => x === 'ok').length }; }); }
const verReady = (v) => { const s = verStat(v); return !!(s.n && s.done === s.n && s.ok); };
/* 選版本。full：核對頁，可以改 B 版的級別、停用 B 版；其他頁只切換 */
function verHTML(full) {
  if (!twoOn()) return full && P.length ? '<p class="verb off"><span><b>班上程度不一？</b>同一個發現點，可以再做一份不同級別的例句。</span><button type="button" data-two>再做一種級別</button></p>' : '';
  const x = FBUSY ? 'disabled' : '', o = (v) => [...$('lv').options].map((e) => `<option value="${e.value}" ${+e.value === lvOf(v) ? 'selected' : ''} ${+e.value === lvOf(v === 'A' ? 'B' : 'A') ? 'disabled' : ''}>第 ${e.value} 級</option>`).join('');
  return `<div class="verb"><div class="vers" role="group" aria-label="選版本">${['A', 'B'].map((v) => { const s = verStat(v); return `<button type="button" data-ver="${v}" aria-pressed="${ver() === v}" ${x}><b>${v} 版</b><span>第 ${lvOf(v)} 級</span><small>${s.done === s.n && s.ok ? '✓ 已確認' : `已確認 ${s.done}／${s.n}`}</small></button>`; }).join('')}</div>
    ${full ? `<p class="verl"><label>${verName(ver())}的級別 <select data-vlv ${x}>${o(ver())}</select></label><button type="button" data-one ${x}>不做 B 版了</button></p><p class="mute">兩版的發現點一樣，例句和提問的難度不同。學生只會看到「A 版」「B 版」，不會看到級別。</p>` : ''}</div>`;
}
function setVer(v) { if (FBUSY || VER === v) return; VER = v; CUR = 0; EDIT = false; FLOW = ''; RETRY = null; }
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-two],[data-one],[data-ver]'); if (!b || FBUSY) return; const y = scrollY;
  if (b.dataset.ver) { setVer(b.dataset.ver); draw(); scrollTo(0, y); return; }
  if ('one' in b.dataset) { recB()._on = 0; setVer('A'); save(); draw(); return; }
  /* 開始做 B 版：先預設高一級（示範資料的 B 版句子是第 5 級）；做過的 B 版會接著用。老師寫的新詞解釋一起帶過去 */
  const r = (S.rev[key() + '#B'] ||= {}), a = +$('lv').value, had = P.some((p) => (r[p.id] || {}).lines);
  if (!r._lv || r._lv === a) r._lv = a <= 4 ? (!isUser() && (globalThis.DEMO_LINES_B || {})[D.words.join('/')] ? 5 : a + 1) : a - 1;
  P.forEach((p) => { const g = (S.rev[key()][p.id] || {}).gl; if (g && !r[p.id]) r[p.id] = { gl: { ...g } }; });
  r._on = 1; setVer('B'); save(); if (had) { draw(); return; } runFlow();
});
document.addEventListener('change', (e) => { const d = e.target.dataset; if (!d || !('vlv' in d) || FBUSY) return; if (ver() === 'B') { recB()._lv = +e.target.value; save(); } else $('lv').value = e.target.value; draw(); });
function flowHTML() {
  const saved = RESTORED === key() && !lkConcs().some(Boolean);
  const from = saved ? '這是存過的學習單，可以看、改提問、換句子和發給學生。要整組重挑例句或改勾選的發現點，請回「匯入檔案」重新匯入例句檔。' : DFM ? `這 ${P.length} 個發現點來自「詞彙差異說明」的勾選。<button type="button" data-df-back>回「檢視結果」修改</button>` : LKUSED ? `這些發現點來自觀察清單的勾選（${P.length}／3）。<button type="button" data-lk-back>回觀察清單修改</button>` : '';
  const st = P.map((q) => Obs.status(q, rev())), ok = st.filter((x) => x === 'ok').length, now = lvNow(), was = [...new Set(P.map((q) => (rev()[q.id] || {}).lv).filter((x) => x && x !== now))];
  const lvn = was.length ? `<p class="lvnote">現在選的是第 ${now} 級，但目前的例句和提問是依第 ${was.join('、')} 級做的。<button type="button" data-relevel ${FBUSY ? 'disabled' : ''}>依第 ${now} 級重做</button> <small class="mute">重做後要再確認一次；您改過的提問會保留。</small></p>` : '';
  const say = FLOW ? `<p class="flowp ${RETRY && RETRY.k === key() ? 'warn' : ''}"><span id="flowst" role="status">${/^AI 正在/.test(FLOW) ? waitHTML(FLOW, waiting() && !FBUSY ? {} : FSTEP) : E(FLOW)}</span>${RETRY && RETRY.k === key() ? ' <button type="button" class="go" data-retry>再試一次</button>' : ''}</p>` : '<span id="flowst" role="status" hidden></span>';
  const fin = P.length && ok && st.every((x) => x !== 'todo');
  if (fin && !EDIT) return `<div class="flow">${backBtn('query5', '設計任務')}${verHTML(true)}${from ? `<p class="lkfrom">${from}</p>` : ''}${lvn}${doneHTML(st)}${nextHTML(ok)}</div>`;
  if (fin) return `<div class="flow">${backBtn('done', '完成的摘要')}<p class="editbar"><b>修改中</b>：改完按 <button type="button" class="go" data-edit-done>完成修改</button></p>${say}</div>`;
  return `<div class="flow">${backBtn('query5', '設計任務')}${verHTML(true)}${from ? `<p class="lkfrom">${from}</p>` : ''}${lvn}${say}</div>`;
}
/* 驗一驗每個詞要有 2 句沒看過的新句子；不夠時提醒，並可從例句檔補 */
function testNote(p) {
  const ls = splitL(Obs.merged(p, rev(), opt().gloss).test).map((x) => Obs.tagged(x).t), [A, B] = D.words, c = B ? [ls.filter((t) => t.includes(A) && !t.includes(B)).length, ls.filter((t) => t.includes(B) && !t.includes(A)).length] : [ls.filter((t) => t.includes(A)).length], low = D.words.filter((w, i) => w && c[i] < 2);
  if (!low.length) return ''; return `<p class="tstw">${c.some((x) => x) ? `「${low.map(E).join('」「')}」的新句子不到 2 句，學生的「驗一驗」會比較少。` : '沒有新句子，學生的學習單會少掉「驗一驗」這一步。'}${((rev()[p.id] || {}).pool || []).length ? ' <button type="button" data-fill>從例句檔補句子</button>' : ' 可以到「進階」自己貼句子。'}</p>`;
}
const refNow = (p) => Obs.merged(p, rev(), opt().gloss).fb || refOf(p);
const tvLeft = (p, msg) => `<h4>學生觀察用的例句${covHead(p)}</h4>${tvLines(p, 'lines')}<h4>驗一驗用的新句子</h4>${tvLines(p, 'test')}${testNote(p)}<p id="tvmsg" class="mute" role="status">${E(msg || '')}</p><h4>參考說法<small class="mute">（學生寫完自己的規則後才看到）</small></h4><p class="tvref">${E(refNow(p))} <button type="button" data-reff>修改</button></p>`;
const covHead = (p) => { const ls = splitL(Obs.merged(p, rev(), opt().gloss).lines), n = covAvg(ls); return n == null ? '' : `<small class="mute">（${D.words.filter(Boolean).map((w) => `${E(w)} ${ls.filter((x) => Obs.tagged(x).t.includes(w)).length} 句`).join('、')}；平均 ${n}% 的詞在第 ${lvNow()} 級以內；只有老師看得到）</small>`; };
const splitL = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const hiW = (t) => { let h = E(t); D.words.forEach((w, i) => { if (w) h = h.split(E(w)).join(`<b class="w${'ab'[i]}">${E(w)}</b>`); }); return h; };
/* 每句看得懂的比例（只給老師看）：綠色是級別以內的詞，金色是還沒學的詞 */
function covHTML(t) { const c = Obs.cover(t, opt(), D.words); return c.pct == null ? '' : `<span class="cov" title="${c.n} 個詞裡，${c.ok} 個在第 ${lvNow()} 級以內">看得懂 <b>${c.pct}%</b></span>`; }
function covAvg(ls) { const a = ls.map((x) => Obs.cover(Obs.tagged(x).t, opt(), D.words)).filter((c) => c.n); return a.length ? Math.floor(100 * a.reduce((s, c) => s + c.ok, 0) / a.reduce((s, c) => s + c.n, 0)) : null; }
function tvLines(p, kind) {
  const r = rev()[p.id] || {}, m = Obs.merged(p, rev(), opt().gloss), ls = splitL(kind === 'lines' ? m.lines : m.test), why = r.why || {};
  if (!ls.length) return `<p class="mute">還沒有句子。${concs(D.words)[0] || concs(D.words)[1] ? '可以打開下面的「這一點不滿意？」重挑例句。' : '請先匯入例句檔，或到下面「進階」自己貼句子。'}</p>`;
  const mixed = ls.some((x) => { const w = why[Obs.tagged(x).t]; return w && w[0] !== '*'; });
  return `<ol class="tvls">${ls.map((x, i) => { const raw = Obs.tagged(x).t, ov = Obs.over(raw.replace(/〔…〕/g, ''), opt(), D.words), hard = [...ov.over, ...ov.miss.map((w) => ({ w }))]; return `<li><span class="tvt">${hiW(x)}</span>${covHTML(raw)}<span class="tvw">${why[raw] ? (why[raw][0] === '*' ? (mixed ? `<small class="sysw" title="${E(why[raw].slice(1))}">系統挑的</small>` : '') : `<small>AI：${E(why[raw])}</small>`) : ''}${hard.length ? `<small class="wa">較難：${E(hard.map((h) => `${h.w}（${h.level ? `第 ${h.level} 級` : '詞表沒有'}）`).join('、'))}</small>` : ''}</span><span class="tvb"><button type="button" data-swap="${i}" data-kind="${kind}">換一句</button><button type="button" data-del="${i}" data-kind="${kind}" aria-label="刪除第 ${i + 1} 句">刪</button></span></li>`; }).join('')}</ol>`;
}
/* DDL 頁最上方的步驟列，也是唯一的進度：確認完 → 預覽 → 發給學生 → 收回答案；還沒確認完時，②③先灰掉 */
function tabNav() {
  const st = P.map((q) => Obs.status(q, rev())), done = st.filter((x) => x !== 'todo').length, ok = st.filter((x) => x === 'ok').length, all = guestDemo() || (P.length && done === P.length && ok), on = face === 'ddl';
  $('t-teacher').innerHTML = `<b>① 確認發現點</b><small>已確認 ${done}／${P.length}${ok ? `，採用 ${ok}` : ''}</small>`;
  const why = done < P.length ? `請先確認完每個發現點（還有 ${P.length - done} 點）` : '請至少採用一個發現點';
  ['t-student', 't-send'].forEach((i) => { $(i).disabled = !all && !(on && tab === 'student'); $(i).title = all ? '' : why; });
  $('sub').classList.toggle('alldone', !!(P.length && done === P.length && ok));
}
/* 全部確認後：只列出結果，按「回看修改」才展開逐點核對 */
function doneHTML(st) {
  return `<section class="tvdone" aria-label="確認結果"><h3>✓ 確認完成：採用 ${st.filter((x) => x === 'ok').length} 點${st.includes('no') ? `，不用 ${st.filter((x) => x === 'no').length} 點` : ''}</h3><ol>${P.map((q, j) => `<li class="${st[j]}"><div><b>${E(q.title)}</b>${st[j] === 'no' ? ' <small class="mute">（不用）</small>' : `<ul>${q.teach.map((t) => `<li>${E(t)}</li>`).join('')}</ul>`}</div><button type="button" data-edit="${j}">修改這一點</button></li>`).join('')}</ol>
  <p><button type="button" data-edit="0">回看修改</button> <span class="mute">要換例句、改提問，或改成採用／不用。</span></p></section>`;
}
const backBtn = (to, label) => `<p class="back"><button type="button" class="backb" data-back="${to}">← 回到：${E(label)}</button></p>`;
/* 全部確認後的下一步：先預覽，再發給學生（線上或下載），最後收回答案 */
function nextHTML(ok) {
  const o = ver() === 'A' ? 'B' : 'A', wait = twoOn() && !verReady(o);
  return `<section class="next" aria-label="接下來"><h3>✓ ${twoOn() ? `${ver()} 版的 ` : ''}${P.length} 個發現點都確認了（採用 ${ok} 個）。接下來：</h3>${wait ? `<p class="tstw">${o} 版還沒確認完。兩版都確認後，可以一起發給學生。 <button type="button" class="go" data-ver="${o}">接著確認 ${o} 版</button></p>` : ''}<ol>
    <li><b>預覽整份學習單</b><p>看學生從頭到尾會看到什麼：猜一猜 → 看例句 → 逐步提問 → 驗一驗 → 用一用。上課也可以投影學習單，帶全班一起做。</p><button type="button" class="go" data-nx="prev">預覽學習單</button><button type="button" data-projsheet>投影學習單（帶全班做）</button></li>
    <li><b>發給學生</b>（二選一）<p><b>線上作答</b>（建議，要登入）：產生班級代碼、網址和 QR code，學生交的答案會回到您這裡。產生代碼後，可以「投影給全班」讓學生掃 QR code。</p><button type="button" data-nx="send">發給學生（線上）</button>
      <p><b>下載互動學習單</b>：放到班級平台，學生用瀏覽器打開；做完可以按「交給老師」（要先發過班級代碼）或「複製我的答案」。</p><button type="button" data-nx="dl">下載互動學習單${twoOn() ? `：${ver()} 版` : ''}（HTML）</button></li>
    <li><b>收回答案</b><p>在「④ 收回答案」看全班依發現點排列的規則、驗一驗答對率，也可以請 AI 歸納全班。</p><button type="button" data-nx="ans">看學生作答</button></li></ol>
    <p class="mute">要換例句或提問，按上面的「修改這一點」。</p></section>`;
}
const redoHTML = (empty) => { if (guestDemo()) return ''; const c = concs(D.words)[0] || concs(D.words)[1], a = aiOn(), x = FBUSY ? 'disabled' : ''; return c || a ? `<details class="redo"${empty ? ' open' : ''}><summary>這一點不滿意？請系統重做</summary><p>${a ? `<button type="button" data-redo="ask" ${x}>只重寫提問</button>` : ''}${c ? `<button type="button" data-redo="${a ? 'redo' : 'pick'}" ${x}>重挑例句${a ? '，並重寫提問' : ''}</button>` : ''}</p><small class="mute">${a ? '只重寫提問：AI 換一種問法，例句不動。' : ''}${c ? '重挑例句：整組例句換一批。' : ''}您改過的提問會保留。</small></details>` : ''; };
function tView(p) {
  const st = Obs.status(p, rev()), empty = !splitL(Obs.merged(p, rev(), opt().gloss).lines).length;
  return `<nav class="tvn" aria-label="發現點">${P.map((q, j) => { const s2 = Obs.status(q, rev()); return `<button type="button" data-pt="${j}" aria-pressed="${j === CUR}"><span>${j + 1}</span> ${E(q.stitle || q.title)} <small class="s-${s2}">${s2 === 'ok' ? '已採用' : s2 === 'no' ? '不用' : '待確認'}</small></button>`; }).join('')}</nav>
  <section class="tv ${st}" data-tv="${E(p.id)}"><header><span class="mute">發現點 ${CUR + 1}／${P.length}</span><h3>${E(p.title)}</h3><p class="tvlab">要讓學生發現的差異：</p><ul class="tvteach">${p.teach.map((t) => `<li>${E(t)}</li>`).join('')}</ul>
  <p class="tvhint mute">看例句和右邊的學生畫面，再按最下面的「採用，下一點」或「不用這一點」。</p></header>
  <div class="tvcols"><div class="tvl">${tvLeft(p)}</div>
  <div class="tvr"><h4>學生會看到</h4><div id="tvprev" class="tvprev"></div></div></div>
  ${redoHTML(empty && !waiting())}<div class="tvd"><span class="tvdn">發現點 ${CUR + 1}／${P.length}${st === 'ok' ? '：已採用' : st === 'no' ? '：不用' : ''}</span><button type="button" class="go" data-okn ${empty ? 'disabled title="這一點還沒有例句，學生沒有東西可以觀察"' : ''}>${st === 'ok' ? '維持採用，下一點' : '採用，下一點'}</button>${empty && waiting() ? '<span class="wa" role="status">例句整理中，請稍候。</span>' : empty ? '<span class="wa">這一點還沒有例句，不能採用。請打開上面的「這一點不滿意？」重挑例句、到「進階」自己貼句子，或選「不用這一點」。</span>' : ''}<button type="button" data-non>不用這一點</button></div>
  <details class="adv"><summary>進階：修改提問、新詞、語法點，看語料證據</summary>${tCard(p)}</details></section>`;
}
function tvPrev(p) {
  const el = $('tvprev'); if (!el) return; const R = { ...rev() }; R[p.id] = { ...(R[p.id] || {}), st: 'ok', src: Obs.sign(p) };
  const L = guestDemo() ? previewRev()[p.id] : null; if (L && !splitL(R[p.id].lines).length) R[p.id].lines = L.lines;
  try { const d = noEmpty(withGloss(Obs.sheetData(D, [p], R, opt(), $('sf').value))); if (!d.items.length) { el.innerHTML = '<p class="mute">放入例句後，這裡會顯示學生的畫面。</p>'; return; } el.innerHTML = ''; mountSheet(el, d, { get: () => null, set: () => {} }); } catch (x) { el.innerHTML = `<p class="mute">預覽暫時無法顯示（${E(x.message)}）。</p>`; }
}
let tvT = 0; const tvSync = (p) => { clearTimeout(tvT); tvT = setTimeout(() => { const v = document.querySelector('.tvl'); if (!v) return; const msg = $('tvmsg') ? $('tvmsg').textContent : ''; v.innerHTML = tvLeft(p, msg); tvPrev(p); }, 300); };
function toDiff() { face = 'query'; WS.m = 4; draw(); const w = document.querySelector('#wz [data-w="4"]'); if (w && !w.disabled) w.click(); const x = $('wdiff'); if (x) x.scrollIntoView({ block: 'start' }); }
function tvClick(e) {
  const t = e.target.closest('button'); if (!t) return false; const d = t.dataset, p = P[CUR];
  if (d.pt != null) { CUR = +d.pt; draw(); return true; }
  if (d.edit != null) { EDIT = true; CUR = +d.edit; draw(); scrollTo(0, $('tl').offsetTop - 20); return true; }
  if ('editDone' in d) { EDIT = false; draw(); scrollTo(0, $('tl').offsetTop - 20); return true; }
  if (d.nx) { if (d.nx === 'dl') { $('exp').click(); return true; } tab = d.nx === 'ans' ? 'answers' : 'student'; draw(); const el = d.nx === 'send' ? document.querySelector('.clsp') : $('student'); if (el) el.scrollIntoView({ block: 'start' }); return true; }
  if ('dfBack' in d) { toDiff(); return true; }
  if (!p) return false;
  if ('reff' in d) { const a = $('tl').querySelector('.adv'); a.open = true; const b = a.querySelector('[data-fb]'); b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); return true; }
  if ('fill' in d) {
    const r = entry(p), other = (w) => D.words.find((x) => x && x !== w), cur = splitL(r.test), use = new Set([...splitL(r.lines), ...cur].map((x) => Obs.tagged(x).t)); let n = 0;
    D.words.forEach((w) => { const only = (t) => t.includes(w) && !(other(w) && t.includes(other(w))); let k = cur.filter(only).length; for (const x of [...(r.pool || [])]) { if (k >= 3) break; const y = Obs.tagged(x).t; if (!only(y) || use.has(y)) continue; use.add(y); cur.push(x); (r.why ||= {})[y] = '*系統補上，請確認是否合適'; r.pool = r.pool.filter((z) => z !== x); k++; n++; } });
    r.test = cur.join('\n'); save(); draw(); if ($('tvmsg')) $('tvmsg').textContent = n ? `已補 ${n} 句，請確認是否合適。` : '例句檔裡沒有可以補的句子了，可以到「進階」自己貼。'; return true;
  }
  if ('okn' in d || 'non' in d) { /* 一開始審核就固定這份清單，否則採用第一點後會換成另一組發現點 */ if (LKUSED && !lk().picked && lkConcs().some(Boolean)) lk().picked = lkPicked(lkList()); const r = entry(p); r.st = 'okn' in d ? 'ok' : 'no'; save(); const nx = P.findIndex((q, j) => j > CUR && Obs.status(q, rev()) === 'todo'); const left = P.filter((q) => Obs.status(q, rev()) === 'todo').length; if (nx >= 0) CUR = nx; else if (CUR < P.length - 1) CUR++; FLOW = left ? FLOW : '每一點都確認過了。可以到上面的「② 預覽學習單」看整份，或匯出。'; RETRY = null; draw(); scrollTo(0, $('tl').offsetTop - 20); return true; }
  if (d.swap != null || d.del != null) {
    const r = entry(p), m = Obs.merged(p, rev(), opt().gloss), kind = d.kind, cur = splitL(r[kind] != null ? r[kind] : m[kind]), i = +(d.swap ?? d.del), old = cur[i]; if (old == null) return true;
    /* 提示放在按的那一句下面（清單很長，放在最後面老師看不到） */
    const near = (t) => { tell(t); $('tl').querySelectorAll('.tvnote').forEach((x) => x.remove()); const btn = $('tl').querySelector(`[data-swap="${i}"][data-kind="${kind}"]`); if (btn) btn.closest('li').insertAdjacentHTML('beforeend', `<small class="tvnote">${E(t)}</small>`); };
    const hit = kind === 'lines' && new RegExp(`例\\s*(?:\\d+\\s*[、，,和及與]\\s*(?:例\\s*)?)*${i + 1}(?!\\d)`).test(Object.values(m.ask).join('\n')), tell = (t) => { if ($('tvmsg')) $('tvmsg').textContent = t; };
    if (d.del != null) { cur.splice(i, 1); setLines(p, kind, cur); save(); draw(); tell(`已刪除第 ${i + 1} 句。${kind === 'lines' ? `提問裡的例句編號已跟著更新${hit ? '；提問原本要學生看這一句，請確認提問還合用，或按「只重寫提問」' : ''}。` : ''}`); return true; }
    const raw = Obs.tagged(old).t, w = D.words.find((x) => x && raw.includes(x)), other = D.words.find((x) => x && x !== w), used = new Set([...splitL(r.lines != null ? r.lines : m.lines), ...splitL(r.test != null ? r.test : m.test)].map((x) => Obs.tagged(x).t));
    const nx = (r.pool || []).find((x) => { const y = Obs.tagged(x).t; return y.includes(w) && !(other && y.includes(other)) && !used.has(y) && !P.some((q) => q !== p && ['lines', 'test'].some((z) => String((rev()[q.id] || {})[z] || '').includes(y))); });
    if (!nx) { near('這個詞的備用句用完了，沒有別的句子可換。可以到下面「進階」自己貼句子。'); return true; }
    cur[i] = nx; setLines(p, kind, cur); r.pool = [...r.pool.filter((x) => x !== nx), old]; save(); draw(); near(`已換成新的一句（第 ${i + 1} 句）。${hit ? '提問有請學生看這一句，請確認提問還合用，或按「只重寫提問」。' : ''}`); return true;
  }
  return false;
}
/* ── 線上學習單：發給學生（班級代碼）與收回答案 ── */
let CLS = { k: '', list: [], counts: {}, busy: false, msg: '', pick: '' };
const qrSVG = (text) => { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { return ''; } };
async function loadClasses(force) {
  const sb = cloud(), k = key(); if (!sb) return; if (CLS.k === k && !force) return; CLS = { ...CLS, k, busy: true };
  try {
    const { data, error } = await sb.from('class_sheets').select('id,code,title,created_at,expires_at').eq('key', k).order('created_at', { ascending: false }); if (error) throw error;
    const ids = (data || []).map((x) => x.id), counts = {};
    if (ids.length) { const r = await sb.from('class_answers').select('sheet_id').in('sheet_id', ids); for (const x of r.data || []) counts[x.sheet_id] = (counts[x.sheet_id] || 0) + 1; }
    CLS = { ...CLS, k, list: data || [], counts, busy: false }; if (!CLS.list.some((x) => x.id === CLS.pick)) CLS.pick = (CLS.list[0] || {}).id || '';
  } catch (x) { CLS = { ...CLS, k, busy: false, msg: '讀不到線上學習單，請稍後再試。' }; }
  if (key() === k && face === 'ddl' && (tab === 'student' || tab === 'answers')) draw();
}
const STU = (code) => `<ol class="stus"><li>開網址、掃 QR code，或到學生頁輸入班級代碼 <b>${E(code)}</b>。不用帳號。</li><li>照頁面做：猜一猜 → 看例句 → 逐步提問 → 驗一驗 → 用一用。進度會自動存在自己的裝置。</li><li>最後一頁寫座號或暱稱（不要寫真實姓名），按「交給老師」。截止前可以修改後再交。</li></ol>`;
const dueT = (c) => new Date(c.expires_at).toLocaleDateString('zh-TW');
const NOTICE = (c) => `【華語學習單：${c.title}】\n請打開 ${ClassNet.link(c.code)}\n（或打開 ${ClassNet.link('').replace(/\?c=$/, '')}，輸入班級代碼 ${c.code}）\n1. 不用帳號，用手機、平板或電腦都可以。\n2. 照頁面做：猜一猜 → 看例句 → 逐步提問 → 驗一驗 → 用一用。進度會自動存起來。\n3. 最後一頁寫座號或暱稱（不要寫真實姓名），按「交給老師」。\n截止：${dueT(c)}`;
const DLMSG = () => `【華語學習單：${D.words[1] ? `${D.words[0]}和${D.words[1]}有什麼不同` : `${D.words[0]}怎麼用`}${vTag()}】\n1. 下載附件的 HTML 檔，用瀏覽器（Chrome、Safari、Edge）打開。\n2. 照頁面做：猜一猜 → 看例句 → 逐步提問 → 驗一驗 → 用一用。進度會存在這台裝置。\n3. 最後一頁${liveCls().length ? '寫座號或暱稱（不要寫真實姓名），按「交給老師」；連不上網時，按「複製我的答案」貼到班級平台。' : '按「複製我的答案」，貼到班級平台交給老師。'}`;
function project(c) {
  const link = ClassNet.link(c.code), el = document.createElement('div'); el.className = 'proj'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '投影給全班');
  el.innerHTML = `<button type="button" class="pjx" aria-label="關閉">關閉 ✕</button><div class="pjb"><div class="pjq">${qrSVG(link)}</div><div><p class="pjt">${E(c.title)}</p><p class="pjc">${E(c.code)}</p><p class="pjl">${E(link)}</p>
    <ol><li>掃 QR code，或打開網址輸入代碼。不用帳號。</li><li>猜一猜 → 看例句 → 逐步提問 → 驗一驗 → 用一用。</li><li>最後一頁寫座號或暱稱，按「交給老師」。</li></ol><p class="pjd">截止：${E(dueT(c))}</p></div></div>`;
  const close = () => { el.remove(); removeEventListener('keydown', esc); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }, esc = (e) => { if (e.key === 'Escape') close(); };
  el.querySelector('.pjx').onclick = close; addEventListener('keydown', esc); document.body.appendChild(el); el.querySelector('.pjx').focus();
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
}
/* 投影學習單：全螢幕大字，一次一頁；左右鍵翻頁，Esc 關閉。投影時的作答不存檔 */
function projSheet() {
  const d = sheet(); if (!d.items.length) return;
  const el = document.createElement('div'); el.className = 'proj projs'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '投影學習單');
  el.innerHTML = '<button type="button" class="pjx" aria-label="關閉">關閉 ✕</button><p class="pjh mute">投影學習單：用 ← → 鍵或頁面下方按鈕翻頁，Esc 關閉。這裡的作答不會存起來。</p><div class="pjs"></div>';
  document.body.appendChild(el); let mem = null; mountSheet(el.querySelector('.pjs'), d, { get: () => mem, set: (v) => { mem = v; } });
  const close = () => { el.remove(); removeEventListener('keydown', key2); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  const key2 = (e) => { if (e.key === 'Escape') return close(); if (e.target.closest && e.target.closest('textarea,input')) return; const bs = [...el.querySelectorAll('[data-pos]')]; const nx = bs.find((b) => b.classList.contains('go')), pv = bs.find((b) => !b.classList.contains('go')); if (e.key === 'ArrowRight' && nx) { nx.click(); el.scrollTo(0, 0); } if (e.key === 'ArrowLeft' && pv) { pv.click(); el.scrollTo(0, 0); } };
  el.querySelector('.pjx').onclick = close; addEventListener('keydown', key2); el.querySelector('.pjx').focus();
  if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-projsheet],[data-back]'); if (!b) return;
  if ('projsheet' in b.dataset) return projSheet();
  const to = b.dataset.back;
  if (to === 'query5') { face = 'query'; WS.m = 5; draw(); scrollTo(0, 0); return; }
  if (to === 'done') { EDIT = false; } else if (to === 'edit') { EDIT = true; tab = 'teacher'; } else tab = to;
  face = 'ddl'; draw(); scrollTo(0, 0);
});
/* 班級代碼屬於哪一版：看標題最後的（A 版）（B 版）；沒寫的是只有一版時發的，算 A 版 */
const clsVer = (c) => (/（B 版）$/.test(c.title) ? 'B' : 'A');
const liveCls = () => CLS.k === key() ? CLS.list.filter((x) => new Date(x.expires_at) > new Date() && clsVer(x) === ver()) : [];
function classPanelHTML() {
  if (!cloud()) return `<div class="band clsp"><h3>發給學生</h3><p class="mute">登入後，可以把這份學習單發給學生：學生用班級代碼線上作答，做完按「交給老師」，您在「④ 收回答案」看全班的歸納。沒有登入時，可以用上面的「下載互動學習單（HTML）」放到班級平台，學生做完按「複製我的答案」交給老師。</p><button type="button" id="dlmsg">複製給學生的說明（下載版）</button></div>`;
  if (CLS.k !== key()) loadClasses();
  const row = (c) => { const link = ClassNet.link(c.code), n = CLS.counts[c.id] || 0, live = new Date(c.expires_at) > new Date(); return `<li class="clsi ${live ? '' : 'off'}" data-cid="${E(c.id)}"><div class="qr" aria-hidden="true">${live ? qrSVG(link) : ''}</div><div><p class="code">${E(c.code)}${/（[AB] 版）$/.test(c.title) ? ` <small class="vtag">${clsVer(c)} 版</small>` : ''}</p><p><a href="${E(link)}" target="_blank" rel="noopener">${E(link)}</a> <button type="button" data-ccopy="${E(link)}">複製網址</button></p>
    <p><label>截止日 <input type="date" data-cdue value="${E(String(c.expires_at).slice(0, 10))}" min="${ClassView.dueIn(0)}" max="${ClassView.dueIn(365, new Date(c.created_at))}"></label> ${live ? '' : '<b class="bad">已截止</b>'} <span class="mute">發出：${E(new Date(c.created_at).toLocaleDateString('zh-TW'))}</span></p>
    <p><b>${n}</b> 人已交 <button type="button" data-cans>看學生作答</button> <button type="button" data-cdel>停止並刪除</button></p>
    ${live ? `<div class="stu"><b>學生怎麼做</b>${STU(c.code)}<p class="act"><button type="button" class="go" data-cproj>投影給全班</button><button type="button" data-cmsg>複製給學生的通知</button></p></div>` : ''}</div></li>`; };
  return `<div class="band clsp"><h3>發給學生（線上作答）</h3><p class="mute">按下後會產生 6 碼班級代碼和網址，學生不用登入。發出去的是<b>現在這份</b>學習單；之後再修改，請重新發一次。資料在截止日後自動刪除。</p>
    <p class="act"><label>截止日 <input type="date" id="clsdue" value="${ClassView.dueIn(30)}" min="${ClassView.dueIn(1)}" max="${ClassView.dueIn(365)}"></label><button type="button" class="go" id="clsnew">${twoOn() ? '發給學生（A、B 版各一個代碼）' : '發給學生'}</button><span id="clsm" class="mute" role="status">${E(CLS.msg || '')}</span></p>
    ${CLS.busy ? '<p class="mute">讀取中……</p>' : CLS.list.length ? `<ul class="clsl">${CLS.list.map(row).join('')}</ul>` : ''}
    <div class="stu"><b>或下載互動學習單</b><p>按上方「下載互動學習單（HTML）」，把檔案放到班級平台。${liveCls().length ? `下載的學習單也有「交給老師」，答案交到最新的代碼 ${E(liveCls()[0].code)}；連不上網時，學生可以「複製我的答案」。` : '還沒有發過班級代碼時，學生做完按「複製我的答案」交給老師。先按上面的「發給學生」再下載，學生就能直接交回。'}</p><button type="button" id="dlmsg">複製給學生的說明（下載版）</button></div></div>`;
}
async function newClass() {
  const sb = cloud(); if (!sb) return; const m = (t) => { CLS.msg = t; if ($('clsm')) $('clsm').textContent = t; };
  if (!Obs.adopted(P, rev()).length) return m('請先在「① 確認發現點」採用至少一個發現點。');
  const due = $('clsdue').value; if (!due) return m('請選截止日。');
  $('clsnew').disabled = true; m('正在產生班級代碼……');
  try {
    const vs = twoOn() ? ['A', 'B'].filter((v) => verReady(v)) : ['A'], got = [], title = (D.words[1] ? `${D.words[0]}和${D.words[1]}有什麼不同` : `${D.words[0]}怎麼用`);
    if (!vs.length) { $('clsnew').disabled = false; return m('請先把至少一版的發現點都確認完。'); }
    const jobs = vs.map((v) => ({ key: key(), title: title + (twoOn() ? `（${v} 版）` : ''), data: twoOn() ? asVer(v, sheet) : sheet(), expires_at: new Date(due + 'T23:59:59').toISOString() }));
    /* 先發 B 版，清單由新到舊，A 版就會排在上面 */
    for (const j of jobs.reverse()) { const { data, error } = await sb.from('class_sheets').insert(j).select('id,code').single(); if (error) throw error; got.unshift(data); }
    CLS.pick = got[0].id; m(vs.length > 1 ? `已發出兩版：A 版 ${got[0].code}，B 版 ${got[1].code}。請把適合的代碼給不同的學生。` : `已發出${twoOn() ? ` ${vs[0]} 版（另一版還沒確認完，這次沒有發）` : ''}，班級代碼 ${got[0].code}。請把代碼、網址或 QR code 給學生。`); await loadClasses(true);
  } catch (x) { m(/50 份/.test(x && x.message) ? x.message : '沒有發出去，請稍後再試。'); if ($('clsnew')) $('clsnew').disabled = false; }
}
async function classAct(e) {
  const b = e.target.closest('button'), li = e.target.closest('[data-cid]'), sb = cloud(); if (!b || !li || !sb) return false; const id = li.dataset.cid, d = b.dataset;
  if (d.ccopy) { copy(b, d.ccopy); return true; }
  if ('cans' in d) { CLS.pick = id; tab = 'answers'; draw(); return true; }
  const c = CLS.list.find((x) => x.id === id);
  if ('cmsg' in d && c) { copy(b, NOTICE(c)); return true; }
  if ('cproj' in d && c) { project(c); return true; }
  if ('cdel' in d) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '再按一次確定（學生答案一併刪除）'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '停止並刪除'; } }, 4000); return true; }
    const { error } = await sb.from('class_sheets').delete().eq('id', id); CLS.msg = error ? '沒有刪除，請稍後再試。' : '已停止並刪除這個班級代碼和學生答案。'; await loadClasses(true); return true; }
  return false;
}
async function classDue(e) {
  const t = e.target; if (!('cdue' in t.dataset)) return; const li = t.closest('[data-cid]'), sb = cloud(); if (!sb || !t.value) return;
  const { error } = await sb.from('class_sheets').update({ expires_at: new Date(t.value + 'T23:59:59').toISOString() }).eq('id', li.dataset.cid); CLS.msg = error ? '截止日沒有改成功（最多發出後一年）。' : `截止日改為 ${t.value}。`; loadClasses(true);
}
/* 學生作答：依發現點彙整 */
let ANS = { id: '', rows: null, busy: false, ai: '', aiBusy: false };
async function loadAnswers(id) {
  const sb = cloud(); if (!sb || !id) return; ANS = { ...ANS, id, busy: true, rows: null, ai: ANS.id === id ? ANS.ai : '' };
  const { data, error } = await sb.from('class_answers').select('name,summary,text,submitted_at').eq('sheet_id', id).order('name'); ANS = { ...ANS, busy: false, rows: error ? [] : data, err: error ? '讀不到學生答案，請稍後再試。' : '' };
  if (face === 'ddl' && tab === 'answers') draw();
}
function answersHTML() { return backBtn('student', '預覽與發給學生') + answersHTML0(); }
function answersHTML0() {
  if (!cloud()) return '<p class="mute">登入並把學習單發給學生後，學生交的答案會出現在這裡。</p>';
  if (CLS.k !== key()) { loadClasses(); return '<p class="mute">讀取中……</p>'; }
  if (!CLS.list.length) return '<p class="mute">這組詞還沒有發給學生。到「③ 發給學生」產生班級代碼。</p>';
  const c = CLS.list.find((x) => x.id === CLS.pick) || CLS.list[0]; if (ANS.id !== c.id && !ANS.busy) { loadAnswers(c.id); return '<p class="mute">讀取中……</p>'; }
  const sel = `<p class="act"><label>班級代碼 <select id="anspick">${CLS.list.map((x) => `<option value="${E(x.id)}" ${x.id === c.id ? 'selected' : ''}>${E(x.code)}（${/（[AB] 版）$/.test(x.title) ? `${clsVer(x)} 版，` : ''}${E(String(x.expires_at).slice(0, 10))} 截止）</option>`).join('')}</select></label><button type="button" id="ansre">重新整理</button>${ANS.rows && ANS.rows.length ? '<button type="button" id="anscp">複製全部答案</button>' : ''}</p>`;
  if (ANS.busy || !ANS.rows) return sel + '<p class="mute">讀取中……</p>';
  if (ANS.err) return sel + `<p class="bad">${E(ANS.err)}</p>`;
  if (!ANS.rows.length) return sel + `<p class="mute">還沒有學生交。學生的網址：${E(ClassNet.link(c.code))}</p>`;
  const g = ClassView.aggregate(ANS.rows), [A, B] = D.words, cell = (x) => (x ? E(x) : '<span class="mute">（沒寫）</span>');
  return `${sel}<p><b>${g.n}</b> 人已交：${ANS.rows.map((r) => E(r.name)).join('、')}</p>
    <div class="ansai"><button type="button" class="go" id="ansai" ${cap.sample && !ANS.aiBusy ? '' : 'disabled'}>請 AI 歸納全班</button> <small class="mute">只送座號／暱稱和學生寫的文字。</small>${ANS.ai ? `<div class="aiout">${E(ANS.ai)}</div>` : ''}<p id="ansaim" class="mute" role="status"></p></div>
    ${g.items.map((it) => `<section class="ansp"><h4>發現 ${it.n}：${E(it.title)}</h4><p class="mute">驗一驗全班答對率：${it.acc == null ? '還沒有人做' : it.acc + '%'}</p><table class="anst"><thead><tr><th>座號／暱稱</th><th>學生的規則</th><th>驗一驗後的修改</th><th>驗一驗</th></tr></thead><tbody>${it.rows.map((r) => `<tr><td>${E(r.name)}</td><td>${cell(r.rule)}</td><td>${r.fix ? E(r.fix) : ''}</td><td>${r.done ? `${r.ok}／${r.total}` : '<span class="mute">未做</span>'}</td></tr>`).join('')}</tbody></table></section>`).join('')}
    <section class="ansp"><h4>最後的規則</h4><table class="anst"><thead><tr><th>座號／暱稱</th><th>我會用「${E(A)}」，如果……</th>${B ? `<th>我會用「${E(B)}」，如果……</th>` : ''}<th>我還不清楚的是……</th></tr></thead><tbody>${ANS.rows.map((r) => { const s2 = r.summary || {}; return `<tr><td>${E(r.name)}</td><td>${cell(s2.r1)}</td>${B ? `<td>${cell(s2.r2)}</td>` : ''}<td>${s2.r3 ? E(s2.r3) : ''}</td></tr>`; }).join('')}</tbody></table></section>`;
}
async function classAI() {
  const g = ClassView.aggregate(ANS.rows || []), k = ANS.id; ANS.aiBusy = true; draw(); if ($('ansaim')) $('ansaim').innerHTML = waitHTML(`${AIN()} 正在分析中，請稍候`); busy('cls', true);
  try { const r = await cap.sample(ClassView.prompt(D.words, Obs.adopted(P, rev()), g)); if (ANS.id === k) ANS.ai = r.truncated ? '回覆太長，沒有完整收到。請再試一次。' : r.text; }
  catch (x) { ANS.ai = x && x.code === 'not_granted' ? '沒有取得同意。' : '目前無法歸納，請稍後再試。'; }
  ANS.aiBusy = false; busy('cls', false); draw();
}
$('answers').addEventListener('click', (e) => { const id = e.target.id; if (id === 'ansre') { ANS.id = ''; loadClasses(true); } else if (id === 'ansai') classAI(); else if (id === 'anscp') copy(e.target, (ANS.rows || []).map((r) => `【${r.name}】\n${r.text}`).join('\n\n')); });
$('answers').addEventListener('change', (e) => { if (e.target.id === 'anspick') { CLS.pick = e.target.value; ANS.id = ''; draw(); } });
$('student').addEventListener('click', (e) => { if (e.target.id === 'clsnew') newClass(); else if ('tosend' in e.target.dataset) { const el = document.querySelector('.clsp'); if (el) el.scrollIntoView({ block: 'start' }); } else if (e.target.id === 'dlmsg') copy(e.target, DLMSG()); else classAct(e); });
$('student').addEventListener('change', classDue);
/* 打開存過的學習單時沒有例句檔，發現點用當時存下的那一份 */
function points() { const s = RESTORED && RESTORED === key() && !lkConcs().some(Boolean) && (S.saved || {})[RESTORED]; if (s && s.P) { LKUSED = !!s.lk; return s.P; } const g = DFM && digest(); if (!g) return lookPoints(P0); LKUSED = false; return Obs.diffPoints(D, g.diff, dfPicks(g.diff), { tbcl: TBCL, level: lvNow() }); }
/* ── 我的學習單：匯入過的比較（統計和發現點，不含整份例句檔）存起來，下次直接打開 ── */
function keepMine() {
  if (TOUR || !ready || !isUser()) return;
  const k = key(), o = (S.saved ||= {})[k], has = lkConcs().some(Boolean) && VER === 'A' && P.length > 0, ids = P.map((p) => p.id).join();
  if (!o || (has && o.ids !== ids)) {
    S.saved[k] = { ...(o || {}), D, t: Date.now(), ...(has ? { P, ids, lk: LKUSED } : {}) };
    const ks = Object.keys(S.saved).sort((a, b) => S.saved[b].t - S.saved[a].t); ks.slice(20).forEach((x) => delete S.saved[x]); save();
  } else if (has) Object.assign(o, { D, P, lk: LKUSED });
}
const mineList = () => Object.entries(S.saved || {}).filter(([, x]) => x && x.D && x.D.words).sort((a, b) => b[1].t - a[1].t);
function mineHTML(list) {
  return `<h3>我的學習單</h3><ul>${list.map(([k, x]) => { const n = Object.values(S.rev[k] || {}).filter((r) => r && r.st === 'ok').length; return `<li><span><b>${x.D.words.map(E).join('／')}</b><small class="mute">${E((x.D.parts || x.D.corpora || []).map((c) => c.name).join('＋'))}｜${new Date(x.t).toLocaleDateString('zh-TW')}｜已採用 ${n} 點</small></span><button type="button" data-open="${E(k)}">打開</button><button type="button" data-rm="${E(k)}">刪除</button></li>`; }).join('')}</ul>`;
}
function openSaved(k) {
  const x = (S.saved || {})[k]; if (!x) return;
  D = JSON.parse(JSON.stringify(x.D)); WORDS = [...D.words]; FRAME = null; MODE = null; FORM = null; FD = null; FX = null; BULK = []; RESTORED = k;
  ready = true; CONF = true; AV2 = true; AV3 = true; WASREADY = true; CUR = 0; EDIT = false; VER = 'A'; FLOW = ''; WS.m = 4;
  $('w1').value = WORDS[0]; $('w2').value = WORDS[1] || ''; $('msg').textContent = ''; $('err').textContent = '';
  draw();
  if (P.length && Object.values(rev()).some((r) => r && (r.lines || r.st))) go('ddl'); else $('wz').scrollIntoView();
}
function dropSaved(k) {
  delete (S.saved || {})[k]; delete S.rev[k]; delete S.rev[k + '#B']; ['dig', 'dfuse', 'dfp', 'look'].forEach((f) => { if (S[f]) delete S[f][k]; });
  if (ready && !TOUR && D.words && key() === k) { ready = false; CONF = false; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
  const sb = cloud(); if (sb) sb.from('analyses').delete().in('key', [k, k + '#B']).then(({ error }) => { if (error) setCloud('雲端的紀錄沒有刪掉，請稍後再試。'); });
  draw();
}
$('mine').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) return openSaved(b.dataset.open);
  if (b.dataset.sure) return dropSaved(b.dataset.rm);
  b.dataset.sure = '1'; b.textContent = '再按一次刪除'; setTimeout(() => { delete b.dataset.sure; b.textContent = '刪除'; }, 4000);
};
function draw0() {
  $('f-ddl').disabled = D.mode === 'frame' || (D.mode === 'single' && !lkConcs()[0]);
  if (D.mode === 'frame') return drawFrame();
  const one = D.mode === 'single';
  if (one && face !== 'ddl') return drawSingle();
  const [a, b] = D.words; P0 = one ? [] : Obs.analyse(D, opt()); if (FLOWK !== key()) { FLOWK = key(); if (!FBUSY) FLOW = ''; } DFM = !one && diffMode(); P = points(); if (CUR >= P.length) CUR = 0;
  if (!one) keepMine();
  if (!one) seedDemo();
  FACES.forEach((f) => { $(f).hidden = f !== face; $('f-' + f).setAttribute('aria-pressed', f === face); }); TABS.forEach((t) => { $(t).hidden = t !== tab; $('t-' + t).setAttribute('aria-pressed', t === tab); });
  $('xl1').textContent = `「${a}」的例句檔`; $('xl2').textContent = b ? `「${b}」的例句檔` : ''; $('xf2').closest('.pair').hidden = one;
  if (!one) result(); $('lv').parentNode.hidden = twoOn(); $('ttl').innerHTML = one ? `<span class="wa">${E(a)}</span> 的 ${P.length} 個發現點` : `<span class="wa">${E(a)}</span> 和 <span class="wb">${E(b)}</span> 的 ${P.length} 個發現點`; count(); tabNav();
  if (!one && $('ddlplan')) $('ddlplan').innerHTML = ddlPlanHTML();
  if (face === 'ddl' && tab === 'teacher') { $('ddlplan').hidden = true; const fin = P.length && P.some((q) => Obs.status(q, rev()) === 'ok') && P.every((q) => Obs.status(q, rev()) !== 'todo'); if (!fin) EDIT = false; $('tl').innerHTML = flowHTML() + (fin && !EDIT ? '' : P.length ? tView(P[CUR]) : (DFM ? '<p class="band empty">還沒有勾選要教的差異。請回「檢視結果」，在「詞彙差異說明」勾選「放進學習單」。</p>' : '<p class="band empty">這組結果沒有足夠明顯的差異。可以換一個語料庫，或換一組詞。</p>')); if (P.length && !(fin && !EDIT)) tvPrev(P[CUR]); }
  if (face === 'ddl' && tab === 'student') { const d = sheet(), k = rkey(); if (d.items.length) { if (guestDemo() && !Obs.adopted(P, rev()).length) $('student').innerHTML = '<p class="guest" style="margin:16px max(16px,calc((100vw - 1120px)/2))"><strong>示範預覽</strong>：這是依分析結果排好的學生學習單，方便評審直接體驗。正式上課前，仍須教師逐點確認並按「採用」。句子逐字摘自 COCT 語料庫。</p>' + verHTML() + '<div id="sheetmount"></div>'; else $('student').innerHTML = backBtn('teacher', '確認發現點') + verHTML() + '<p class="prevnote">這是學生會看到的整份學習單，可以直接操作試做。<button type="button" data-projsheet>投影學習單（帶全班做）</button> <button type="button" data-back="edit">回看修改</button> 看完後，到下方 <button type="button" class="go" data-tosend>發給學生</button></p><div id="sheetmount"></div>' + classPanelHTML(); mountSheet($('sheetmount') || $('student'), d, { get: () => S.ans[k], set: (v) => { S.ans[k] = v; save(); } }); } else { $('student').onclick = (e) => { if (e.target.dataset.go) { tab = 'teacher'; draw(); } }; $('student').innerHTML = verHTML() + '<div class="band empty"><p>還沒有可以使用的內容。教師確認並採用後，學習單才會出現在這裡。' + (rev()._seeded ? '示範時，請到「① 確認發現點」按「採用，下一點」，再回來看學生畫面。' : '') + '</p><p style="margin-top:16px"><button class="go" data-go="1">前往確認發現點</button></p></div>'; } }
  if (face === 'ddl' && tab === 'answers') $('answers').innerHTML = '<h2>收回答案：學生作答</h2>' + answersHTML();
  if (tab === 'record') $('rec').textContent = fullRecord(); $('cr').textContent = Obs.credit(D); $('cr').parentNode.hidden = face === 'ddl' && tab === 'student';
}
/* 示範資料（高興／快樂）預先放入挑好的 COCT 原句，讓沒有 COCT 下載檔的人也能看到完整學習單；每組詞只放一次，教師刪改後不再覆蓋 */
function seedDemo() {
  const L = demoL(); if (!L || isUser()) return;
  const R = rev(); if (R._seeded5) return;
  /* 2026-12-27 起示範句全部改用 COCT 原句：舊紀錄裡整組都查不到出處的（舊版示範句），換成新的 */
  const stale = (t) => !splitL(t).some((x) => (globalThis.DEMO_SRC || {})[Obs.tagged(x).t]);
  P.forEach((p) => { const x = L[p.id]; if (!x) return; const r = entry(p);
    /* 之前放的是每詞 5 句、老師沒改過的，換成每詞 10 句 */
    const five = D.words.flatMap((w) => x.lines.filter((s) => s.includes(w)).slice(0, 5)).join('\n');
    if (!r.lines || r.lines === five || stale(r.lines)) { r.lines = x.lines.join('\n'); delete r.why; delete r.gone; }
    if (!r.test || stale(r.test)) r.test = x.test.join('\n');
    const used = new Set([...splitL(r.lines), ...splitL(r.test)]); r.pool = x.pool.filter((s) => !used.has(s)); });
  R._seeded5 = true;
}
const go = (f) => { face = f; draw(); scrollTo(0, 0); };
$('qs').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) copy(b, b.dataset.q); };
/* 例句檔 → 本機篩候選句 → AI 挑句（只回編號）→ 原句放入各題的語料例句。
   例句檔可在「匯入檔案」時先放，也可在學習單裡放；進入學習單時自動挑一次。沒有登入或 AI 失敗時，改用本機排序的前幾句。 */
let CONC = { k: '', c: [null, null] };
const concs = (w) => { const k = w.join('/'); if (CONC.k !== k) CONC = { k, c: [null, null] }; return CONC.c; };
async function loadConc(i, f, w, el) {
  const say = (m, ok) => { el.textContent = m; el.className = 'chk ' + (ok ? 'ok' : 'err'); };
  const cs = concs(w), me = w[i - 1], other = w[2 - i], head = await f.slice(0, 8192).text();
  if (!isConc(head)) { cs[i - 1] = null; return say(Obs.parseColloc(head).rows.length ? '這是搭配詞檔。例句檔要回到查詢結果頁，在「選擇動作…」選「下載…」存 concordance.txt。' : Obs.parseBreakdown(head).rows.length ? '這是頻率分析檔。例句檔要回到查詢結果頁，在「選擇動作…」選「下載…」存 concordance.txt。' : '讀不到例句。請放 COCT「下載…」存的 concordance.txt。', false); }
  say('讀取中…', true);
  const r = await readConcFile(f, (p) => say(`讀取中… ${p}%（檔案 ${(f.size / 1048576).toFixed(0)} MB）`, true)), c = Obs.parseConcordance(r.text), corp = Obs.corpusOf(r.text);
  if (!c.rows.length) { cs[i - 1] = null; return say('讀不到例句。請放 COCT「下載…」存的 concordance.txt。', false); }
  if (c.word && c.word !== me) { cs[i - 1] = null; return say(c.word === other ? `這是「${c.word}」的例句檔，請放到另一格。` : `這個檔案查的是「${c.word}」，不是「${me}」。`, false); }
  c.rows = c.rows.map((x) => ({ ...x, reg: regOf(corp) })); cs[i - 1] = c;
  say(`已讀入「${me}」的例句${corp ? `（${corp.replace('2026', '')}）` : ''}：${r.total > r.kept ? `檔案共 ${r.total.toLocaleString()} 句，隨機取 ${r.kept.toLocaleString()} 句，` : ''}可用 ${c.rows.length.toLocaleString()} 句。`, true);
}
[1, 2].forEach((i) => {
  $('xf' + i).onchange = (e) => { const f = e.target.files[0]; if (f) loadConc(i, f, D.words, $('xs' + i)); };
});
let PICK = {};
/* 後台回錯時，取後台寫的原因（例如使用次數已達上限） */
const fnErr = async (error, data) => { if (data && data.error) return data.error; try { return (await error.context.json()).error || ''; } catch { return ''; } };
async function pickExamples(auto, o = {}) { PICK = { n: 0, err: '', why: '', full: false }; await pickExamples0(o); return PICK; }
/* o.ids：只做這幾個發現點；o.replace：換掉檔案裡挑來的句子（老師自己貼的保留） */
async function pickExamples0(o) {
  const st = (m) => { $('xst').textContent = m; }, cs = concs(D.words), split = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean), raw = (x) => Obs.tagged(x).t;
  const none = (m) => { PICK.why = m; st(m); };
  if (!cs[0] && !cs[1]) return none('還沒有例句檔，請先匯入例句檔。');
  const TEST = 3, need = (p) => Obs.lineCount(D, p, TBCL, rev()[p.id]), file = new Set(cs.flatMap((c) => (c ? c.rows.map((r) => r.t) : []))), tg = P.filter((p) => !o.ids || o.ids.includes(p.id));
  const base = new Map(tg.map((p) => { const r = entry(p), f = (t) => split(t).filter((x) => !o.replace || !file.has(raw(x))); return [p.id, { lines: f(r.lines), test: f(r.test), now: [...split(r.lines), ...split(r.test)].map(raw), gone: r.gone || [] }]; }));
  const room = (p, w) => { const b = base.get(p.id), c = (xs) => xs.filter((x) => x.includes(w)).length; return [Math.max(0, need(p) - c(b.lines)), Math.max(0, TEST - c(b.test))]; };
  const todo = tg.filter((p) => D.words.some((w, i) => cs[i] && room(p, w).some((x) => x)));
  if (!todo.length) { PICK.full = true; return st('每個發現點的例句都已經放滿。要換句子，請按「換一句」或「重挑例句」。'); }
  const others = new Set(P.filter((p) => !todo.includes(p)).flatMap((p) => { const r = rev()[p.id] || {}; return [...split(r.lines), ...split(r.test)].map(raw); }));
  /* 有兩版時：先不用另一版的句子；級別高的那一版，優先挑含有較高級別詞的句子（不然兩版會一樣簡單） */
  const twin = twoOn() ? new Set(Object.values(S.rev[key() + (ver() === 'B' ? '' : '#B')] || {}).flatMap((r) => (r && typeof r === 'object' ? [...split(r.lines), ...split(r.test)].map(raw) : []))) : new Set(), low = twoOn() ? lvOf(ver() === 'B' ? 'A' : 'B') : 9, up = low < lvNow();
  const hard = (t) => { const x = t.replace(/〔…〕/g, ''); return Obs.over(x, opt(), D.words).over.length + (up && !Obs.over(x, { ...opt(), level: low }, D.words).over.length ? 0.75 : 0); }, find = (skip, more, max) => Obs.exampleCandidates(D, todo, cs.map((c) => c && { ...c, rows: c.rows.filter((r) => !others.has(r.t) && !skip.has(r.t)) }), { per: (p) => need(p) + TEST + more, max, hard });
  /* 重挑時先避開用過的句子；剩下的不夠才放寬 */
  const used = new Set(todo.flatMap((p) => { const b = base.get(p.id); return [...b.now, ...b.gone]; })), enough = (c) => todo.every((p) => D.words.every((w, i) => !cs[i] || c.filter((x) => x.point === p.id && x.word === w).length >= 5));
  let skip = new Set([...used, ...twin]), cand = find(skip, 1, 160); if (twin.size && !enough(cand)) { skip = used; cand = find(skip, 1, 160); } if (o.replace && !enough(cand)) { skip = new Set(todo.flatMap((p) => base.get(p.id).now)); cand = find(skip, 1, 160); if (!enough(cand)) { skip = new Set(); cand = find(skip, 1, 160); } }
  if (!cand.length) return none('例句檔裡找不到可以用的句子（目標詞和搭配詞要在同一句）。可以到「進階」自己貼句子。');
  const wide = find(skip, 40, 1500), pts = todo.filter((p) => cand.some((c) => c.point === p.id)), k = rkey(), b = $('xgo'), sb = cloud();
  const local = (id, w) => cand.filter((c) => c.point === id && c.word === w);
  const put = (picks, by) => {
    const byId = new Map(cand.map((c) => [c.id, c])), why = new Map(picks.filter((x) => x.reason).map((x) => [x.id, x.reason])), got = picks.map((x) => byId.get(x.id)).filter(Boolean); let n = 0;
    pts.forEach((p) => {
      const r = entry(p), B = base.get(p.id), seen = new Set([...B.lines, ...B.test].map(raw)), obs = [], tst = [], sys = new Set(), noAI = !got.some((c) => c.point === p.id);
      D.words.forEach((w) => {
        const [ro, rt] = room(p, w), mine = got.filter((c) => c.point === p.id && c.word === w && !seen.has(c.t)), min = ro + rt;
        /* AI 挑的不夠老師要的句數時，由系統補滿（先用送給 AI 的候選句，再用範圍較大的一批） */
        for (const c of [...local(p.id, w), ...wide.filter((x) => x.point === p.id && x.word === w)]) { if (mine.length >= min) break; if (!mine.some((x) => x.t === c.t) && !seen.has(c.t)) { mine.push(c); sys.add(c.t); } }
        const a = Obs.allot(mine, ro, rt); obs.push(...a.obs); tst.push(...a.test);
      });
      if (!obs.length && !tst.length) return;
      const all = [...obs, ...tst], use = new Set([...seen, ...all.map((c) => c.t)]), line = (c) => Obs.tagLine(c.t, c.reg);
      setLines(p, 'lines', [...B.lines, ...obs.map(line)]); r.test = [...B.test, ...tst.map(line)].join('\n');
      r.why = { ...(r.why || {}), ...Object.fromEntries(all.filter((c) => why.get(c.id) || sys.has(c.t)).map((c) => [c.t, sys.has(c.t) ? '*系統補上，請確認是否合適' : why.get(c.id)])) };
      r.gone = [...new Set([...B.gone, ...B.now])].filter((t) => !use.has(t)); r.lv = lvNow();
      r.pool = wide.filter((c) => c.point === p.id && !use.has(c.t)).map(line); n += all.length;
    });
    PICK.n = n; if (!n) PICK.why = '候選句都不太合適。'; save(); draw();
    st(n ? `${by}挑了 ${n} 句，已放進各發現點的「觀察用的句子」和「驗一驗用的新句子」。請逐句確認，不合適的直接刪掉。` : '候選句都不太合適，沒有放入句子。');
  };
  if (!sb) return put([], '系統依句長與難詞數');
  b.disabled = true; $('xst').innerHTML = waitHTML('AI 正在整理例句，請稍候', { secs: 15 }); busy('pick', true);
  try {
    const { data, error } = await sb.functions.invoke('select-examples', { body: { words: D.words, level: lvNow(), points: pts.map((p) => ({ id: p.id, title: String(p.title).slice(0, 120), ask: String((p.ask && p.ask.see) || '').slice(0, 200), n: need(p) + TEST })), sentences: cand.map(({ id, point, word, t }) => ({ id, point, word, t })) } });
    if (error || !data || !Array.isArray(data.picks)) throw new Error((await fnErr(error, data)) || 'AI 暫時無法回應');
    if (k !== rkey()) return st('您已換了一組詞或版本，這次挑的句子沒有放入。');
    put(data.picks.map((x) => (typeof x === 'string' ? { id: x } : x)), 'AI ');
  } catch (x) { if (k === rkey()) { PICK.err = x.message; put([], `AI 暫時無法挑句子（${x.message}），先由系統依句長與難詞數`); } }
  finally { b.disabled = false; busy('pick', false); }
}
/* 換掉一點的觀察句：提問、AI 初稿和參考說法裡的「例 n」跟著更新 */
function setLines(p, kind, next) {
  const r = entry(p), sp = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x) => Obs.tagged(x).t), old = sp(r[kind]);
  r[kind] = next.join('\n'); if (kind === 'lines' && old.length) remap(r, old, sp(r.lines));
}
function remap(r, old, now) {
  const f = (t) => Obs.remapRefs(t, old, now); [r.ask, r.ai].forEach((o) => { if (o) ['see', 'compare', 'infer', 'test', 'ref'].forEach((k) => { if (o[k]) o[k] = f(o[k]); }); }); if (r.fb) r.fb = f(r.fb);
}
$('xgo').onclick = () => pickExamples(false);
$('t-send').onclick = () => { tab = 'student'; draw(); const el = document.querySelector('.clsp'); if (el) el.scrollIntoView({ block: 'start' }); };
FACES.forEach((f) => ($('f-' + f).onclick = () => go(f))); TABS.forEach((t) => ($('t-' + t).onclick = () => { tab = t; draw(); })); $('lv').onchange = draw; $('sf').onchange = draw;
const at = (e) => { const c = e.target.closest('[data-id]'); return c && [c, P.find((p) => p.id === c.dataset.id)]; };
const entry = (p) => { const R = rev(), s = Obs.sign(p); if (String(p.id).startsWith('dif-') && R[p.id] && R[p.id].src && R[p.id].src !== s) delete R[p.id]; const o = R[p.id]; if (!o || (o.src && o.src !== s)) R[p.id] = { ...(o && o.ai ? { ai: o.ai } : {}), ...(o && o.lines ? { lines: o.lines } : {}), ...(o && o.test ? { test: o.test } : {}), ...(o && o.n ? { n: o.n } : {}) }; R[p.id].src = s; return R[p.id]; };
const redraw = (c, p) => { const o = [...c.querySelectorAll('details')].map((x) => x.open); c.outerHTML = tCard(p); const n = $('tl').querySelector(`[data-id="${p.id}"]`); n.querySelectorAll('details').forEach((x, i) => { if (o[i]) x.open = true; }); };
$('tl').oninput = (e) => {
  const x = at(e); if (!x) return; const [, p] = x, r = entry(p), t = e.target, d = t.dataset;
  if (d.k) { r.ask ||= {}; (r.own ||= {})[d.k] = 1; if (t.value.trim() && t.value !== p.ask[d.k]) r.ask[d.k] = t.value; else delete r.ask[d.k]; } else if ('fb' in d) { if (t.value.trim() && t.value !== refOf(p)) r.fb = t.value; else delete r.fb; } else if ('tl' in d) r.test = t.value; else if ('many' in d) { if (t.value === '') delete r.n; else r.n = +t.value; } else if ('ln' in d) { r.lines = t.value; x[0].querySelector('[data-le]').innerHTML = lineHTML(t.value, p); } else if ('gl' in d) (r.gl ||= {})[t.closest('[data-w]').dataset.w] = t.value; else if ('tr' in d) (r.tier ||= {})[t.closest('[data-w]').dataset.w] = t.value; else if ('note' in d) r.note = t.value; else if (d.g) (r.gram ||= {})[d.g] = t.checked; if (d.k || 'fb' in d) x[0].querySelector(`[data-ov=${d.k || 'fb'}]`).innerHTML = ovText(t.value); save(); tvSync(p); if ('tr' in d) redraw(x[0], p);
};
/* 直接在文字框改例句：改完離開文字框時，更新提問裡的例句編號 */
let LN0 = null;
$('tl').addEventListener('focusin', (e) => { if ('ln' in e.target.dataset) LN0 = e.target.value; });
$('tl').addEventListener('change', (e) => { if (!('ln' in e.target.dataset) || LN0 == null) return; const x = at(e), sp = (t) => t.split('\n').map((y) => y.trim()).filter(Boolean).map((y) => Obs.tagged(y).t); if (x) { remap(entry(x[1]), sp(LN0), sp(e.target.value)); save(); redraw(x[0], x[1]); tvSync(x[1]); } LN0 = null; });
$('tl').onclick = (e) => {
  if (tvClick(e)) return;
  const t = e.target, d = t.dataset; if (d.q) return copy(t, d.q);
  const mv = t.closest('[data-mv]'); if (mv) { const [c, p] = at(e); (entry(p).tier ||= {})[mv.dataset.mv] = mv.dataset.to; save(); return redraw(c, p); }
  if ('ug' in d) { const [c, p] = at(e), w = t.closest('[data-w]').dataset.w; (entry(p).gl ||= {})[w] = entry(p).ai.gloss[w]; save(); return redraw(c, p); }
  if ('sort' in d) { const [c, p] = at(e), b = c.querySelector('[data-ln]'); const nx = ovLines(b.value, p).sort((x, y) => x.h.length - y.h.length).map((x) => x.x); setLines(p, 'lines', nx); save(); redraw(c, p); return tvSync(p); }
  if (d.undo) { const [c, p] = at(e), r = entry(p); delete r.ask[d.undo]; (r.own ||= {})[d.undo] = 1; save(); return redraw(c, p); }
  if (d.use) { const [c, p] = at(e), r = entry(p); (r.ask ||= {})[d.use] = r.ai[d.use]; if (r.own) delete r.own[d.use]; c.querySelector(`[data-k=${d.use}]`).value = r.ai[d.use]; c.querySelector(`[data-ov=${d.use}]`).innerHTML = ovText(r.ai[d.use]); t.textContent = '已套用'; save(); }
};
const putAI = (t, ps = P) => { const a = Obs.readAI(t, ps); let n = 0; for (const id in a) { const r = entry(P.find((x) => x.id === id)); n += Obs.mergeAI(r, a[id]); r.lv = lvNow(); } save(); draw(); $('aie').textContent = `AI 已設計 ${Object.keys(a).length} 個發現點、${n} 個提問，已放成初稿；您改過的提問保留。請逐題審核，可直接修改，或還原系統原題。`; return Object.keys(a); };
$('ai').onclick = (e) => copy(e.target, Obs.aiPrompt(D, P, known().map((x) => x.res), opt().level)); $('aig').onclick = () => { try { putAI($('air').value); $('air').value = ''; } catch (e) { $('aie').textContent = e.message; } };
$('aic').onclick = () => designQs();
async function designQs(ids) {
  const b = $('aic'), k = rkey(), ps = P.filter((p) => !ids || ids.includes(p.id)), out = { ok: false, err: '' }, bad = (m) => { out.err = m; $('aie').textContent = m; };
  b.disabled = true; $('aie').innerHTML = waitHTML(`${AIN()} 正在整理例句，請稍候`); busy('qs', true);
  try {
    const r = await cap.sample(Obs.aiPrompt(D, ps, known().map((x) => x.res), opt().level, Object.fromEntries(ps.map((p) => [p.id, (rev()[p.id] || {}).lines || '']))));
    if (k !== rkey()) bad('您已換了一組詞或版本，這次的建議沒有放入。'); else if (r.truncated) bad('回覆太長，沒有完整收到');
    else { const got = putAI(r.text, ps), miss = ps.filter((p) => !got.includes(p.id)); if (miss.length) out.err = `少了${miss.map((p) => `「${p.stitle || p.title}」`).join('')}的提問`; else out.ok = true; }
  } catch (x) { bad(x && x.code === 'not_granted' ? '沒有取得同意' : x && x.code ? '目前無法取得建議' : x.message); }
  b.disabled = false; busy('qs', false); return out;
}
$('crec').onclick = (e) => copy(e.target, fullRecord()); $('ctw').onclick = (e) => copy(e.target, Obs.worksheet(D, Obs.adopted(P, rev(), opt().gloss), true, $('sf').value === 'off' ? null : opt()));
$('clr').onclick = (e) => { const b = e.target; if (b.dataset.sure) { S.rev[key()] = {}; if (recB()) S.rev[key() + '#B'] = {}; VER = 'A'; ['dig', 'dfuse', 'dfp'].forEach((x) => { if (S[x]) delete S[x][key()]; }); FLOW = ''; RETRY = null; save(); delete b.dataset.sure; b.textContent = '清除這組詞的紀錄'; draw(); } else { b.dataset.sure = 1; b.textContent = '再按一次確定清除'; setTimeout(() => { delete b.dataset.sure; b.textContent = '清除這組詞的紀錄'; }, 4000); } };

/* 匯出單一 HTML：樣式、資料與程式都放在檔案內 */
async function build() {
  const c = window.SHEET_CSS;
  await new Promise((ok) => loadDict(ok));
  const d = guestDemo() && !Obs.adopted(P, rev()).length ? withGloss(Obs.sheetData(D, P, previewRev(), opt(), $('sf').value)) : sheet(), K = 'ddl-' + D.words.join('-') + '-' + Date.now(), t = `${D.words.join('和')}有什麼不同${vTag()}`; const cls = cloud() ? liveCls()[0] : null;
  return `<!DOCTYPE html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(t)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Iansui&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@500;700;900&display=swap"><style>${c.replace(/<\//g, '<\\/')}</style></head><body><main id="app"></main><script>const DATA=${JSON.stringify(d).replace(/</g, '\\u003c')};\n${mountSheet.toString().replace(/<\/script/gi, '<\\/script')}\n${cls ? ClassNet.inline(cls.code) + '\n' : ''}const K=${JSON.stringify(K)};mountSheet(document.getElementById('app'),DATA,{get(){try{return JSON.parse(localStorage.getItem(K))}catch{return null}},set(v){try{localStorage.setItem(K,JSON.stringify(v))}catch{}}${cls ? ',submit:classSubmit' : ''}});<\/script></body></html>`;
}
$('exp').onclick = async () => { $('exs').textContent = ''; try { if (!guestDemo() && !Obs.adopted(P, rev()).length) { $('exs').textContent = '請先採用至少一個發現點，才能匯出學生學習單。'; return; } await cap.save(`DDL學習_${D.words.join('_')}${twoOn() ? `_${ver()}版` : ''}.html`, await build()); $('exs').textContent = guestDemo() && !Obs.adopted(P, rev()).length ? '已產生示範學習單。正式使用前仍須教師核對。' : '已產生檔案。'; } catch { $('exs').textContent = '這次沒有存檔，可以再按一次。'; } };
const chk = () => { const r = Obs.checkQuery($('cq').value); $('cqr').textContent = r.ok ? '可以使用。' : [...r.errors, ...r.load].join('；'); $('cqr').className = r.ok ? '' : 'bad'; }; $('cq').oninput = chk; chk();

/* 啟動 */
try { S = { rev: {}, ans: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; for (const k in S.ans) if (S.ans[k] && Object.values(S.ans[k]).some((x) => x && typeof x === 'object' && !x.a)) delete S.ans[k]; } catch {}
const boot = (s) => { if (s && s.f) { F.forEach((i) => { if (s.f[i] != null) $(i).value = s.f[i]; }); if (s.S) S = s.S; if (s.D) D = s.D; else if (s.i >= 0) D = SETS[s.i] || D; tab = s.tab || tab; face = s.face || face; } draw(); }, C = window.claude;
try { const h = C && C.hot; if (h && h.snapshot) h.snapshot(() => ({ f: Object.fromEntries(F.map((i) => [i, $(i).value])), S, tab, face, i: SETS.indexOf(D), D: SETS.includes(D) ? null : D })); if (h && h.ready) h.ready(boot); else boot(h && h.data); } catch { boot(); }
if (!P.length) draw();
if (C && C.use) {
  C.use('dictation').then((d) => d && voice(d)).catch(() => {}); C.use('sample').then((s) => { if (s) { cap.sample = s; $('aic').hidden = false; if ($('dga')) $('dga').hidden = false; } }).catch(() => {});
  C.use('downloads').then((d) => { if (d) { cap.save = (filename, data) => d.save({ filename, data }); count(); } }).catch(() => {});
} else {
  /* GitHub Pages 版：登入後經本站後台（ai-sample）請 OpenAI 寫歸納與提問 */
  cap.ai = 'AI'; cap.sample = async (prompt) => { const sb = cloud(); if (!sb) throw new Error('這項 AI 功能要登入後才能使用，請按頁面右上方的「登入」'); const text = String(prompt || ''); if (text.length > 12000) throw new Error('這次要送出的分析內容太長，請減少例句後再試。'); const { data, error } = await sb.functions.invoke('ai-sample', { body: { prompt: text } }); if (error || !data || typeof data.text !== 'string') throw new Error((await fnErr(error, data)) || 'AI 暫時無法回應'); return data; };
  $('aic').hidden = false; $('aic').textContent = '請 AI 依語料設計提問'; if (ready && D.words && D.words.length === 2) draw();
  if (window.SpeechRecognition || window.webkitSpeechRecognition) voice(null);
  cap.save = async (n, t) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/html' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }; count();
}
if (window.SB_SESSION) pull();
/* 訊息出現時，如果不在畫面內，捲過去並短暫標示，避免長頁面裡錯過 */
['msg', 'err', 'plan', 'xst', 'dgs', 'aie', 'st1', 'st2', 'chk'].forEach((id) => {
  const el = $(id); if (!el || !window.MutationObserver) return;
  new MutationObserver(() => {
    if (!el.textContent.trim() || el.offsetParent === null) return;
    const r = el.getBoundingClientRect(); if (r.top >= 0 && r.bottom <= innerHeight) return;
    if (TOUR) return; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1500);
  }).observe(el, { childList: true, characterData: true, subtree: true });
});
/* 查自己的詞要先登入；示範導覽和說明不用。claude.ai 版沒有這個帳號系統，不擋。
   這只控制畫面；AI 與雲端紀錄由後台函式和資料庫權限各自驗證登入 */
const GO = 'coct-go';
['signin', 'gate-in'].forEach((id) => $(id).addEventListener('click', () => { try { sessionStorage.setItem(GO, 'query'); } catch { /* 略過 */ } }));
$('gate-tour').onclick = () => toTour();
/* 說明頁最上面的入口 */
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-door]'); if (b) { $(b.dataset.door === 'tour' ? 'f-tour' : 'f-query').click(); scrollTo(0, 0); } });
/* 登入回來，直接接到「開始查詢」 */
const backIn = () => { let g; try { g = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); } catch { /* 略過 */ } if (g === 'query') toMine(); else wz(); };
window.addEventListener('sb-ready', backIn);

/* ===== 兩種模式、五個步驟 =====
   示範導覽（TOUR）：用已有資料的詞組走完五步，每步上方有說明；不能上傳。
   開始查詢：從空白開始，一頁只做一件事；做完一步，下一步才能按。上傳只在這裡。 */
function confirm() { CONF = false; confirm0(); CONF = true; if (!TOUR) WS.m = ready ? 4 : 2; wz(); pushHist(); }
function draw() { draw0(); wz(); pushHist(); lockAI(); queueMicrotask(autoFill); }
/* 瀏覽器「上一頁」：每換一步記一筆，按上一頁回到前一步（不是首頁） */

function hstate() { return { f: face, t: tab, m: WS[TOUR ? 't' : 'm'], tour: TOUR, sub: SUB, ed: EDIT }; }
function pushHist() { if (HPOP) return; const st = hstate(), k = JSON.stringify(st); if (k === HK) return; try { if (!HK) history.replaceState(st, ''); else history.pushState(st, ''); } catch { /* 略過 */ } HK = k; }
addEventListener('popstate', (e) => { const st = e.state; if (!st || st.f == null) return; HPOP = true;
  try { if (st.tour !== TOUR) (st.tour ? toTour : toMine)(); face = st.f; tab = st.t; WS[st.tour ? 't' : 'm'] = st.m; SUB = st.sub; EDIT = st.ed; draw(); scrollTo(0, 0); } finally { HPOP = false; HK = JSON.stringify(hstate()); } });
function pairMode() { return !(D.mode === 'single' || D.mode === 'frame'); }
function avail(n) { return TOUR ? true : n === 1 || (n === 2 && CONF && AV2) || (n === 3 && CONF && AV3) || (n === 4 && ready) || (n === 5 && ready && pairMode()); }
function TOURTXT(w) { return ['',
  `<b>導覽 1／5　提出需求</b>老師用一句話說想比較什麼，例如「${E(w[0])}和${E(w[1])}有什麼不同？」。系統先說明它的理解，老師確認後才去查。`,
  `<b>導覽 2／5　檢索語料</b>系統給兩個詞各一個查詢式。老師自己到 COCT 查詢、下載兩種檔：搭配詞檔（常一起出現的詞）和例句檔（給學生觀察的原句）。查詢式可以複製，下面的圖解說明每一步怎麼按。`,
  '<b>導覽 3／5　匯入檔案</b>下載的檔案全部拖進「檔案放置區」，網頁自己認出是哪個詞、哪一種檔。檔案只在瀏覽器裡讀取，不會上傳到伺服器。',
  '',
  '<b>導覽 5／5　設計任務</b>先選學生的級別，再按「請 AI 做學習單初稿」。每個發現點都走四步：猜一猜、看例句、逐步提問、驗一驗。逐點確認後，預覽並發給學生。']; }
function SUBTXT(i) { return ['', '先看兩個詞各出現多少次，以及常和哪些詞一起出現。', '把常見的夥伴放回句子裡看。不懂的詞，停在詞上或點一下，就有拼音和英文。', '依詞類列出固定要看的面向，每一項都附證據和可信度。', 'AI 依統計寫的重點和教學建議，每一點都附語料證據，文字可以修改。'][i]; }
/* 情境帶：每一頁同一個版型。偵探拿放大鏡看目標詞；例句隨步驟從「還沒對齊」到「排成一欄」到「標出線索」。
   只放得下整句的例句才放（不改字、不截斷）；還沒有例句時，用橫線代表還沒讀的句子。 */
function sceneLines(ws) {
  const L = (globalThis.DEMO_LINES || {})[ws.join('/')], own = lkConcs();
  const pool = ws.map((w, i) => (!isUser() && L ? Object.values(L).flatMap((x) => x.lines || []).map((t) => Obs.tagged(t).t) : (own[i] ? own[i].rows : []).slice(0, 400).map((r) => r.t)).filter(Boolean)
    .map((t) => { const k = t.indexOf(w); return k < 0 ? null : [t.slice(0, k), w, t.slice(k + w.length)]; }).filter((x) => x && [...x[0]].length <= 13 && [...x[2]].length <= 5));
  const uniq = (xs) => [...new Map(xs.map((x) => [x.join(''), x])).values()];
  return ws.length > 1 ? [...uniq(pool[1]).slice(0, 2), ...uniq(pool[0]).slice(0, 2)] : uniq(pool[0] || []).slice(0, 4);
}
function sceneSVG(n, ws, lens) {
  const cl = n === 4 && ws.length === 2 && D.words.join() === ws.join() ? Obs.outline(D, opt()).side.map((s) => s.flatMap((x) => x.ws)) : null;
  const mark = (t, x0, w) => { const c = cl && cl[ws.indexOf(w)].filter((z) => z.length > 1 && t.includes(z))[0]; if (!c) return ''; const x = x0 + [...t.slice(0, t.indexOf(c))].length * 21; return `<rect class="gd" x="${x - 1}" y="-15" width="${[...c].length * 21 + 2}" height="30"/><text class="kw" x="${x}" y="8">${E(c)}</text>`; };
  const fs = 21, kx = 835, ys = [34, 78, 142, 206], got = n === 1 ? [] : sceneLines(ws); let o = '';
  if (n > 1) o += `<rect class="gd" x="${kx - 52}" y="-400" width="104" height="1200"/>`;
  ys.forEach((y, i) => { const r = got[i];
    if (r) o += `<text x="${kx - 66}" y="${y + 8}" text-anchor="end">${E(r[0])}</text><text class="kw" x="${kx}" y="${y + 8}" text-anchor="middle">${i === 2 ? '' : E(r[1])}</text><text x="${kx + 66}" y="${y + 8}">${E(r[2])}</text><g transform="translate(0 ${y})">${mark(r[0], kx - 66 - [...r[0]].length * fs, r[1])}${mark(r[2], kx + 66, r[1])}</g>`;
    else { const a = [190, 240, 210, 170][i], b = [120, 80, 0, 0][i], x = n === 1 ? kx - 300 + [0, 34, 12, 50][i] : kx - 66 - a; o += `<path class="ln" d="M${x} ${y}h${a}"/>${b ? `<path class="ln" d="M${n === 1 ? x + a + 14 : kx + 66} ${y}h${b}"/>` : ''}`; if (n > 1 && ws.length && i !== 2) o += `<text class="kw" x="${kx}" y="${y + 8}" text-anchor="middle">${E(ws.length > 1 && i < 2 ? ws[1] : ws[0])}</text>`; } });
  const s = 0.62, len = [...lens].length;
  return `${o}<g class="si" transform="translate(${kx + 140 * s} ${142 - 120 * s}) scale(${s})"><use href="#${n === 5 ? 'kid' : 'holmes'}"/>${n === 5 ? '' : '<use href="#holmesarm"/>'}</g><circle class="gl" cx="${kx}" cy="142" r="48"/><text class="gw" x="${kx}" y="${142 + (len > 2 ? 9 : 14)}" text-anchor="middle" font-size="${len > 3 ? 20 : len > 2 ? 26 : len > 1 ? 37 : 52}">${E(lens)}</text>`;
}
function scene() {
  const q = face === 'query', n = q ? WS[TOUR ? 't' : 'm'] : face === 'help' ? 'help' : 5, ws = (TOUR || !q && ready ? D.words : WORDS || []).filter(Boolean);
  const [t, s] = n === 4 && ws.length === 1 ? ['從例句看出用法', '先看這個詞怎麼用，再回到例句核對。'] : locked() ? ['開始查詢', '想查的詞，用一句話說出來就好。'] : SCT[n];
  $('sct').textContent = t; $('scs').textContent = s;
  $('scsvg').innerHTML = sceneSVG(n === 'help' ? 1 : n, ws, n === 1 || n === 'help' || !ws.length ? '？' : ws[0]);
  if (!$('hero').hidden) { const L = sceneLines(ws), one = [L[0], L[1], L[3], null, L[2]].filter(Boolean); const big = [...ws[0]].length;
    const sil = `<svg class="sil" viewBox="-190 30 500 370"><use href="#holmes"/><use href="#holmesarm"/><path d="M52 388H296V800H52zM62 388H98V800H62z"/><circle cx="-112" cy="128" r="60"/><text x="-112" y="${big > 2 ? 140 : 145}" text-anchor="middle" font-size="${big > 2 ? 30 : 45}">${E(ws[0])}</text></svg>`;
    $('hero-kwic').innerHTML = one.map((r, i) => `<div class="hrow kr${i === one.length - 1 ? ' last' : ''}"><span>${E(r[0])}</span><b>${i === one.length - 1 ? sil : ''}<i>${E(r[1])}</i></b><span>${E(r[2])}</span></div>`).join(''); }
}
function steps(n, av) {
  $('wz').innerHTML = WZN.map((t, i) => `<li class="${i + 1 < n ? 'done' : i + 1 === n ? 'cur' : ''}"><button type="button" data-w="${i + 1}" ${av[i] ? '' : 'disabled'} ${i + 1 === n ? 'aria-current="step"' : ''}><b>${i + 1 === n ? LENS : ''}<span>${i + 1}</span>. ${t}</b></button></li>`).join('');
  { const c = $('wz').querySelector('.cur'); if (c) $('wz').scrollLeft = c.offsetLeft - ($('wz').clientWidth - c.offsetWidth) / 2; }
}
function locked() { return !TOUR && face === 'query' && !window.claude && !window.SB_SESSION; }
function wz() {
  document.body.classList.toggle('locked', locked()); $('gate').hidden = !locked();
  const q = face === 'query'; $('hero').hidden = true;
  document.body.classList.toggle('is-tour', TOUR);
  $('f-tour').setAttribute('aria-pressed', q && TOUR); $('f-query').setAttribute('aria-pressed', q && !TOUR);
  if (!TOUR && !ready) $('f-ddl').disabled = true;
  $('scene').hidden = false; $('wz').hidden = face === 'help';
  if (!q) { $('hero').hidden = true; scene(); $('case').hidden = face === 'help'; if (face === 'ddl') steps(5, [1, 2, 3, 4, 5].map(avail)); return; }
  if (!TOUR && ready && !WASREADY && WS.m < 4) WS.m = 4; WASREADY = ready;
  const k = TOUR ? 't' : 'm', av = [1, 2, 3, 4, 5].map(avail); let n = WS[k];
  while (n > 1 && !av[n - 1]) n--; WS[k] = n;
  $('s1').hidden = n !== 1; $('s2').hidden = n !== 2; $('s3').hidden = n !== 3;
  const w4 = $('w4'), w5 = $('w5');
  $('res').hidden = n < 4; if (w4) w4.hidden = n !== 4; if (w5) w5.hidden = n !== 5;
  steps(n, av);
  $('tourbox').hidden = !TOUR;
  $('hero').hidden = !(TOUR && n === 1); $('scene').hidden = !$('hero').hidden; scene();
  const cw = (TOUR ? D.words : WORDS || []).filter(Boolean);
  $('case').hidden = !cw.length; $('case').innerHTML = cw.length ? `${TOUR ? '示範' : '這次查的詞'}：${cw.map(E).join('、')}` : '';
  if (TOUR) $('tourtxt').innerHTML = n === 4 ? `<b>導覽 4／5　檢視結果</b>先看「詞彙差異說明」：每一點附了支持的句子，勾選要教的差異。想看依據，再打開「詳細分析」${W4O ? `。現在是「${['', '次數與常見夥伴', '放回句子看', '觀察清單', 'AI 歸納重點'][SUB]}」：${SUBTXT(SUB)}` : '。'}` : TOURTXT(D.words || ['', ''])[n];
  const list = TOUR || n !== 1 ? [] : mineList(); $('mine').hidden = !list.length; $('mine').innerHTML = list.length ? mineHTML(list) : '';
  $('last').hidden = TOUR || ready || CONF || !S.last || list.length > 0; if (S.last) $('lastw').textContent = S.last.words.filter(Boolean).join('、');
  $('pre').hidden = !(TOUR && n === 1) || SETS.length < 2;
  $('req').readOnly = TOUR;
  $('wzp').hidden = n === 1; $('wzp').textContent = n > 1 ? `← ${WZN[n - 2]}` : '';
  $('wzn').hidden = n === 5 || (n === 4 && !pairMode()); $('wzn').textContent = n < 5 ? `下一步：${WZN[n]} →` : ''; $('wzn').disabled = n < 5 && !av[n];
  $('wzm').textContent = TOUR ? (n === 4 ? '也可以打開「詳細分析」看依據' : '') : !av[n] && n < 5 ? ['', '先整理需求，再按「確認」', '查好、下載好，按「下一步」', '匯入檔案後，按「找出語料現象」', ''][n] : '';
}
/* 檔案只在這個分頁裡：離開或重新整理前提醒；下次回來可以接續（勾選、例句和提問留在這個瀏覽器） */
addEventListener('beforeunload', (e) => { if (BULK.some((x) => !x.err)) { e.preventDefault(); e.returnValue = ''; } });
$('lastgo').onclick = () => { $('req').value = S.last.req || S.last.words.filter(Boolean).join('和') + '有什麼不同'; $('say').requestSubmit(); };
const step = (n) => { WS[TOUR ? 't' : 'm'] = n; if (face !== 'query') { face = 'query'; draw(); } wz(); pushHist(); const r = $('wz').getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) scrollTo(0, 0); };
$('wz').onclick = (e) => { const b = e.target.closest('[data-w]'); if (b && !b.disabled) step(+b.dataset.w); };
$('wzp').onclick = () => step(WS[TOUR ? 't' : 'm'] - 1);
$('wzn').onclick = () => step(WS[TOUR ? 't' : 'm'] + 1);
$('hero-tour').onclick = () => step(2);
$('hero-mine').onclick = () => toMine();
$('res').addEventListener('click', (e) => { const b = e.target.closest('[data-sub]'); if (!b) return; SUB = +b.dataset.sub;
  $('res').querySelectorAll('[data-subp]').forEach((x) => { x.hidden = +x.dataset.subp !== SUB; }); $('res').querySelectorAll('[data-sub]').forEach((x) => x.setAttribute('aria-pressed', +x.dataset.sub === SUB)); wz(); pushHist(); });
/* 切換模式：開始查詢的進度先存起來，回來時還原 */
const KEEP = ['req', 'plan', 'msg', 'qs', 'hot', 'l1', 'l2'];
function toTour() {
  if (!TOUR) MINE = { D, ready, FD, FX, WORDS, FRAME, MODE, FORM, CONF, AV2, AV3, t1: $('t1').value, t2: $('t2').value, html: KEEP.map((x) => [x, $(x).tagName === 'INPUT' ? $(x).value : $(x).innerHTML, $(x).hidden]) };
  TOUR = true; face = 'query'; $('pre').querySelector(`[data-i="${TD}"]`).click(); scrollTo(0, 0);
}
function toMine() {
  if (TOUR) {
    TOUR = false; face = 'query';
    if (MINE) { ({ D, ready, FD, FX, WORDS, FRAME, MODE, FORM, CONF, AV2, AV3 } = MINE); $('t1').value = MINE.t1; $('t2').value = MINE.t2; MINE.html.forEach(([x, v, h]) => { if ($(x).tagName === 'INPUT') $(x).value = v; else $(x).innerHTML = v; $(x).hidden = h; }); }
    else { ready = false; FD = null; FX = null; FRAME = null; MODE = null; FORM = null; CONF = false; WORDS = ['', '']; KEEP.forEach((x) => { if ($(x).tagName === 'INPUT') $(x).value = ''; else $(x).innerHTML = ''; }); $('hot').hidden = true; setOk(false); WS.m = 1; }
    WASREADY = ready;
  }
  face = 'query'; draw(); scrollTo(0, 0); if (locked()) $('gate-in').focus({ preventScroll: true }); else if (WS.m === 1) $('req').focus();
}
$('f-tour').onclick = toTour; $('f-query').onclick = toMine; $('totour').onclick = toTour; $('tomine').onclick = toMine;
toTour(); if (window.SB_SESSION) backIn();
}
