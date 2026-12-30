-- 치는 동안 앞글자가 같은 단어를 찾도록 색인을 바꾼다. 자료는 그대로다.
-- 처음 색인은 DB의 언어별 정렬 순서를 따라서 앞글자로 찾을 때 쓰이지 않는다. 바꾼 색인은 똑같은 말을 찾을 때도 쓰인다.
begin;
drop index public.dictionary_term_idx;
drop index public.dictionary_reading_idx;
create index dictionary_term_idx on public.dictionary (lang, term text_pattern_ops);
create index dictionary_reading_idx on public.dictionary (lang, reading text_pattern_ops);
commit;
