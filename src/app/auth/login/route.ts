import { AGE_SCOPE } from "@/adapters/google/age";
import { goHome, requestAuth } from "@/server/auth";

export const dynamic = "force-dynamic";

/** Google 로그인 화면으로 보낸다. */
export async function GET(req: Request) {
  const auth = await requestAuth();
  if (!auth) return goHome(req, "failed");
  const { data, error } = await auth.auth.signInWithOAuth({
    provider: "google",
    // 여러 계정을 쓰는 사람이 고를 수 있게 한다.
    options: { scopes: AGE_SCOPE, redirectTo: new URL("/auth/callback", req.url).href, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) {
    console.error("로그인 시작 실패", error);
    return goHome(req, "failed");
  }
  return new Response(null, { status: 303, headers: { Location: data.url, "Cache-Control": "private, no-store" } });
}
