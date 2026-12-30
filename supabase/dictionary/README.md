# 일본어 사전 자료

일본어로 단어를 찾을 때 쓰는 `public.dictionary` 표의 자료를 만듭니다. 자료 파일은 커서(약 35MB) 저장소에 넣지 않습니다.

## 출처와 라이선스

- [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project): Electronic Dictionary Research and Development Group. [라이선스](https://www.edrdg.org/edrdg/licence.html)
- [jmdict-ko](https://github.com/kongchu2/jmdict-ko): JMdict의 뜻을 AI로 한국어로 옮긴 것. CC BY-SA 4.0
- [wordfreq](https://github.com/rspeer/wordfreq): 같은 소리의 말을 흔한 순서로 놓는 데 씁니다. CC BY-SA 4.0

만든 자료도 CC BY-SA 4.0입니다. 옛말과 회사, 작품 같은 이름을 빼고, 한 단어에 뜻은 6개, 한 뜻에 풀이는 3개까지만 남기며, 품사를 앱의 다섯 가지로 바꿉니다.

EDRDG 라이선스는 출처를 화면에 밝히고 **자료를 정기적으로(한 달에 한 번 이상 권장) 새것으로 바꿀 것**을 요구합니다.

## 매달 바꾸기

[일본어 사전 갱신](../../.github/workflows/dictionary.yml) 작업이 매달 2일 새벽 3시(한국 시간)에 최신 자료를 받아 표를 바꿉니다. 한 거래로 바꾸므로 실패하면 옛 자료가 그대로 남고, 저장소에 이슈가 생깁니다. 행 수가 10% 넘게 줄거나, 기본 단어가 빠지거나, jmdict-ko가 60일 넘게 갱신되지 않으면 바꾸지 않고 실패로 처리합니다.

공개 저장소는 60일 동안 활동이 없으면 GitHub이 예약 작업을 끕니다. 그때는 Actions 화면에서 다시 켭니다.

### 준비 (한 번)

1. SQL Editor에서 `supabase/migrations/20261231000000_dictionary_loader.sql`을 실행합니다. 이 계정은 사전 표만 읽고 바꿀 수 있습니다.
2. 이어서 아래를 실행해 비밀번호를 만듭니다. 결과에 한 번만 나옵니다. 잊으면 다시 실행해 새로 만듭니다.

   ```sql
   select set_config('app.pw', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), false);
   do $$ begin execute format('alter role dictionary_loader password %L', current_setting('app.pw')); end $$;
   select current_setting('app.pw') as password;
   ```
3. Supabase의 Connect에서 Session pooler 주소(포트 5432)를 복사합니다. GitHub Actions는 IPv6를 쓰지 못해 Direct connection으로는 접속하지 못합니다. 주소의 `postgres.<프로젝트>`를 `dictionary_loader.<프로젝트>`로, `[YOUR-PASSWORD]`를 2번의 비밀번호로 바꿉니다.
4. GitHub 저장소의 Settings > Secrets and variables > Actions에 `DICTIONARY_DATABASE_URL`이라는 이름으로 넣습니다.
5. Actions > 일본어 사전 갱신 > Run workflow로 한 번 돌려 확인합니다.

`supabase-ca.crt`는 접속한 서버가 Supabase인지 확인하는 공개 인증서입니다.

## 손으로 만들고 넣기

```sh
pip install --no-deps --target deps msgpack wordfreq
curl -LO https://github.com/kongchu2/jmdict-ko/releases/latest/download/jmdict-ko.zip
PYTHONPATH=deps python3 build.py jmdict-ko.zip deps/wordfreq/data/large_ja.msgpack.gz .
cat ja-*.jsonl | psql "$DATABASE_URL" -X -f load.sql
```
