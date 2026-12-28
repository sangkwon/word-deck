import { AppError } from "@/core/errors";
import { wordAudio } from "@/core/words/audio";
import { uuid } from "@/server/http";
import { signedIn } from "@/server/services";

export const maxDuration = 30;

/** 저장된 단어 음성을 준다. 없으면 한 번 만들어 저장한다. */
export const POST = (_req: Request, { params }: { params: Promise<{ id: string }> }) =>
  signedIn(async (services) => {
    const word = await services.repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    const audio = await wordAudio(word, services);
    // 데모 음성만 WAV다.
    const type = Buffer.from(audio.subarray(0, 4)).toString("latin1") === "RIFF" ? "audio/wav" : "audio/mpeg";
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": type } });
  });
