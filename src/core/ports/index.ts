import type { ConsentKind } from "../consent";
import type { CloudVoice } from "../voices";
import type { Candidate, Example, NewExample, NewWord, QuizAttempt, RawCandidate, Segment, Word, ExamplesStatus, PortableWord, WordEdit, WordSource } from "../types";

/** 한 언어로 찾는 사전 */
export interface Dictionary {
  search(query: string): Promise<RawCandidate[]>;
}

/** 우리 DB에 있어 치는 동안에도 찾을 수 있는 학습 언어 사전 */
export interface StudyDictionary extends Dictionary {
  /** 표기나 읽기가 prefix로 시작하는 단어를 흔한 순서로 */
  suggest(prefix: string, max: number): Promise<RawCandidate[]>;
}

/** 사전에 없는 말을 찾고 예문을 만드는 생성 모델 */
export interface WordGenerator {
  findWords(query: string, from: "ko" | "study"): Promise<RawCandidate[]>;
  /** 뜻이 여럿이면 앞의 뜻부터 하나씩, 그 순서대로 만든다. 형식 검증 전의 예문을 돌려준다. 검증은 core가 한다. */
  makeExamples(word: Pick<Word, "term" | "reading" | "senses">, count: number): Promise<RawExample[]>;
  /** 함께 알아 두면 좋은 말을 적은 짧은 메모. 덧붙일 것이 없으면 빈 문자열 */
  makeMemo(word: Pick<Word, "term" | "reading" | "senses">): Promise<string>;
}

export type RawExample = {
  text: string;
  meaningKo: string;
  segments: Segment[];
  /** 문장에 실제로 쓰인 단어의 모양 (활용형일 수 있음) */
  targetText: string;
};

export interface SpeechSynthesizer {
  /** 음성 파일 전체를 돌려준다. */
  synthesize(text: string): Promise<Uint8Array>;
}

/** 단어를 고른 목소리로 읽는 음성 */
export interface WordSpeech {
  synthesize(text: string, voice: CloudVoice): Promise<Uint8Array>;
}

export type AssessInput = {
  /** WAV, 16kHz, 모노, 16bit, 최대 20초 */
  audio: Uint8Array;
  lang: string;
  segments: Segment[];
};

export type SegmentResult = {
  verdict: "ok" | "retry" | "unknown";
  issue?: "omitted" | "different";
  heard?: string;
  /** 0~100. 점수를 주는 서비스만 채운다. */
  score?: number;
};

export type AssessResult = {
  status: "assessed" | "no_speech";
  /** 입력 segments와 같은 순서, 같은 개수 */
  segments: SegmentResult[];
  provider: string;
  model: string;
};

/**
 * 발음 평가. 화면과 DB는 이 인터페이스의 결과만 안다.
 * 실패는 AppError(rate_limited | unavailable | bad_audio)로 통일한다.
 */
export interface PronunciationAssessor {
  assess(input: AssessInput): Promise<AssessResult>;
}

export type CachedLookup = { candidates: Candidate[]; source: WordSource };

export interface Repository {
  listWords(): Promise<Word[]>;
  getWord(id: string): Promise<Word | null>;
  /** 같은 단어가 있으면 AppError("duplicate") */
  addWord(word: NewWord): Promise<Word>;
  deleteWord(id: string): Promise<void>;
  setHidden(id: string, hidden: boolean): Promise<void>;
  /** dropExamples면 예문과 음성을 지우고 예문이 없는 상태로 돌린다. 같은 단어가 있으면 AppError("duplicate") */
  editWord(id: string, edit: WordEdit, dropExamples: boolean): Promise<void>;
  /** 단어장에 없는 단어만 예문과 함께 넣고, 넣은 개수를 돌려준다. 실패하면 하나도 넣지 않는다. */
  importWords(words: PortableWord[]): Promise<number>;
  /** 메모가 비어 있을 때만 채우고, 저장된 메모를 돌려준다. */
  fillMemo(id: string, memo: string): Promise<string>;
  saveExamples(wordId: string, examples: NewExample[]): Promise<Example[]>;
  /**
   * 예문을 만들기 시작했다고 적는다. 이미 만드는 중이면 false.
   * 서버가 도중에 멈춰도 갇히지 않게, 오래된 표시는 없는 것으로 본다. saveExamples와 setExamplesStatus가 표시를 지운다.
   */
  startExamples(wordId: string): Promise<boolean>;
  setExamplesStatus(wordId: string, status: Exclude<ExamplesStatus, "making">): Promise<void>;
  getExample(id: string): Promise<Example | null>;
  loadAudio(exampleId: string): Promise<Uint8Array | null>;
  saveAudio(exampleId: string, wav: Uint8Array): Promise<void>;
  /** 단어 음성은 사전 결과처럼 모든 사용자가 함께 쓴다. 누구의 단어인지는 남기지 않는다. */
  loadWordAudio(reading: string, voice: CloudVoice): Promise<Uint8Array | null>;
  saveWordAudio(reading: string, voice: CloudVoice, audio: Uint8Array): Promise<void>;
  /** 내 단어와 예문이 아니면 AppError("not_found") */
  addQuizAttempt(attempt: QuizAttempt): Promise<void>;
  addReadingAttempt(exampleId: string, result: AssessResult): Promise<void>;
  getLookup(query: string): Promise<CachedLookup | null>;
  saveLookup(query: string, lookup: CachedLookup): Promise<void>;
  /** 이 사용자의 단어, 예문, 기록과 음성 파일을 모두 지운다. 중간에 실패하면 오류를 내고, 다시 부르면 이어서 지운다. */
  deleteEverything(): Promise<void>;
}

/** 동의 기록 */
export interface Consents {
  /** 지금 내용(CONSENT_VERSION)에 동의한 것 */
  list(userId: string): Promise<ConsentKind[]>;
  /** 예전 내용까지 쳐서 동의한 적이 있는지 */
  ever(userId: string): Promise<boolean>;
  save(userId: string, kind: ConsentKind): Promise<void>;
  /** 동의를 거둔다. */
  withdraw(userId: string, kind: ConsentKind): Promise<void>;
}

/** 로그인 계정 관리 */
export interface Accounts {
  /** 이미 지워진 계정이면 그대로 끝낸다. */
  delete(userId: string): Promise<void>;
}

export type MeteredService = "krdict" | "gemini_text" | "gemini_tts" | "google_tts" | "pronunciation";

/** 외부 서비스의 하루 호출 수를 센다. 한도를 넘으면 AppError("rate_limited") */
export interface UsageMeter {
  consume(service: MeteredService): Promise<void>;
}
