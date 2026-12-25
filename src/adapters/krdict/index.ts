import "server-only";
import { AppError } from "@/core/errors";
import type { Dictionary } from "@/core/ports";
import { parseSearch } from "./parse";

const ENDPOINT = "https://krdict.korean.go.kr/api/search";

/** 한국어기초사전 오픈 API (일본어 대역어) */
export function krdictDictionary(key: string): Dictionary {
  return {
    async search(query) {
      const params = new URLSearchParams({ key, q: query, part: "word", translated: "y", trans_lang: "2", advanced: "y", method: "exact", num: "20" });
      let xml: string;
      try {
        const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(6000), cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        xml = await res.text();
      } catch (cause) {
        throw new AppError("unavailable", "krdict 연결 실패", { cause });
      }
      return parseSearch(xml, query);
    },
  };
}
