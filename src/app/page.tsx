"use client";

import { Wordbook } from "@/client/wordbook";
import { SiteFooter } from "@/client/ui";
import { WithWords } from "@/client/words-context";

export default function Page() {
  return (
    <>
      <WithWords>{(words) => <Wordbook words={words} />}</WithWords>
      <SiteFooter />
    </>
  );
}
