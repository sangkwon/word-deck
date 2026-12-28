import type { Pos, Sense } from "@/core/types";
import { POS } from "@/core/types";
import { POS_KO, sensesByPos } from "@/core/words/senses";
import { MAX_MEANING, MAX_SENSES } from "@/core/words/validate";

/** 품사별로 묶은 뜻. 뜻이 하나면 번호를 붙이지 않는다. */
export function Senses({ senses }: { senses: Sense[] }) {
  return (
    <div className="senses">
      {sensesByPos({ senses }).map((group) => (
        <div key={group.pos} className="sense-group">
          {group.pos !== "other" && <span className="pos">{POS_KO[group.pos]}</span>}
          <div>
            {group.senses.map((s) => (
              <div key={s.no} className="sense">
                {senses.length > 1 && <span className="sense-no">{s.no}</span>}
                <span>{s.meaningKo}</span>
                {s.term && (
                  <span lang="ja" className="sense-term">
                    {s.term}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 뜻을 고치고, 더하고, 빼는 칸들. 첫 번째가 퀴즈에 나오는 대표 뜻이다. */
export function SensesEditor({ id, senses, onChange }: { id: string; senses: Sense[]; onChange: (senses: Sense[]) => void }) {
  const change = (i: number, part: Partial<Sense>) => onChange(senses.map((s, at) => (at === i ? { ...s, ...part } : s)));
  const many = senses.length > 1;
  return (
    <div className="senses-editor">
      <label htmlFor={`${id}-0`}>뜻</label>
      {senses.map((s, i) => (
        <div key={i} className="sense-row">
          <select aria-label={many ? `품사 ${i + 1}` : "품사"} value={s.pos} onChange={(e) => change(i, { pos: e.target.value as Pos })}>
            {POS.map((p) => (
              <option key={p} value={p}>
                {POS_KO[p]}
              </option>
            ))}
          </select>
          <input id={`${id}-${i}`} aria-label={i ? `뜻 ${i + 1}` : undefined} autoComplete="off" maxLength={MAX_MEANING} value={s.meaningKo} onChange={(e) => change(i, { meaningKo: e.target.value })} />
          {many && (
            <div className="sense-tools">
              {i ? (
                <button type="button" className="link" aria-label={`뜻 ${i + 1} 대표로`} onClick={() => onChange([s, ...senses.filter((x) => x !== s)])}>
                  대표로
                </button>
              ) : (
                <span className="sense-main">대표 뜻</span>
              )}
              <button type="button" className="link" aria-label={`뜻 ${i + 1} 빼기`} onClick={() => onChange(senses.filter((x) => x !== s))}>
                빼기
              </button>
            </div>
          )}
        </div>
      ))}
      {senses.length < MAX_SENSES && (
        <button type="button" className="link" onClick={() => onChange([...senses, { meaningKo: "", pos: senses[0].pos }])}>
          뜻 추가
        </button>
      )}
    </div>
  );
}

/** 비워 둔 칸은 뺀다. 모두 비었으면 그대로 보내, 뜻을 입력하라는 안내가 나오게 한다. */
export const filledSenses = (senses: Sense[]) => {
  const filled = senses.filter((s) => s.meaningKo.trim());
  return filled.length ? filled : senses;
};
