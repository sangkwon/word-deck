import { describe, expect, it } from "vitest";
import { compareReading } from "@/core/reading/compare";
import { checkWav, encodeWav, padWav } from "@/core/reading/wav";

const LIBRARY = [
  { text: "図書館の", reading: "としょかんの" },
  { text: "中は", reading: "なかは" },
  { text: "とても", reading: "とても" },
  { text: "静かです。", reading: "しずかです" },
];
const verdicts = (reading: string, text = "") => compareReading(LIBRARY, { reading, text }).map((s) => s.issue ?? s.verdict);

describe("따라 읽기 비교", () => {
  it("똑같이 읽으면 모두 통과", () => expect(verdicts("としょかんのなかはとてもしずかです")).toEqual(["ok", "ok", "ok", "ok"]));
  it("조사 は를 わ로 적어도 통과", () => expect(verdicts("としょかんのなかわとてもしずかです")).toEqual(["ok", "ok", "ok", "ok"]));
  it("가타카나와 구두점은 무시", () => expect(verdicts("トショカンノ、ナカハ とてもしずかです。")).toEqual(["ok", "ok", "ok", "ok"]));
  it("한 글자 틀리면 그 조각만 표시하고 들린 소리를 준다", () => {
    const r = compareReading(LIBRARY, { reading: "としょがんのなかはとてもしずかです", text: "図書館の中はとても静かです" });
    expect(r.map((s) => s.verdict)).toEqual(["retry", "ok", "ok", "ok"]);
    expect(r[0].heard).toBe("としょがんの");
  });
  it("빠뜨린 조각", () => expect(verdicts("としょかんのなかはしずかです")).toEqual(["ok", "ok", "omitted", "ok"]));
  it("조각 안에 소리를 더 넣으면 다시 읽기", () => expect(verdicts("としょうかんのなかはとてもしずかです")[0]).toBe("different"));

  it("장음 표기 차이는 같은 소리, 길이 차이는 다른 소리", () => {
    const aunt = [{ text: "おばあさん", reading: "おばあさん" }];
    const station = [{ text: "東京", reading: "とうきょう" }];
    expect(compareReading(station, { reading: "とおきょお", text: "" })[0].verdict).toBe("ok");
    expect(compareReading(station, { reading: "トーキョー", text: "" })[0].verdict).toBe("ok");
    expect(compareReading(aunt, { reading: "おばさん", text: "おばさん" })[0].verdict).toBe("retry");
  });

  it("읽기가 여럿인 한자는 표기가 같으면 통과하지만, 조금 틀린 발음은 숨기지 않는다", () => {
    const tomorrow = [{ text: "明日", reading: "あした" }];
    expect(compareReading(tomorrow, { reading: "あす", text: "明日" })[0].verdict).toBe("ok");
    expect(compareReading(tomorrow, { reading: "あす", text: "あす" })[0].verdict).toBe("retry");
    expect(compareReading([{ text: "散歩", reading: "さんぽ" }], { reading: "さんぼ", text: "散歩" })[0].verdict).toBe("retry");
  });
  it("전혀 다른 말이면 통과시키지 않는다", () => expect(verdicts("おはようございます", "おはようございます")).not.toContain("ok"));
});

describe("WAV", () => {
  it("만든 파일을 그대로 확인한다", () => expect(checkWav(encodeWav(new Float32Array(16_000)))).toBe(1));
  it("앞뒤에 무음을 붙여도 소리는 그대로다", () => {
    const wav = encodeWav(new Float32Array(16_000).fill(0.5));
    const padded = padWav(wav, 0.4);
    expect(checkWav(padded)).toBeCloseTo(1.8);
    expect(new DataView(padded.buffer).getUint32(40, true)).toBe(padded.length - 44);
    expect(padded.subarray(44, 44 + 12_800).every((b) => b === 0)).toBe(true);
    expect(padded.slice(44 + 12_800, -12_800)).toEqual(wav.slice(44));
  });
  it("다른 형식과 긴 녹음은 거절한다", () => {
    expect(() => checkWav(new Uint8Array(100))).toThrow();
    expect(() => checkWav(encodeWav(new Float32Array(100), 44_100))).toThrow();
    expect(() => checkWav(encodeWav(new Float32Array(16_000 * 22)))).toThrow();
  });
});
