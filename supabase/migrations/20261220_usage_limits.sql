-- 每位使用者的 AI 用量上限（冪等，可重複執行）。
-- 本檔只放在 repo，不會自動套用到線上專案。套用前請由管理者在目標專案執行。
-- 與既有 ai_usage / use_quota 並存：新函式 check_usage_limit 以 usage_limits 做原子扣額。

create table if not exists public.usage_limits (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fn text not null check (char_length(fn) between 1 and 40),
  minute_bucket timestamptz not null default date_trunc('minute', now()),
  day_bucket date not null default (now() at time zone 'utc')::date,
  minute_count integer not null default 0 check (minute_count >= 0),
  day_count integer not null default 0 check (day_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner, fn)
);

comment on table public.usage_limits is '每位登入使用者、每個後台函式的每分鐘與每日呼叫次數。只限本人讀寫。';

create index if not exists usage_limits_owner_fn on public.usage_limits (owner, fn);

alter table public.usage_limits enable row level security;

revoke all on table public.usage_limits from public, anon;
grant select, insert, update on table public.usage_limits to authenticated;

drop policy if exists "本人可讀用量上限" on public.usage_limits;
create policy "本人可讀用量上限" on public.usage_limits
  for select to authenticated using (owner = (select auth.uid()));

drop policy if exists "本人可新增用量上限" on public.usage_limits;
create policy "本人可新增用量上限" on public.usage_limits
  for insert to authenticated with check (owner = (select auth.uid()));

drop policy if exists "本人可更新用量上限" on public.usage_limits;
create policy "本人可更新用量上限" on public.usage_limits
  for update to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- 原子檢查並扣一次額度；超過上限回傳 false。未登入一律 false。
create or replace function public.check_usage_limit(p_fn text, p_per_min integer, p_per_day integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rec public.usage_limits%rowtype;
  min_b timestamptz := date_trunc('minute', now());
  day_b date := (now() at time zone 'utc')::date;
  next_min integer;
  next_day integer;
begin
  if uid is null then return false; end if;
  if p_fn is null or char_length(p_fn) < 1 or char_length(p_fn) > 40 then return false; end if;
  if p_per_min is null or p_per_day is null or p_per_min < 1 or p_per_day < 1 then return false; end if;

  insert into public.usage_limits (owner, fn, minute_bucket, day_bucket, minute_count, day_count)
  values (uid, p_fn, min_b, day_b, 0, 0)
  on conflict (owner, fn) do nothing;

  select * into rec from public.usage_limits where owner = uid and fn = p_fn for update;
  if not found then return false; end if;

  next_min := case when rec.minute_bucket = min_b then rec.minute_count + 1 else 1 end;
  next_day := case when rec.day_bucket = day_b then rec.day_count + 1 else 1 end;
  if next_min > p_per_min or next_day > p_per_day then return false; end if;

  update public.usage_limits
     set minute_bucket = min_b,
         day_bucket = day_b,
         minute_count = next_min,
         day_count = next_day,
         updated_at = now()
   where owner = uid and fn = p_fn;
  return true;
end;
$$;

revoke all on function public.check_usage_limit(text, integer, integer) from public, anon;
grant execute on function public.check_usage_limit(text, integer, integer) to authenticated;
