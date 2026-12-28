import { SPEECH_LANG } from "./lang";

/** 고를 수 있는 클라우드 목소리. 이름은 https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types 에 있다. 단어는 Chirp3-HD보다 Neural2가 자연스럽게 읽었다. */
export const CLOUD_VOICES = ["Neural2-B", "Neural2-C"] as const;
export type CloudVoice = (typeof CLOUD_VOICES)[number];

export const isCloudVoice = (v: unknown): v is CloudVoice => CLOUD_VOICES.some((c) => c === v);
export const voiceName = (voice: CloudVoice) => `${SPEECH_LANG}-${voice}`;

/** 목소리를 고를 때 들려주는 말 */
export const VOICE_SAMPLE = "さんぽ。きっぷ。たべる。";
