"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useAccount } from "@/client/account";
import { messageOf } from "@/client/api";
import { SettingsBack } from "@/client/ui";
import { exportWordbook } from "@/client/wordbook-file";

export default function Page() {
  const { account, error: loadError, withdraw, withdrawn } = useAccount();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [backup, setBackup] = useState("");
  const [backupError, setBackupError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await withdraw();
    } catch (e) {
      setError(`${messageOf(e)} 탈퇴가 끝나지 않았습니다. 일부가 이미 지워졌을 수 있으니 다시 눌러 마쳐 주세요.`);
    }
    setBusy(false);
  };

  const save = async () => {
    setBusy(true);
    setBackup("");
    setBackupError("");
    try {
      setBackup(`단어 ${await exportWordbook()}개를 파일로 내려받았습니다. 파일이 저장됐는지 확인한 뒤 탈퇴해 주세요.`);
    } catch (e) {
      setBackupError(messageOf(e));
    }
    setBusy(false);
  };

  if (withdrawn)
    return (
      <main className="pane doc">
        <h1>탈퇴했습니다</h1>
        <p role="status">계정과 단어, 학습 기록을 모두 지웠습니다.</p>
        <p>
          <Link href="/">첫 화면으로</Link>
        </p>
      </main>
    );
  if (!account?.email)
    return (
      <main className="pane doc">
        <h1>탈퇴</h1>
        {loadError ? <p role="alert">{loadError}</p> : account && <p>{account.enabled ? "로그인한 뒤에 탈퇴할 수 있습니다." : "로그인을 쓰지 않는 단어장입니다."}</p>}
      </main>
    );
  return (
    <main className="pane doc">
      {account.agreed && <SettingsBack />}
      <h1>탈퇴</h1>
      <p>
        <span className="account-email">{account.email}</span> 계정과 아래 정보를 바로 지웁니다. <b>지운 뒤에는 되돌릴 수 없습니다.</b>
      </p>
      <dl className="consent-detail withdraw-detail">
        <dt>지우는 것</dt>
        <dd>로그인 정보, 단어와 메모, 예문과 음성, 퀴즈와 따라 읽기 기록, 동의 기록</dd>
        <dt>남는 것</dt>
        <dd>누가 찾았는지 알 수 없는 사전 검색어와 결과, 이미 Google에 보낸 내용, 서버 접속 기록. 자세한 내용은 <Link href="/privacy">개인정보 처리방침</Link>에 있습니다.</dd>
      </dl>
      {account.agreed && (
        <section className="withdraw-backup" aria-labelledby="w-backup">
          <h2 id="w-backup">먼저 단어장을 백업하세요</h2>
          <p>단어, 발음, 메모, 예문을 파일 하나로 내려받습니다. 나중에 다시 가입하면 설정에서 가져올 수 있습니다. 예문 음성과 퀴즈, 따라 읽기 기록은 담기지 않습니다.</p>
          <button type="button" className="btn outline" disabled={busy} onClick={() => void save()}>
            단어장 내려받기
          </button>
          <div aria-live="polite">{backup && <p className="file-notice">{backup}</p>}</div>
          {backupError && <p role="alert">{backupError}</p>}
        </section>
      )}
      <form onSubmit={(e) => void submit(e)}>
        <label className="consent-check">
          <input type="checkbox" checked={checked} disabled={busy} onChange={(e) => setChecked(e.target.checked)} />
          <span>
            <b>모두 지워지고 되돌릴 수 없는 것을 확인했습니다.</b>
          </span>
        </label>
        <div className="buttons">
          <button type="submit" className="btn dark" disabled={busy || !checked}>
            {busy ? "지우는 중입니다" : "탈퇴하고 모두 지우기"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
