"use client";
import { useEffect, useState, useTransition } from "react";
import { ActionForm, Submit } from "@/components/action-form";
import { Chem } from "@/components/chem";
import { KIND_LABEL } from "@/lib/format";
import { createAssignment, describeQuestions, pickRandom } from "../../actions";
import { useCart, writeCart } from "../../questions/cart";

type Info = Awaited<ReturnType<typeof describeQuestions>>[number];
export function Builder({ classes, lessons, type }: { classes: { id: string; name: string; school_year: string }[]; lessons: { no: number; title: string; n: number }[]; type: string }) {
  const cart = useCart();
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [on, setOn] = useState<string[]>([]);
  const [pick, setPick] = useState<number[]>([]);
  const [n, setN] = useState({ mcq: 18, tf: 4, short: 6 });
  const [answered, setAnswered] = useState(false);
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const key = cart.join();
  useEffect(() => {
    const miss = key.split(",").filter((x) => x && !info[x]);
    if (miss.length) describeQuestions(miss).then((r) => setInfo((o) => ({ ...o, ...Object.fromEntries(r.map((q) => [q.id, q])) })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const list = cart.map((id) => info[id]).filter(Boolean);
  const noKey = list.filter((q) => !q.answered).length;
  return (
    <div className="space-y-6">
      <section className="panel"><h2>Chọn câu hỏi</h2>
        <p className="mb-3 text-sm text-mute">Chọn từng câu trong Ngân hàng đề, hoặc lấy ngẫu nhiên theo bài. Mặc định 18, 4 và 6 câu theo cấu trúc đề của Bộ.</p>
        <details open={!cart.length}><summary className="font-semibold text-cu">Lấy ngẫu nhiên</summary>
          <fieldset className="mt-3 grid max-h-56 gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2"><legend className="sr-only">Bài học</legend>
            {lessons.map((l) => <label key={l.no} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 size-4 accent-cu" checked={pick.includes(l.no)} onChange={(e) => setPick(e.target.checked ? [...pick, l.no] : pick.filter((x) => x !== l.no))} />Bài {l.no}. {l.title}</label>)}</fieldset>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            {([["mcq", "Trắc nghiệm"], ["tf", "Đúng/sai"], ["short", "Trả lời ngắn"]] as const).map(([k, l]) => <label key={k}><span className="label">{l}</span><input type="number" min={0} max={60} className="field !w-28" value={n[k]} onChange={(e) => setN({ ...n, [k]: +e.target.value })} /></label>)}
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-cu" checked={answered} onChange={(e) => setAnswered(e.target.checked)} />Chỉ câu đã có đáp án</label>
            <button type="button" className="btn" disabled={busy || !pick.length} onClick={() => start(async () => {
              const r = await pickRandom({ lessons: pick, ...n, answered }); writeCart(r);
              const want = n.mcq + n.tf + n.short; setNote(r.length < want ? `Chỉ tìm được ${r.length}/${want} câu phù hợp.` : `Đã lấy ${r.length} câu.`);
            })}>Lấy câu hỏi</button></div>
          {note && <p className="mt-2 text-sm text-mute" aria-live="polite">{note}</p>}</details>
        {cart.length > 0 && <>
          <div className="mt-4 mb-2 flex items-center justify-between"><b>{cart.length} câu đã chọn</b><button type="button" className="btn btn-sm" onClick={() => writeCart([])}>Bỏ hết</button></div>
          <ol className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">{list.map((q, i) => (
            <li key={q.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm"><span className="min-w-0"><b>{i + 1}.</b> <Chem>{q.stem}</Chem><span className="hint block">{KIND_LABEL[q.kind]}, bài {q.lesson_no}{!q.answered && ", chưa có đáp án"}</span></span><button type="button" className="btn btn-sm" aria-label={`Bỏ câu ${i + 1}`} onClick={() => writeCart(cart.filter((x) => x !== q.id))}>Bỏ</button></li>))}</ol>
          {noKey > 0 && <p className="mt-2 text-sm text-warn">{noKey} câu chưa có đáp án. Bài này sẽ phải chấm tay cho đến khi cô nhập đủ đáp án.</p>}</>}
      </section>
      <ActionForm action={createAssignment} goto="/admin/assignments/:id" onDone={() => writeCart([])} className="panel grid gap-4 sm:grid-cols-2">
        {cart.map((id) => <input key={id} type="hidden" name="question" value={id} />)}
        <label><span className="label">Tên bài *</span><input className="field" name="title" required maxLength={200} /></label>
        <label><span className="label">Loại</span><select className="field" name="type" defaultValue={type}><option value="homework">Bài tập</option><option value="worksheet">Phiếu học tập</option><option value="exam">Đề kiểm tra</option></select></label>
        <label className="sm:col-span-2"><span className="label">Yêu cầu hoặc nội dung</span><textarea className="field min-h-28" name="description" maxLength={20000} /></label>
        <fieldset className="sm:col-span-2"><legend className="label">Giao cho lớp *, hạn nộp riêng</legend>
          <ul className="space-y-2">{classes.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-10 w-44 items-center gap-2"><input type="checkbox" name="class" value={c.id} className="size-4 accent-cu" onChange={(e) => setOn(e.target.checked ? [...on, c.id] : on.filter((x) => x !== c.id))} />{c.name} ({c.school_year})</label>
            <input type="datetime-local" name={`due_${c.id}`} aria-label={`Hạn nộp lớp ${c.name}`} className="field !w-auto" disabled={!on.includes(c.id)} /></li>)}
            {!classes.length && <li className="hint">Chưa có lớp đang hoạt động.</li>}</ul></fieldset>
        <label><span className="label">Mở bài lúc</span><input className="field" type="datetime-local" name="published_at" /><span className="hint">Để trống: mở ngay.</span></label>
        <label><span className="label">Mở đáp án từ</span><input className="field" type="datetime-local" name="visible_after" /><span className="hint">Để trống: luôn ẩn. Đáp án chỉ hiện khi mọi lớp đã hết hạn nộp.</span></label>
        <fieldset className="sm:col-span-2"><legend className="label">Điểm mỗi câu (quy về thang 10)</legend><div className="flex flex-wrap gap-3">
          {([["p_mcq", "Trắc nghiệm", "0,25"], ["p_tf", "Đúng/sai", "1"], ["p_short", "Trả lời ngắn", "0,25"]]).map(([k, l, v]) => <label key={k} className="text-sm">{l}<input className="field !w-28" name={k} defaultValue={v} inputMode="decimal" /></label>)}</div></fieldset>
        <label className="sm:col-span-2"><span className="label">Đáp án và lời giải chi tiết</span><textarea className="field min-h-24" name="answer_key" /><span className="hint">Học sinh không đọc được phần này trước khi mở đáp án.</span></label>
        <div className="sm:col-span-2"><Submit>Giao bài</Submit></div>
      </ActionForm>
    </div>
  );
}
