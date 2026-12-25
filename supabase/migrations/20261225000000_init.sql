-- 모든 표는 RLS를 켜고 정책을 만들지 않는다. 서버의 비밀 키(service_role)로만 접근한다.
-- user_id는 로그인을 붙이기 전까지 비워 둔다.

create table public.words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  lang text not null,
  term text not null,
  reading text not null,
  meaning_ko text not null,
  pos text not null default 'other',
  source text not null check (source in ('krdict', 'gemini', 'manual')),
  examples_status text not null default 'pending' check (examples_status in ('pending', 'ready', 'failed')),
  created_at timestamptz not null default now(),
  constraint words_unique unique nulls not distinct (user_id, lang, term, reading)
);

create table public.examples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  word_id uuid not null references public.words (id) on delete cascade,
  text text not null,
  meaning_ko text not null,
  segments jsonb not null,
  target_start int not null,
  target_end int not null,
  is_base_form boolean not null,
  audio_path text,
  created_at timestamptz not null default now(),
  check (target_start >= 0 and target_end > target_start)
);
create index examples_word_id_idx on public.examples (word_id);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('text', 'sound', 'blank')),
  word_id uuid not null references public.words (id) on delete cascade,
  example_id uuid references public.examples (id) on delete set null,
  chosen_word_id uuid references public.words (id) on delete set null,
  correct boolean not null,
  created_at timestamptz not null default now()
);
create index quiz_attempts_word_id_idx on public.quiz_attempts (word_id);

create table public.reading_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  example_id uuid not null references public.examples (id) on delete cascade,
  provider text not null,
  model text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index reading_attempts_example_id_idx on public.reading_attempts (example_id);

create table public.lookup_cache (
  lang text not null,
  query text not null,
  candidates jsonb not null,
  source text not null,
  created_at timestamptz not null default now(),
  primary key (lang, query)
);

create table public.api_usage (
  day date not null,
  service text not null,
  calls int not null default 0,
  primary key (day, service)
);

alter table public.words enable row level security;
alter table public.examples enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.reading_attempts enable row level security;
alter table public.lookup_cache enable row level security;
alter table public.api_usage enable row level security;

revoke all on public.words, public.examples, public.quiz_attempts, public.reading_attempts,
  public.lookup_cache, public.api_usage from anon, authenticated;
grant select, insert, update, delete on public.words, public.examples, public.quiz_attempts,
  public.reading_attempts, public.lookup_cache, public.api_usage to service_role;

-- 한도 안이면 호출 수를 하나 늘리고 true, 한도에 닿았으면 그대로 두고 false
create function public.consume_api_call(p_service text, p_limit int) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_limit <= 0 then
    return false;
  end if;
  insert into public.api_usage as u (day, service, calls)
  values ((now() at time zone 'Asia/Seoul')::date, p_service, 1)
  on conflict (day, service) do update set calls = u.calls + 1 where u.calls < p_limit;
  return found;
end;
$$;
revoke execute on function public.consume_api_call(text, int) from public, anon, authenticated;
grant execute on function public.consume_api_call(text, int) to service_role;

-- 예문 음성. 비공개이고 서버가 읽어서 내려 준다.
insert into storage.buckets (id, name, public) values ('example-audio', 'example-audio', false)
on conflict (id) do nothing;
