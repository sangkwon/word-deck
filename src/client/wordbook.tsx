"use client";

import { useEffect, useRef, useState } from "react";
import { kanaToHangul, pronunciationOf } from "@/core/pronunciation-ko";
import type { Word } from "@/core/types";
import { searchWords } from "@/core/words/search";
import { MAX_MEMO, MAX_QUERY } from "@/core/words/validate";
import { useGuest } from "./account";
import { messageOf } from "./api";
import { GuestSearch } from "./guest-search";
import { useSettings } from "./settings";
import { playExample, speak } from "./sound";
import { BackIcon, HOME_EVENT, SpeakerIcon } from "./ui";
import { WordSearch } from "./word-search";
import { useWords } from "./words-context";

const NARROW = "(max-width: 760px)";

export function Wordbook({ words }: { words: Word[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  // 폰에서는 목록과 상세를 한 화면씩 보여 준다. 넓은 화면에서는 쓰지 않는 상태다.
  const [open, setOpen] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [notice, setNotice] = useState<{ text: string; undo?: string } | null>(null);
  const { setHidden } = useWords();
  const guest = useGuest();
  const { showHangul } = useSettings();
  const [query, setQuery] = useState("");
  // 바꾸면 찾는 칸이 처음 상태로 돌아간다.
  const [visit, setVisit] = useState(0);
  const searching = query.trim() !== "";
  const matched = searchWords(words, query);
  const hiddenCount = matched.filter((w) => w.hidden).length;
  const list = words.filter((w) => w.hidden === showHidden);
  const shown = matched.filter((w) => w.hidden === showHidden);
  // 찾는 단어가 목록에 없으면 보던 단어를 그대로 둔다.
  const pick = (from: Word[]) => from.find((w) => w.id === selected) ?? from[0];
  const current = pick(shown) ?? pick(list);

  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);

  // 단어장에서 '단어장' 메뉴를 다시 누르면 첫 화면으로 돌아간다.
  useEffect(() => {
    const home = () => {
      if (open) window.history.back();
      setQuery("");
      setVisit((n) => n + 1);
      setShowHidden(false);
      setSelected(null);
      setNotice(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener(HOME_EVENT, home);
    return () => window.removeEventListener(HOME_EVENT, home);
  }, [open]);

  const show = (id: string) => {
    setSelected(id);
    if (open || !matchMedia(NARROW).matches) return;
    // 휴대폰의 뒤로 가기로도 목록에 돌아가게 한다.
    window.history.pushState(null, "");
    setOpen(true);
    window.scrollTo(0, 0);
  };

  const switchList = (hidden: boolean) => {
    setShowHidden(hidden);
    setSelected(null);
    setNotice(null);
  };
  /** 보던 단어가 목록에서 빠졌을 때. 폰에서는 목록으로 돌아간다. */
  const leave = (text: string, undo?: string) => {
    setNotice({ text, undo });
    if (open) window.history.back();
  };

  return (
    <main className={open && current ? "split show-detail" : "split"}>
      <section className="pane list-pane">
        {guest ? (
          <GuestSearch query={query} onQuery={setQuery} missing={shown.length === 0} />
        ) : (
          <WordSearch
            key={visit}
            words={words}
            onQuery={setQuery}
            onAdded={(w) => {
              switchList(false);
              setSelected(w.id);
            }}
          />
        )}
        <div>
          <div className="list-head">
            <h1 className="list-title" aria-live="polite">
              {guest ? "예시 단어" : showHidden ? "감춘 단어" : "내 단어"} {searching ? `${list.length}개 중 ${shown.length}개` : `${list.length}개`}
            </h1>
            {showHidden ? (
              <button type="button" className="link" onClick={() => switchList(false)}>
                내 단어 보기
              </button>
            ) : (
              hiddenCount > 0 && (
                <button type="button" className="link" onClick={() => switchList(true)}>
                  감춘 단어 {hiddenCount}개 보기
                </button>
              )
            )}
          </div>
          <div aria-live="polite">
            {notice && (
              <div className="list-notice">
                <span>{notice.text}</span>
                {notice.undo && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      const id = notice.undo!;
                      setHidden(id, false).then(
                        () => {
                          setNotice(null);
                          setSelected(id);
                        },
                        (e) => setNotice({ text: messageOf(e), undo: id }),
                      );
                    }}
                  >
                    되돌리기
                  </button>
                )}
              </div>
            )}
          </div>
          {shown.length === 0 ? (
            !guest && (
              <p>
                {searching
                  ? `${showHidden ? "감춘 단어" : "내 단어"}에는 없습니다.`
                  : showHidden
                    ? "감춘 단어가 없습니다."
                    : hiddenCount
                      ? "모두 감춘 단어입니다. 새 단어를 찾아 추가해 보세요."
                      : "아직 단어가 없습니다. 위에서 첫 단어를 찾아 추가해 보세요."}
              </p>
            )
          ) : (
            <ul className="words">
              {shown.map((w) => (
                <li key={w.id} className={w.id === current?.id ? "on" : undefined}>
                  <button type="button" className="row" aria-pressed={w.id === current?.id} onClick={() => show(w.id)}>
                    <span lang="ja" className="term">
                      {w.term}
                    </span>
                    <span className="reading">
                      <span lang="ja">{w.reading}</span> {showHangul && <span>{pronunciationOf(w)}</span>}
                    </span>
                    <span className="meaning">{w.meaningKo}</span>
                    {!guest && (
                      <time dateTime={w.createdAt} title="추가한 날짜">
                        {addedOn(w.createdAt)}
                      </time>
                    )}
                  </button>
                  <button type="button" className="icon" aria-label={`${w.term} 발음 듣기`} onClick={() => speak(w.reading)}>
                    <SpeakerIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="pane detail-pane" aria-label="선택한 단어">
        {current && <Detail key={current.id} word={current} onBack={() => window.history.back()} onLeave={leave} />}
      </section>
    </main>
  );
}

/** 올해 추가한 단어는 월과 일만, 그 전이면 연도까지 */
function addedOn(iso: string) {
  const date = new Date(iso);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("ko-KR", { year, month: "numeric", day: "numeric" });
}

function Detail({ word, onBack, onLeave }: { word: Word; onBack: () => void; onLeave: (text: string, undo?: string) => void }) {
  const { showHangul } = useSettings();
  const guest = useGuest();
  return (
    <>
      <div>
        <button type="button" className="back" onClick={onBack}>
          <BackIcon />
          단어 목록
        </button>
        <div className="detail-reading">
          <span lang="ja">{word.reading}</span>
          {showHangul && <span className="detail-hangul">{pronunciationOf(word)}</span>}
        </div>
        <div lang="ja" className="detail-term" style={{ "--chars": [...word.term].length } as React.CSSProperties}>
          {word.term}
        </div>
        <div className="detail-meaning">
          <div>{word.meaningKo}</div>
          <button type="button" className="btn pill white" onClick={() => speak(word.reading)}>
            <SpeakerIcon />
            발음 듣기
          </button>
        </div>
        {guest ? (
          word.memo && (
            <div className="notes">
              <h2 className="notes-title">메모</h2>
              <p className="memo">{word.memo}</p>
            </div>
          )
        ) : (
          <>
            <Notes word={word} />
            <Manage word={word} onLeave={onLeave} />
          </>
        )}
      </div>
      <Examples word={word} />
    </>
  );
}

/** 메모를 보여 주고, 한글 발음과 메모를 고친다. */
function Notes({ word }: { word: Word }) {
  const { setNotes, makeMemo, memoing } = useWords();
  const [draft, setDraft] = useState<{ pronunciation: string; memo: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const auto = kanaToHangul(word.reading, word.term);

  const save = async (d: { pronunciation: string; memo: string }) => {
    setBusy(true);
    setMessage("");
    try {
      const pronunciation = d.pronunciation.trim();
      // 자동 발음과 같으면 따로 저장하지 않는다.
      await setNotes(word.id, { pronunciationKo: pronunciation === auto ? "" : pronunciation, memo: d.memo.trim() });
      setDraft(null);
    } catch (e) {
      setMessage(messageOf(e));
    }
    setBusy(false);
  };
  const fill = async () => {
    setMessage("");
    try {
      if (!(await makeMemo(word.id))) setMessage("이 단어에는 덧붙일 메모를 찾지 못했습니다.");
    } catch (e) {
      setMessage(messageOf(e));
    }
  };

  if (draft)
    return (
      <form
        className="notes"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void save(draft);
        }}
      >
        <label htmlFor="n-pronunciation">한글 발음</label>
        <input id="n-pronunciation" autoComplete="off" maxLength={MAX_QUERY} placeholder={auto} value={draft.pronunciation} onChange={(e) => setDraft({ ...draft, pronunciation: e.target.value })} />
        <label htmlFor="n-memo">메모</label>
        <textarea id="n-memo" rows={3} maxLength={MAX_MEMO} value={draft.memo} onChange={(e) => setDraft({ ...draft, memo: e.target.value })} />
        {message && <p role="alert">{message}</p>}
        <div className="buttons">
          <button type="submit" className="btn pill accent" disabled={busy}>
            저장
          </button>
          <button type="button" className="btn pill outline" disabled={busy} onClick={() => setDraft(null)}>
            취소
          </button>
        </div>
      </form>
    );

  return (
    <div className="notes">
      <h2 className="notes-title">메모</h2>
      <div aria-live="polite">
        {word.memo ? <p className="memo">{word.memo}</p> : <p>{memoing.has(word.id) ? "메모를 만드는 중입니다." : message || "아직 메모가 없습니다."}</p>}
      </div>
      <div className="notes-actions">
        {!word.memo && !memoing.has(word.id) && (
          <button type="button" className="link" onClick={() => void fill()}>
            메모 자동으로 채우기
          </button>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            setMessage("");
            setDraft({ pronunciation: pronunciationOf(word), memo: word.memo });
          }}
        >
          발음·메모 고치기
        </button>
      </div>
    </div>
  );
}

function Examples({ word }: { word: Word }) {
  const { making, makeExamples } = useWords();
  return (
    <div>
      <h2 className="examples-title">예문</h2>
      {word.examples.map((e) => (
        <div key={e.id} className="example">
          <div>
            <div lang="ja" className="example-text">
              {e.text.slice(0, e.targetStart)}
              <b>{e.text.slice(e.targetStart, e.targetEnd)}</b>
              {e.text.slice(e.targetEnd)}
            </div>
            <div>{e.meaningKo}</div>
          </div>
          <button type="button" className="icon ring" aria-label="예문 듣기" onClick={() => void playExample(e)}>
            <SpeakerIcon />
          </button>
        </div>
      ))}
      <div aria-live="polite">
        {making.has(word.id) ? (
          <p className="examples-note">예문을 만드는 중입니다.</p>
        ) : (
          word.examples.length === 0 && (
            <div className="examples-note">
              <p>{word.examplesStatus === "failed" ? "예문을 만들지 못했습니다." : "아직 예문이 없습니다."}</p>
              <button type="button" className="btn pill outline" onClick={() => void makeExamples(word.id)}>
                {word.examplesStatus === "failed" ? "다시 만들기" : "예문 만들기"}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** 감추기와 삭제 */
function Manage({ word, onLeave }: { word: Word; onLeave: (text: string, undo?: string) => void }) {
  const { remove, setHidden } = useWords();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) cancel.current?.focus();
  }, [asking]);

  const run = async (action: () => Promise<void>, text: string, undo?: string) => {
    setBusy(true);
    setError("");
    try {
      await action();
      onLeave(text, undo);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  return (
    <div className="manage">
      {asking ? (
        <div role="group" aria-label="단어 삭제">
          <p>
            <span lang="ja">{word.term}</span> 단어와 예문, 퀴즈 기록을 지웁니다. 되돌릴 수 없습니다.
          </p>
          <div className="buttons">
            <button type="button" className="btn pill accent" disabled={busy} onClick={() => run(() => remove(word.id), `${word.term} 단어를 삭제했습니다.`)}>
              삭제하기
            </button>
            <button ref={cancel} type="button" className="btn pill outline" onClick={() => setAsking(false)}>
              취소
            </button>
          </div>
        </div>
      ) : (
        <div className="buttons">
          {word.hidden ? (
            <button type="button" className="btn pill outline" disabled={busy} onClick={() => run(() => setHidden(word.id, false), `${word.term} 단어를 내 단어로 옮겼습니다.`)}>
              다시 보이기
            </button>
          ) : (
            <button type="button" className="btn pill outline" disabled={busy} onClick={() => run(() => setHidden(word.id, true), `${word.term} 단어를 감췄습니다.`, word.id)}>
              다 외웠어요, 감추기
            </button>
          )}
          <button type="button" className="btn pill outline" disabled={busy} onClick={() => setAsking(true)}>
            삭제
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
