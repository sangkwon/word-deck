-- 예문을 만들기 시작한 시각. 만드는 동안 다시 눌러도 한 번만 만들게 한다. 끝나면 비운다.
alter table public.words add column examples_started_at timestamptz;
