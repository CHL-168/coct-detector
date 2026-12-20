-- AI 用量紀錄與額度：每個帳號每個後台函式，每分鐘、每天的呼叫次數上限（2026-12-20 已套用）
create table public.ai_usage (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid(),
  fn text not null,
  at timestamptz not null default now()
);
create index ai_usage_owner_fn_at on public.ai_usage (owner, fn, at);
alter table public.ai_usage enable row level security;
create policy "本人可讀用量" on public.ai_usage for select to authenticated using (owner = (select auth.uid()));
create policy "本人可記用量" on public.ai_usage for insert to authenticated with check (owner = (select auth.uid()));

-- 檢查並記一次用量；超過上限回傳 false。以呼叫者身分執行（security invoker），受 RLS 保護
create or replace function public.use_quota(p_fn text, p_per_min int, p_per_day int)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare n_min int; n_day int;
begin
  if auth.uid() is null then return false; end if;
  select count(*) filter (where at > now() - interval '1 minute'), count(*)
    into n_min, n_day
    from public.ai_usage
   where owner = auth.uid() and fn = p_fn and at > now() - interval '1 day';
  if n_min >= p_per_min or n_day >= p_per_day then return false; end if;
  insert into public.ai_usage (owner, fn) values (auth.uid(), p_fn);
  return true;
end;
$$;
revoke execute on function public.use_quota(text, int, int) from public, anon;
grant execute on function public.use_quota(text, int, int) to authenticated;
