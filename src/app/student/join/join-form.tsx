"use client";
import { useState } from "react";
import { ActionForm, Submit } from "@/components/action-form";
import { requestJoin } from "../actions";

type C = { id: string; name: string; school_year: string; requires_code: boolean };
export function JoinForm({ classes, user }: { classes: C[]; user: { email: string; full_name: string; school: string } }) {
  const [id, setId] = useState("");
  const c = classes.find((x) => x.id === id);
  return (
    <ActionForm action={requestJoin} className="grid gap-4 sm:grid-cols-2">
      <label><span className="label">Họ và tên học sinh *</span><input className="field" name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={120} autoComplete="name" /></label>
      <label><span className="label">Email Google</span><input className="field" value={user.email} disabled /></label>
      <label><span className="label">Trường THPT *</span><input className="field" name="school" defaultValue={user.school || "THPT Liên Chiểu"} required minLength={2} maxLength={160} /></label>
      <label><span className="label">Lớp đăng ký *</span>
        <select className="field" name="class" required value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Chọn lớp</option>{classes.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.school_year})</option>)}
        </select></label>
      <label><span className="label">Năm học</span><input className="field" value={c?.school_year ?? ""} disabled placeholder="Theo lớp đã chọn" /></label>
      {c?.requires_code && <label><span className="label">Mã lớp học *</span><input className="field uppercase" name="code" required maxLength={20} autoComplete="off" /><span className="hint">Cô Hiền đưa mã này trên lớp.</span></label>}
      <div className="sm:col-span-2"><Submit>Gửi yêu cầu vào lớp</Submit></div>
    </ActionForm>
  );
}
