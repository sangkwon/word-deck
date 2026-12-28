export type AppErrorCode =
  | "invalid_input"
  | "login_required"
  | "consent_required"
  | "recording_consent_required"
  | "region_blocked"
  | "not_found"
  | "duplicate"
  | "in_progress"
  | "not_configured"
  | "rate_limited"
  | "unavailable"
  | "db_unavailable"
  | "bad_audio";

/** 외부 서비스의 오류를 앱 공통 오류로 바꿔 던질 때 쓴다. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string = code,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AppError";
  }
}
