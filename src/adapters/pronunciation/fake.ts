import type { PronunciationAssessor } from "@/core/ports";

/** 개발과 테스트용. 두 번째 조각을 항상 '다시 읽기'로 돌려준다. */
export const fakeAssessor: PronunciationAssessor = {
  assess: async ({ segments }) => ({
    status: "assessed",
    provider: "fake",
    model: "fake",
    segments: segments.map((s, i) => (i === 1 ? { verdict: "retry", issue: "different", heard: s.reading } : { verdict: "ok" })),
  }),
};
