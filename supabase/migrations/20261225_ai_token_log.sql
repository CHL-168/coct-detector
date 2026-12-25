-- AI token 用量紀錄（冪等，可重複執行）。2026-12-25 加入。
-- 每次後台函式呼叫 OpenAI 後，記下輸入、快取、輸出的 token 數，讓教師看得到實際花費。
-- 只記數字與函式名稱，不記提示詞、例句或回覆內容。

create table if not exists public.ai_token_log (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fn text not null check (char_length(fn) between 1 and 40),
  model text not null default '' check (char_length(model) <= 60),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  cached_tokens integer not null default 0 check (cached_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default now()
);

comment on table public.ai_token_log is '每次 AI 呼叫的 token 數（不含任何內容）。本人只能讀，新增只經 log_ai_tokens。';

create index if not exists ai_token_log_owner_time on public.ai_token_log (owner, created_at desc);

alter table public.ai_token_log enable row level security;
revoke all on table public.ai_token_log from public, anon, authenticated;
grant select on table public.ai_token_log to authenticated;

drop policy if exists "本人可讀 token 紀錄" on public.ai_token_log;
create policy "本人可讀 token 紀錄" on public.ai_token_log
  for select to authenticated using (owner = (select auth.uid()));

create or replace function public.log_ai_tokens(p_fn text, p_model text, p_in integer, p_cached integer, p_out integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return; end if;
  if p_fn is null or char_length(p_fn) < 1 or char_length(p_fn) > 40 then return; end if;
  insert into public.ai_token_log (owner, fn, model, input_tokens, cached_tokens, output_tokens)
  values (auth.uid(), p_fn, left(coalesce(p_model, ''), 60),
          greatest(0, least(coalesce(p_in, 0), 2000000)), greatest(0, least(coalesce(p_cached, 0), 2000000)), greatest(0, least(coalesce(p_out, 0), 2000000)));
end;
$$;

revoke all on function public.log_ai_tokens(text, text, integer, integer, integer) from public, anon;
grant execute on function public.log_ai_tokens(text, text, integer, integer, integer) to authenticated;
