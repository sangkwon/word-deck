import { VOICE_SAMPLE } from "@/core/voices";
import { wordAudio } from "@/core/words/audio";
import { readVoice, wordAudioResponse } from "@/server/audio";
import { signedIn } from "@/server/services";

export const maxDuration = 30;

/** 목소리를 고를 때 들려주는 음성 */
export const POST = (req: Request) => signedIn(async (services) => wordAudioResponse(await wordAudio(VOICE_SAMPLE, await readVoice(req), services)));
