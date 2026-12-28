import { normalizeInput, toHiragana } from "../text";
import type { Word } from "../types";

// 받침과 겹모음을 키보드로 치는 낱자로 푼다.
const TYPED: Record<string, string> = Object.fromEntries(
  (
    "ᆨᄀ ᆩᄁ ᆪᄀᄉ ᆫᄂ ᆬᄂᄌ ᆭᄂᄒ ᆮᄃ ᆯᄅ ᆰᄅᄀ ᆱᄅᄆ ᆲᄅᄇ ᆳᄅᄉ ᆴᄅᄐ ᆵᄅᄑ ᆶᄅᄒ ᆷᄆ ᆸᄇ ᆹᄇᄉ ᆺᄉ ᆻᄊ ᆼᄋ ᆽᄌ ᆾᄎ ᆿᄏ ᇀᄐ ᇁᄑ ᇂᄒ " +
    "ᅪᅩᅡ ᅫᅩᅢ ᅬᅩᅵ ᅯᅮᅥ ᅰᅮᅦ ᅱᅮᅵ ᅴᅳᅵ"
  )
    .split(" ")
    .map((s) => [s[0], s.slice(1)]),
);

/**
 * 견주기 좋은 꼴로 바꾼다. 띄어쓰기, 대소문자, 가타카나와 히라가나를 가리지 않는다.
 * 한글은 낱자로 풀어서, 소금을 치는 도중의 '속'으로도 소금을 찾는다.
 */
const searchKey = (s: string) =>
  toHiragana(normalizeInput(s))
    .toLowerCase()
    .replace(/\s/g, "")
    .replace(/[가-힣]/g, (c) => c.normalize("NFD"))
    .replace(/[\u1161-\u11ff]/g, (c) => TYPED[c] ?? c);

/** 표기, 읽기, 모든 뜻 가운데 하나에 찾는 말이 들어 있는 단어. 찾는 말이 비면 전부 */
export function searchWords(words: Word[], query: string): Word[] {
  const key = searchKey(query);
  if (!key) return words;
  return words.filter((w) => [w.term, w.reading, ...w.senses.flatMap((s) => [s.meaningKo, s.term ?? ""])].some((s) => searchKey(s).includes(key)));
}
