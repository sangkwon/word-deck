# 일본어 사전 자료

일본어로 단어를 찾을 때 쓰는 `public.dictionary` 표의 자료를 만듭니다. 자료 파일은 커서(약 35MB) 저장소에 넣지 않습니다.

## 출처와 라이선스

- [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project): Electronic Dictionary Research and Development Group. [라이선스](https://www.edrdg.org/edrdg/licence.html)
- [jmdict-ko](https://github.com/kongchu2/jmdict-ko): JMdict의 뜻을 AI로 한국어로 옮긴 것. CC BY-SA 4.0
- [wordfreq](https://github.com/rspeer/wordfreq): 같은 소리의 말을 흔한 순서로 놓는 데 씁니다. CC BY-SA 4.0

만든 자료도 CC BY-SA 4.0입니다. 옛말과 회사, 작품 같은 이름을 빼고, 한 단어에 뜻은 6개, 한 뜻에 풀이는 3개까지만 남기며, 품사를 앱의 다섯 가지로 바꿉니다.

EDRDG 라이선스는 출처를 화면에 밝히고 **자료를 정기적으로(한 달에 한 번 이상 권장) 새것으로 바꿀 것**을 요구합니다.

## 만들고 넣기

```sh
pip install msgpack && pip download --no-deps wordfreq && unzip wordfreq-*.whl 'wordfreq/data/large_ja*'
curl -LO https://github.com/kongchu2/jmdict-ko/releases/latest/download/jmdict-ko.zip
python3 build.py jmdict-ko.zip wordfreq/data/large_ja.msgpack.gz .
```

`ja-01.jsonl`처럼 나뉜 파일이 생깁니다. 한 거래 안에서 표를 비우고 다시 넣으면, 바꾸는 동안에도 검색은 옛 자료로 됩니다.

```sh
(echo "begin; create temp table lines (line text);"
 for f in ja-*.jsonl; do echo "\\copy lines from '$f' with (format csv, quote e'\\x01', delimiter e'\\x02')"; done
 echo "delete from public.dictionary where lang = 'ja';
insert into public.dictionary (lang, entry, rank, term, reading, senses)
select 'ja', (j->>0)::int, (j->>1)::int, j->>2, j->>3, j->4 from (select line::jsonb j from lines) t; commit;") | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
```
