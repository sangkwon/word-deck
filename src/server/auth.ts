import "server-only";
import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connectAuth } from "@/adapters/supabase/auth";
import { AppError } from "@/core/errors";
import type { Account } from "@/core/types";

/** 이 요청의 로그인 연결. 로그인을 설정하지 않았으면 null */
export async function requestAuth(): Promise<SupabaseClient | null> {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, WORD_DECK_DEMO, VERCEL } = process.env;
  if (WORD_DECK_DEMO === "1" || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  const store = await cookies();
  return connectAuth(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      getAll: () => store.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
    VERCEL === "1",
  );
}

/** 로그인한 계정. 토큰의 서명과 기한을 확인하고, 기한이 다 됐으면 새로 받는다. */
export async function signedInAccount(auth: SupabaseClient): Promise<Account | null> {
  const { data, error } = await auth.auth.getClaims();
  // 잠깐 연결이 안 된 것을 로그아웃으로 보지 않는다.
  if (error && isAuthRetryableFetchError(error)) throw new AppError("unavailable", error.message, { cause: error });
  if (error || !data) return null;
  const { sub, email } = data.claims;
  return { id: sub, email: email ?? "" };
}

/** 로그인 결과를 첫 화면에 알리며 돌려보낸다. 쿠키가 담기므로 저장하지 못하게 한다. */
export const goHome = (req: Request, problem?: "denied" | "failed" | "age" | "region") =>
  new Response(null, {
    status: 303,
    headers: { Location: new URL(problem ? `/?login=${problem}` : "/", req.url).href, "Cache-Control": "private, no-store" },
  });
