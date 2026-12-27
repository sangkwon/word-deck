const ROWS: Record<string, string> = {
  "": "あ い う え お",
  k: "か き く け こ", s: "さ し す せ そ", t: "た ち つ て と", n: "な に ぬ ね の", h: "は ひ ふ へ ほ",
  m: "ま み む め も", y: "や - ゆ いぇ よ", r: "ら り る れ ろ", w: "わ うぃ - うぇ を",
  g: "が ぎ ぐ げ ご", z: "ざ じ ず ぜ ぞ", d: "だ ぢ づ で ど", b: "ば び ぶ べ ぼ", p: "ぱ ぴ ぷ ぺ ぽ",
  f: "ふぁ ふぃ ふ ふぇ ふぉ", j: "じゃ じ じゅ じぇ じょ", v: "ゔぁ ゔぃ ゔ ゔぇ ゔぉ",
  sh: "しゃ し しゅ しぇ しょ", ch: "ちゃ ち ちゅ ちぇ ちょ", ts: "つぁ つぃ つ つぇ つぉ",
  th: "- てぃ - - -", dh: "- でぃ - - -", x: "ぁ ぃ ぅ ぇ ぉ", l: "ぁ ぃ ぅ ぇ ぉ",
  xt: "- - っ - -", lt: "- - っ - -", xts: "- - っ - -", lts: "- - っ - -", xy: "ゃ - ゅ - ょ", ly: "ゃ - ゅ - ょ",
};
// 요음: kya, sya, tya …
for (const [c, i] of Object.entries({ k: "き", s: "し", t: "ち", n: "に", h: "ひ", m: "み", r: "り", g: "ぎ", z: "じ", j: "じ", d: "ぢ", b: "び", p: "ぴ" }))
  ROWS[`${c}y`] = `${i}ゃ - ${i}ゅ ${i}ぇ ${i}ょ`;

const KANA = new Map<string, string>();
for (const [consonant, row] of Object.entries(ROWS))
  row.split(" ").forEach((kana, i) => {
    if (kana !== "-") KANA.set(consonant + "aiueo"[i], kana);
  });
const LONGEST = Math.max(...[...KANA.keys()].map((k) => k.length));

/**
 * 로마자를 히라가나로 바꾼다. 아직 소리가 되지 않은 끝의 자음(sh, n)과 로마자가 아닌 글자는 그대로 둔다.
 * 대문자로 친 줄임말(TV, NHK)도 그대로 둔다. 첫 글자만 대문자면(Shio) 바꾼다.
 * ん은 다음 자음을 치면 저절로 되고, na처럼 이어질 때는 n 뒤에 '나 띄어쓰기를 넣는다.
 */
export function romajiToKana(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const capital = /[A-Z]/.test(input[i]);
    const rest = input[i].toLowerCase() + input.slice(i + 1);
    let size = Math.min(LONGEST, rest.length);
    while (size && !KANA.has(rest.slice(0, size))) size--;
    if (capital && size === 1) size = 0;
    if (size) {
      out += KANA.get(rest.slice(0, size));
      i += size;
    } else if (/^n[' ]/.test(rest)) {
      out += "ん";
      i += 2;
    } else if (/^(n[b-df-hj-np-tvwxz]|m[bmp])/.test(rest)) {
      out += "ん";
      i++;
    } else if (/^(([b-df-hj-np-tv-z])\2|tch)/.test(rest)) {
      out += "っ";
      i++;
    } else {
      out += rest[0] === "-" && /[\u3041-\u30ff]$/.test(out) ? "ー" : input[i];
      i++;
    }
  }
  return out;
}

/** 다 친 글. 끝에 남은 n이나 nn은 ん으로 본다. */
export const finishKana = (input: string) => romajiToKana(input).replace(/ん?n$/, "ん");

/** 치는 중인 끝의 로마자를 뺀 글. 목록을 거를 때 쓴다. */
export const settledKana = (input: string) => input.replace(/[a-z]+$/, "");

export type KanaMark = "゛" | "゜" | "小";
const COMBINING = { "゛": "\u3099", "゜": "\u309a" };
const LARGE = "あいうえおつやゆよわ";
const SMALL = "ぁぃぅぇぉっゃゅょゎ";

/** 마지막 글자에 탁점, 반탁점을 붙이거나 작은 글자로 바꾼다. 한 번 더 누르면 되돌린다. */
export function markLastKana(text: string, mark: KanaMark): string {
  const last = text.slice(-1);
  const head = text.slice(0, -1);
  if (mark === "小") {
    const large = LARGE.indexOf(last);
    const small = SMALL.indexOf(last);
    return last && large >= 0 ? head + SMALL[large] : last && small >= 0 ? head + LARGE[small] : text;
  }
  const [base = "", current] = last.normalize("NFD");
  const marked = current === COMBINING[mark] ? base : (base + COMBINING[mark]).normalize("NFC");
  return marked.length === 1 && base ? head + marked : text;
}
