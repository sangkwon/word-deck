import { AppError } from "@/core/errors";
import { SPEECH_LANG } from "@/core/lang";
import { checkWav, MAX_WAV_BYTES } from "@/core/reading/wav";
import { uuid } from "@/server/http";
import { signedIn } from "@/server/services";

export const maxDuration = 60;

/** 녹음을 평가한다. 녹음 자체는 저장하지 않는다. */
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  signedIn(async ({ repo, usage, assessor, recording }) => {
    const id = uuid((await params).id);
    if (!recording) throw new AppError("recording_consent_required");
    if (!assessor) throw new AppError("not_configured");
    if (Number(req.headers.get("content-length")) > MAX_WAV_BYTES) throw new AppError("bad_audio", "녹음이 너무 깁니다.");
    const audio = new Uint8Array(await req.arrayBuffer());
    checkWav(audio);
    const example = await repo.getExample(id);
    if (!example) throw new AppError("not_found");
    await usage.consume("pronunciation");
    const result = await assessor.assess({ audio, lang: SPEECH_LANG, segments: example.segments });
    if (result.status === "assessed") await repo.addReadingAttempt(id, result).catch((e) => console.error("기록 저장 실패", e));
    return Response.json(result);
  });
