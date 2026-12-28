-- 확인하고 동의한 기록. signup은 가입할 때(연령, 처리방침, Google 전달), recording은 따라 읽기 녹음.
-- 내용(version)이 바뀌면 새로 한 줄이 생긴다. 동의를 거두면 그 줄을 지운다.
create table public.consents (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('signup', 'recording')),
  version text not null,
  agreed_at timestamptz not null default now(),
  primary key (user_id, kind, version)
);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select, insert, update, delete on public.consents to service_role;
