import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * DB 연결을 만드는 유일한 곳.
 * 로그인을 붙이면 여기서 로그인한 사용자 권한의 연결로 바꾼다.
 */
export const connect = (url: string, secretKey: string): SupabaseClient =>
  createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** 지금 사용자. 로그인 전에는 항상 null */
export const currentUserId = (): string | null => null;
