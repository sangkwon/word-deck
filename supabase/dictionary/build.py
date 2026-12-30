"""jmdict-ko와 wordfreq로 일본어 사전 표(public.dictionary)에 넣을 파일을 만든다. 만드는 법은 README.md에 있다.

    python3 build.py jmdict-ko.zip large_ja.msgpack.gz .

한 줄이 표 한 행이고, [항목 번호, 순위, 표기, 읽기, 뜻 목록] 모양의 JSON이다.
"""
import collections
import datetime
import gzip
import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path

import msgpack

LINES_PER_FILE = 25_000
MAX_SENSES = 6
MAX_GLOSSES = 3
MAX_MEANING = 100
MAX_TERM = 40
MAX_AGE_DAYS = 60
USUALLY_KANA = "주로가나"
# 지금 쓰지 않는 뜻과 고유한 이름은 뺀다. 이런 말은 앱이 Gemini에 묻는다.
SKIP_SENSES = {"고어", "폐어", "인명", "회사명", "제품명", "작품명", "선박명", "캐릭터"}
# 검색에만 쓰는 잘못된 표기
SKIP_FORMS = {"검색한자", "검색가나"}
KANA = re.compile(r"^[ぁ-ゖゝゞァ-ヺー-ヾ]+$")
NOUNS = {"명사", "대명사", "접미명사", "접두명사", "고유명사", "시간명사", "수사"}


def hiragana(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def pos_of(tags):
    for t in tags:
        if t in NOUNS:
            return "noun"
        if "부사" in t:
            return "adverb"
        if "형용사" in t or t in ("명동사형", "연체사"):
            return "adjective"
        if re.search(r"단동사|동사\(|^[상하]2단|^4단|^する|^1단|불규칙|내동사|동사미상", t):
            return "verb"
    return "other"


def meaning_of(text):
    """앞의 풀이 몇 개만 쉼표로 잇는다. 괄호 안의 ;에서는 나누지 않는다."""
    glosses, part = [], ""
    for piece in text.replace("(고어) ", "").split("; "):
        part = f"{part}; {piece}" if part else piece
        if part.count("(") <= part.count(")"):
            glosses.append(part)
            part = ""
    if part:
        glosses.append(part)
    picked = ""
    for g in glosses[:MAX_GLOSSES]:
        longer = f"{picked}, {g}" if picked else g
        if len(longer) > MAX_MEANING:
            break
        picked = longer
    return picked


def senses_of(row):
    """[(뜻, 품사, 주로 가나로 쓰는지)]"""
    out, pos = [], []
    for block in row[5][0]["content"]:
        if block["tag"] == "ol":
            items = [li["content"] for li in block["content"]]
        elif block["tag"] == "div" and block.get("data", {}).get("jako") != "note":
            items = [block["content"]]
        else:
            continue
        for item in items:
            spans = [x for x in item if x.get("data", {}).get("jako") == "tag"]
            tags = {x["content"] for x in spans if "kind" in x["data"]}
            # 품사는 앞의 뜻과 같으면 적혀 있지 않다.
            pos = [x["content"] for x in spans if "kind" not in x["data"]] or pos
            meaning = meaning_of(next(x["content"] for x in item if x.get("lang") == "ko"))
            if meaning and not tags & SKIP_SENSES:
                out.append((meaning, pos_of(pos), USUALLY_KANA in tags))
    return out


def main(zip_path, freq_path, out_dir):
    freq = {}
    for step, words in enumerate(msgpack.load(gzip.open(freq_path), raw=False)[1:]):
        for w in words:
            freq[w] = 999 - min(step, 998)

    entries = collections.OrderedDict()
    with zipfile.ZipFile(zip_path) as z:
        # 원본이 더는 갱신되지 않으면 같은 자료를 계속 넣지 말고 알린다.
        made = datetime.datetime.strptime(json.loads(z.read("index.json"))["revision"][:10], "%Y.%m.%d").date()
        if (datetime.date.today() - made).days > MAX_AGE_DAYS:
            sys.exit(f"jmdict-ko가 {made} 뒤로 갱신되지 않음")
        banks = sorted((n for n in z.namelist() if n.startswith("term_bank_")), key=lambda n: int(re.search(r"\d+", n)[0]))
        for name in banks:
            for row in json.loads(z.read(name)):
                term = unicodedata.normalize("NFKC", row[0])
                reading = hiragana(unicodedata.normalize("NFKC", row[1] or row[0]))
                tags = set(row[7].split())
                if tags & SKIP_FORMS or not KANA.match(reading) or max(len(term), len(reading)) > MAX_TERM:
                    continue
                senses = senses_of(row)
                if not senses:
                    continue
                # 자주 쓰는 말, 빈도, 원래 순서 차례로 앞에 둔다. 드문 표기는 뒤로 미룬다.
                rank = (1000 if "★" in tags else 0) + freq.get(term, 0) - (1000 if row[4] < 0 else 0)
                entries.setdefault(row[6], []).append((term, reading, rank, senses))

    lines, seen = [], set()
    for entry, forms in entries.items():
        for term, reading, rank, senses in forms:
            if (entry, term, reading) in seen:
                continue
            seen.add((entry, term, reading))
            kanji = max((f for f in forms if f[1] == reading and hiragana(f[0]) != reading), key=lambda f: f[2], default=None)
            kana = max((f for f in forms if f[1] == reading and hiragana(f[0]) == reading), key=lambda f: f[2], default=[reading])[0]
            if hiragana(term) == reading and kanji:
                # 첫 뜻을 한자로 쓰는 말은 한자 표기만 남긴다. 가나로 찾아도 읽기로 나온다.
                if not kanji[3][0][2]:
                    continue
                picked = [(m, p, None if uk else kanji[0]) for m, p, uk in kanji[3]]
            else:
                picked = [(m, p, kana if uk and hiragana(term) != reading else None) for m, p, uk in senses]
            body = [{"meaningKo": m, "pos": p, **({"term": t} if t else {})} for m, p, t in picked[:MAX_SENSES]]
            lines.append(json.dumps([entry, rank, term, reading, body], ensure_ascii=False, separators=(",", ":")))

    out = Path(out_dir)
    for old in out.glob("ja-*.jsonl"):
        old.unlink()
    for n in range(0, len(lines), LINES_PER_FILE):
        (out / f"ja-{n // LINES_PER_FILE + 1:02}.jsonl").write_text("\n".join(lines[n : n + LINES_PER_FILE]) + "\n")
    print(f"{len(entries)}항목, {len(lines)}행")


if __name__ == "__main__":
    main(*sys.argv[1:])
