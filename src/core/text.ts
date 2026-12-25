const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
const KANA_OR_HAN = /[\u3041-\u30ff\u3400-\u9fff\uf900-\ufaff々〆]/;
const KANA_ONLY = /^[\u3041-\u3096\u309d\u309e\u30a1-\u30fa\u30fc-\u30fe]+$/;

export type InputLang = "ko" | "study" | "unknown";

/** 한글이 있으면 한국어, 가나나 한자가 있으면 학습 언어로 본다. */
export function detectInputLang(input: string): InputLang {
  if (HANGUL.test(input)) return "ko";
  if (KANA_OR_HAN.test(input)) return "study";
  return "unknown";
}

export const hasHangul = (s: string) => HANGUL.test(s);
export const isKana = (s: string) => KANA_ONLY.test(s);

/** 앞뒤 공백을 지우고 전각·반각 차이를 없앤다. */
export const normalizeInput = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g, " ");

export const toHiragana = (s: string) =>
  s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export const stripPunctuation = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}ー]/gu, "");

/**
 * 한자 위에 붙일 읽기. 앞뒤에 겹치는 가나(조사, 오쿠리가나)는 뺀다.
 * 図書館の + としょかんの → としょかん
 */
export function furigana(text: string, reading: string): string {
  const t = [...toHiragana(stripPunctuation(text))];
  const r = [...toHiragana(stripPunctuation(reading))];
  if (t.join("") === r.join("")) return "";
  while (t.length && r.length > 1 && isKana(t[t.length - 1]) && t[t.length - 1] === r[r.length - 1]) {
    t.pop();
    r.pop();
  }
  while (t.length && r.length > 1 && isKana(t[0]) && t[0] === r[0]) {
    t.shift();
    r.shift();
  }
  return r.join("");
}
