import "server-only";

/** 로그인할 때 더 받는 권한. 18세 미만, 18~20세, 21세 이상 중 하나만 알 수 있고 생년월일은 알 수 없다. */
export const AGE_SCOPE = "https://www.googleapis.com/auth/profile.agerange.read";

/**
 * Google 계정이 18세 미만인지 묻는다. 권한을 주지 않았거나, 값이 없거나, Google이 답하지 않으면 null이다.
 * 그때는 가입 확인에서 본인이 체크한 것으로 받는다. 결과는 저장하지 않는다.
 */
export async function isMinor(accessToken: string | null | undefined): Promise<boolean | null> {
  if (!accessToken) {
    console.error("연령대 확인 실패", "토큰 없음");
    return null;
  }
  try {
    const res = await fetch("https://people.googleapis.com/v1/people/me?personFields=ageRanges", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.error("연령대 확인 실패", res.status);
      return null;
    }
    const { ageRanges } = (await res.json()) as { ageRanges?: { ageRange?: string }[] };
    const known = (ageRanges ?? []).map((a) => a.ageRange).filter((a) => a && a !== "AGE_RANGE_UNSPECIFIED");
    // 읽혔는지만 남긴다. 연령대와 계정은 기록하지 않는다.
    console.info(known.length ? "연령대 확인됨" : "연령대 값 없음");
    return known.length ? known.includes("LESS_THAN_EIGHTEEN") : null;
  } catch (e) {
    console.error("연령대 확인 실패", e instanceof Error ? e.name : "");
    return null;
  }
}
