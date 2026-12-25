import { AppError } from "@/core/errors";
import { handle, uuid } from "@/server/http";
import { services } from "@/server/services";

export const maxDuration = 60;

/** 저장된 예문 음성을 준다. 없으면 한 번 만들어 저장한다. */
export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => {
    const id = uuid((await params).id);
    const { repo, usage, speech } = services();
    let wav = await repo.loadAudio(id);
    if (!wav) {
      const example = await repo.getExample(id);
      if (!example) throw new AppError("not_found");
      if (!speech) throw new AppError("not_configured");
      await usage.consume("gemini_tts");
      wav = await speech.synthesize(example.text);
      // 저장에 실패해도 만든 음성은 들려준다.
      await repo.saveAudio(id, wav).catch((e) => console.error("음성 저장 실패", e));
    }
    return new Response(new Uint8Array(wav), { headers: { "Content-Type": "audio/wav" } });
  });
