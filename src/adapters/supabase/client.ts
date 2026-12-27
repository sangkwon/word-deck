import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Supabase 화면에는 /rest/v1/이 붙은 API 주소도 나온다. 어느 쪽을 넣어도 프로젝트 주소만 쓴다. */
export const projectOrigin = (url: string): string => new URL(url.trim()).origin;

/**
 * DB 연결을 만드는 유일한 곳. 비밀 키라서 모든 행에 닿는다.
 * 누구의 행인지는 repository가 사용자 id로 거른다.
 */
export const connect = (url: string, secretKey: string): SupabaseClient =>
  createClient(projectOrigin(url), secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
