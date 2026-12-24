import { Fragment } from "react";

const SUB = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ", SUB_ = "0123456789+−=()aehijklmnoprstuvx";
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿᵃᵒⁱ", SUP_ = "0123456789+−=()naoi";
const RE = new RegExp(`([${SUB}]+)|([${SUP}]+)|_\\{([^}]*)\\}|\\^\\{([^}]*)\\}`, "g");
const map = (s: string, a: string, b: string) => [...s].map((c) => [...b][[...a].indexOf(c)]).join("");

/** Hiện công thức hóa học với chỉ số trên/dưới thật, giữ xuống dòng. */
export function Chem({ children }: { children: string }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of children.matchAll(RE)) {
    out.push(children.slice(at, m.index));
    out.push(m[1] ? <sub>{map(m[1], SUB, SUB_)}</sub> : m[2] ? <sup>{map(m[2], SUP, SUP_)}</sup> : m[3] != null ? <sub>{m[3]}</sub> : <sup>{m[4]}</sup>);
    at = m.index + m[0].length;
  }
  out.push(children.slice(at));
  return <span className="whitespace-pre-line">{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</span>;
}

export type Q = { id: string; kind: string; stem: string; options: string[]; has_image: boolean };
/** Đề bài. Câu có hình hiển thị ảnh gốc (đã gồm cả phương án) để không sai lệch công thức. */
export function Stem({ q }: { q: Q }) {
  if (q.has_image) {
    return (
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/question-images/${q.id}`} alt={q.stem} loading="lazy" className="max-w-full rounded border border-line bg-white" />
      </figure>
    );
  }
  return <Chem>{q.stem}</Chem>;
}
