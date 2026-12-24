"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { askAssistant } from "@/components/assistant";
import { Chem, Stem, type Q } from "@/components/chem";
import { showAnswer } from "@/lib/format";
import { checkPractice, type Checked } from "../../actions";

export type Item = Q & { lesson_no: number; given: string | null; ratio: number | null; key: string | null; explanation: string | null; draft: boolean | null };
type Done = Partial<Checked> & { given: string; ratio: number };

export function Runner({ session, items }: { session: string; items: Item[] }) {
  const [done, setDone] = useState<Record<string, Done>>(() => Object.fromEntries(items.filter((q) => q.given).map((q) => [q.id, { given: q.given!, ratio: q.ratio ?? 0, answer: q.key ?? undefined, explanation: q.explanation ?? "", draft: !!q.draft }])));
  const [at, setAt] = useState(() => Math.max(0, items.findIndex((q) => !q.given)));
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [busy, start] = useTransition();
  const q = items[at], r = done[q.id], val = r?.given ?? vals[q.id] ?? (q.kind === "true_false" ? "----" : "");
  const set = (v: string) => { setErr(""); setVals({ ...vals, [q.id]: v }); };
  const complete = q.kind === "true_false" ? !val.includes("-") : !!val.trim();
  const n = Object.keys(done).length, finished = n === items.length, pct = finished ? Math.round((100 * Object.values(done).reduce((a, x) => a + x.ratio, 0)) / items.length) : 0;
  const txt = (i: number) => (q.has_image || !q.options[i] ? null : <Chem>{q.options[i]}</Chem>);
  return (
    <div className="max-w-3xl">
      <ol className="mb-4 flex flex-wrap gap-1.5" aria-label="Các câu">{items.map((x, i) => { const d = done[x.id]; return (
        <li key={x.id}><button type="button" onClick={() => { setAt(i); setErr(""); }} aria-current={i === at ? "step" : undefined} aria-label={`Câu ${i + 1}${d ? (d.ratio === 1 ? ", đúng" : ", chưa đúng") : ""}`}
          className={`size-9 rounded-lg border text-sm font-semibold tabular-nums ${d ? (d.ratio === 1 ? "border-ok bg-ok-soft text-ok" : "border-phph/50 bg-phph-soft text-phph") : "border-line bg-white"} ${i === at ? "ring-2 ring-ink" : ""}`}>{i + 1}</button></li>); })}</ol>
      {finished && <section className="panel mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2>Em đã làm xong: đúng {pct}%</h2><p className="text-sm text-mute">{pct >= 80 ? "Rất tốt! Em thử một bài mới nhé." : "Bấm vào câu màu hồng để xem lại chỗ chưa đúng."}</p></div><Link className="btn btn-main" href="/student/practice">Luyện tiếp</Link></section>}
      <article className="panel">
        <div className="flex gap-3"><b className="shrink-0">Câu {at + 1}.</b><div className="min-w-0"><Stem q={q} /></div></div>
        {q.kind === "mcq" && <div role="radiogroup" aria-label="Phương án" className={`mt-4 grid gap-2 ${q.has_image ? "max-w-sm grid-cols-4" : "sm:grid-cols-2"}`}>{["A", "B", "C", "D"].map((l, i) => {
          const right = r?.answer === l, wrong = r && val === l && !right;
          return <button key={l} type="button" role="radio" aria-checked={val === l} disabled={!!r} onClick={() => set(l)} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left ${right ? "border-ok bg-ok-soft" : wrong ? "border-phph bg-phph-soft" : val === l ? "border-cu bg-cu-soft" : "border-line enabled:hover:border-cu"}`}><b>{l}.</b><span className="min-w-0">{txt(i)}</span></button>; })}</div>}
        {q.kind === "true_false" && <div className="mt-3 divide-y divide-line">{["a", "b", "c", "d"].map((l, i) => (
          <div key={l} className="flex items-start justify-between gap-4 py-2.5"><span className="min-w-0"><b>{l})</b> {txt(i)}</span>
            <span className="flex shrink-0 gap-1.5" role="radiogroup" aria-label={`Ý ${l}`}>{[["D", "Đúng"], ["S", "Sai"]].map(([v, t]) => {
              const right = r?.answer?.[i] === v, wrong = r && val[i] === v && !right;
              return <button key={v} type="button" role="radio" aria-checked={val[i] === v} disabled={!!r} onClick={() => set(val.slice(0, i) + v + val.slice(i + 1))} className={`rounded-lg border px-2.5 py-1 text-sm ${right ? "border-ok bg-ok-soft font-semibold text-ok" : wrong ? "border-phph bg-phph-soft font-semibold text-phph" : val[i] === v ? "border-cu bg-cu-soft font-semibold" : "border-line enabled:hover:border-cu"}`}>{t}</button>; })}</span></div>))}</div>}
        {q.kind === "short" && <label className="mt-4 block max-w-xs"><span className="label">Đáp số</span><input className="field" value={val} maxLength={60} readOnly={!!r} autoComplete="off" onChange={(e) => set(e.target.value)} /></label>}
        <div aria-live="polite">{r && <div className={`mt-4 rounded-lg px-4 py-3 ${r.ratio === 1 ? "bg-ok-soft text-ok" : "bg-phph-soft text-phph"}`}>
          <b>{r.ratio === 1 ? "Chính xác!" : r.ratio > 0 ? `Đúng một phần, được ${Math.round(r.ratio * 100)}% điểm câu.` : "Chưa đúng."}</b>{r.answer && <> Đáp án: <b>{showAnswer(q.kind, r.answer)}</b></>}
          {r.explanation && <p className="mt-1 text-ink"><Chem>{r.explanation}</Chem></p>}{r.draft && <p className="mt-1 text-sm text-mute">Đáp án này chưa được cô Hiền duyệt. Nếu thấy lạ, em báo cô nhé.</p>}</div>}
          {err && <p className="mt-4 rounded-lg bg-phph-soft px-4 py-3 text-sm text-phph">{err}</p>}</div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn" onClick={() => askAssistant({ session, question: q.id, label: `câu ${at + 1}, bài ${q.lesson_no}` })}>Hỏi trợ lý về câu này</button>
          {r ? (at < items.length - 1 && <button type="button" className="btn btn-main" onClick={() => setAt(at + 1)}>Câu tiếp</button>)
            : <button type="button" className="btn btn-main" disabled={busy || !complete} onClick={() => start(async () => { const x = await checkPractice(session, q.id, val); if (x.ok) setDone((d) => ({ ...d, [q.id]: { ...x.r, given: val } })); else setErr(x.msg); })}>Kiểm tra</button>}
        </div>
      </article>
    </div>
  );
}
