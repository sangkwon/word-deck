import { describe, expect, it } from "vitest";
import { detectInputLang, furigana, normalizeInput, readingFits, rubyParts } from "@/core/text";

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

describe("읽기를 붙일 자리", () => {
  const show = (text: string, reading: string) => rubyParts(text, reading).map((p) => (p.ruby ? `[${p.text}|${p.ruby}]` : p.text)).join("");
  it.each([
    ["図書館の", "としょかんの", "[図書館|としょかん]の"],
    ["毎朝、", "まいあさ", "[毎朝|まいあさ]、"],
    ["お腹が", "おなかが", "お[腹|なか]が"],
    ["静かです。", "しずかです", "[静|しず]かです。"],
    ["買い物", "かいもの", "[買い物|かいもの]"],
    ["コーヒーを", "こーひーを", "コーヒーを"],
    ["。", "", "。"],
  ])("%s", (text, reading, out) => expect(show(text, reading)).toBe(out));
});

describe("글과 읽기가 맞는지", () => {
  it.each([
    ["行きました。", "いきました", true],
    ["行きました。", "いきした", false],
    ["中は", "なかわ", true],
    ["スマホを", "すまほを", true],
    ["3時に", "さんじに", true],
    ["とても", "とても", true],
  ])("%s %s", (text, reading, ok) => expect(readingFits(text, reading)).toBe(ok));
});
