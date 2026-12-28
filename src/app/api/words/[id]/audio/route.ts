import { AppError } from "@/core/errors";
import { wordAudio } from "@/core/words/audio";
import { readVoice, wordAudioResponse } from "@/server/audio";
import { uuid } from "@/server/http";
import { signedIn } from "@/server/services";

export const maxDuration = 30;

/** 저장된 단어 음성을 준다. 없으면 한 번 만들어 저장한다. */
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  signedIn(async (services) => {
    const voice = await readVoice(req);
    const word = await services.repo.getWord(uuid((await params).id));
    if (!word) throw new AppError("not_found");
    return wordAudioResponse(await wordAudio(word.reading, voice, services));
  });
