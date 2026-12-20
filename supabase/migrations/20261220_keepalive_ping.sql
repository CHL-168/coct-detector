-- 讓 GitHub Actions 每 3 天呼叫一次，避免免費方案因 7 天無活動而暫停。不讀任何資料。
create or replace function public.keepalive() returns boolean
language sql stable security invoker set search_path = '' as $$ select true $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
