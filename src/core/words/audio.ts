import { AppError } from "../errors";
import type { Repository, UsageMeter, WordSpeech } from "../ports";
import type { CloudVoice } from "../voices";

type Deps = {
  repo: Pick<Repository, "loadWordAudio" | "saveWordAudio">;
  usage: UsageMeter;
  wordSpeech: WordSpeech | null;
};

/** 읽기를 그 목소리로 읽은 음성. 저장된 것이 없으면 한 번 만들어 저장하고, 모든 사용자가 함께 쓴다. */
export async function wordAudio(reading: string, voice: CloudVoice, { repo, usage, wordSpeech }: Deps): Promise<Uint8Array> {
  if (!wordSpeech) throw new AppError("not_configured");
  const saved = await repo.loadWordAudio(reading, voice);
  if (saved) return saved;
  await usage.consume("google_tts");
  const audio = await wordSpeech.synthesize(reading, voice);
  // 저장에 실패해도 만든 음성은 들려준다.
  await repo.saveWordAudio(reading, voice, audio).catch((e) => console.error("음성 저장 실패", e));
  return audio;
}
