"use client";

import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import type { AccountStatus } from "@/core/types";
import { api, messageOf } from "./api";

type Store = {
  /** 아직 확인하지 못했으면 null */
  account: AccountStatus | null;
  error: string;
  reload: () => void;
  signOut: () => Promise<void>;
};
const Context = createContext<Store | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [error, setError] = useState("");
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
  return <Context value={{ account, error, reload, signOut }}>{children}</Context>;
}

export function useAccount(): Store {
  const store = use(Context);
  if (!store) throw new Error("AccountProvider가 없습니다.");
  return store;
}

const isGuest = (account: AccountStatus | null) => account !== null && account.enabled && account.email === null;
/** 로그인하지 않고 예시 단어로 둘러보는 중인지 */
export const useGuest = (): boolean => isGuest(useAccount().account);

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
    <a href="/auth/login" className="btn google">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      Google로 로그인
    </a>
  );
}

const PROBLEMS: Record<string, string> = {
  denied: "등록된 계정만 로그인할 수 있습니다.",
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
  const { account, signOut } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!account?.enabled) return null;

  const leave = async () => {
    setBusy(true);
    setError("");
    try {
      await signOut();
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
          <button type="button" className="btn pill outline" disabled={busy} onClick={() => void leave()}>
            로그아웃
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
