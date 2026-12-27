-- 로그인하기 전에 모은 단어와 기록을 계정에 연결한다. 내용은 바꾸지 않는다.
-- 중간에 실패하면 아무것도 바뀌지 않고, 여러 번 실행해도 된다.
begin;

-- 계정을 지울 때 단어까지 지워지지 않게 한다. 단어가 남아 있으면 계정을 지울 수 없다.
alter table public.words drop constraint words_user_id_fkey,
  add constraint words_user_id_fkey foreign key (user_id) references auth.users (id) on delete restrict;
alter table public.examples drop constraint examples_user_id_fkey,
  add constraint examples_user_id_fkey foreign key (user_id) references auth.users (id) on delete restrict;
alter table public.quiz_attempts drop constraint quiz_attempts_user_id_fkey,
  add constraint quiz_attempts_user_id_fkey foreign key (user_id) references auth.users (id) on delete restrict;
alter table public.reading_attempts drop constraint reading_attempts_user_id_fkey,
  add constraint reading_attempts_user_id_fkey foreign key (user_id) references auth.users (id) on delete restrict;

do $$
declare
  owner uuid;
  accounts int;
begin
  if not exists (select from public.words where user_id is null)
    and not exists (select from public.examples where user_id is null)
    and not exists (select from public.quiz_attempts where user_id is null)
    and not exists (select from public.reading_attempts where user_id is null) then
    return;
  end if;
  select count(*) into accounts from auth.users;
  -- 누구의 단어인지 분명할 때만 연결한다.
  if accounts <> 1 then
    raise exception '계정이 정확히 하나일 때만 연결할 수 있습니다. 지금은 %개입니다.', accounts;
  end if;
  select id into owner from auth.users;
  update public.words set user_id = owner where user_id is null;
  update public.examples set user_id = owner where user_id is null;
  update public.quiz_attempts set user_id = owner where user_id is null;
  update public.reading_attempts set user_id = owner where user_id is null;
end $$;

commit;
