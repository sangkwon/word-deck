"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { finishKana, markLastKana, romajiToKana, settledKana } from "@/core/kana-input";
import type { CachedLookup } from "@/core/ports";
import { pronunciationOf } from "@/core/pronunciation-ko";
import { detectInputLang, isKana, normalizeInput } from "@/core/text";
import type { Candidate, Word, WordSource } from "@/core/types";
import { newSenses, sameWord } from "@/core/words/senses";
import { suggestPrefix } from "@/core/words/suggest";
import { MAX_QUERY } from "@/core/words/validate";
import { api, messageOf } from "./api";
import { KanaPad } from "./kana-pad";
import { filledSenses, Senses, SensesEditor } from "./senses";
import { useSettings } from "./settings";
import { speak } from "./sound";
import { moveBetweenSuggestions, Suggestions, useSuggestions } from "./suggestions";
import { BackIcon, SearchIcon, SpeakerIcon } from "./ui";
import { useWords } from "./words-context";

type Draft = Omit<Candidate, "meaningKo" | "pos"> & { source: WordSource };

/** 찾지 못한 말을 직접 입력할 때의 시작값 */
function blankDraft(query: string): Draft {
  const q = normalizeInput(query);
  const ko = detectInputLang(q) !== "study";
  return { term: ko ? "" : q, reading: isKana(q) ? q : "", senses: [{ meaningKo: ko ? q : "", pos: "other" }], source: "manual" };
}

const PHONE = "(max-width: 760px) and (pointer: coarse)";

const PAD_KEY = "word-deck:kana-input";

/** 저장소가 막힌 브라우저에서는 기억하지 않을 뿐, 그대로 쓸 수 있다. */
const padSetting = {
  load() {
    try {
      return localStorage.getItem(PAD_KEY) === "on";
    } catch {
      return false;
    }
  },
  save(on: boolean) {
    try {
      localStorage.setItem(PAD_KEY, on ? "on" : "off");
    } catch {}
  },
};

/** 한 단어를 찾았을 때의 안내 */
const foundHint = (mine: Word | undefined, c: Candidate) =>
  !mine ? "맞으면 추가를 누르세요." : newSenses(mine, c).length ? "이미 단어장에 있는 단어입니다. 저장하지 않은 뜻이 더 있어요." : "이미 단어장에 있는 단어입니다.";

/** onQuery에는 단어장을 거를 말을 준다. 치는 중인 로마자는 빠진다. */
type Props = { words: Word[]; onQuery: (q: string) => void; onAdded: (w: Word) => void };

