"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { CONTACT } from "@/core/consent";
import { rubyParts, type RubyPart } from "@/core/text";
import { LoginLink } from "./account";

const PAGES = [
  ["/", "단어장"],
  ["/quiz", "단어 퀴즈"],
  ["/blank", "빈칸 채우기"],
  ["/speak", "따라 읽기"],
] as const;

/** 단어장을 보는 중에 단어장 메뉴를 눌렀다는 신호 */
export const HOME_EVENT = "word-deck:home";

/** 앱 안의 다른 화면에서 설정을 열었는지. 주소로 바로 열었거나 새로 고쳤으면 false */
let openedInApp = false;

/** 설정을 열기 전에 보던 화면으로 돌아간다. 돌아갈 화면이 없으면 단어장으로 간다. */
export function SettingsBack() {
  const router = useRouter();
  return (
    <button type="button" className="back" onClick={() => (openedInApp ? router.back() : router.replace("/"))}>
      <BackIcon />
      이전
    </button>
  );
}

export function Header({ version }: { version: string | null }) {
  const path = usePathname();
  return (
    <header className="header">
      <div className="brand">
        {/* 앱 안에서 옮기는 Link와 달리 a는 첫 화면을 서버에서 새로 불러온다. 설치한 앱에는 새로고침 버튼이 없다. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">
          <Logo />
          일본어 단어장
        </a>
        {version && <small className="version">{version}</small>}
      </div>
      <nav aria-label="주요 화면">
        {PAGES.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            onNavigate={(e) => {
              if (href !== "/" || path !== "/") return;
              e.preventDefault();
              window.dispatchEvent(new Event(HOME_EVENT));
            }}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Link
        href="/settings"
        className="settings-link"
        aria-current={path === "/settings" ? "page" : undefined}
        onNavigate={(e) => {
          if (path === "/settings") e.preventDefault();
          else openedInApp = true;
        }}
      >
        <SettingsIcon />
        설정
      </Link>
      <LoginLink />
    </header>
  );
}

/** 탭 아이콘(src/app/icon.svg)과 같은 그림 */
function Logo() {
  return (
    <svg aria-hidden="true" className="logo" width="32" height="32" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="112" fill="#fff1eb" />
      <g strokeWidth="96" strokeLinecap="round" transform="translate(256 256) scale(1.16) translate(-256 -256)">
        <path stroke="#f6b4a8" d="M106 160L181 352M256 160L331 352" />
        <path stroke="#ea8a83" strokeOpacity=".86" d="M181 352L256 160" />
        <path stroke="#ea8a83" strokeOpacity=".86" d="M331 352L406 160" />
      </g>
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
      <circle cx="16" cy="7" r="3" />
      <circle cx="8" cy="17" r="3" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function SpeakerIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
      <path d="M15.5 9a4 4 0 0 1 0 6" />
      <path d="M18 6.5a8 8 0 0 1 0 11" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </svg>
  );
}

/** 한자 위에 읽기를 붙인 글 */
export function Ruby({ parts }: { parts: RubyPart[] }) {
  return parts.map((p, i) =>
    p.ruby ? (
      <ruby key={i}>
        {p.text}
        <rt>{p.ruby}</rt>
      </ruby>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}

export const WordRuby = ({ word }: { word: { term: string; reading: string } }) => <Ruby parts={rubyParts(word.term, word.reading)} />;

export function EmptyNotice({ children }: { children: ReactNode }) {
  return (
    <main className="notice">
      <p>{children}</p>
      <Link href="/" className="btn dark">
        단어장으로 가기
      </Link>
    </main>
  );
}

/** 첫 화면 맨 아래. 처리방침은 다른 글과 구분되게 굵게 쓴다. */
export function SiteFooter() {
  return (
    <footer className="site-foot">
      <Link href="/terms">이용약관</Link>
      <Link href="/privacy">
        <b>개인정보 처리방침</b>
      </Link>
      <a href={`mailto:${CONTACT}`}>문의</a>
    </footer>
  );
}
