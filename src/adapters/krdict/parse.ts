import { XMLParser } from "fast-xml-parser";
import { AppError } from "@/core/errors";
import { isKana } from "@/core/text";
import type { Pos, RawCandidate } from "@/core/types";

const JAPANESE = "일본어";
const POS_MAP: Record<string, Pos> = { 명사: "noun", 의존명사: "noun", 동사: "verb", 형용사: "adjective", 부사: "adverb" };

const LISTS = new Set(["item", "sense", "translation"]);
const parser = new XMLParser({ parseTagValue: false, trimValues: true, isArray: (name) => LISTS.has(name) });

type Translation = { trans_lang?: string; trans_word?: string };
type Sense = { definition?: string; translation?: Translation[] };
type Item = { word?: string; pos?: string; sense?: Sense[] };

/**
 * 대역어 한 덩어리를 표기와 읽기로 나눈다.
 * "しお【塩】。しょくえん【食塩】" → [塩 しお], [食塩 しょくえん]
 */
export function parseTransWord(s: string): { term: string; reading: string }[] {
  return s
    .split(/[。、,;，；]/)
    .map((part) => part.trim())
    .flatMap((part) => {
      const m = /^(.+?)\s*[【\[](.+?)[】\]]$/.exec(part);
      const reading = (m ? m[1] : part).replace(/\s/g, "");
      if (!isKana(reading)) return [];
      // 【】 안에 표기가 여럿이면 첫 번째를 쓴다.
      return [{ term: m ? m[2].split(/[・･\/]/)[0].trim() : reading, reading }];
    });
}

export function parseSearch(xml: string, query: string): RawCandidate[] {
  const doc = parser.parse(xml);
  if (doc.error) {
    const code = String(doc.error.error_code ?? "");
    throw new AppError(code === "010" ? "rate_limited" : "unavailable", `krdict ${code} ${doc.error.message ?? ""}`);
  }
  const items: Item[] = doc.channel?.item ?? [];
  const perSense = items
    .filter((i) => i.word === query)
    .flatMap((i) =>
      (i.sense ?? []).map((s) =>
        (s.translation ?? [])
          .filter((t) => t.trans_lang === JAPANESE && t.trans_word)
          .flatMap((t) => parseTransWord(t.trans_word!))
          .map((w): RawCandidate => ({ ...w, senses: [{ meaningKo: query, pos: POS_MAP[(i.pos ?? "").replace(/\s/g, "")] ?? "other" }], note: s.definition })),
      ),
    );
  // 뜻마다 대표 대역어를 먼저, 나머지는 뒤에 둔다.
  return [...perSense.flatMap((c) => c.slice(0, 1)), ...perSense.flatMap((c) => c.slice(1))];
}
