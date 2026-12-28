import { describe, expect, it } from "vitest";
import { memoryRepository } from "@/adapters/demo";
import { AppError } from "@/core/errors";
import { kanaToHangul, pronunciationOf } from "@/core/pronunciation-ko";
import { createMemo, withHangul } from "@/core/words/memo";
import { MAX_MEMO, parseNotes } from "@/core/words/validate";

describe("한글 발음", () => {
  it.each([
    ["会います", "あいます", "아이마스"],
    ["改札口", "かいさつぐち", "카이사츠구치"],
    ["腕時計", "うでどけい", "우데도케-"],
    ["旅行", "りょこう", "료코-"],
    ["病院", "びょういん", "뵤-인"],
    ["美容院", "びよういん", "비요-인"],
    ["観光客", "かんこうきゃく", "칸코-캬쿠"],
    ["空港", "くうこう", "쿠-코-"],
    ["飛行機", "ひこうき", "히코-키"],
    ["多分", "たぶん", "타분"],
    ["しょっぱい", "しょっぱい", "숍파이"],
    ["使う", "つかう", "츠카우"],
    ["使用する", "しようする", "시요-스루"],
    ["広い", "ひろい", "히로이"],
    ["家族", "かぞく", "카조쿠"],
    ["兄弟姉妹", "きょうだいしまい", "쿄-다이시마이"],
    ["動物園", "どうぶつえん", "도-부츠엔"],
    ["美術館", "びじゅつかん", "비쥬츠칸"],
    ["豆腐", "とうふ", "토-후"],
    ["俳優", "はいゆう", "하이유-"],
  ])("%s %s → %s", (term, reading, hangul) => expect(kanaToHangul(reading, term)).toBe(hangul));

  it("동사 끝의 う는 늘이지 않는다", () => {
    expect(kanaToHangul("おもう", "思う")).toBe("오모우");
    expect(kanaToHangul("すう", "吸う")).toBe("스우");
    expect(kanaToHangul("ありがとう")).toBe("아리가토-");
  });
  it("っ는 뒤 소리에 맞는 받침이 된다", () => {
    expect(kanaToHangul("がっこう")).toBe("각코-");
    expect(kanaToHangul("いっしょに")).toBe("잇쇼니");
    expect(kanaToHangul("きって")).toBe("킷테");
  });
  it("가타카나와 긴소리표를 읽는다", () => {
    expect(kanaToHangul("コーヒー")).toBe("코-히-");
    expect(kanaToHangul("パーティー")).toBe("파-티-");
    expect(kanaToHangul("おおい")).toBe("오-이");
    expect(kanaToHangul("こんにちは")).toBe("콘니치와");
  });
  it("가나가 아니면 비운다", () => expect(kanaToHangul("塩")).toBe(""));
  it("직접 고친 발음이 먼저다", () => {
    const w = { term: "切符", reading: "きっぷ" };
    expect(pronunciationOf({ ...w, pronunciationKo: "" })).toBe("킵푸");
    expect(pronunciationOf({ ...w, pronunciationKo: "킷푸" })).toBe("킷푸");
  });
});

describe("메모", () => {
  it("일본어 읽기에 한글 발음을 붙인다", () => {
    expect(withHangul("비슷한 말: 旅 (たび), 감성적인 표현")).toBe("비슷한 말: 旅 (たび, 타비), 감성적인 표현");
    expect(withHangul("구분: また (また) = 또, 다시")).toBe("구분: また (마타) = 또, 다시");
    expect(withHangul("기본형: 思う（おもう）")).toBe("기본형: 思う (おもう, 오모우)");
    expect(withHangul("맛이 짜다 (소금)")).toBe("맛이 짜다 (소금)");
  });

  const setup = async (memo = "") => {
    const repo = memoryRepository();
    const word = await repo.addWord({ term: "病院", reading: "びょういん", meaningKo: "병원", pos: "noun", senses: [{ meaningKo: "병원", pos: "noun" }], source: "manual" });
    if (memo) await repo.editWord(word.id, { ...word, memo }, false);
    return { repo, word: (await repo.getWord(word.id))! };
  };
  const usage = { consume: async () => {} };
  const generator = (makeMemo: () => Promise<string>) => ({ findWords: async () => [], makeExamples: async () => [], makeMemo });

  it("빈 메모를 채워 저장한다", async () => {
    const { repo, word } = await setup();
    const made = await createMemo(word, { repo, usage, generator: generator(async () => "구분: 美容院 (びよういん) = 미용실") });
    expect(made).toBe("구분: 美容院 (びよういん, 비요-인) = 미용실");
    expect((await repo.getWord(word.id))?.memo).toBe(made);
  });
  it("만드는 사이에 직접 적은 메모를 덮어쓰지 않는다", async () => {
    const { repo, word } = await setup();
    const before = { ...word };
    const makeMemo = async () => {
      await repo.editWord(word.id, { ...word, memo: "직접 적음" }, false);
      return "자동";
    };
    expect(await createMemo(before, { repo, usage, generator: generator(makeMemo) })).toBe("직접 적음");
  });
  it("고친 내용의 형식을 확인한다", () => {
    expect(parseNotes({ pronunciationKo: " 킷푸 ", memo: "한 줄\n두 줄 " })).toEqual({ pronunciationKo: "킷푸", memo: "한 줄\n두 줄" });
    expect(() => parseNotes({ memo: "발음 없음" })).toThrow(AppError);
    expect(() => parseNotes({ pronunciationKo: "", memo: "가".repeat(MAX_MEMO + 1) })).toThrow(AppError);
  });
});
