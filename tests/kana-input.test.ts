import { describe, expect, it } from "vitest";
import { finishKana, markLastKana, romajiToKana, settledKana } from "@/core/kana-input";

/** 한 글자씩 치면서 그때그때 바꾼 결과 */
const type = (keys: string) => [...keys].reduce((text, key) => romajiToKana(text + key), "");

describe("로마자를 가나로", () => {
  it.each([
    ["shio", "しお"], ["sio", "しお"], ["sanpo", "さんぽ"], ["shimbun", "しんぶn"], ["kippu", "きっぷ"], ["matcha", "まっちゃ"],
    ["toukyou", "とうきょう"], ["ryokou", "りょこう"], ["jisho", "じしょ"], ["zyuu", "じゅう"], ["tsuzuki", "つずき"], ["tuduki", "つづき"],
    ["konnichiha", "こんにちは"], ["onna", "おんな"], ["kinen", "きねn"], ["kin'en", "きんえn"], ["kin en", "きんえn"], ["ko-hi-", "こーひー"],
    ["fairu", "ふぁいる"], ["pa-thi-", "ぱーてぃー"], ["xtu", "っ"], ["wo", "を"], ["Shio", "しお"], ["TV", "TV"], ["NHK", "NHK"], ["MBA", "MBA"], ["A형", "A형"], ["sh", "sh"], ["산책", "산책"], ["塩", "塩"],
  ])("%s → %s", (keys, kana) => {
    expect(type(keys)).toBe(kana);
    expect(romajiToKana(keys)).toBe(kana);
  });
  it.each([["hon", "ほん"], ["honn", "ほん"], ["ほn", "ほん"], ["shio", "しお"], ["산책", "산책"], ["", ""]])("다 친 %s → %s", (s, kana) => expect(finishKana(s)).toBe(kana));
  it("거를 때는 치는 중인 로마자를 뺀다", () => {
    expect(settledKana("しn")).toBe("し");
    expect(settledKana("TV")).toBe("TV");
  });
});

describe("글자판의 탁점과 작은 글자", () => {
  it.each([
    ["か", "゛", "が"], ["が", "゛", "か"], ["は", "゜", "ぱ"], ["ば", "゜", "ぱ"], ["か", "゜", "か"], ["あ", "゛", "あ"],
    ["きや", "小", "きゃ"], ["きゃ", "小", "きや"], ["つ", "小", "っ"], ["か", "小", "か"], ["", "゛", ""], ["", "小", ""], ["배", "゛", "배"],
  ] as const)("%s + %s → %s", (text, mark, out) => expect(markLastKana(text, mark)).toBe(out));
});
