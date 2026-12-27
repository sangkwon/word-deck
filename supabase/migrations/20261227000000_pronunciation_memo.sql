-- 한글 발음은 읽기에서 자동으로 만든다. 직접 고친 경우에만 여기에 적고, 비어 있으면 자동 발음을 보여 준다.
alter table public.words add column pronunciation_ko text not null default '';
-- 비슷한 말, 헷갈리는 말 등을 적는 메모. 비어 있을 때만 AI가 채운다.
alter table public.words add column memo text not null default '';
