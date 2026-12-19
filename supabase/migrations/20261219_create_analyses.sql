-- 教師核對紀錄：每位教師只能讀寫自己的資料（含語料統計與教師放入的例句）
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  title text,
  data jsonb,
  review jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner, key)
);
comment on table public.analyses is '教師核對紀錄：key 為詞組與語料，data 為教師自己放入的查詢結果，review 為核對狀態。只限本人存取。';

create or replace function public.analyses_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger analyses_touch before update on public.analyses
for each row execute function public.analyses_touch();

alter table public.analyses enable row level security;
revoke all on public.analyses from anon;
grant select, insert, update, delete on public.analyses to authenticated;

create policy "本人可讀" on public.analyses for select to authenticated using (owner = (select auth.uid()));
create policy "本人可新增" on public.analyses for insert to authenticated with check (owner = (select auth.uid()));
create policy "本人可修改" on public.analyses for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "本人可刪除" on public.analyses for delete to authenticated using (owner = (select auth.uid()));
