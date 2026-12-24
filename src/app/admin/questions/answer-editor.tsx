"use client";
import { useState, useTransition } from "react";
import { saveAnswer } from "../actions";

/** Nhập đáp án tại chỗ: bấm là lưu, không cần mở câu hỏi. */
export function AnswerEditor({ id, kind, answer, review }: { id: string; kind: string; answer: string | null; review: string | null }) {
  const [val, setVal] = useState(answer ?? (kind === "true_false" ? "----" : ""));
  const [msg, setMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, start] = useTransition();
  const save = (v: string) => {
    setVal(v);
    if (kind === "true_false" && v.includes("-")) return;
    const f = new FormData(); f.set("id", id); f.set("answer", v);
    start(async () => setMsg(await saveAnswer(null, f)));
  };
  const cls = (on: boolean) => `btn btn-sm min-w-9 !px-2 ${on ? "border-ok bg-ok-soft text-ok" : ""}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold">Đáp án</span>
      {kind === "mcq" && ["A", "B", "C", "D"].map((l) => <button key={l} type="button" disabled={busy} aria-pressed={val === l} className={cls(val === l)} onClick={() => save(val === l ? "" : l)}>{l}</button>)}
      {kind === "true_false" && [0, 1, 2, 3].map((i) => (
        <button key={i} type="button" disabled={busy} className={cls(val[i] !== "-")} aria-label={`Ý ${"abcd"[i]}: ${{ D: "đúng", S: "sai" }[val[i]] ?? "chưa có"}`}
          onClick={() => save(val.slice(0, i) + (val[i] === "D" ? "S" : "D") + val.slice(i + 1))}>{"abcd"[i]}: {{ D: "Đ", S: "S" }[val[i]] ?? "?"}</button>))}
      {kind === "short" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); save(val.trim()); }}><input className="field !w-32 !py-1" aria-label="Đáp số" value={val} maxLength={60} onChange={(e) => setVal(e.target.value)} /><button className="btn btn-sm" disabled={busy}>Lưu</button></form>}
      {review && <><span className={`rounded-md px-2 py-0.5 text-[13px] font-semibold ${review === "unsure" ? "bg-phph-soft text-phph" : "bg-warn-soft text-warn"}`}>{review === "unsure" ? "Nháp, không chắc" : "Nháp"}</span>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => save(answer!)}>Xác nhận đúng</button></>}
      <span aria-live="polite" className={`text-[13px] ${msg?.ok ? "text-ok" : "text-phph"}`}>{busy ? "Đang lưu" : msg?.msg}</span>
    </div>
  );
}
