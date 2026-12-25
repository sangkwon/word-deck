-- 일반 PostgreSQL에서 마이그레이션을 시험하기 위한 Supabase 흉내. 실제 프로젝트에는 실행하지 않는다.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean);
-- Supabase 기본값처럼 새 표의 권한을 세 역할 모두에 준다.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
