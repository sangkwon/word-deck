import { CONSENT_VERSION } from "@/core/consent";
import { AppError } from "@/core/errors";
import { handle, readJson } from "@/server/http";
import { requireAccount, setRecordingConsent } from "@/server/services";

/** 따라 읽기 녹음을 Google로 보내는 데 동의하거나(on: true), 동의를 거둔다. */
export const PUT = (req: Request) =>
  handle(async () => {
    const { id } = await requireAccount();
    const { on, version } = await readJson(req);
    if (typeof on !== "boolean" || (on && version !== CONSENT_VERSION)) throw new AppError("invalid_input", "내용이 바뀌었습니다. 화면을 새로 고쳐 주세요.");
    await setRecordingConsent(id, on);
    return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  });
