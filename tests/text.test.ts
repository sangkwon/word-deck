import { describe, expect, it } from "vitest";
import { detectInputLang, furigana, normalizeInput } from "@/core/text";

describe("입력 언어", () => {
  it.each([["소금", "ko"], ["塩", "study"], ["しお", "study"], ["コーヒー", "study"], ["塩 소금", "ko"], ["salt", "unknown"], ["123", "unknown"]])("%s → %s", (q, lang) =>
    expect(detectInputLang(q)).toBe(lang),
  );
  it("반각 가나를 전각으로 바꾼다", () => expect(normalizeInput(" ｺｰﾋｰ ")).toBe("コーヒー"));
});

describe("한자 위 읽기", () => {
  it.each([
    ["図書館の", "としょかんの", "としょかん"],
    ["静かです。", "しずかです", "しず"],
    ["とても", "とても", ""],
    ["コーヒーを", "こーひーを", ""],
    ["お腹が", "おなかが", "なか"],
    ["買い物", "かいもの", "かいもの"],
  ])("%s", (text, reading, ruby) => expect(furigana(text, reading)).toBe(ruby));
});
