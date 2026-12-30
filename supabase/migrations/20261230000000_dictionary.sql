-- 일본어로 찾는 사전. 표기와 읽기마다 한 행이고, entry가 같으면 한 단어의 다른 표기다.
-- 자료는 supabase/dictionary/build.py로 만든 것을 넣는다. 비어 있으면 앱은 Gemini로 찾는다.
create table public.dictionary (
  id bigint generated always as identity primary key,
  lang text not null,
  entry int not null,
  -- 클수록 흔한 말
  rank int not null,
  term text not null,
  -- 히라가나로만 적은 읽기
  reading text not null,
  senses jsonb not null check (jsonb_typeof(senses) = 'array')
);
create index dictionary_term_idx on public.dictionary (lang, term);
create index dictionary_reading_idx on public.dictionary (lang, reading);
alter table public.dictionary enable row level security;
revoke all on public.dictionary from anon, authenticated;
grant select, insert, update, delete on public.dictionary to service_role;

-- 이 사전에서 찾아 저장한 단어
alter table public.words drop constraint words_source_check;
alter table public.words add constraint words_source_check check (source in ('krdict', 'jmdict', 'gemini', 'manual'));
