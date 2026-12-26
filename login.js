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
  if (/NOT_ON_ALLOWLIST|signups? not allowed|signup.*disabled/i.test(m)) return '這個 Google 帳號不在使用名單內。請向管理者申請，或改用名單內的帳號。';
  if (/access_denied/i.test(m)) return '您取消了 Google 登入。';
  if (/too many requests|rate limit/i.test(m)) return '嘗試次數過多，請稍後再試。';
  if (/failed to fetch|network/i.test(m)) return '無法連線到登入服務，請檢查網路後再試。';
  return '登入失敗，請再試一次。';
}

/* 從 Google 回來時，錯誤寫在網址裡（# 或 ? 後面）。先讀出來，再把網址清乾淨 */
const back = new URLSearchParams(location.hash.slice(1)), ask = new URLSearchParams(location.search);
const backErr = [back, ask].map((q) => (q.get('error') ? `${q.get('error')} ${q.get('error_description') || ''}` : '')).find(Boolean) || '';
if (backErr) { ['error', 'error_code', 'error_description', 'sb'].forEach((k) => ask.delete(k)); history.replaceState(null, '', location.pathname + (ask.toString() ? '?' + ask : '')); }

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

  if (backErr) say(explain({ message: /NOT_ON_ALLOWLIST|signup/i.test(backErr) ? 'NOT_ON_ALLOWLIST' : backErr }));

  /* Google 登入：後台開啟後按鈕才出現。只有名單內的電子郵件能登入，由資料庫在建立帳號前檢查 */
  const inApp = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|; wv\)/i.test(navigator.userAgent);
  fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((s) => {
    if (!s || !s.external || !s.external.google) return;
    $('gbox').hidden = false; $('google').hidden = inApp; $('inapp').hidden = !inApp;
  }).catch(() => { /* 查不到就只留密碼登入 */ });
  $('google').addEventListener('click', async () => {
    $('google').disabled = true; say('正在前往 Google……');
    const next = ask.get('next'), to = location.origin + location.pathname + (next ? '?next=' + encodeURIComponent(next) : '');
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: to, queryParams: { prompt: 'select_account' } } });
    if (error) { $('google').disabled = false; say(explain(error)); }
  });
  addEventListener('pageshow', () => { $('google').disabled = false; });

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
