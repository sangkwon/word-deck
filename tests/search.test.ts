import { describe, expect, it } from "vitest";
import { searchWords } from "@/core/words/search";
import type { Word } from "@/core/types";

const word = (term: string, reading: string, meaningKo: string) => ({ term, reading, meaningKo, senses: meaningKo.split(" / ").map((meaningKo) => ({ meaningKo, pos: "other" })) }) as Word;
const words = [
  word("塩", "しお", "소금"),
  word("コーヒー", "コーヒー", "커피"),
  word("林檎", "りんご", "사과"),
  word("梨", "なし", "배 (과일)"),
  word("鶏", "にわとり", "닭"),
  word("学校", "がっこう", "학교"),
  word("あまり", "あまり", "별로 / 너무"),
];

describe("단어장에서 찾기", () => {
  it.each([
    ["뜻", "소금", ["塩"]],
    ["뜻의 일부", "과", ["林檎", "梨"]],
    ["두 번째 뜻", "너무", ["あまり"]],
    ["표기", "塩", ["塩"]],
    ["표기의 일부", "校", ["学校"]],
    ["읽기", "しお", ["塩"]],
    ["가타카나로 친 읽기", "シオ", ["塩"]],
    ["히라가나로 친 외래어", "こーひー", ["コーヒー"]],
    ["반각 가나", "ｺｰﾋｰ", ["コーヒー"]],
    ["띄어쓰기 차이", " 배(과일) ", ["梨"]],
    ["치는 중인 받침", "속", ["塩"]],
    ["치는 중인 겹모음", "사고", ["林檎"]],
    ["치는 중인 겹받침", "달", ["鶏"]],
    ["탁음은 구별", "かっこう", []],
    ["없는 말", "바다", []],
  ])("%s: %s", (_, query, terms) => expect(searchWords(words, query).map((w) => w.term)).toEqual(terms));

  it("빈칸이면 전부 보여 준다", () => expect(searchWords(words, "  ")).toEqual(words));
});
