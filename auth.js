/* 登入狀態：每一頁在引用本檔前可設定 window.COCT_CONFIG：
   - AUTH_REQUIRED：true 一定要登入；false 可不登入。
   - PUBLIC_DEMO_MODE：true 時允許免登入示範。
   也可在 <script src="auth.js"> 上設 data-auth="optional|required"。
   不以 location.hostname 後綴判斷。這只控制頁面顯示；真正保護資料的是資料庫 RLS 與後台函式的登入驗證。網站不放語料。 */
(function () {
  const me = document.currentScript, cfg = window.COCT_CONFIG || {};
  const dataMode = (me && me.dataset.auth) || '';
  const AUTH_REQUIRED = cfg.AUTH_REQUIRED === true || dataMode === 'required';
  const PUBLIC_DEMO_MODE = cfg.PUBLIC_DEMO_MODE !== false && dataMode !== 'required';
  const SUPABASE_URL = 'https://fdlmkflolqfijbarxrgt.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_vPf4iklK1pg97HEizKo4QA_FlJHGhLP';
  const page = location.pathname.split('/').pop() || 'index.html';
  const toLogin = () => location.replace('login.html?next=' + encodeURIComponent(page));
  const root = document.documentElement, need = AUTH_REQUIRED && !PUBLIC_DEMO_MODE;
  if (need) root.style.visibility = 'hidden';
  const fail = () => { if (need) toLogin(); else (window.SB_GUEST = true, window.dispatchEvent(new Event('sb-guest'))); };
  const s = document.createElement('script');
  s.src = (location.pathname.includes('/scripts/') ? '../../' : '') + 'vendor/supabase-js-2.120.1.js';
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
          /* 只決定要不要顯示連結；能不能看由資料庫檢查 */
          const adm = document.getElementById('adminlink'); if (adm) adm.hidden = ((data.session.user || {}).app_metadata || {}).coct_role !== 'admin';
          window.dispatchEvent(new Event('sb-ready'));
        } else {
          if (inn && !window.claude) { inn.hidden = false; inn.href = (location.pathname.includes('/scripts/') ? '../../' : '') + 'login.html?next=' + encodeURIComponent(page); }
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