/** 찾는 칸 하나. 치는 동안에는 단어장 목록이 걸러지고 일본어면 사전 후보가 나오며, 제출하면 사전에서 찾아 바로 추가할 수 있다. */
export function WordSearch({ words, onQuery, onAdded }: Props) {
  const { add, edit: editWord } = useWords();
  const { showHangul } = useSettings();
  const [query, setQuery] = useState("");
  const [pad, setPad] = useState(padSetting.load);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [found, setFound] = useState<CachedLookup | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // 답을 기다리는 사이 입력이 바뀌면 늦게 온 답은 버린다.
  const request = useRef(0);
  // 로마자를 바꾸면 커서가 끝으로 가므로 제자리에 돌려놓는다.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current !== null && document.activeElement === input.current) input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const looking = busy && !found && !draft;
  // 余り로 저장한 단어는 あまり로 찾아도 같은 단어다.
  const saved = (c: Candidate) => words.find((w) => w.term === c.term && w.reading === c.reading) ?? words.find((w) => sameWord(w, c));
  const has = (c: Candidate) => saved(c) !== undefined;
  const suggestions = useSuggestions(found || draft || busy ? "" : suggestPrefix(query));
  /** 폰은 기기 자판이 화면 아래를 가리므로, 치는 동안 검색칸을 맨 위로 올려 후보 자리를 만든다. */
  const raise = () => {
    if (!matchMedia(PHONE).matches) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    input.current?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  };
  const reset = (message: string) => {
    request.current++;
    setBusy(false);
    setFound(null);
    setDraft(null);
    setHint(message);
  };

  const change = (text: string) => {
    setQuery(text);
    onQuery(settledKana(text));
    reset("");
  };
  /** 검색을 지우고 단어장 목록으로 돌아간다. */
  const clear = () => {
    change("");
    // 손으로 누르는 기기에서는 목록을 가리지 않게 기기 자판을 띄우지 않는다.
    if (!matchMedia("(pointer: coarse)").matches) input.current?.focus();
  };
  /** 커서 앞의 글만 고친다. 커서가 없으면 글 끝에서 고친다. */
  const edit = (fix: (before: string) => string) => {
    const el = input.current;
    const focused = el !== null && document.activeElement === el;
    const start = (focused ? el.selectionStart : null) ?? query.length;
    const end = (focused ? el.selectionEnd : null) ?? start;
    const before = fix(query.slice(0, start));
    const text = before + query.slice(end);
    if (text.length > MAX_QUERY) return;
    caret.current = before.length;
    change(text);
  };
  const togglePad = () => {
    const on = !pad;
    setPad(on);
    padSetting.save(on);
    // 글자판은 사전 결과가 있으면 비켜나므로, 새로 열 때는 결과를 치운다.
    if (on) reset("");
    // 손으로 누르는 기기에서는 글자판을 가리지 않게 기기 자판을 내린다.
    if (on && matchMedia("(pointer: coarse)").matches) input.current?.blur();
    else input.current?.focus();
  };

  const save = async (d: Draft) => {
    setBusy(true);
    try {
      const word = await add({ ...d, senses: filledSenses(d.senses) });
      change("");
      reset(`추가했습니다: ${word.term}, ${word.meaningKo}`);
      onAdded(word);
      input.current?.focus();
    } catch (e) {
      setHint(messageOf(e));
      setBusy(false);
    }
  };

  /** 후보는 뜻까지 받아 두었으므로 사전에서 다시 찾지 않고 바로 보여 준다. */
  const choose = (c: Candidate) => {
    const mine = saved(c);
    change(c.term);
    setFound({ candidates: [c], source: "jmdict" });
    setHint(foundHint(mine, c));
    input.current?.focus({ preventScroll: true });
  };

  const addSenses = async (word: Word, c: Candidate) => {
    setBusy(true);
    try {
      const more = newSenses(word, c);
      await editWord(word.id, { senses: [...word.senses, ...more] });
      setHint(`${word.term}에 뜻을 더했습니다: ${more.map((s) => s.meaningKo).join(" / ")}`);
    } catch (e) {
      setHint(messageOf(e));
    }
    setBusy(false);
  };

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !query.trim()) return;
    // 후보가 하나면 Enter를 한 번 더 눌러 바로 추가한다.
    if (found?.candidates.length === 1 && !draft && !has(found.candidates[0])) return save({ ...found.candidates[0], source: found.source });

    const asked = finishKana(query);
    if (asked !== query) change(asked);
    if (detectInputLang(normalizeInput(asked)) === "unknown") return reset("한국어나 일본어로 입력해 주세요. 일본어는 로마자로 쳐도 됩니다.");
    reset("사전에서 찾는 중입니다. 몇 초 걸릴 수 있어요.");
    const mine = request.current;
    setBusy(true);
    try {
      const result = await api.lookup(asked);
      if (mine !== request.current) return;
      const n = result.candidates.length;
      const first = n ? saved(result.candidates[0]) : undefined;
      setFound(result);
      if (!n) setDraft(blankDraft(asked));
      setHint(
        !n
          ? `‘${asked}’에 맞는 단어를 찾지 못했습니다. 철자를 확인하거나, 아래에 직접 입력해 추가하세요.`
          : n > 1
            ? "여러 단어를 찾았습니다. 추가할 단어를 고르세요."
            : foundHint(first, result.candidates[0]),
      );
    } catch (err) {
      if (mine !== request.current) return;
      setDraft(blankDraft(asked));
      setHint(`사전 검색을 하지 못했습니다. ${messageOf(err)} 아래에 직접 입력해 추가할 수도 있어요.`);
    }
    setBusy(false);
  };

  return (
    <div className="add" onKeyDown={moveBetweenSuggestions}>
      <form onSubmit={lookup}>
        <div className="add-head">
          <label htmlFor="f-word">단어 찾기</label>
          <button type="button" className="toggle" aria-pressed={pad} onClick={togglePad}>
            <span aria-hidden="true" lang="ja">
              あ
            </span>
            가나 글자판
          </button>
        </div>
        <div className="add-line">
          <div className="add-field">
            <input
              ref={input}
              id="f-word"
              type="search"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              maxLength={MAX_QUERY}
              placeholder="소금, 塩, shio"
              aria-describedby="f-hint"
              value={query}
              onChange={(e) => {
                const text = e.target.value;
                const at = e.target.selectionStart ?? text.length;
                const before = romajiToKana(text.slice(0, at));
                caret.current = before.length;
                change(before + text.slice(at));
                if (text) raise();
              }}
            />
            {query && (
              <button type="button" className="icon" aria-label="검색 지우기" onClick={clear}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>
          <button type="submit" className={looking ? "btn dark looking" : "btn dark"} aria-label={looking ? "찾는 중" : "사전 검색"} title="사전 검색" disabled={busy}>
            {looking ? <span className="spinner" aria-hidden="true" /> : <SearchIcon />}
          </button>
        </div>
        {/* 후보가 나오면 기본 안내는 비켜서 후보에 자리를 준다. */}
        <div id="f-hint" className="hint" aria-live="polite">
          {hint || (suggestions.length ? "" : query.trim() ? "내 단어에 없으면 돋보기를 눌러 사전에서 찾으세요." : "한국어나 일본어로 찾으세요. 로마자는 가나로 바뀝니다.")}
        </div>
      </form>

      {pad && !found && !draft && (
        <KanaPad
          onKana={(c) => edit((s) => finishKana(s) + c)}
          onMark={(mark) => edit((s) => markLastKana(s, mark))}
          onDelete={() => edit((s) => [...s].slice(0, -1).join(""))}
        />
      )}

      {suggestions.length > 0 && (
        <>
          <Suggestions words={suggestions} saved={has} onPick={choose} />
          <DictionarySource />
        </>
      )}

      {(found || draft) && (
        <button type="button" className="home" onClick={clear}>
          <BackIcon />
          단어장으로 돌아가기
        </button>
      )}

      {found && found.candidates.length > 0 && !draft && (
        <ul className="hits" aria-label="사전에서 찾은 단어">
          {found.candidates.map((c) => {
            const mine = saved(c);
            const spellings = [...new Set(c.senses.flatMap((s) => s.term ?? []))];
            return (
              <li key={`${c.term} ${c.reading}`}>
                <div className="hit-word">
                  <span lang="ja" className="term">
                    {c.term}
                  </span>
                  {spellings.length > 0 && (
                    <span lang="ja" className="hit-spelling">
                      ({spellings.join(", ")})
                    </span>
                  )}
                  <span lang="ja">{c.reading}</span>
                  {showHangul && <span>{pronunciationOf(c)}</span>}
                  <Senses senses={c.senses} />
                  {c.note && <span className="hit-note">{c.note}</span>}
                </div>
                <div className="hit-actions">
                  <button type="button" className="icon" aria-label={`${c.term} 발음 듣기`} onClick={() => speak(c.reading)}>
                    <SpeakerIcon />
                  </button>
                  {mine ? (
                    <>
                      <span className="added">{mine.hidden ? "감춘 단어" : "이미 있음"}</span>
                      {newSenses(mine, c).length > 0 && (
                        <button type="button" className="btn pill accent" aria-label={`${mine.term}에 뜻 더하기`} disabled={busy} onClick={() => void addSenses(mine, c)}>
                          뜻 더하기
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button type="button" className="link" aria-label={`${c.term} 고치기`} disabled={busy} onClick={() => setDraft({ ...c, source: found.source })}>
                        고치기
                      </button>
                      <button type="button" className="btn pill accent" aria-label={`${c.term} 추가`} disabled={busy} onClick={() => save({ ...c, source: found.source })}>
                        추가
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {found?.source === "jmdict" && !draft && <DictionarySource />}

      {draft && (
        <form
          className="draft"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void save(draft);
          }}
        >
          {(
            [
              ["term", "일본어", "ja"],
              ["reading", "읽기", "ja"],
            ] as const
          ).map(([key, label, lang]) => (
            <div key={key}>
              <label htmlFor={`f-${key}`}>{label}</label>
              <input id={`f-${key}`} lang={lang} autoComplete="off" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            </div>
          ))}
          <SensesEditor id="f-sense" senses={draft.senses} onChange={(senses) => setDraft({ ...draft, senses })} />
          <button type="submit" className="btn pill accent" disabled={busy}>
            추가
          </button>
          {found && found.candidates.length > 0 && (
            <button type="button" className="link" onClick={() => setDraft(null)}>
              취소
            </button>
          )}
        </form>
      )}
    </div>
  );
}

/** 사전 자료의 라이선스가 단어를 보여 주는 화면마다 출처를 적으라고 한다. */
const DictionarySource = () => (
  <p className="hits-source">
    사전: <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</a>, <a href="https://github.com/kongchu2/jmdict-ko">jmdict-ko</a> (
    <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>). 뜻은 AI가 번역한 것입니다.
  </p>
);
