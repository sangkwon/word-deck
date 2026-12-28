import { AppError } from "../errors";
import type { Repository, UsageMeter, WordSpeech } from "../ports";
import type { Word } from "../types";

type Deps = {
  repo: Pick<Repository, "loadWordAudio" | "saveWordAudio">;
  usage: UsageMeter;
  wordSpeech: WordSpeech | null;
};

/** 단어를 읽는 음성. 저장된 것이 없으면 한 번 만들어 저장한다. 읽기나 목소리가 바뀌면 새로 만든다. */
export async function wordAudio(word: Pick<Word, "id" | "reading">, { repo, usage, wordSpeech }: Deps): Promise<Uint8Array> {
  if (!wordSpeech) throw new AppError("not_configured");
  const version = `${wordSpeech.voice}\n${word.reading}`;
  const saved = await repo.loadWordAudio(word.id, version);
  if (saved) return saved;
  await usage.consume("google_tts");
  const audio = await wordSpeech.synthesize(word.reading);
  // 저장에 실패해도 만든 음성은 들려준다.
  await repo.saveWordAudio(word.id, version, audio).catch((e) => console.error("음성 저장 실패", e));
  return audio;
}
