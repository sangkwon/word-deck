-- 마이그레이션 뒤에 지켜져야 할 것. 하나라도 어긋나면 오류로 끝난다.
\set ON_ERROR_STOP on
do $$ begin
  assert (select count(*) = 6 and bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'), 'RLS가 꺼진 표가 있음';
  assert not exists (
    select from pg_class c, unnest(array['anon', 'authenticated']) r
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and has_table_privilege(r, c.oid, 'select, insert, update, delete')), '공개 키로 접근할 수 있는 표가 있음';
  assert not has_function_privilege('anon', 'public.consume_api_call(text, int)', 'execute'), '공개 키로 함수를 부를 수 있음';
end $$;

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
  insert into examples (word_id, text, meaning_ko, segments, target_start, target_end, is_base_form)
    values (w, '塩です。', '소금입니다.', '[]', 0, 1, true) returning id into e;
  insert into quiz_attempts (kind, word_id, example_id, chosen_word_id, correct) values ('blank', w, e, w, true);
  insert into reading_attempts (example_id, provider, model, result) values (e, 'fake', 'fake', '{}');
  delete from words where id = w;
  assert not exists (select from examples) and not exists (select from quiz_attempts) and not exists (select from reading_attempts), '단어를 지워도 딸린 행이 남음';

  assert consume_api_call('t', 2) and consume_api_call('t', 2) and not consume_api_call('t', 2), '하루 한도가 지켜지지 않음';
  assert not consume_api_call('zero', 0), '한도 0인데 호출됨';
end $$;
