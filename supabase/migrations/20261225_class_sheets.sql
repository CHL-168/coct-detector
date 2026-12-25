-- 線上學習單＋班級代碼：老師把核對好的學習單發給學生，學生用代碼與座號／暱稱作答並交給老師。
-- 學生不需要帳號；只能用代碼讀到那份學習單、寫入自己的答案，看不到別人的答案。
-- 截止後（預設 30 天，老師可改）由 keepalive() 定期刪除。

create or replace function public.gen_class_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.class_sheets s where s.code = c);
  end loop;
  return c;
end $$;

create table if not exists public.class_sheets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (char_length(key) <= 200),
  title text not null check (char_length(title) <= 120),
  data jsonb not null check (pg_column_size(data) < 400000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  check (expires_at <= created_at + interval '366 days')
);
alter table public.class_sheets alter column code set default public.gen_class_code();
comment on table public.class_sheets is '老師發給學生的線上學習單。只限建立的老師本人存取；學生只能經 get_class_sheet(代碼) 讀取。';
create index if not exists class_sheets_owner on public.class_sheets (owner);

create table if not exists public.class_answers (
  id bigint generated always as identity primary key,
  sheet_id uuid not null references public.class_sheets on delete cascade,
  token text not null check (char_length(token) between 16 and 64),
  name text not null check (char_length(name) between 1 and 20),
  answers jsonb not null check (pg_column_size(answers) < 60000),
  summary jsonb not null check (pg_column_size(summary) < 30000),
  text text not null check (char_length(text) < 20000),
  submitted_at timestamptz not null default now(),
  unique (sheet_id, token)
);
comment on table public.class_answers is '學生交的答案（只有座號或暱稱，不收真實姓名）。只有那份學習單的老師能讀；寫入只經 submit_class_answer。';

-- 輸錯代碼的紀錄（只存 IP 與時間），10 分鐘內錯 20 次就暫停
create table if not exists public.class_code_fails (ip text not null, at timestamptz not null default now());
create index if not exists class_code_fails_ip on public.class_code_fails (ip, at);
comment on table public.class_code_fails is '輸錯班級代碼的 IP 與時間，用來限制猜代碼；keepalive() 定期刪除。';

alter table public.class_sheets enable row level security;
alter table public.class_answers enable row level security;
alter table public.class_code_fails enable row level security;

create policy "老師讀自己的學習單" on public.class_sheets for select to authenticated using (owner = (select auth.uid()));
create policy "老師建立學習單" on public.class_sheets for insert to authenticated with check (owner = (select auth.uid()));
create policy "老師修改自己的學習單" on public.class_sheets for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "老師刪除自己的學習單" on public.class_sheets for delete to authenticated using (owner = (select auth.uid()));
create policy "老師讀自己班級的答案" on public.class_answers for select to authenticated using (exists (select 1 from public.class_sheets s where s.id = sheet_id and s.owner = (select auth.uid())));
create policy "老師刪除自己班級的答案" on public.class_answers for delete to authenticated using (exists (select 1 from public.class_sheets s where s.id = sheet_id and s.owner = (select auth.uid())));
create index if not exists class_answers_sheet on public.class_answers (sheet_id);

-- 每位老師同時有效的學習單最多 50 份
create or replace function public.class_sheet_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.class_sheets s where s.owner = new.owner and s.expires_at > now()) >= 50 then
    raise exception '同時有效的線上學習單最多 50 份，請先停止舊的。';
  end if;
  return new;
end $$;
drop trigger if exists class_sheet_limit on public.class_sheets;
create trigger class_sheet_limit before insert on public.class_sheets for each row execute function public.class_sheet_limit();

create or replace function public.class_ip() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''), 'unknown')
$$;

-- 學生：用代碼取得學習單
create or replace function public.get_class_sheet(p_code text) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare v_ip text := public.class_ip(); r public.class_sheets;
begin
  if (select count(*) from public.class_code_fails f where f.ip = v_ip and f.at > now() - interval '10 minutes') >= 20 then
    raise exception 'too_many_attempts';
  end if;
  select * into r from public.class_sheets s where s.code = upper(trim(p_code)) and s.expires_at > now();
  if not found then
    insert into public.class_code_fails (ip) values (v_ip);
    return null;
  end if;
  return json_build_object('title', r.title, 'data', r.data, 'expires_at', r.expires_at);
end $$;

-- 學生：交答案（同一台裝置再交會覆蓋；每班最多 200 份；同一份 5 秒內不重複寫）
create or replace function public.submit_class_answer(p_code text, p_token text, p_name text, p_answers jsonb, p_summary jsonb, p_text text) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare sid uuid; n int; t timestamptz;
begin
  select s.id into sid from public.class_sheets s where s.code = upper(trim(p_code)) and s.expires_at > now();
  if sid is null then raise exception 'sheet_closed'; end if;
  if not exists (select 1 from public.class_answers a where a.sheet_id = sid and a.token = p_token) then
    select count(*) into n from public.class_answers a where a.sheet_id = sid;
    if n >= 200 then raise exception 'class_full'; end if;
  end if;
  insert into public.class_answers as a (sheet_id, token, name, answers, summary, text)
    values (sid, p_token, trim(p_name), p_answers, p_summary, p_text)
  on conflict (sheet_id, token) do update set name = excluded.name, answers = excluded.answers, summary = excluded.summary, text = excluded.text, submitted_at = now()
    where a.submitted_at < now() - interval '5 seconds'
  returning a.submitted_at into t;
  return json_build_object('ok', true, 'at', coalesce(t, now()));
end $$;

revoke all on function public.gen_class_code() from public, anon, authenticated;
revoke all on function public.class_sheet_limit() from public, anon, authenticated;
revoke all on function public.class_ip() from public, anon, authenticated;
revoke all on function public.get_class_sheet(text) from public;
revoke all on function public.submit_class_answer(text, text, text, jsonb, jsonb, text) from public;
grant execute on function public.get_class_sheet(text) to anon, authenticated;
grant execute on function public.submit_class_answer(text, text, text, jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.gen_class_code() to authenticated;

-- keepalive 順便刪除過期的學習單（答案一併刪除）與舊的輸錯紀錄
create or replace function public.keepalive() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.class_sheets where expires_at < now();
  delete from public.class_code_fails where at < now() - interval '1 day';
  return true;
end $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
