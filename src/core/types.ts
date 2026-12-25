export const POS = ["noun", "verb", "adjective", "adverb", "other"] as const;
export type Pos = (typeof POS)[number];

export type WordSource = "krdict" | "gemini" | "manual";

/** 사전이나 AI가 찾아 준, 아직 저장하지 않은 단어 */
export type Candidate = {
  term: string;
  reading: string;
  meaningKo: string;
  pos: Pos;
  /** 동음이의어를 고를 때 보여 줄 짧은 설명 */
  note?: string;
};

export type NewWord = Omit<Candidate, "note"> & { source: WordSource };

/** 문장 조각. reading은 조사까지 포함한 전체 읽기 */
export type Segment = { text: string; reading: string };

export type NewExample = {
  text: string;
  meaningKo: string;
  segments: Segment[];
  /** text 안에서 단어가 놓인 위치 (UTF-16 단위, end는 포함하지 않음) */
  targetStart: number;
  targetEnd: number;
  /** 단어가 기본형 그대로 쓰였는지. 빈칸 채우기는 이런 예문만 쓴다 */
  isBaseForm: boolean;
};

export type Example = NewExample & { id: string; hasAudio: boolean };

export type ExamplesStatus = "pending" | "ready" | "failed";

export type Word = NewWord & {
  id: string;
  lang: string;
  examplesStatus: ExamplesStatus;
  /** 다 외워서 목록과 퀴즈에서 감춘 단어 */
  hidden: boolean;
  createdAt: string;
  examples: Example[];
};

export type QuizKind = "text" | "sound" | "blank";

export type QuizAttempt = {
  kind: QuizKind;
  wordId: string;
  exampleId: string | null;
  chosenWordId: string;
  correct: boolean;
};
