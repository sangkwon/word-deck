import { describe, expect, it } from "vitest";
import { pickVoice } from "@/client/voice";

const voice = (name: string, voiceURI = name, lang = "ja-JP") => ({ name, voiceURI, lang });
const pick = (...voices: ReturnType<typeof voice>[]) => pickVoice(voices, "ja-JP")?.name;

const eddy = voice("Eddy (일본어(일본))", "com.apple.eloquence.ja-JP.Eddy");
const flo = voice("Flo (일본어(일본))");
const kyoko = voice("Kyoko", "com.apple.voice.compact.ja-JP.Kyoko");
const google = voice("Google 日本語");

describe("내장 음성 고르기", () => {
  it("Apple 기기의 기계음 대신 기본 음성을 고른다", () => {
    expect(pick(eddy, flo, kyoko)).toBe("Kyoko");
  });
  it("맥 Chrome에서는 Google 음성을 고른다", () => {
    expect(pick(eddy, flo, kyoko, google)).toBe("Google 日本語");
  });
  it("내려받은 고품질 음성을 기본 음성보다 먼저 고른다", () => {
    expect(pick(kyoko, voice("Kyoko (고품질)", "com.apple.voice.enhanced.ja-JP.Kyoko"))).toBe("Kyoko (고품질)");
  });
  it("우열을 모르는 음성은 기기가 준 순서를 따른다", () => {
    expect(pick(voice("일본어 일본", "a", "ja_JP"), voice("일본어 일본 2", "b", "ja_JP"))).toBe("일본어 일본");
  });
  it("기계음뿐이면 그것이라도 쓰고, 다른 언어는 고르지 않는다", () => {
    expect(pick(eddy)).toBe(eddy.name);
    expect(pick(voice("Samantha", "Samantha", "en-US"))).toBeUndefined();
  });
});
