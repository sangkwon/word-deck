-- 다 외운 단어를 목록과 퀴즈에서 감춘다. 비어 있으면 보이는 단어다.
alter table public.words add column hidden_at timestamptz;

-- 문장 안에 읽기가 괄호로 섞여 저장된 예문을 지운다. 단어 화면에서 다시 만들 수 있다.
delete from public.examples where text ~ '[(（]';
update public.words w set examples_status = 'pending'
where examples_status = 'ready' and not exists (select from public.examples e where e.word_id = w.id);
