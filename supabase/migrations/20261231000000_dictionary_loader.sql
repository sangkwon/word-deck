-- 사전 표만 바꿀 수 있는 계정. 매달 도는 GitHub Actions(.github/workflows/dictionary.yml)가 쓴다.
-- 비밀번호는 여기 적지 않는다. 정하는 법은 supabase/dictionary/README.md에 있고, 정하기 전에는 접속할 수 없다.
create role dictionary_loader login connection limit 3;
alter role dictionary_loader set statement_timeout = '10min';
grant usage on schema public to dictionary_loader;
grant select, insert, delete on public.dictionary to dictionary_loader;
create policy dictionary_loader on public.dictionary to dictionary_loader using (true) with check (true);
