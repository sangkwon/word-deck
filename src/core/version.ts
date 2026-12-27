/**
 * 배포에 담긴 PR 번호로 만든 버전. 알 수 없으면(로컬 실행 등) null.
 * 미리보기 배포는 Vercel이 PR 번호를 주고, 운영 배포는 GitHub의 병합 커밋 제목에서 읽는다.
 */
export function deployVersion(env: Record<string, string | undefined>): string | null {
  const title = env.VERCEL_GIT_COMMIT_MESSAGE?.split("\n")[0] ?? "";
  const number = env.VERCEL_GIT_PULL_REQUEST_ID || title.match(/^Merge pull request #(\d+) /)?.[1] || title.match(/\(#(\d+)\)$/)?.[1];
  return number ? `v${number}` : null;
}
