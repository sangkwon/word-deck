import { encodeWav, MAX_SECONDS, WAV_RATE } from "@/core/reading/wav";
import { decode, peaksFrom } from "../sound";

export type Recording = { wav: Uint8Array<ArrayBuffer>; peaks: number[] };
export type Recorder = { stop: () => void; cancel: () => void; result: Promise<Recording> };

export function micMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "마이크 사용을 허용해 주세요. 브라우저나 휴대폰 설정에서 바꿀 수 있습니다.";
  if (name === "NotFoundError") return "연결된 마이크를 찾지 못했습니다.";
  return "녹음하지 못했습니다. 다시 해 주세요.";
}

/** 녹음해서 16kHz 모노 WAV로 바꾼다. 브라우저마다 다른 녹음 형식은 여기서 흡수한다. */
export async function startRecording(): Promise<Recorder> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  const media = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  let cancelled = false;

  const result = new Promise<Recording>((resolve, reject) => {
    media.ondataavailable = (e) => chunks.push(e.data);
    media.onerror = () => reject(new Error("recorder"));
    media.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      if (cancelled) return;
      try {
        const audio = await decode(await new Blob(chunks, { type: media.mimeType }).arrayBuffer(), WAV_RATE);
        const samples = audio.getChannelData(0).slice(0, WAV_RATE * MAX_SECONDS);
        resolve({ wav: encodeWav(samples), peaks: peaksFrom(samples) });
      } catch (e) {
        reject(e);
      }
    };
  });
  const stop = () => {
    if (media.state !== "inactive") media.stop();
  };
  const timer = setTimeout(stop, MAX_SECONDS * 1000);
  media.start();
  return { stop, result, cancel: () => ((cancelled = true), stop()) };
}
