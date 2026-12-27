"use client";

import { createContext, use, useEffect, useState, type ReactNode } from "react";
import type { AccountStatus } from "@/core/types";
import { api, messageOf } from "./api";

type Store = { account: AccountStatus | null; signOut: () => Promise<void> };
const Context = createContext<Store | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountStatus | null>(null);
  useEffect(() => {
    // 계정을 확인하지 못해도 단어장은 그대로 쓸 수 있다.
    api.account().then(setAccount, () => {});
  }, []);
  const signOut = async () => {
    await api.signOut();
    setAccount((a) => a && { ...a, email: null });
  };
  return <Context value={{ account, signOut }}>{children}</Context>;
}

function useAccount(): Store {
  const store = use(Context);
  if (!store) throw new Error("AccountProvider가 없습니다.");
  return store;
}

/** 로그인하지 않았을 때만 보인다. 서버가 Google로 보내므로 Link를 쓰지 않는다. */
export function LoginLink() {
  const { account } = useAccount();
  if (!account?.enabled || account.email !== null) return null;
  return (
    <a href="/auth/login" className="login-link">
      로그인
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
