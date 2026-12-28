"use client";

import Link from "next/link";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import { CONTACT } from "@/core/consent";
import type { AccountStatus } from "@/core/types";
import { api, messageOf } from "./api";

type Store = {
  /** 아직 확인하지 못했으면 null */
  account: AccountStatus | null;
  error: string;
  reload: () => void;
  signOut: () => Promise<void>;
  agree: () => Promise<void>;
  decline: () => Promise<void>;
  /** 계정과 데이터를 모두 지운다. */
  withdraw: () => Promise<void>;
  /** 방금 탈퇴했는지. 로그아웃하면 화면이 새로 그려지므로 화면이 아니라 여기에 둔다. */
  withdrawn: boolean;
  /** 녹음을 보내는 데 동의하거나 거둔다. */
  setRecording: (on: boolean) => Promise<void>;
};
const Context = createContext<Store | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [error, setError] = useState("");
  const [withdrawn, setWithdrawn] = useState(false);
  const load = useCallback(() => api.account().then(setAccount, (e) => setError(messageOf(e))), []);
  useEffect(() => void load(), [load]);

  const reload = () => {
    setError("");
    void load();
  };
  const signOut = async () => {
    await api.signOut();
    setAccount((a) => a && { ...a, email: null });
  };
  const agree = async () => {
    await api.agree();
    setAccount((a) => a && { ...a, agreed: true });
  };
  const decline = async () => {
    await api.decline();
    setAccount((a) => a && { ...a, email: null });
  };
  const withdraw = async () => {
    await api.withdraw();
    setWithdrawn(true);
    setAccount((a) => a && { ...a, email: null });
  };
  const setRecording = async (on: boolean) => {
    await api.setRecording(on);
    setAccount((a) => a && { ...a, recording: on });
  };
  return <Context value={{ account, error, reload, signOut, agree, decline, withdraw, withdrawn, setRecording }}>{children}</Context>;
}

export function useAccount(): Store {
  const store = use(Context);
  if (!store) throw new Error("AccountProvider가 없습니다.");
  return store;
}

const isGuest = (account: AccountStatus | null) => account !== null && account.enabled && account.email === null;
/** 로그인하지 않고 예시 단어로 둘러보는 중인지 */
export const useGuest = (): boolean => isGuest(useAccount().account);

/** 로그인했지만 가입 확인을 아직 마치지 않았는지 */
export const useNeedsConsent = (): boolean => {
  const { account } = useAccount();
  return account !== null && account.email !== null && !account.agreed;
};

/** 로그인하지 않았을 때만 보인다. 서버가 Google로 보내므로 Link를 쓰지 않는다. */
export function LoginLink() {
  if (!useGuest()) return null;
  return (
    <a href="/auth/login" className="login-link">
      로그인
    </a>
  );
}

export function GoogleButton() {
  return (
    <div className="google-login">
      <a href="/auth/login" className="btn google">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Google로 로그인
      </a>
      <p>
        만 18세 이상만 쓸 수 있습니다. <Link href="/terms">이용약관</Link> · <Link href="/privacy">개인정보 처리방침</Link>
      </p>
    </div>
  );
}

const PROBLEMS: Record<string, string> = {
  denied: "지금은 새로 가입할 수 없습니다. 이미 가입한 계정으로 로그인해 주세요.",
  age: `Google 계정에 만 18세 미만으로 나와 로그인할 수 없습니다. 나이가 잘못 나왔거나 계정을 지우고 싶으면 ${CONTACT}으로 알려 주세요.`,
  region: "유럽경제지역, 스위스, 영국에서는 아직 가입할 수 없습니다. 방금 만든 계정은 남기지 않습니다.",
  failed: "로그인하지 못했습니다. 다시 해 주세요.",
};

/** 로그인하고 돌아왔는데 문제가 있었으면 알린다. */
export function LoginNotice() {
  const [text, setText] = useState("");
  useEffect(() => {
    const url = new URL(window.location.href);
    const problem = url.searchParams.get("login");
    if (!problem) return;
    url.searchParams.delete("login");
    window.history.replaceState(window.history.state, "", url);
    // 주소는 브라우저에서만 읽을 수 있어 그린 뒤에 채운다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(PROBLEMS[problem] ?? "");
  }, []);
  return (
    <div role="alert" className={text ? "login-notice" : undefined}>
      {text}
    </div>
  );
}

/** 설정 화면의 계정 칸 */
export function AccountSection() {
  const { account, signOut, setRecording } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!account?.enabled) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  return (
    <section aria-labelledby="s-account">
      <h2 id="s-account">계정</h2>
      <div className="setting">
        <span>
          <span className="setting-name">{account.email === null ? "로그인하지 않았습니다" : "Google로 로그인했습니다"}</span>
          {account.email && <span className="setting-note account-email">{account.email}</span>}
        </span>
        {account.email === null ? (
          <a href="/auth/login" className="btn pill outline">
            로그인
          </a>
        ) : (
          <button type="button" className="btn pill outline" disabled={busy} onClick={() => void run(signOut)}>
            로그아웃
          </button>
        )}
      </div>
      {account.email !== null && (
        <div className="setting">
          <span>
            <span className="setting-name">따라 읽기 녹음</span>
            <span className="setting-note">{account.recording ? "녹음을 Google로 보내 발음을 확인하는 데 동의했습니다." : "녹음을 보내지 않습니다. 따라 읽기 화면에서 내용을 보고 동의할 수 있습니다."}</span>
          </span>
          {account.recording ? (
            <button type="button" className="btn pill outline" disabled={busy} onClick={() => void run(() => setRecording(false))}>
              동의 거두기
            </button>
          ) : (
            <Link href="/speak" className="btn pill outline">
              따라 읽기
            </Link>
          )}
        </div>
      )}
      {account.email !== null && (
        <div className="setting">
          <span>
            <span className="setting-name">탈퇴</span>
            <span className="setting-note">계정과 단어, 학습 기록을 모두 지웁니다.</span>
          </span>
          <Link href="/withdraw" className="btn pill outline">
            탈퇴하기
          </Link>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
