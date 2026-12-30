-- 마이그레이션 뒤에 지켜져야 할 것. 하나라도 어긋나면 오류로 끝난다.
\set ON_ERROR_STOP on
do $$ begin
  assert (select count(*) = 8 and bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'), 'RLS가 꺼진 표가 있음';
  assert not exists (
    select from pg_class c, unnest(array['anon', 'authenticated']) r
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and has_table_privilege(r, c.oid, 'select, insert, update, delete')), '공개 키로 접근할 수 있는 표가 있음';
  assert not has_function_privilege('anon', 'public.consume_api_call(text, int)', 'execute'), '공개 키로 함수를 부를 수 있음';
end $$;

-- 사전을 바꾸는 계정은 사전 표만 만질 수 있다.
do $$ begin
  assert not exists (
    select from pg_class c where c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace, 'storage'::regnamespace) and c.relkind = 'r'
      and c.oid <> 'public.dictionary'::regclass and has_table_privilege('dictionary_loader', c.oid, 'select, insert, update, delete')), '사전 계정이 다른 표에 접근할 수 있음';
  assert not has_function_privilege('dictionary_loader', 'public.consume_api_call(text, int)', 'execute'), '사전 계정이 함수를 부를 수 있음';
end $$;
set role dictionary_loader;
insert into public.dictionary (lang, entry, rank, term, reading, senses) values ('ja', 9, 1, '水', 'みず', '[]');
delete from public.dictionary where lang = 'ja';
reset role;
do $$ begin assert not exists (select from dictionary), '사전 계정이 자료를 지우지 못함'; end $$;

set role service_role;
do $$
declare w uuid; e uuid;
begin
  insert into words (lang, term, reading, meaning_ko, source) values ('ja', '塩', 'しお', '소금', 'manual') returning id into w;
  begin
    insert into words (lang, term, reading, meaning_ko, source) values ('ja', '塩', 'しお', '소금', 'manual');
    assert false, 'user_id가 비어 있을 때 중복이 막히지 않음';
  exception when unique_violation then null;
  end;
  assert (select senses = '[]' from words where id = w), '뜻 목록의 기본값이 빈 배열이 아님';
  begin
    update words set senses = '{}' where id = w;
    assert false, '배열이 아닌 뜻 목록이 저장됨';
  exception when check_violation then null;
  end;
  update words set source = 'jmdict' where id = w;
  insert into dictionary (lang, entry, rank, term, reading, senses) values ('ja', 1, 1, '塩', 'しお', '[]');
  insert into examples (word_id, text, meaning_ko, segments, target_start, target_end, is_base_form)
    values (w, '塩です。', '소금입니다.', '[]', 0, 1, true) returning id into e;
  insert into quiz_attempts (kind, word_id, example_id, chosen_word_id, correct) values ('blank', w, e, w, true);
  insert into reading_attempts (example_id, provider, model, result) values (e, 'fake', 'fake', '{}');
  delete from words where id = w;
  assert not exists (select from examples) and not exists (select from quiz_attempts) and not exists (select from reading_attempts), '단어를 지워도 딸린 행이 남음';

  assert consume_api_call('t', 2) and consume_api_call('t', 2) and not consume_api_call('t', 2), '하루 한도가 지켜지지 않음';
  assert not consume_api_call('zero', 0), '한도 0인데 호출됨';
end $$;
reset role;

-- 로그인하기 전의 행을 계정에 연결하기
insert into words (id, lang, term, reading, meaning_ko, source) values ('00000000-0000-4000-8000-000000000001', 'ja', '塩', 'しお', '소금', 'manual');
insert into examples (id, word_id, text, meaning_ko, segments, target_start, target_end, is_base_form)
  values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '塩です。', '소금입니다.', '[]', 0, 1, true);
insert into quiz_attempts (kind, word_id, correct) values ('text', '00000000-0000-4000-8000-000000000001', true);
insert into reading_attempts (example_id, provider, model, result) values ('00000000-0000-4000-8000-000000000002', 'fake', 'fake', '{}');
insert into auth.users values ('00000000-0000-4000-8000-00000000000a'), ('00000000-0000-4000-8000-00000000000b');
\echo '계정이 둘이면 멈춰야 한다. 아래 오류는 정상이다.'
\set ON_ERROR_STOP off
\ir ../migrations/20261227010000_link_owner.sql
\set ON_ERROR_STOP on
do $$ begin
  assert (select user_id is null from words), '계정이 둘인데 연결함';
end $$;
insert into consents (user_id, kind, version) values ('00000000-0000-4000-8000-00000000000b', 'signup', '1'), ('00000000-0000-4000-8000-00000000000b', 'recording', '1');
delete from auth.users where id = '00000000-0000-4000-8000-00000000000b';
do $$ begin
  assert not exists (select from consents), '계정을 지워도 동의 기록이 남음';
end $$;
\ir ../migrations/20261227010000_link_owner.sql
\ir ../migrations/20261227010000_link_owner.sql
do $$ begin
  assert (select count(*) = 4 from (select user_id from words union all select user_id from examples union all select user_id from quiz_attempts union all select user_id from reading_attempts) t
    where user_id = '00000000-0000-4000-8000-00000000000a'), '연결되지 않은 행이 있음';
  begin
    delete from auth.users;
    assert false, '단어가 남아 있는데 계정이 지워짐';
  exception when foreign_key_violation then null;
  end;
end $$;

-- 탈퇴: 앱이 지우는 순서대로 지우면 계정까지 지워진다.
delete from quiz_attempts where user_id = '00000000-0000-4000-8000-00000000000a';
delete from reading_attempts where user_id = '00000000-0000-4000-8000-00000000000a';
delete from examples where user_id = '00000000-0000-4000-8000-00000000000a';
delete from words where user_id = '00000000-0000-4000-8000-00000000000a';
delete from auth.users where id = '00000000-0000-4000-8000-00000000000a';
