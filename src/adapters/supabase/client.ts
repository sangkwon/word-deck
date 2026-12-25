import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Supabase 화면에는 /rest/v1/이 붙은 API 주소도 나온다. 어느 쪽을 넣어도 프로젝트 주소만 쓴다. */
export const projectOrigin = (url: string): string => new URL(url.trim()).origin;

/**
 * DB 연결을 만드는 유일한 곳.
 * 로그인을 붙이면 여기서 로그인한 사용자 권한의 연결로 바꾼다.
 */
export const connect = (url: string, secretKey: string): SupabaseClient =>
  createClient(projectOrigin(url), secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** 지금 사용자. 로그인 전에는 항상 null */
export const currentUserId = (): string | null => null;
