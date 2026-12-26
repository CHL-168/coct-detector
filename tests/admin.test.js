/* 使用狀況頁：身分由資料庫檢查，只回傳次數；一般帳號看不到連結 */
const fs = require('fs'), path = require('path'), A = require('assert'), read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sql = read('supabase/migrations/20261226_admin_usage.sql').replace(/--.*$/gm, '');
A(/raw_app_meta_data ->> 'coct_role' = 'admin'/.test(sql) && /42501/.test(sql) && !/raw_user_meta_data ->> 'coct_role'/.test(sql), '身分只看使用者改不到的欄位');
A(/revoke all on function public\.admin_usage\(integer\) from public, anon/.test(sql) && /set search_path = ''/.test(sql));
A(!/\b(a|c|w)\.(data|review|key|title|code|text|name|summary|answers|token)\b/.test(sql) && !/'email'/.test(sql), '不回傳內容與完整電子郵件');
A(/data-auth="required"/.test(read('admin.html')) && /noindex/.test(read('admin.html')));
A(/id="adminlink"[^>]*hidden/.test(read('index.html')) && /管理員看得到什麼/.test(read('privacy.html')));
for (const f of ['admin.html', 'admin.js', 'supabase/migrations/20261226_admin_usage.sql']) A(!/[\w.-]+@[a-z0-9-]+\.[a-z]{2,}/i.test(read(f)), f + ' 不得有帳號');
console.log('使用狀況頁檢查通過');
