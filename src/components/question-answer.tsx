import { showAnswer } from "@/lib/format";
import { Chem, Stem, type Q } from "./chem";

export type AQ = Q & { position: number; points: number; answer?: string | null; explanation?: string | null };
const PART: Record<string, string> = { mcq: "Phần I. Trắc nghiệm nhiều lựa chọn", true_false: "Phần II. Trắc nghiệm đúng/sai", short: "Phần III. Trả lời ngắn" };

/** Danh sách câu hỏi: nhập đáp án (editable), hoặc xem lại bài làm kèm đáp án nếu được phép. */
export function Questions({ list, given = {}, editable, showGiven }: { list: AQ[]; given?: Record<string, string>; editable?: boolean; showGiven?: boolean }) {
  return (
    <ol className="space-y-4">
      {list.map((q, n) => {
        const g = given[q.id] ?? "";
        return (
          <li key={q.id}>
            {(n === 0 || list[n - 1].kind !== q.kind) && <h2 className="mt-6 mb-3">{PART[q.kind]}</h2>}
            <fieldset className="panel q-print" disabled={!editable}>
              <legend className="sr-only">Câu {n + 1}</legend>
              <div className="flex gap-3"><b className="shrink-0">Câu {n + 1}.</b><div className="min-w-0"><Stem q={q} /></div></div>
              <Inputs q={q} g={g} editable={editable} />
              {showGiven && (
                <p className="mt-3 border-t border-line pt-3 text-sm">
                  <span className="text-mute">Bài làm: </span><b>{g ? showAnswer(q.kind, g) : "bỏ trống"}</b>
                  {q.answer ? <><span className="ml-4 text-mute">Đáp án: </span><b className="text-ok">{showAnswer(q.kind, q.answer)}</b></> : null}
                  {q.explanation && <span className="mt-1 block"><Chem>{q.explanation}</Chem></span>}
                </p>
              )}
            </fieldset>
          </li>
        );
      })}
    </ol>
  );
}

function Inputs({ q, g, editable }: { q: AQ; g: string; editable?: boolean }) {
  // Câu có ảnh: phương án đã nằm trong ảnh, chỉ cần nút chọn.
  const text = (i: number) => (q.has_image || !q.options[i] ? null : <Chem>{q.options[i]}</Chem>);
  if (q.kind === "mcq") return (
    <div className={`mt-3 grid gap-2 ${q.has_image ? "grid-cols-4 max-w-sm" : "sm:grid-cols-2"}`}>
      {["A", "B", "C", "D"].map((l, i) => (
        <label key={l} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line px-3 py-2 has-checked:border-cu has-checked:bg-cu-soft">
          <input type="radio" name={`q_${q.id}`} value={l} defaultChecked={g === l} className="mt-1 size-4 shrink-0 accent-cu" /><b>{l}.</b> <span className="min-w-0">{text(i)}</span>
        </label>))}
    </div>
  );
  if (q.kind === "true_false") return (
    <div className="mt-3 divide-y divide-line">
      {["a", "b", "c", "d"].map((l, i) => (
        <div key={l} className="flex items-start justify-between gap-4 py-2">
          <span className="min-w-0"><b>{l})</b> {text(i)}</span>
          <span className="flex shrink-0 gap-1.5" role="radiogroup" aria-label={`Câu ${q.position}, ý ${l}`}>
            {[["D", "Đúng"], ["S", "Sai"]].map(([v, t]) => (
              <label key={v} className="cursor-pointer rounded-lg border border-line px-2.5 py-1 text-sm has-checked:border-cu has-checked:bg-cu-soft has-checked:font-semibold has-focus-visible:outline-3 has-focus-visible:outline-cu">
                <input type="radio" name={`tf_${q.id}.${i}`} value={v} defaultChecked={g[i] === v} className="sr-only" />{t}
              </label>))}
          </span>
        </div>))}
    </div>
  );
  return <label className="mt-3 block max-w-xs text-sm"><span className="label">Đáp số</span><input className="field" name={`q_${q.id}`} defaultValue={g} maxLength={60} autoComplete="off" readOnly={!editable} /></label>;
}
