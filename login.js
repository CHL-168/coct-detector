// 登入頁：只做登入與登出，不提供註冊。密碼只送到 Supabase 驗證，不儲存在頁面。
const SUPABASE_URL = 'https://fdlmkflolqfijbarxrgt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vPf4iklK1pg97HEizKo4QA_FlJHGhLP';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('msg').textContent = text; };

// 把 Supabase 的錯誤訊息轉成使用者看得懂的說法
function explain(err) {
  const m = (err && err.message) || '';
  if (/invalid login credentials/i.test(m)) return '電子郵件或密碼不正確。';
  if (/email not confirmed/i.test(m)) return '這個帳號尚未完成確認，請向管理者確認。';
  if (/too many requests|rate limit/i.test(m)) return '嘗試次數過多，請稍後再試。';
  if (/failed to fetch|network/i.test(m)) return '無法連線到登入服務，請檢查網路後再試。';
  return '登入失敗，請再試一次。';
}

if (!window.supabase || !window.supabase.createClient) {
  say('無法載入登入服務，請檢查網路後重新整理頁面。');
  $('signin').disabled = true;
} else {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  function show(session) {
    const on = !!session;
    $('loginForm').hidden = on;
    $('status').hidden = !on;
    $('who').textContent = on ? session.user.email : '';
    /* 從首頁轉來的，登入後直接回去 */
    const next = new URLSearchParams(location.search).get('next');
    if (on && next && /^[\w-]+\.html$/.test(next)) location.replace(next);
  }

  sb.auth.getSession().then(({ data }) => show(data.session));
  sb.auth.onAuthStateChange((_event, session) => show(session));

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('email').value.trim();
    const password = $('password').value;
    if (!email || !password) { say('請輸入電子郵件與密碼。'); return; }
    $('signin').disabled = true; say('登入中…');
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { say(explain(error)); return; }
      $('password').value = '';
      say('');
    } catch (err) {
      say(explain(err));
    } finally {
      $('signin').disabled = false;
    }
  });

  $('signout').addEventListener('click', async () => {
    await sb.auth.signOut();
    say('已登出。');
  });
}
