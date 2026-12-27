import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { projectOrigin } from "./client";

/**
 * 로그인 연결. 요청마다 새로 만든다. 여러 요청이 같이 쓰면 다른 사람의 로그인이 섞인다.
 * 토큰은 서버만 읽으므로 HttpOnly 쿠키에 둔다. JavaScript로 만든 쿠키와 달리 Safari가 7일 만에 지우지 않는다.
 */
export const connectAuth = (url: string, publishableKey: string, cookies: CookieMethodsServer, secure: boolean): SupabaseClient =>
  createServerClient(projectOrigin(url), publishableKey, { cookies, cookieOptions: { httpOnly: true, secure, sameSite: "lax" } });
