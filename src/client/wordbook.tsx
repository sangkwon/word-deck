"use client";

import { useEffect, useRef, useState } from "react";
import type { Word } from "@/core/types";
import { AddWord } from "./add-word";
import { messageOf } from "./api";
import { playExample, speak } from "./sound";
import { SpeakerIcon } from "./ui";
import { useWords } from "./words-context";

const NARROW = "(max-width: 760px)";

export function Wordbook({ words }: { words: Word[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  // 폰에서는 목록과 상세를 한 화면씩 보여 준다. 넓은 화면에서는 쓰지 않는 상태다.
  const [open, setOpen] = useState(false);
  const current = words.find((w) => w.id === selected) ?? words[0];

  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);

  const show = (id: string) => {
    setSelected(id);
    if (open || !matchMedia(NARROW).matches) return;
    // 휴대폰의 뒤로 가기로도 목록에 돌아가게 한다.
    window.history.pushState(null, "");
    setOpen(true);
    window.scrollTo(0, 0);
  };

  return (
    <main className={open && current ? "split show-detail" : "split"}>
      <section className="pane list-pane">
        <AddWord words={words} onAdded={(w) => setSelected(w.id)} />
        <div>
          <h1 className="list-title">내 단어 {words.length}개</h1>
          {words.length === 0 ? (
            <p>아직 단어가 없습니다. 위에서 첫 단어를 추가해 보세요.</p>
          ) : (
            <ul className="words">
              {words.map((w) => (
                <li key={w.id} className={w.id === current?.id ? "on" : undefined}>
                  <button type="button" className="row" aria-pressed={w.id === current?.id} onClick={() => show(w.id)}>
                    <span lang="ja" className="term">
                      {w.term}
                    </span>
                    <span lang="ja" className="reading">
                      {w.reading}
                    </span>
                    <span className="meaning">{w.meaningKo}</span>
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
        {current && <Detail key={current.id} word={current} onBack={() => window.history.back()} onRemoved={() => open && window.history.back()} />}
      </section>
    </main>
  );
}

function Detail({ word, onBack, onRemoved }: { word: Word; onBack: () => void; onRemoved: () => void }) {
  return (
    <>
      <div>
        <button type="button" className="back" onClick={onBack}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          단어 목록
        </button>
        <div lang="ja" className="detail-reading">
          {word.reading}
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
      </div>
      <Examples word={word} />
      <Remove word={word} onRemoved={onRemoved} />
    </>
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

function Remove({ word, onRemoved }: { word: Word; onRemoved: () => void }) {
  const { remove } = useWords();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) cancel.current?.focus();
  }, [asking]);

  if (!asking)
    return (
      <button type="button" className="link remove" onClick={() => setAsking(true)}>
        단어 삭제
      </button>
    );
  return (
    <div className="remove" role="group" aria-label="단어 삭제">
      <p>
        <span lang="ja">{word.term}</span> 단어와 예문, 퀴즈 기록을 지웁니다. 되돌릴 수 없습니다.
      </p>
      <div className="buttons">
        <button
          type="button"
          className="btn pill accent"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await remove(word.id);
              onRemoved();
            } catch (e) {
              setError(messageOf(e));
              setBusy(false);
            }
          }}
        >
          삭제
        </button>
        <button ref={cancel} type="button" className="btn pill outline" onClick={() => setAsking(false)}>
          취소
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
