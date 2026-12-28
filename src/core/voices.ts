import { SPEECH_LANG } from "./lang";

/**
 * 고를 수 있는 클라우드 목소리. 첫 번째가 기본이다.
 * 이름은 https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types 에 있다. Chirp3-HD와 Neural2는 만드는 방식이 다르다.
 */
export const CLOUD_VOICES = [
  { id: "Chirp3-HD-Kore", label: "여성 1" },
  { id: "Chirp3-HD-Aoede", label: "여성 2" },
  { id: "Chirp3-HD-Leda", label: "여성 3" },
  { id: "Neural2-B", label: "여성 4" },
  { id: "Chirp3-HD-Charon", label: "남성 1" },
  { id: "Chirp3-HD-Orus", label: "남성 2" },
  { id: "Neural2-C", label: "남성 3" },
  { id: "Neural2-D", label: "남성 4" },
] as const;
export type CloudVoice = (typeof CLOUD_VOICES)[number]["id"];

export const isCloudVoice = (v: unknown): v is CloudVoice => CLOUD_VOICES.some((c) => c.id === v);
export const voiceName = (voice: CloudVoice) => `${SPEECH_LANG}-${voice}`;

/** 목소리를 고를 때 들려주는 말 */
export const VOICE_SAMPLE = "さんぽ。きっぷ。たべる。";
