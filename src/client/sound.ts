import { SPEECH_LANG } from "@/core/lang";
import { encodeWav } from "@/core/reading/wav";
import { isSample } from "@/core/samples";
import { VOICE_SAMPLE } from "@/core/voices";
import type { Example, Word } from "@/core/types";
import { api } from "./api";
import { getSettings, type WordVoice } from "./settings";
import { pickVoice } from "./voice";

export const SLOW = 0.6;

// Chrome은 음성 목록을 처음 물을 때 빈 목록을 주고 뒤늦게 채운다. 첫 재생부터 고를 수 있게 미리 물어 둔다.
if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();

/** 소리를 틀 때마다 하나씩 는다. 음성을 기다리는 사이 다른 소리를 틀었는지 알 수 있다. */
let turn = 0;

/** 기기 내장 음성으로 읽는다. */
export function speak(text: string, rate = 1) {
  if (typeof speechSynthesis === "undefined") return;
  turn++;
  player?.pause();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LANG;
  u.rate = rate;
  const voice = pickVoice(speechSynthesis.getVoices(), SPEECH_LANG);
  if (voice) u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

let player: HTMLAudioElement | null = null;
let silence = "";

/** iOS는 누른 순간 재생한 플레이어만 나중에 소리를 낼 수 있다. 그래서 누르자마자 무음을 튼다. */
function unlockPlayer(): HTMLAudioElement {
  player ??= new Audio();
  silence ||= URL.createObjectURL(new Blob([encodeWav(new Float32Array(160))], { type: "audio/wav" }));
  player.src = silence;
  void player.play().catch(() => {});
  return player;
}

export type Clip = { url: string; peaks: number[] };
const clips = new Map<string, Promise<Clip>>();

/** 예문 음성을 받아 온다. 실패도 기억해서 이 화면에서는 다시 요청하지 않는다. */
export function loadClip(exampleId: string): Promise<Clip> {
  let clip = clips.get(exampleId);
  if (!clip) {
    clip = api.exampleAudio(exampleId).then(async (blob) => ({ url: URL.createObjectURL(blob), peaks: await peaksOf(await blob.arrayBuffer()) }));
    clips.set(exampleId, clip);
  }
  return clip;
}

const wordClips = new Map<string, Promise<string>>();

/** 클라우드 음성의 주소. 한 번 받은 것은 다시 받지 않는다. 실패도 기억한다. */
function loadCloudClip(key: string, load: () => Promise<Blob>): Promise<string> {
  let url = wordClips.get(key);
  if (!url) {
    url = load().then((blob) => URL.createObjectURL(blob));
    wordClips.set(key, url);
  }
  return url;
}

/** 음성 파일을 받아 튼다. 틀지 못하면 text를 내장 음성으로 읽고 false를 돌려준다. */
async function playFile(load: () => Promise<string>, text: string | null, rate: number): Promise<boolean> {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  const p = unlockPlayer();
  const mine = ++turn;
  try {
    const url = await load();
    // 기다리는 사이 다른 소리를 틀었으면 끼어들지 않는다.
    if (turn !== mine) return true;
    p.src = url;
    p.preservesPitch = true;
    p.playbackRate = rate;
    await p.play();
    return true;
  } catch {
    if (turn === mine && text !== null) speak(text, rate);
    return false;
  }
}

/** 단어를 설정에서 고른 소리로 들려준다. 예시 단어는 저장된 음성이 없어 늘 내장 음성으로 읽는다. */
export function playWord({ id, reading }: Pick<Word, "id" | "reading">) {
  const voice = getSettings().wordVoice;
  if (voice === "device" || isSample(id)) speak(reading);
  else void playFile(() => loadCloudClip(`${voice}\n${reading}`, () => api.wordAudio(id, voice)), reading, 1);
}

/** 소리를 고를 때 들려준다. 클라우드 음성을 내장 음성으로 대신하지 않고, 틀지 못하면 false를 돌려준다. */
export async function playVoiceSample(voice: WordVoice): Promise<boolean> {
  if (voice !== "device") return playFile(() => loadCloudClip(`${voice}\nsample`, () => api.voiceSample(voice)), null, 1);
  speak(VOICE_SAMPLE);
  return true;
}

/** 예문을 들려준다. 음성 파일이 없으면 내장 음성으로 읽고 null을 돌려준다. */
export async function playExample(e: Pick<Example, "id" | "text">, rate = 1): Promise<Clip | null> {
  if (isSample(e.id)) {
    speak(e.text, rate);
    return null;
  }
  const played = await playFile(async () => (await loadClip(e.id)).url, e.text, rate);
  return played ? loadClip(e.id) : null;
}

export const BARS = 64;

export const decode = (data: ArrayBuffer, rate: number): Promise<AudioBuffer> => new OfflineAudioContext(1, 1, rate).decodeAudioData(data);

/** 파형 막대 높이 (0~1) */
export function peaksFrom(samples: Float32Array): number[] {
  const size = Math.max(1, Math.floor(samples.length / BARS));
  const raw = Array.from({ length: BARS }, (_, i) => {
    let max = 0;
    for (let j = i * size; j < Math.min(samples.length, (i + 1) * size); j++) max = Math.max(max, Math.abs(samples[j]));
    return max;
  });
  const top = Math.max(...raw, 0.01);
  return raw.map((v) => v / top);
}
const peaksOf = async (data: ArrayBuffer) => peaksFrom((await decode(data, 24_000)).getChannelData(0));
