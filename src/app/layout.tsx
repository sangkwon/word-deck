import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_KR, Klee_One } from "next/font/google";
import type { ReactNode } from "react";
import { AccountProvider, LoginNotice } from "@/client/account";
import { ConsentGate } from "@/client/consent";
import { ThemeSync } from "@/client/settings";
import { Header } from "@/client/ui";
import { WordsProvider } from "@/client/words-context";
import { THEME_COLOR, THEME_SCRIPT } from "@/core/theme";
import { deployVersion } from "@/core/version";
import "./globals.css";

const sans = IBM_Plex_Sans_KR({ weight: ["400", "500", "600", "700"], subsets: ["latin"], preload: false, variable: "--font-sans" });
const klee = Klee_One({ weight: ["400", "600"], subsets: ["latin"], preload: false, variable: "--font-klee" });

export const metadata: Metadata = {
  title: "일본어 단어장",
  description: "단어를 모으고, 듣고, 퀴즈로 외우는 단어장",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "단어장", statusBarStyle: "default" },
};

// 설치해서 열면 화면 끝까지 쓴다. 노치와 홈 막대 자리는 globals.css에서 비운다.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${klee.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <ThemeSync />
        <AccountProvider>
          <Header version={deployVersion(process.env)} />
          <LoginNotice />
          <WordsProvider>
            <ConsentGate>{children}</ConsentGate>
          </WordsProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
