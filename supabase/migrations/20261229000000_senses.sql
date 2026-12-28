-- 한 단어의 여러 뜻. [{"meaningKo", "pos", "term"?}] 모양이고 첫 번째가 대표 뜻이다.
-- 대표 뜻은 meaning_ko와 pos에도 적는다. 비어 있으면(이 칸이 생기기 전의 단어) 그 두 칸이 하나뿐인 뜻이다.
alter table public.words add column senses jsonb not null default '[]' check (jsonb_typeof(senses) = 'array');
