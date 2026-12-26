-- 登入名單：只有名單內的電子郵件能用 Google 登入建立帳號。
-- 名單只在 Supabase 後台（Table Editor → login_allowlist）增刪；前台讀不到也改不到。
-- 啟用順序很重要：先在 Authentication → Hooks 開啟 hook_login_allowlist，再打開「Allow new users to sign up」。
create table if not exists public.login_allowlist (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  note text,
  allow_password boolean not null default false,
  created_at timestamptz not null default now()
);
comment on table public.login_allowlist is '可以登入的人。email：小寫的電子郵件；note：備註；allow_password：是否准許用密碼建立帳號（一般留 false，用 Google 登入即可）。';
alter table public.login_allowlist enable row level security;
revoke all on table public.login_allowlist from public, anon, authenticated;

-- 在後台貼上的電子郵件自動去空白、轉小寫
create or replace function public.login_allowlist_clean() returns trigger
language plpgsql set search_path = '' as $$
begin new.email := lower(btrim(new.email)); return new; end; $$;
revoke all on function public.login_allowlist_clean() from public, anon, authenticated;
drop trigger if exists login_allowlist_clean on public.login_allowlist;
create trigger login_allowlist_clean before insert or update on public.login_allowlist for each row execute function public.login_allowlist_clean();

-- 已經有的帳號先放進名單，避免啟用後被擋
insert into public.login_allowlist (email, note, allow_password)
select lower(btrim(email)), '原有帳號', true from auth.users where email is not null
on conflict (email) do nothing;

-- 建立帳號前由 Supabase Auth 呼叫。只放行名單內、經 Google 驗證的電子郵件；
-- 網站的公開金鑰也能呼叫密碼註冊，所以密碼註冊另外要 allow_password。
create or replace function public.hook_login_allowlist(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  em text := lower(btrim(coalesce(event->'user'->>'email', '')));
  pv text := coalesce(event->'user'->'app_metadata'->>'provider', '');
begin
  if em <> '' and exists (
    select 1 from public.login_allowlist a
     where a.email = em and (pv = 'google' or (pv = 'email' and a.allow_password))
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'NOT_ON_ALLOWLIST'));
end; $$;
revoke all on function public.hook_login_allowlist(jsonb) from public, anon, authenticated;
grant execute on function public.hook_login_allowlist(jsonb) to supabase_auth_admin;

-- 目前登入的人還在不在名單內。從名單刪掉的人，就算帳號還在，也不能再用 AI。
create or replace function public.on_allowlist() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.login_allowlist a on a.email = lower(btrim(u.email))
     where u.id = (select auth.uid())
  );
$$;
revoke all on function public.on_allowlist() from public, anon;
grant execute on function public.on_allowlist() to authenticated;

-- 原子檢查並扣一次額度（同 20261220_usage_limits.sql，多一道名單檢查）
create or replace function public.check_usage_limit(p_fn text, p_per_min integer, p_per_day integer)
returns boolean
language plpgsql
security definer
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
  if not public.on_allowlist() then return false; end if;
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
