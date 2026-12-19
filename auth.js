/* 首頁登入檢查：在 GitHub Pages 上，未登入就轉到登入頁；在 claude.ai 的試用版不檢查。
   這只擋一般瀏覽：程式檔本身公開在 GitHub，所以網站上不放語料。 */
(function () {
  if (!/\.github\.io$/.test(location.hostname)) return;
  const SUPABASE_URL = 'https://fdlmkflolqfijbarxrgt.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_vPf4iklK1pg97HEizKo4QA_FlJHGhLP';
  const root = document.documentElement, toLogin = () => location.replace('login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() || 'index.html'));
  root.style.visibility = 'hidden';
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  s.onerror = toLogin;
  s.onload = () => {
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    window.SB = sb;
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) return toLogin();
      root.style.visibility = '';
      window.SB_SESSION = data.session;
      window.dispatchEvent(new Event('sb-ready'));
      const out = document.getElementById('signout');
      if (out) { out.hidden = false; out.onclick = async () => { await sb.auth.signOut({ scope: 'local' }); toLogin(); }; }
    }, toLogin);
  };
  document.head.appendChild(s);
})();
