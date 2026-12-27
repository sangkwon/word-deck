import type { KanaMark } from "@/core/kana-input";

const COLUMNS = ["あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの", "はひふへほ", "まみむめも", "や ゆ よ", "らりるれろ", "わ を ん"];
const MARKS: [KanaMark, string][] = [
  ["゛", "탁점"],
  ["゜", "반탁점"],
  ["小", "작게"],
];

type Props = { onKana: (kana: string) => void; onMark: (mark: KanaMark) => void; onDelete: () => void };

/** 눌러 쓰는 가나 글자판 */
export function KanaPad({ onKana, onMark, onDelete }: Props) {
  return (
    // 눌러도 입력칸의 커서를 빼앗지 않는다.
    <div className="kana-pad" role="group" aria-label="가나 글자판" onMouseDown={(e) => e.preventDefault()}>
      <div className="kana-keys" lang="ja">
        {COLUMNS.map((column, x) =>
          [...column].map(
            (kana, y) =>
              kana !== " " && (
                <button key={kana} type="button" style={{ gridArea: `${y + 1} / ${x + 1}` }} onClick={() => onKana(kana)}>
                  {kana}
                </button>
              ),
          ),
        )}
      </div>
      <div className="kana-tools">
        {MARKS.map(([mark, label]) => (
          <button key={mark} type="button" onClick={() => onMark(mark)}>
            {label}
          </button>
        ))}
        <button type="button" lang="ja" aria-label="긴소리" title="긴소리" onClick={() => onKana("ー")}>
          ー
        </button>
        <button type="button" onClick={onDelete}>
          지우기
        </button>
      </div>
    </div>
  );
}
