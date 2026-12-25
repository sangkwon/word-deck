import type { Metadata } from "next";
import { IBM_Plex_Sans_KR, Klee_One } from "next/font/google";
import type { ReactNode } from "react";
import { Header } from "@/client/ui";
import { WordsProvider } from "@/client/words-context";
import "./globals.css";

const sans = IBM_Plex_Sans_KR({ weight: ["400", "500", "600", "700"], subsets: ["latin"], preload: false, variable: "--font-sans" });
const klee = Klee_One({ weight: ["400", "600"], subsets: ["latin"], preload: false, variable: "--font-klee" });

export const metadata: Metadata = {
  title: "일본어 단어장",
  description: "단어를 모으고, 듣고, 퀴즈로 외우는 단어장",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${klee.variable}`}>
      <body>
        <Header />
        <WordsProvider>{children}</WordsProvider>
      </body>
    </html>
  );
}
