-- 管理員看使用狀況（冪等，可重複執行）。2026-12-26 加入。
-- 管理員身分記在 auth.users.raw_app_meta_data 的 coct_role = 'admin'，使用者自己改不到；每次查詢都重新檢查，取消身分立即生效。
-- 只回傳次數與時間，不回傳查詢的詞、例句、學習單內容或學生答案。沒有顯示名稱的帳號，電子郵件只露出前兩個字。
-- 指定管理員：update auth.users set raw_app_meta_data = raw_app_meta_data || '{"coct_role":"admin"}' where email = '…';

create or replace function public.admin_usage(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d integer := greatest(1, least(coalesce(p_days, 30), 90));
  today date := (now() at time zone 'Asia/Taipei')::date;
  since timestamptz := ((today - (d - 1))::timestamp) at time zone 'Asia/Taipei';
begin
  if auth.uid() is null or not exists (
    select 1 from auth.users u where u.id = auth.uid() and u.raw_app_meta_data ->> 'coct_role' = 'admin'
  ) then
    raise exception 'not admin' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'days', d,
    'accounts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), left(u.email, 2) || '***@' || split_part(u.email, '@', 2)),
        'admin', coalesce(u.raw_app_meta_data ->> 'coct_role' = 'admin', false),
        'last', greatest(u.last_sign_in_at,
          (select max(s.refreshed_at) at time zone 'utc' from auth.sessions s where s.user_id = u.id),
          (select max(t.created_at) from public.ai_token_log t where t.owner = u.id),
          (select max(a.updated_at) from public.analyses a where a.owner = u.id)),
        'ai', (select count(*) from public.ai_token_log t where t.owner = u.id and t.created_at >= since),
        'words', (select count(*) from public.analyses a where a.owner = u.id),
        'sheets', (select count(*) from public.class_sheets c where c.owner = u.id),
        'answers', (select count(*) from public.class_answers w join public.class_sheets c on c.id = w.sheet_id where c.owner = u.id)
      ) order by u.created_at, u.email), '[]'::jsonb)
      from auth.users u where u.deleted_at is null),
    'daily', (
      select jsonb_agg(jsonb_build_object('day', x.g::date, 'n',
        (select count(*) from public.ai_token_log t where (t.created_at at time zone 'Asia/Taipei')::date = x.g::date)) order by x.g)
      from generate_series((today - (d - 1))::timestamp, today::timestamp, interval '1 day') as x(g)),
    'fns', (
      select coalesce(jsonb_agg(jsonb_build_object('fn', f.fn, 'n', f.n, 'tokens', f.k) order by f.n desc, f.fn), '[]'::jsonb)
      from (select t.fn, count(*) as n, sum(t.input_tokens + t.output_tokens) as k from public.ai_token_log t where t.created_at >= since group by t.fn) f)
  );
end;
$$;

revoke all on function public.admin_usage(integer) from public, anon;
grant execute on function public.admin_usage(integer) to authenticated;
