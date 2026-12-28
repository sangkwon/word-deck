import "server-only";
import { AppError, type AppErrorCode } from "@/core/errors";

const STATUS: Record<AppErrorCode, number> = {
  invalid_input: 400,
  bad_audio: 400,
  login_required: 401,
  consent_required: 403,
  recording_consent_required: 403,
  region_blocked: 403,
  not_found: 404,
  duplicate: 409,
  in_progress: 409,
  rate_limited: 429,
  not_configured: 503,
  unavailable: 502,
  db_unavailable: 503,
};
/** 화면에 그대로 보여 줘도 되는 메시지를 담은 오류. 나머지는 코드만 보낸다. */
const PUBLIC: ReadonlySet<AppErrorCode> = new Set(["invalid_input", "bad_audio"]);

/** 라우트 공통 오류 처리 */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof AppError) {
      if (STATUS[e.code] >= 500) console.error(e.code, e.message, e.cause ?? "");
      return Response.json({ code: e.code, message: PUBLIC.has(e.code) ? e.message : undefined }, { status: STATUS[e.code] });
    }
    console.error(e);
    return Response.json({ code: "unavailable" }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError("invalid_input", "요청 형식이 올바르지 않습니다.");
  return body as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function uuid(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new AppError("not_found");
  return value;
}
