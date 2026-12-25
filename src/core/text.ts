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

const SOUNDS_LIKE: Record<string, string> = { は: "[はわ]", へ: "[へえ]", を: "[をお]" };

/** 글에 있는 히라가나가 읽기에도 차례대로 있는지. 行きました의 읽기가 いきした이면 빠진 글자가 있다. */
export function readingFits(text: string, reading: string): boolean {
  const pattern = stripPunctuation(text).replace(/[^\u3041-\u3096]+|[はへを]/g, (s) => SOUNDS_LIKE[s] ?? ".+");
  return new RegExp(`^${pattern}$`, "u").test(stripPunctuation(reading));
}

export type RubyPart = { text: string; ruby: string };

/**
 * 읽기를 한자 위에만 붙이도록 나눈다. 앞뒤에 겹치는 가나(조사, 오쿠리가나)와 구두점은 읽기 없이 둔다.
 * 図書館の, としょかんの → 図書館(としょかん) + の
 */
export function rubyParts(text: string, reading: string): RubyPart[] {
  const plain = toHiragana(stripPunctuation(text));
  const r = [...toHiragana(stripPunctuation(reading))];
  if (!r.length || plain === r.join("")) return text ? [{ text, ruby: "" }] : [];
  const chars = [...text];
  let start = 0;
  let end = chars.length;
  /** 글자가 읽기와 겹치면 true. 구두점은 읽기를 쓰지 않고 넘긴다. */
  const same = (c: string, sound: string, drop: () => void) => {
    if (!stripPunctuation(c)) return true;
    if (r.length < 2 || !isKana(c) || toHiragana(c) !== sound) return false;
    drop();
    return true;
  };
  while (end > start && same(chars[end - 1], r[r.length - 1], () => r.pop())) end--;
  while (start < end && same(chars[start], r[0], () => r.shift())) start++;
  return [
    { text: chars.slice(0, start).join(""), ruby: "" },
    { text: chars.slice(start, end).join(""), ruby: r.join("") },
    { text: chars.slice(end).join(""), ruby: "" },
  ].filter((p) => p.text);
}

/** 한자 위에 붙일 읽기만. 없으면 빈 문자열 */
export const furigana = (text: string, reading: string) => rubyParts(text, reading).find((p) => p.ruby)?.ruby ?? "";
