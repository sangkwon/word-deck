import { AppError } from "../errors";

export const WAV_RATE = 16_000;
export const MAX_SECONDS = 20;
export const MAX_WAV_BYTES = 44 + WAV_RATE * 2 * (MAX_SECONDS + 1);

/** 16kHz 모노 16bit WAV인지 확인하고 길이(초)를 돌려준다. */
export function checkWav(bytes: Uint8Array): number {
  const bad = () => new AppError("bad_audio", "녹음 형식을 읽지 못했습니다.");
  if (bytes.length < 44 || bytes.length > MAX_WAV_BYTES) throw bad();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE" || tag(12) !== "fmt " || tag(36) !== "data") throw bad();
  const pcm = v.getUint16(20, true) === 1;
  const mono = v.getUint16(22, true) === 1;
  if (!pcm || !mono || v.getUint32(24, true) !== WAV_RATE || v.getUint16(34, true) !== 16) throw bad();
  return (bytes.length - 44) / (WAV_RATE * 2);
}

/** checkWav를 통과한 녹음의 앞뒤에 무음을 붙인다. */
export function padWav(bytes: Uint8Array, seconds: number): Uint8Array<ArrayBuffer> {
  const pad = Math.round(seconds * WAV_RATE) * 2;
  const out = new Uint8Array(bytes.length + pad * 2);
  out.set(bytes.subarray(0, 44));
  out.set(bytes.subarray(44), 44 + pad);
  const v = new DataView(out.buffer);
  v.setUint32(4, out.length - 8, true);
  v.setUint32(40, out.length - 44, true);
  return out;
}

export function encodeWav(samples: Float32Array, rate = WAV_RATE): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const tag = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  tag(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Uint8Array(buffer);
}
