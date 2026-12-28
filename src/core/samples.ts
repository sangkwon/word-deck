import { STUDY_LANG } from "./lang";
import type { Candidate, NewExample, Pos, Word } from "./types";
import { checkExample } from "./words/examples";

// [표기, 읽기, 뜻, 품사, 구별 설명, 예문(조각:읽기 를 | 로 구분), 예문 뜻]
type Row = [string, string, string, Pos, string, string, string];

const ROWS: Row[] = [
  ["約束", "やくそく", "약속", "noun", "", "友だちと:ともだちと|約束を:やくそくを|した。:した", "친구와 약속을 했다."],
  ["散歩", "さんぽ", "산책", "noun", "", "毎朝、:まいあさ|公園を:こうえんを|散歩します。:さんぽします", "매일 아침 공원을 산책합니다."],
  ["経験", "けいけん", "경험", "noun", "", "日本で:にほんで|働いた:はたらいた|経験が:けいけんが|あります。:あります", "일본에서 일한 경험이 있습니다."],
  ["静か", "しずか", "조용함", "adjective", "", "図書館の:としょかんの|中は:なかは|とても:とても|静かです。:しずかです", "도서관 안은 매우 조용합니다."],
  ["切符", "きっぷ", "표", "noun", "", "駅で:えきで|切符を:きっぷを|二枚:にまい|買いました。:かいました", "역에서 표를 두 장 샀습니다."],
  ["塩", "しお", "소금", "noun", "짠맛을 내는 조미료", "塩を:しおを|少し:すこし|入れてください。:いれてください", "소금을 조금 넣어 주세요."],
  ["船", "ふね", "배", "noun", "물 위를 다니는 탈것", "船で:ふねで|島へ:しまへ|渡りました。:わたりました", "배를 타고 섬으로 건너갔습니다."],
  ["梨", "なし", "배", "noun", "과일", "梨を:なしを|一つ:ひとつ|食べました。:たべました", "배를 한 개 먹었습니다."],
  ["お腹", "おなか", "배", "noun", "몸의 한 부분", "お腹が:おなかが|すきました。:すきました", "배가 고픕니다."],
  ["猫", "ねこ", "고양이", "noun", "동물", "猫が:ねこが|寝ています。:ねています", "고양이가 자고 있습니다."],
];

const toCandidate = ([term, reading, meaningKo, pos, note]: Row): Candidate => ({ term, reading, meaningKo, pos, senses: [{ meaningKo, pos }], note });

const toExample = ([term, , , , , parts, meaningKo]: Row): NewExample => {
  const segments = parts.split("|").map((p) => ({ text: p.split(":")[0], reading: p.split(":")[1] }));
  return checkExample({ text: segments.map((s) => s.text).join(""), meaningKo, segments, targetText: term }, term) as NewExample;
};

/** 시험용 데모 사전으로도 쓴다. */
export const SAMPLES = ROWS.map((r) => ({ candidate: toCandidate(r), example: toExample(r) }));

const GUEST_TERMS = ["約束", "散歩", "経験", "静か", "切符", "塩", "梨", "猫"];
const GUEST_MEMOS: Record<string, string> = {
  散歩: "산책하다 = 散歩する (さんぽする, 산포스루)",
  切符: "비슷한 말: チケット (치켓토), 공연 표에도 씀",
  塩: "맛이 짜다 = しょっぱい (숍파이)",
};
const PREFIX = "sample-";

/** 로그인하지 않은 사람에게 보여 줄 단어. 앱에 들어 있어서 서버를 부르지 않는다. */
export const guestWords: Word[] = GUEST_TERMS.map((term) => {
  const { candidate, example } = SAMPLES.find((s) => s.candidate.term === term)!;
  return {
    ...candidate,
    id: PREFIX + term,
    lang: STUDY_LANG,
    source: "manual",
    examplesStatus: "ready",
    hidden: false,
    pronunciationKo: "",
    memo: GUEST_MEMOS[term] ?? "",
    createdAt: "2026-12-27T00:00:00.000Z",
    examples: [{ ...example, id: PREFIX + term, hasAudio: false }],
  };
});
/** 예시 단어나 예시 예문의 id인지. 서버에는 없는 것이라 음성을 받거나 기록을 남길 수 없다. */
export const isSample = (id: string) => id.startsWith(PREFIX);
