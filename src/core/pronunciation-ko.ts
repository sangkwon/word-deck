import { isKana, toHiragana } from "./text";

/** 가나 한 줄을 한글 음절에 맞춘다. 두 글자 가나(きゃ)도 한 칸이다. */
const TABLE: Record<string, string> = {};
const row = (kana: string, hangul: string) => {
  const sounds = hangul.split(" ");
  kana.split(" ").forEach((k, i) => (TABLE[k] = sounds[i]));
};
row("あ い う え お ぁ ぃ ぅ ぇ ぉ", "아 이 우 에 오 아 이 우 에 오");
row("か き く け こ が ぎ ぐ げ ご", "카 키 쿠 케 코 가 기 구 게 고");
row("さ し す せ そ ざ じ ず ぜ ぞ", "사 시 스 세 소 자 지 즈 제 조");
row("た ち つ て と だ ぢ づ で ど", "타 치 츠 테 토 다 지 즈 데 도");
row("な に ぬ ね の ま み む め も", "나 니 누 네 노 마 미 무 메 모");
row("は ひ ふ へ ほ ば び ぶ べ ぼ ぱ ぴ ぷ ぺ ぽ", "하 히 후 헤 호 바 비 부 베 보 파 피 푸 페 포");
row("や ゆ よ ゃ ゅ ょ ら り る れ ろ", "야 유 요 야 유 요 라 리 루 레 로");
row("わ ゐ ゑ を ゎ ゔ ゕ ゖ", "와 이 에 오 와 부 카 케");
row("きゃ きゅ きょ ぎゃ ぎゅ ぎょ しゃ しゅ しょ じゃ じゅ じょ", "캬 큐 쿄 갸 규 교 샤 슈 쇼 쟈 쥬 죠");
row("ちゃ ちゅ ちょ ぢゃ ぢゅ ぢょ にゃ にゅ にょ みゃ みゅ みょ", "챠 츄 쵸 쟈 쥬 죠 냐 뉴 뇨 먀 뮤 묘");
row("ひゃ ひゅ ひょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ りゃ りゅ りょ", "햐 휴 효 뱌 뷰 뵤 퍄 퓨 표 랴 류 료");
row("ふぁ ふぃ ふぇ ふぉ ゔぁ ゔぃ ゔぇ ゔぉ うぃ うぇ うぉ", "화 휘 훼 훠 바 비 베 보 위 웨 워");
row("てぃ でぃ とぅ どぅ てゅ でゅ しぇ じぇ ちぇ つぁ つぃ つぇ つぉ", "티 디 투 두 튜 듀 셰 제 체 차 치 체 초");

const HANGUL_BASE = 0xac00;
const VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const FINALS = { ㄱ: 1, ㄴ: 4, ㅂ: 17, ㅅ: 19 };
const vowelOf = (syllable: string) => VOWELS[Math.floor(((syllable.charCodeAt(0) - HANGUL_BASE) % 588) / 28)];

/** 앞 음절의 모음 뒤에 오면 새 소리가 아니라 긴소리가 되는 가나 */
const LENGTHENS: Record<string, string> = { あ: "ㅏㅑㅘ", い: "ㅣㅔㅖㅞㅟ", う: "ㅜㅠㅡㅗㅛ", え: "ㅔㅖㅞ", お: "ㅗㅛ" };

/** 앞 음절에 받침을 붙인다. 받침을 붙일 음절이 없으면 낱자로 적는다. */
const close = (out: string, final: keyof typeof FINALS) => {
  const last = out.charCodeAt(out.length - 1);
  if (last >= HANGUL_BASE && (last - HANGUL_BASE) % 28 === 0) return out.slice(0, -1) + String.fromCharCode(last + FINALS[final]);
  return out + final;
};

/**
 * 읽기를 한글 발음으로 적는다. 긴소리는 -로 적는다: びょういん → 뵤-인, しょっぱい → 숍파이
 * 思う처럼 동사 끝의 う는 늘이지 않고 따로 읽으므로 표기도 받는다.
 */
export function kanaToHangul(reading: string, term = reading): string {
  const kana = toHiragana(reading).replace(/(こん(?:にち|ばん))は$/, "$1わ");
  if (!isKana(kana)) return "";
  const verbEnd = /[\u3400-\u9fff々]う$/.test(term) ? kana.length - 1 : -1;
  let out = "";
  /** 긴소리를 판단할 바로 앞 음절. ん과 っ 뒤에서는 비운다. */
  let before = "";
  for (let i = 0; i < kana.length; ) {
    const c = kana[i];
    if (c === "ん") {
      out = close(out, "ㄴ");
      before = "";
      i++;
    } else if (c === "っ") {
      const next = TABLE[kana[i + 1]] ?? "";
      out = close(out, /^[카-킿]/.test(next) ? "ㄱ" : /^[파-핗]/.test(next) ? "ㅂ" : "ㅅ");
      before = "";
      i++;
    } else if (c === "ー" || (before && i !== verbEnd && LENGTHENS[c]?.includes(vowelOf(before)))) {
      if (out && !out.endsWith("-")) out += "-";
      // 긴소리 뒤의 모음은 새 음절이다: おおい → 오-이
      before = "";
      i++;
    } else {
      const pair = kana.slice(i, i + 2);
      const size = pair.length === 2 && TABLE[pair] ? 2 : 1;
      before = TABLE[kana.slice(i, i + size)] ?? "";
      out += before;
      i += size;
    }
  }
  return out;
}

/** 화면에 보여 줄 한글 발음. 직접 고친 것이 있으면 그것을 쓴다. */
export const pronunciationOf = (w: { term: string; reading: string; pronunciationKo?: string }) => w.pronunciationKo || kanaToHangul(w.reading, w.term);
