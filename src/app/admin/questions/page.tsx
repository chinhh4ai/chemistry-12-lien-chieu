import { ActionForm, Submit } from "@/components/action-form";
import { Chem, Stem } from "@/components/chem";
import { Badge, Empty, Head, Pager } from "@/components/ui";
import { withUser } from "@/lib/db";
import { KIND_LABEL } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { bulkAnswers } from "../actions";
import { AnswerEditor } from "./answer-editor";
import { CartBar, Pick } from "./cart";
import { QuestionForm } from "./question-form";

export const metadata = { title: "Ngân hàng đề" };
const SIZE = 20;
type SP = { lesson?: string; kind?: string; state?: string; q?: string; page?: string };
export default async function Questions({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await adminPage();
  const sp = await searchParams, page = Math.max(1, Number(sp.page) || 1);
  const d = await withUser(u.id, async (tx) => {
    const args = [Number(sp.lesson) || null, sp.kind || null, sp.q?.trim() || null, sp.state || null];
    const where = `from questions q left join question_answers a on a.question_id=q.id where ($1::int is null or lesson_no=$1) and ($2::text is null or kind=$2) and ($3::text is null or strpos(search_text,app.plain($3))>0)
      and (case $4::text when 'missing' then a.answer is null when 'answered' then a.answer is not null when 'review' then needs_review when 'draft' then a.review is not null when 'unsure' then a.review='unsure' else true end)`;
    return {
      lessons: await tx.rows<any>("select l.no,l.title,count(q.id) n,count(a.question_id) k from lessons l left join questions q on q.lesson_no=l.no left join question_answers a on a.question_id=q.id group by l.no order by l.no"),
      total: (await tx.one(`select count(*) n ${where}`, args))!.n as number,
      rows: await tx.rows(`select q.*,a.answer,a.review ${where} order by lesson_no,part,seq limit ${SIZE} offset ${(page - 1) * SIZE}`, args),
    };
  });
  const href = (p: number) => "?" + new URLSearchParams(Object.entries({ ...sp, page: String(p) }).filter(([, v]) => v) as [string, string][]);
  const all = d.lessons.reduce((a: number, l: any) => a + l.n, 0), keyed = d.lessons.reduce((a: number, l: any) => a + l.k, 0);
  return (
    <>
      <Head title="Ngân hàng đề" sub={`${all.toLocaleString("vi-VN")} câu, ${keyed.toLocaleString("vi-VN")} câu đã có đáp án. Đáp án ghi "nháp" do AI giải, cô cần duyệt trước khi dùng để chấm.`} />
      <div className="mb-5 grid gap-3">
        <details className="panel !py-3"><summary className="font-semibold text-cu">Dán nhanh bảng đáp án theo bài</summary>
          <ActionForm action={bulkAnswers} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label><span className="label">Bài</span><select className="field" name="lesson" defaultValue={sp.lesson}>{d.lessons.map((l: any) => <option key={l.no} value={l.no}>Bài {l.no}. {l.title} ({l.k}/{l.n})</option>)}</select></label>
            <label><span className="label">Phần</span><select className="field" name="part"><option value="1">Phần I, trắc nghiệm</option><option value="2">Phần II, đúng/sai</option><option value="3">Phần III, trả lời ngắn</option></select></label>
            <label className="sm:col-span-2"><span className="label">Bảng đáp án</span><textarea className="field min-h-28 font-mono text-sm" name="text" required placeholder={"Phần I:   1A 2B 3C 4D\nPhần II:  1. ĐSĐS  2. ĐĐSS\nPhần III: mỗi dòng một câu, ví dụ 1. 2,5"} />
              <span className="hint">Số câu là số thứ tự hiển thị trong danh sách bên dưới. Đáp án đã có sẽ được thay bằng đáp án mới.</span></label>
            <div><Submit>Lưu bảng đáp án</Submit></div></ActionForm></details>
        <details className="panel !py-3"><summary className="font-semibold text-cu">Thêm câu hỏi mới</summary><QuestionForm lessons={d.lessons} /></details>
      </div>
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label className="max-w-72"><span className="label">Bài</span><select className="field" name="lesson" defaultValue={sp.lesson ?? ""}><option value="">Tất cả</option>{d.lessons.map((l: any) => <option key={l.no} value={l.no}>{l.no}. {l.title}</option>)}</select></label>
        <label><span className="label">Dạng</span><select className="field" name="kind" defaultValue={sp.kind ?? ""}><option value="">Tất cả</option>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span className="label">Đáp án</span><select className="field" name="state" defaultValue={sp.state ?? ""}><option value="">Tất cả</option><option value="missing">Chưa có</option><option value="answered">Đã có</option><option value="draft">Nháp, chưa duyệt</option><option value="unsure">Nháp không chắc</option><option value="review">Cần rà nội dung</option></select></label>
        <label className="min-w-40 flex-1"><span className="label">Tìm</span><input className="field" type="search" name="q" defaultValue={sp.q} placeholder="CH3COOH, ăn mòn" /></label>
        <button className="btn">Lọc</button></form>
      <p className="mb-3 text-sm text-mute">{d.total.toLocaleString("vi-VN")} câu phù hợp</p>
      {d.rows.length ? <ul className="space-y-3">{d.rows.map((q: any) => {
        const label = `Bài ${q.lesson_no}, phần ${q.part}, câu ${q.seq}`;
        return (
          <li key={q.id} className="panel">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="flex flex-wrap items-center gap-2 text-sm text-mute"><b className="text-ink">{label}</b>{KIND_LABEL[q.kind]}{q.source_page && `, trang ${q.source_page} bản gốc`}{q.needs_review && <Badge s="locked">Cần rà</Badge>}</span><Pick id={q.id} label={label} /></div>
            <Stem q={q} />
            {!q.has_image && q.options.length > 0 && <ol className={`mt-2 grid gap-x-6 gap-y-1 ${q.kind === "mcq" ? "sm:grid-cols-2" : ""}`}>{q.options.map((o: string, i: number) => <li key={i} className={q.answer === "ABCD"[i] && q.kind === "mcq" ? "font-semibold text-ok" : ""}><b>{q.kind === "mcq" ? `${"ABCD"[i]}.` : `${"abcd"[i]})`}</b> <Chem>{o}</Chem></li>)}</ol>}
            <div className="mt-3 flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3"><AnswerEditor key={`${q.answer}${q.review}`} id={q.id} kind={q.kind} answer={q.answer} review={q.review} />
              <details className="group open:w-full"><summary className="text-sm font-semibold text-cu">Sửa nội dung</summary>{q.has_image && <p className="hint mt-2">Câu này hiển thị bằng ảnh gốc; phần chữ dùng để tìm kiếm.</p>}<QuestionForm q={q} /></details></div>
          </li>);
      })}</ul> : <Empty>Không có câu hỏi phù hợp bộ lọc.</Empty>}
      <Pager page={page} pages={Math.ceil(d.total / SIZE)} href={href} />
      <CartBar />
    </>
  );
}
