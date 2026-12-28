import { AppError } from "../errors";
import { STUDY_LANG } from "../lang";
import type { NewExample, PortableWord, Segment, Word } from "../types";
import { parseNewWord, parseNotes } from "./validate";

const APP = "word-deck";
const VERSION = 1;
/** 한 번에 서버로 보내는 단어 수 */
export const IMPORT_BATCH = 50;
const MAX_EXAMPLES = 10;

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.trim() !== "" && v.length <= max;

/** 단어장 전체를 파일 내용으로 만든다. 예문 음성과 퀴즈 기록은 넣지 않는다. */
export function wordbookFile(words: Word[], now = new Date()): string {
  const list = words.map(
    ({ term, reading, meaningKo, pos, senses, source, hidden, pronunciationKo, memo, createdAt, examples }): PortableWord => ({
      term,
      reading,
      meaningKo,
      pos,
      senses,
      source,
      hidden,
      pronunciationKo,
      memo,
      createdAt,
      examples: examples.map(({ text, meaningKo, segments, targetStart, targetEnd, isBaseForm }) => ({ text, meaningKo, segments, targetStart, targetEnd, isBaseForm })),
    }),
  );
  return JSON.stringify({ app: APP, version: VERSION, lang: STUDY_LANG, exportedAt: now.toISOString(), words: list }, null, 2);
}

function parseExample(v: unknown, term: string): NewExample | null {
  if (!isObject(v) || !isText(v.text, 200) || !isText(v.meaningKo, 400) || !Array.isArray(v.segments) || v.segments.length > 100) return null;
  const segments: Segment[] = [];
  for (const s of v.segments) {
    if (!isObject(s) || typeof s.text !== "string" || typeof s.reading !== "string" || s.text.length > 200 || s.reading.length > 200) return null;
    segments.push({ text: s.text, reading: s.reading });
  }
  const { text, meaningKo, targetStart, targetEnd } = v;
  if (!Number.isInteger(targetStart) || !Number.isInteger(targetEnd)) return null;
  const [start, end] = [targetStart as number, targetEnd as number];
  if (start < 0 || end <= start || end > text.length) return null;
  return { text, meaningKo, segments, targetStart: start, targetEnd: end, isBaseForm: text.slice(start, end) === term };
}

const DAY = 86_400_000;

/** 기기 시계가 조금 빠른 것은 봐준다. */
function parseDate(v: unknown): string {
  const date = new Date(typeof v === "string" ? v : NaN);
  const ok = date.getTime() >= Date.UTC(2000, 0) && date.getTime() <= Date.now() + DAY;
  return (ok ? date : new Date()).toISOString();
}

/** 파일에서 읽은 단어 하나. 단어로 쓸 수 없으면 오류를 던지고, 쓸 수 없는 예문은 뺀다. */
export function parsePortableWord(v: unknown): PortableWord {
  if (!isObject(v)) throw new AppError("invalid_input");
  const word = parseNewWord(v);
  const examples = Array.isArray(v.examples) ? v.examples.slice(0, MAX_EXAMPLES) : [];
  return {
    ...word,
    ...parseNotes({ pronunciationKo: v.pronunciationKo ?? "", memo: v.memo ?? "" }),
    hidden: v.hidden === true,
    createdAt: parseDate(v.createdAt),
    examples: examples.map((e) => parseExample(e, word.term)).filter((e) => e !== null),
  };
}

const keyOf = (w: { term: string; reading: string }) => `${w.term}\n${w.reading}`;

export type ParsedFile = {
  /** 단어장에 없는 단어 */
  fresh: PortableWord[];
  /** 이미 있거나 파일 안에서 겹치는 단어 수 */
  known: number;
  /** 형식이 틀려 읽지 못한 단어 수 */
  broken: number;
};

/** 파일을 읽어 지금 단어장과 견준다. 이 앱의 파일이 아니면 화면에 보여 줄 문구로 알린다. */
export function readWordbookFile(text: string, words: Pick<Word, "term" | "reading">[]): ParsedFile {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    file = null;
  }
  if (!isObject(file) || file.app !== APP || !Array.isArray(file.words)) throw new AppError("invalid_input", "이 앱에서 내보낸 단어장 파일이 아닙니다.");
  if (file.version !== VERSION) throw new AppError("invalid_input", "이 앱이 읽을 수 없는 버전의 단어장 파일입니다.");
  if (file.lang !== STUDY_LANG) throw new AppError("invalid_input", "다른 언어의 단어장 파일입니다.");

  const seen = new Set(words.map(keyOf));
  const out: ParsedFile = { fresh: [], known: 0, broken: 0 };
  for (const v of file.words) {
    try {
      const word = parsePortableWord(v);
      if (seen.has(keyOf(word))) out.known++;
      else out.fresh.push(word);
      seen.add(keyOf(word));
    } catch {
      out.broken++;
    }
  }
  return out;
}
