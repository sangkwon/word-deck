import { MAX_QUERY } from "@/core/words/validate";
import { GoogleButton } from "./account";

/** 로그인하지 않았을 때의 찾는 칸. 예시 단어만 거르고, 사전은 찾지 않는다. */
export function GuestSearch({ query, onQuery, missing }: { query: string; onQuery: (q: string) => void; missing: boolean }) {
  return (
    <div className="add">
      <div>
        <div className="add-head">
          <label htmlFor="f-word">예시 단어 찾기</label>
        </div>
        <div className="add-line guest-line">
          <input id="f-word" type="search" autoComplete="off" autoCapitalize="off" maxLength={MAX_QUERY} placeholder="소금, 塩, しお" value={query} onChange={(e) => onQuery(e.target.value)} />
        </div>
      </div>
      {(missing || !query.trim()) && (
        <div className="guest-card" aria-live="polite">
          <div>
            <b>{missing ? "예시 단어에는 없습니다" : "예시 단어로 둘러보는 중입니다"}</b>
            <p>{missing ? "로그인하면 사전에서 찾아 바로 추가할 수 있습니다." : "로그인하면 일본어 단어를 모으고, 듣고, 퀴즈로 외우는 내 단어장이 열립니다. 무료입니다."}</p>
          </div>
          <GoogleButton />
        </div>
      )}
    </div>
  );
}
