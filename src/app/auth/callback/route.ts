import { isMinor } from "@/adapters/google/age";
import { goHome, requestAuth, signedInAccount } from "@/server/auth";
import { decline, isSignupBlocked } from "@/server/services";

export const dynamic = "force-dynamic";

/** 확인하지 못하면 로그인은 시키고, 가입 확인을 받을 때 다시 본다. */
const blockedRegion = (req: Request, userId: string) =>
  isSignupBlocked(req, userId).catch((e) => {
    console.error("가입 지역 확인 실패", e);
    return false;
  });

/** Google에서 돌아오는 곳. 받은 코드를 로그인으로 바꾼다. */
export async function GET(req: Request) {
  const auth = await requestAuth();
  if (!auth) return goHome(req, "failed");
  const params = new URL(req.url).searchParams;
  if (params.get("error_code") === "signup_disabled") return goHome(req, "denied");
  // Google 화면에서 취소하고 돌아온 경우. 알릴 문제가 아니다.
  if (params.get("error") === "access_denied" && !params.get("error_code")) return goHome(req);

  const code = params.get("code");
  if (code) {
    const { data, error } = await auth.auth.exchangeCodeForSession(code);
    if (!error) {
      const problem = (await isMinor(data.session.provider_token)) ? "age" : (await blockedRegion(req, data.user.id)) ? "region" : null;
      if (!problem) return goHome(req);
      // 새 계정이면 지운다. 이미 쓰던 계정은 나이가 잘못 나왔을 수 있어 막기만 한다.
      try {
        await decline(data.user.id);
      } catch (e) {
        console.error("막은 계정 정리 실패", e);
      }
      await auth.auth.signOut({ scope: "local" });
      return goHome(req, problem);
    }
    // 설치한 iPhone 앱은 이 주소를 두 번 부를 수 있다. 앞에서 로그인됐으면 그대로 둔다.
    if (await signedInAccount(auth).catch(() => null)) return goHome(req);
    console.error("로그인 실패", error);
  } else {
    console.error("로그인 실패", params.get("error_code") ?? params.get("error"));
  }
  return goHome(req, "failed");
}
