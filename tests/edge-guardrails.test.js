/* Edge Function 守門與 SQL 遷移：只檢查 repo 內容，不連線 Supabase 或 OpenAI。 */
const fs = require('fs'), path = require('path'), A = require('assert');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };

t('三支 Edge Function 都做每人次數上限', () => {
  for (const f of ['parse-request', 'select-examples', 'ai-sample']) {
    const src = read(`supabase/functions/${f}/index.ts`);
    A(src.includes('check_usage_limit'), f);
    A(src.includes('use_quota'), f);
    A(src.includes('429'), f);
  }
});

t('ai-sample 收緊提示詞長度與輸出 tokens', () => {
  const src = read('supabase/functions/ai-sample/index.ts');
  A(src.includes('PROMPT_MAX = 12000'));
  A(src.includes('TOKEN_MAX = 3000'));
  A(src.includes('max_tokens: TOKEN_MAX'));
  A(!src.includes('max_tokens: 6000'));
  A(!src.includes('prompt.length > 60000'));
  A(!src.includes('prompt.length > 20000'));
});

t('usage_limits 遷移可重複執行，撤銷 anon 權限，使用者不能自己改計數', () => {
  const sql = read('supabase/migrations/20261220_usage_limits.sql');
  A(sql.includes('create table if not exists public.usage_limits'));
  A(sql.includes('create or replace function public.check_usage_limit'));
  A(sql.includes('enable row level security'));
  A(/revoke all on table public\.usage_limits from public, anon/.test(sql));
  A(/revoke all on function public\.check_usage_limit/.test(sql));
  A(sql.includes('security definer'));
  A(/revoke all on table public\.usage_limits from public, anon, authenticated/.test(sql));
  A(!/grant[^;]*(insert|update)[^;]*usage_limits/i.test(sql), '使用者不能自己改計數');
  A(sql.includes('for update'));
});

t('label-sentences：用量上限、token 紀錄、固定標籤 enum、CORS 白名單', () => {
  const src = read('supabase/functions/label-sentences/index.ts');
  for (const k of ['check_usage_limit', 'use_quota', '429', 'log_ai_tokens', 'json_schema', 'enum', 'strict: true', 'temperature: 0', 'LABEL_SENTENCES_PER_MIN', 'LABEL_SENTENCES_PER_DAY']) A(src.includes(k), k);
  A(/const ORIGINS = \['https:\/\/chl-168\.github\.io'\]/.test(src), 'ORIGINS');
  A(!/HSK/.test(src.replace(/不得引用 HSK/g, '')), '只在禁止句提到 HSK');
});

t('本測試只讀 repo 檔案，不呼叫 live OpenAI 或 Supabase', () => {
  A(!/fetch\(|https\.request|supabase\.co/.test(read('tests/analysis-ddl.test.js')));
  A(read('supabase/functions/ai-sample/index.ts').includes('OPENAI_API_KEY'));
});

t('登入名單：前台讀不到，掛鉤只給 Auth 用，預設拒絕，離開名單就不能用 AI', () => {
  const sql = read('supabase/migrations/20261226_login_allowlist.sql');
  A(sql.includes('revoke all on table public.login_allowlist from public, anon, authenticated'));
  A(sql.includes('revoke all on function public.hook_login_allowlist(jsonb) from public, anon, authenticated'));
  A(sql.includes('to supabase_auth_admin'));
  A(/return jsonb_build_object\('error'[\s\S]*?end; \$\$;/.test(sql));
  A(sql.includes('if not public.on_allowlist() then return false'));
  A(!/[\w.+-]+@[\w-]+\.\w+/.test(sql), '遷移檔不能寫入真實的電子郵件');
});

console.log(n, 'tests passed');
