/* 登入狀態：每一頁在引用本檔的 <script> 上明確設定 data-auth：
   - "optional"：不登入也能用（首頁示範）；登入後才開放 AI 與雲端存檔。
   - "required"：一定要登入，未登入轉到登入頁（開發用的評測頁）。
   這只控制頁面顯示；真正保護資料的是資料庫的 RLS 與後台函式的登入驗證。網站不放語料。 */
(function () {
  const me = document.currentScript, mode = (me && me.dataset.auth) || 'required';
  const SUPABASE_URL = 'https://fdlmkflolqfijbarxrgt.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_vPf4iklK1pg97HEizKo4QA_FlJHGhLP';
  const page = location.pathname.split('/').pop() || 'index.html';
  const toLogin = () => location.replace('login.html?next=' + encodeURIComponent(page));
  const root = document.documentElement, need = mode === 'required';
  if (need) root.style.visibility = 'hidden';
  const fail = () => { if (need) toLogin(); else (window.SB_GUEST = true, window.dispatchEvent(new Event('sb-guest'))); };
  const s = document.createElement('script');
  s.src = 'vendor/supabase-js-2.120.1.js'; /* 固定版本、與網站一起發布，不經外部 CDN */
  s.onerror = fail;
  s.onload = () => {
    if (!window.supabase || !window.supabase.createClient) return fail();
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    window.SB = sb;
    sb.auth.getSession().then(({ data }) => {
      const ready = () => {
        const out = document.getElementById('signout'), inn = document.getElementById('signin');
        if (data.session) {
          window.SB_SESSION = data.session;
          if (out) { out.hidden = false; out.onclick = async () => { await sb.auth.signOut({ scope: 'local' }); need ? toLogin() : location.reload(); }; }
          if (inn) inn.hidden = true;
          window.dispatchEvent(new Event('sb-ready'));
        } else {
          if (inn && !window.claude) { inn.hidden = false; inn.href = 'login.html?next=' + encodeURIComponent(page); }
          (window.SB_GUEST = true, window.dispatchEvent(new Event('sb-guest')));
        }
      };
      if (!data.session && need) return toLogin();
      root.style.visibility = '';
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
    }, fail);
  };
  document.head.appendChild(s);
})();
