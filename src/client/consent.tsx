"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { CONSENT_ITEMS, type ConsentItem } from "@/core/consent";
import { useAccount, useNeedsConsent } from "./account";
import { messageOf } from "./api";

const OPEN = ["/terms", "/privacy", "/withdraw", "/licenses"];

/** 로그인한 뒤 가입 확인을 마칠 때까지 다른 화면 대신 보인다. 약관, 처리방침, 탈퇴는 열어 둔다. */
export function ConsentGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  // 글을 읽고 돌아와도 체크한 것이 남게 여기에 둔다.
  const [checked, setChecked] = useState<ReadonlySet<ConsentItem>>(new Set());
  return useNeedsConsent() && !OPEN.includes(path) ? <ConsentForm checked={checked} setChecked={setChecked} /> : children;
}

function ConsentForm({ checked, setChecked }: { checked: ReadonlySet<ConsentItem>; setChecked: (next: ReadonlySet<ConsentItem>) => void }) {
  const { account, agree, decline } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(agree);
  };
  const check = (item: ConsentItem, label: ReactNode) => (
    <label className="consent-check">
      <input
        type="checkbox"
        checked={checked.has(item)}
        onChange={(e) => {
          const next = new Set(checked);
          if (e.target.checked) next.add(item);
          else next.delete(item);
          setChecked(next);
        }}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <main className="pane doc">
      <h1>시작하기 전에 확인해 주세요</h1>
      <p>
        <span className="account-email">{account?.email}</span> 계정으로 로그인했습니다. 아래 네 가지를 모두 확인해야 단어장을 쓸 수 있습니다. 유럽경제지역, 스위스, 영국에서는 아직 가입할 수 없습니다.
      </p>
      <form onSubmit={submit}>
        {check("adult", <b>만 18세 이상입니다.</b>)}
        {check(
          "terms",
          <b>
            <Link href="/terms">이용약관</Link>에 동의합니다.
          </b>,
        )}
        {check(
          "privacy",
          <>
            <b>
              <Link href="/privacy">개인정보 처리방침</Link>을 확인했습니다.
            </b>{" "}
            이메일, 이름, 프로필 사진 주소와 학습 기록을 저장합니다.
          </>,
        )}
        {check(
          "google",
          <>
            <b>찾는 말과 단어가 Google로 전달되는 데 동의합니다.</b> 단어와 예문, 음성을 만드는 데 씁니다.
          </>,
        )}
        <dl className="consent-detail">
          <dt>받는 곳</dt>
          <dd>Google LLC(미국 등 Google 서버가 있는 나라)</dd>
          <dt>보내는 것</dt>
          <dd>사전에 없는 검색어, 추가한 단어와 읽기, 뜻, 예문. 이메일과 이름은 보내지 않습니다.</dd>
          <dt>쓰는 곳</dt>
          <dd>답을 만들고, Google 제품을 개선합니다. Google 직원 등이 내용을 읽을 수 있으니 검색어와 뜻에 개인정보를 적지 마세요.</dd>
          <dt>시기와 기간</dt>
          <dd>기능을 쓸 때마다 인터넷으로 보내고, Google 약관에 따라 보관합니다.</dd>
          <dt>거부하면</dt>
          <dd>단어장을 쓸 수 없습니다. 로그인하지 않고 예시 단어는 볼 수 있습니다.</dd>
        </dl>
        <div className="buttons">
          <button type="submit" className="btn dark" disabled={busy || checked.size < CONSENT_ITEMS.length}>
            확인하고 시작하기
          </button>
          <button type="button" className="btn outline" disabled={busy} onClick={() => void run(decline)}>
            동의하지 않고 나가기
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <p className="setting-note">동의하지 않고 나가면 로그아웃하고, 방금 만든 계정을 지웁니다. 이미 쓰던 계정과 단어는 지우지 않으니, 지우려면 <Link href="/withdraw">탈퇴</Link>해 주세요.</p>
      </form>
    </main>
  );
}

/** 처음 녹음하려 할 때 보인다. 동의하지 않아도 다른 기능은 모두 쓸 수 있다. */
export function RecordingConsent({ onClose }: { onClose: () => void }) {
  const { setRecording } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const agree = async () => {
    setBusy(true);
    setError("");
    try {
      await setRecording(true);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <section className="recording-consent" aria-labelledby="c-recording">
      <h2 id="c-recording">녹음을 Google로 보내도 될까요? (선택)</h2>
      <dl className="consent-detail">
        <dt>받는 곳</dt>
        <dd>Google LLC(미국 등 Google 서버가 있는 나라)</dd>
        <dt>보내는 것</dt>
        <dd>따라 읽기에서 녹음한 목소리. 이메일과 이름은 보내지 않습니다.</dd>
        <dt>쓰는 곳</dt>
        <dd>
          발음을 확인하고, <b>Google 제품을 개선합니다. Google 직원 등이 녹음을 들을 수 있습니다.</b> 녹음할 때 이름이나 연락처를 말하지 마세요.
        </dd>
        <dt>시기와 기간</dt>
        <dd>녹음을 끝낼 때마다 인터넷으로 보내고, Google 약관에 따라 보관합니다. 단어장에는 녹음을 저장하지 않고 들린 소리만 남깁니다.</dd>
        <dt>거부하면</dt>
        <dd>발음 확인만 쓸 수 없습니다. 동의한 뒤에도 설정에서 거둘 수 있지만, 이미 보낸 녹음은 되돌릴 수 없습니다.</dd>
      </dl>
      <div className="buttons">
        <button type="button" className="btn pill dark" disabled={busy} onClick={() => void agree()}>
          동의하고 녹음 쓰기
        </button>
        <button type="button" className="btn pill outline" disabled={busy} onClick={onClose}>
          동의하지 않기
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
