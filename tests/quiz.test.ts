import { describe, expect, it } from "vitest";
import { makeBlankQuiz, makeWordQuiz } from "@/core/quiz/quiz";
import type { Example, Pos, Word } from "@/core/types";

const example = (term: string, isBaseForm = true): Example => ({ id: term, text: term, meaningKo: "", segments: [], targetStart: 0, targetEnd: term.length, isBaseForm, hasAudio: false });
const word = (term: string, reading: string, meaningKo: string, pos: Pos = "noun", examples = [example(term)]): Word => ({
  id: term, lang: "ja", term, reading, meaningKo, pos, source: "manual", examplesStatus: "ready", hidden: false, createdAt: "", examples,
});
const WORDS = [
  word("橋", "はし", "다리"), word("箸", "はし", "젓가락"), word("足", "あし", "다리"), word("猫", "ねこ", "고양이"),
  word("雨", "あめ", "비"), word("本", "ほん", "책"), word("忘れる", "わすれる", "잊다", "verb", [example("忘れ", false)]),
];
// 섞는 순서에 기대지 않게 여러 번 돌린다.
const many = <T,>(f: () => T) => Array.from({ length: 200 }, f);

describe("퀴즈 출제", () => {
  it("보기는 넷이고 정답은 하나뿐이다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "text")))
      for (const { word, options } of quiz) {
        expect(options).toContain(word);
        expect(new Set(options.map((o) => o.meaningKo)).size).toBe(4);
      }
  });
  it("소리 문제에는 소리가 같은 단어를 함께 내지 않는다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "sound")))
      for (const { word, options } of quiz) expect(options.filter((o) => o.reading === word.reading)).toEqual([word]);
  });
  it("오답은 같은 품사를 먼저 고른다", () => {
    for (const quiz of many(() => makeWordQuiz(WORDS, "text")))
      for (const { word, options } of quiz) if (word.pos === "noun") expect(options.every((o) => o.pos === "noun")).toBe(true);
  });
  it("빈칸 채우기는 기본형 예문만 낸다", () => {
    for (const quiz of many(() => makeBlankQuiz(WORDS))) {
      expect(quiz).toHaveLength(6);
      expect(quiz.every((q) => q.example.isBaseForm)).toBe(true);
    }
  });
  it("감춘 단어는 보기로만 쓴다", () => {
    const [hidden, ...rest] = WORDS.slice(3).map((w, i) => ({ ...w, hidden: i === 0 }));
    for (const quiz of many(() => makeWordQuiz([hidden, ...rest], "text"))) {
      expect(quiz.map((q) => q.word)).not.toContain(hidden);
      expect(quiz).toHaveLength(3);
    }
  });
  it("단어가 모자라면 문제를 내지 않는다", () => expect(makeWordQuiz(WORDS.slice(0, 3), "text")).toEqual([]));
});
