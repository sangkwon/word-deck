import "server-only";
import { AppError } from "@/core/errors";
import { type CloudVoice, isCloudVoice } from "@/core/voices";
import { readJson } from "./http";

/** 요청에서 고른 목소리를 읽는다. */
export async function readVoice(req: Request): Promise<CloudVoice> {
  const { voice } = await readJson(req);
  if (!isCloudVoice(voice)) throw new AppError("invalid_input", "없는 목소리입니다.");
  return voice;
}

/** 단어 음성은 MP3이고, 데모 음성만 WAV다. */
export function wordAudioResponse(audio: Uint8Array): Response {
  const type = Buffer.from(audio.subarray(0, 4)).toString("latin1") === "RIFF" ? "audio/wav" : "audio/mpeg";
  return new Response(new Uint8Array(audio), { headers: { "Content-Type": type } });
}
