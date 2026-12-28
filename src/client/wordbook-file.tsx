"use client";

import { useRef, useState } from "react";
import { IMPORT_BATCH, readWordbookFile, wordbookFile, type ParsedFile } from "@/core/words/file";
import { useAccount, useGuest } from "./account";
import { api, messageOf } from "./api";
import { useWords } from "./words-context";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // 바로 지우면 내려받기가 시작되지 않는 브라우저가 있다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** 오늘 날짜(기기 시간). 2026-12-27 */
const today = () => new Date().toLocaleDateString("sv-SE");

/** 단어 전체를 파일로 내려받고 개수를 돌려준다. 다른 기기에서 바꾼 것까지 담도록 새로 받는다. */
export async function exportWordbook(): Promise<number> {
  const words = await api.words();
  download(`word-deck-${today()}.json`, wordbookFile(words));
  return words.length;
}

/** 설정 화면의 단어장 파일 칸. 내보내기와 가져오기 */
export function WordbookFile() {
  const { account } = useAccount();
  const guest = useGuest();
  const { reload } = useWords();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<ParsedFile | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (!account || guest) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };

  const exportAll = () =>
    run(async () => {
      setPicked(null);
      setMessage(`단어 ${await exportWordbook()}개를 파일로 내보냈습니다.`);
    });

  const pick = (file: File) =>
    run(async () => {
      setPicked(null);
      const parsed = readWordbookFile(await file.text(), await api.words());
      if (parsed.fresh.length) setPicked(parsed);
      else setMessage(`새로 가져올 단어가 없습니다. ${rest(parsed)}`);
    });

  const importAll = ({ fresh, ...others }: ParsedFile) =>
    run(async () => {
      let added = 0;
      try {
        for (let i = 0; i < fresh.length; i += IMPORT_BATCH) added += await api.importWords(fresh.slice(i, i + IMPORT_BATCH));
      } catch (e) {
        throw added ? new Error(`${added}개까지 가져온 뒤 멈췄습니다. 같은 파일을 다시 가져오면 나머지를 이어서 넣습니다. ${messageOf(e)}`) : e;
      } finally {
        if (added) reload();
      }
      setPicked(null);
      setMessage(`단어 ${added}개를 가져왔습니다. ${rest(others)}`);
    });

  return (
    <section aria-labelledby="s-file">
      <h2 id="s-file">단어장 파일</h2>
      <div className="setting">
        <span>
          <span className="setting-name">내보내기</span>
          <span className="setting-note">단어 전체를 발음, 메모, 예문과 함께 파일 하나로 저장합니다. 퀴즈 기록과 예문 음성은 빠집니다.</span>
        </span>
        <button type="button" className="btn pill outline" disabled={busy} onClick={() => void exportAll()}>
          내보내기
        </button>
      </div>
      <div className="setting">
        <span>
          <span className="setting-name">가져오기</span>
          <span className="setting-note">내보낸 파일에서 단어장에 없는 단어만 추가합니다. 이미 있는 단어는 바꾸지 않습니다.</span>
        </span>
        <button type="button" className="btn pill outline" disabled={busy} onClick={() => input.current?.click()}>
          파일 고르기
        </button>
        <input
          ref={input}
          type="file"
          hidden
          aria-label="단어장 파일"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // 같은 파일을 다시 골라도 알아차리게 비운다.
            e.target.value = "";
            if (file) void pick(file);
          }}
        />
      </div>
      {picked && (
        <div className="file-notice" role="group" aria-label="단어 가져오기">
          <p>
            새 단어 {picked.fresh.length}개를 추가합니다. {rest(picked)}
          </p>
          <div className="buttons">
            <button type="button" className="btn pill accent" disabled={busy} onClick={() => void importAll(picked)}>
              {busy ? "가져오는 중" : "가져오기"}
            </button>
            <button type="button" className="btn pill outline" disabled={busy} onClick={() => setPicked(null)}>
              취소
            </button>
          </div>
        </div>
      )}
      <div aria-live="polite">{message && <p className="file-notice">{message}</p>}</div>
      {error && (
        <p role="alert" className="file-notice">
          {error}
        </p>
      )}
    </section>
  );
}

/** 추가하지 않는 단어를 알리는 글 */
const rest = ({ known, broken }: Omit<ParsedFile, "fresh">) =>
  [known && `이미 있는 단어 ${known}개는 그대로 둡니다.`, broken && `형식이 맞지 않는 ${broken}개는 뺍니다.`].filter(Boolean).join(" ");
