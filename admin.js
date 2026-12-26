/* 使用狀況：只有管理員看得到（由資料庫的 admin_usage 檢查身分）。只有次數和時間，沒有內容 */
(function () {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), N = (n) => Number(n).toLocaleString('en-US');
  const FN = { 'parse-request': '整理需求', 'select-examples': '挑例句', 'label-sentences': '逐句貼標籤', 'ai-sample': '分析、寫提問' };
  const box = document.getElementById('a-main'), msg = (h) => { box.innerHTML = `<p class="ix-sub" role="status">${h}</p>`; };
  const tz = { timeZone: 'Asia/Taipei' }, day = (d) => new Date(d).toLocaleDateString('en-CA', tz), md = (s) => { const [, m, d] = s.split('-'); return `${+m}/${+d}`; };
  const ago = (t) => { if (!t) return '還沒登入過'; const n = Math.round((new Date(day(Date.now())) - new Date(day(t))) / 864e5), h = new Date(t).toLocaleTimeString('zh-TW', { ...tz, hour: '2-digit', minute: '2-digit', hour12: false }); return n <= 0 ? `今天 ${h}` : n === 1 ? `昨天 ${h}` : `${n} 天前（${md(day(t))}）`; };
  /* 刻度上限取好讀的整數，中間的刻度也是整數 */
  const top = (n) => { let k = 1; for (;;) { for (const x of [2, 4, 10]) if (x * k >= n) return x * k; k *= 10; } };
  let DAYS = 30, seq = 0;
  function draw(u) {
    const ai = u.accounts.reduce((s, a) => s + a.ai, 0), since = u.daily[0].day, used = u.accounts.filter((a) => a.last && day(a.last) >= since).length, never = u.accounts.filter((a) => !a.last);
    const mx = top(Math.max(1, ...u.daily.map((d) => d.n))), am = Math.max(1, ...u.accounts.map((a) => a.ai)), fm = Math.max(1, ...u.fns.map((f) => f.n));
    box.innerHTML = `<div class="a-top"><h1>使用狀況</h1><div class="ix-pick" role="group" aria-label="期間">${[7, 30, 90].map((d) => `<button type="button" data-days="${d}" aria-pressed="${d === DAYS}">${d} 天</button>`).join('')}</div></div>
<p class="a-say">最近 ${u.days} 天，${u.accounts.length} 個帳號有 <b>${used} 個</b>用過，AI 回覆 <b>${N(ai)} 次</b>。</p>
${never.length ? `<p class="ix-sub" style="margin:10px 0 0">還沒登入過：${never.map((a) => esc(a.name)).join('、')}</p>` : ''}
<h2 style="margin-top:52px">誰在用？</h2>
<table class="a-t"><thead><tr><th>帳號</th><th>最近使用</th><th>AI 回覆（${u.days} 天內）</th><th class="a-n">存下的詞組</th><th class="a-n">學習單</th><th class="a-n">收回答案</th></tr></thead><tbody>${u.accounts.map((a) => `<tr${a.last ? '' : ' class="a-no"'}><th>${esc(a.name)}${a.admin ? '<span class="a-tag">管理員</span>' : ''}</th><td class="a-w">${ago(a.last)}</td><td class="a-r" data-l="AI 回覆"><span class="a-b"><i style="--w:${100 * a.ai / am}%"></i><b>${N(a.ai)}</b></span></td><td class="a-n" data-l="存下的詞組">${N(a.words)}</td><td class="a-n" data-l="學習單">${N(a.sheets)}</td><td class="a-n" data-l="收回答案">${N(a.answers)}</td></tr>`).join('')}</tbody></table>
<h2 style="margin-top:60px">每天用幾次 AI？</h2>
<div class="a-col"><div class="a-plot">${[mx, mx / 2].map((v) => `<div class="a-g" style="bottom:${100 * v / mx}%"><span>${N(v)}</span></div>`).join('')}${u.daily.map((d) => `<button type="button" class="${d.n ? '' : 'z'}" data-d="${md(d.day)}　${N(d.n)} 次" aria-label="${md(d.day)}，${N(d.n)} 次"><i style="--h:${100 * d.n / mx}%"></i></button>`).join('')}<div class="a-tip" hidden></div></div><div class="a-x"><span>${md(since)}</span><span>今天</span></div></div>
<h2 style="margin-top:60px">AI 用在哪裡？</h2>
${u.fns.length ? `<ul class="a-f">${u.fns.map((f) => `<li><span>${esc(FN[f.fn] || f.fn)}</span><span class="a-b"><i style="--w:${100 * f.n / fm}%"></i><b>${N(f.n)}</b></span></li>`).join('')}</ul>` : '<p class="ix-sub">這段期間沒有人用 AI。</p>'}
<details class="ix-more" style="margin-top:44px"><summary>想知道更多</summary><ul><li>AI 次數從 2026/12/25 開始記錄。</li><li>學習單到截止日會自動刪除，所以「學習單」和「收回答案」只算現在還留著的。</li><li>這一頁看不到查了哪些詞、例句、學習單內容和學生的答案。</li></ul>
<table class="a-t"><thead><tr><th>AI 功能</th><th class="a-n">次數</th><th class="a-n">用量（token）</th></tr></thead><tbody>${u.fns.map((f) => `<tr><th>${esc(FN[f.fn] || f.fn)}</th><td class="a-n" data-l="次數">${N(f.n)}</td><td class="a-n" data-l="用量（token）">${N(f.tokens)}</td></tr>`).join('')}</tbody></table>
<table class="a-t" style="margin-top:28px"><thead><tr><th>日期</th><th class="a-n">AI 回覆次數</th></tr></thead><tbody>${u.daily.filter((d) => d.n).map((d) => `<tr><th>${md(d.day)}</th><td class="a-n" data-l="次數">${N(d.n)}</td></tr>`).join('')}</tbody></table></details>`;
    const tip = box.querySelector('.a-tip'), plot = box.querySelector('.a-plot');
    const on = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; tip.textContent = b.dataset.d; tip.hidden = false; const w = tip.offsetWidth / 2; tip.style.left = Math.max(w, Math.min(plot.offsetWidth - w, b.offsetLeft + b.offsetWidth / 2)) + 'px'; };
    plot.addEventListener('pointerover', on); plot.addEventListener('focusin', on); plot.addEventListener('click', on);
    ['pointerleave', 'focusout'].forEach((t) => plot.addEventListener(t, () => { tip.hidden = true; }));
  }
  async function load() {
    const me = ++seq; let r; try { r = await window.SB.rpc('admin_usage', { p_days: DAYS }); } catch (e) { r = { error: e }; }
    if (me !== seq) return;
    if (r.error) return msg(r.error.code === '42501' ? '這一頁只有管理員看得到。請登出，再用管理員帳號登入。<br><a href="index.html">回到網站</a>' : '現在讀不到使用狀況。請檢查網路，再重新整理。');
    draw(r.data);
  }
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-days]'); if (b && +b.dataset.days !== DAYS) { DAYS = +b.dataset.days; box.querySelectorAll('[data-days]').forEach((x) => x.setAttribute('aria-pressed', x === b)); load(); } });
  window.addEventListener('sb-ready', load); window.addEventListener('sb-guest', () => msg('請先<a href="login.html?next=admin.html">登入</a>管理員帳號。'));
})();
