export const POS = ["noun", "verb", "adjective", "adverb", "other"] as const;
export type Pos = (typeof POS)[number];

export type WordSource = "krdict" | "jmdict" | "gemini" | "manual";

export type Sense = {
  meaningKo: string;
  pos: Pos;
  /** 이 뜻일 때 흔히 쓰는 표기가 단어의 표기와 다르면 적는다. あまり의 '나머지'는 余り */
  term?: string;
};

/** 사전이나 AI가 찾아 준, 아직 저장하지 않은 단어 */
export type Candidate = {
  term: string;
  reading: string;
  /** 대표 뜻과 그 품사. senses의 첫 번째와 같다. */
  meaningKo: string;
  pos: Pos;
  /** 모든 뜻. 비어 있지 않다. */
  senses: Sense[];
  /** 동음이의어를 고를 때 보여 줄 짧은 설명 */
  note?: string;
};

/** 다듬기 전의 후보. 뜻마다 따로 와도 된다. */
export type RawCandidate = Omit<Candidate, "meaningKo" | "pos">;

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

/** pending은 아직 만들지 않은 것, making은 서버가 지금 만드는 중인 것 */
export type ExamplesStatus = "pending" | "making" | "ready" | "failed";

export type Word = NewWord & {
  id: string;
  lang: string;
  examplesStatus: ExamplesStatus;
  /** 다 외워서 목록과 퀴즈에서 감춘 단어 */
  hidden: boolean;
  /** 직접 고친 한글 발음. 비어 있으면 읽기에서 만든 발음을 보여 준다 */
  pronunciationKo: string;
  memo: string;
  createdAt: string;
  examples: Example[];
};

export type WordNotes = Pick<Word, "pronunciationKo" | "memo">;
/** 단어 화면에서 고칠 수 있는 것 */
export type WordEdit = Pick<Word, "term" | "reading" | "meaningKo" | "pos" | "senses"> & WordNotes;
/** 파일로 내보내고 가져오는 단어 */
export type PortableWord = NewWord & WordNotes & Pick<Word, "hidden" | "createdAt"> & { examples: NewExample[] };

export type QuizKind = "text" | "sound" | "blank";

export type QuizAttempt = {
  kind: QuizKind;
  wordId: string;
  exampleId: string | null;
  chosenWordId: string;
  correct: boolean;
};

export type Account = { id: string; email: string };
/** enabled가 false면 로그인을 설정하지 않은 배포다. */
export type AccountStatus = {
  enabled: boolean;
  email: string | null;
  /** 가입할 때 확인할 것을 모두 확인했는지 */
  agreed: boolean;
  /** 따라 읽기 녹음을 Google로 보내는 데 동의했는지 */
  recording: boolean;
  /** 단어를 클라우드 음성으로 들을 수 있는지 */
  cloudVoice: boolean;
};
