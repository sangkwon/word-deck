import { describe, expect, it } from "vitest";
import { deployVersion } from "@/core/version";

describe("deployVersion", () => {
  it("운영 배포는 병합 커밋 제목에서 PR 번호를 읽는다", () => {
    expect(deployVersion({ VERCEL_GIT_PULL_REQUEST_ID: "", VERCEL_GIT_COMMIT_MESSAGE: "Merge pull request #15 from a/b\n\n고침 (#3)" })).toBe("v15");
    expect(deployVersion({ VERCEL_GIT_COMMIT_MESSAGE: "검색 고치기 (#16)\n\n본문" })).toBe("v16");
  });

  it("미리보기 배포는 Vercel이 준 PR 번호를 쓴다", () => {
    expect(deployVersion({ VERCEL_GIT_PULL_REQUEST_ID: "16", VERCEL_GIT_COMMIT_MESSAGE: "검색 고치기" })).toBe("v16");
  });

  it("번호를 알 수 없으면 null", () => {
    expect(deployVersion({})).toBeNull();
    expect(deployVersion({ VERCEL_GIT_COMMIT_MESSAGE: "#3 버그 고치기" })).toBeNull();
  });
});
