"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/action-form";
import { saveQuestion } from "../actions";

type Q = { id: string; kind: string; stem: string; options: string[] };
export function QuestionForm({ lessons, q }: { lessons?: { no: number; title: string }[]; q?: Q }) {
  const [kind, setKind] = useState(q?.kind ?? "mcq");
  return (
    <ActionForm action={saveQuestion} reset={!q} className="mt-4 grid gap-4 sm:grid-cols-2">
      {q ? <><input type="hidden" name="id" value={q.id} /><input type="hidden" name="kind" value={kind} /></> : <>
        <label><span className="label">Bài</span><select className="field" name="lesson">{lessons!.map((l) => <option key={l.no} value={l.no}>Bài {l.no}. {l.title}</option>)}</select></label>
        <label><span className="label">Dạng câu</span><select className="field" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="mcq">Trắc nghiệm</option><option value="true_false">Đúng/sai</option><option value="short">Trả lời ngắn</option></select></label></>}
      <label className="sm:col-span-2"><span className="label">Nội dung</span><textarea className="field min-h-24" name="stem" required defaultValue={q?.stem} /><span className="hint">Chỉ số dưới: CH₃ hoặc CH_&#123;3&#125;. Chỉ số trên: Cu^&#123;2+&#125;.</span></label>
      {kind !== "short" && [0, 1, 2, 3].map((i) => <label key={i}><span className="label">{kind === "mcq" ? `Phương án ${"ABCD"[i]}` : `Ý ${"abcd"[i]}`}</span><textarea className="field" rows={2} name={`o${i}`} required defaultValue={q?.options[i]} /></label>)}
      {!q && <label><span className="label">Đáp án (không bắt buộc)</span><input className="field" name="answer" maxLength={60} placeholder={{ mcq: "B", true_false: "ĐSĐĐ", short: "2,5" }[kind]} /></label>}
      <div className="sm:col-span-2"><Submit>{q ? "Lưu câu hỏi" : "Thêm câu hỏi"}</Submit></div>
    </ActionForm>
  );
}
