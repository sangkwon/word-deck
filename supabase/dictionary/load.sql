-- build.py가 만든 자료로 일본어 사전을 통째로 바꾼다. 넣는 법은 README.md에 있다.
-- 한 거래로 하므로 중간에 멈추면 옛 자료가 그대로 남고, 바꾸는 동안에도 검색은 옛 자료로 된다.
\set ON_ERROR_STOP on
begin;
create temp table lines (line text) on commit drop;
\copy lines from pstdin with (format csv, quote e'\x01', delimiter e'\x02')

-- 잘리거나 형식이 바뀐 자료로 바꾸지 않는다.
do $$
declare
  fresh int := (select count(*) from lines);
  old int := (select count(*) from public.dictionary where lang = 'ja');
begin
  if fresh < 200000 or fresh < old * 0.9 then
    raise exception '새 자료가 너무 적음: %행 (지금 %행)', fresh, old;
  end if;
end $$;

delete from public.dictionary where lang = 'ja';
insert into public.dictionary (lang, entry, rank, term, reading, senses)
select 'ja', (j->>0)::int, (j->>1)::int, j->>2, j->>3, j->4 from (select line::jsonb j from lines) t;

do $$
declare missing text;
begin
  select string_agg(w, ', ') into missing from unnest(array['水', '食べる', '学生', '駅']) w
  where not exists (select from public.dictionary where lang = 'ja' and term = w and senses->0->>'meaningKo' <> '');
  if missing is not null then raise exception '새 자료에 기본 단어가 없음: %', missing; end if;
end $$;
commit;
select count(*) as "바꾼 뒤 행 수" from public.dictionary where lang = 'ja';
