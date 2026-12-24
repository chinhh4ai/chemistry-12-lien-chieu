import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/action-form";
import { allClasses } from "@/components/filters";
import { Questions, type AQ } from "@/components/question-answer";
import { Badge, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, fmtScore, toLocalInput, TYPE_LABEL } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { deleteAssignment, saveAssignmentClass, updateAssignment } from "../../actions";

export const metadata = { title: "Chi tiết bài" };
export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const u = await adminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await withUser(u.id, async (tx) => ({
    a: await tx.one("select a.*,k.content answer_key,app.answers_unlocked(a.id) unlocked from assignments a left join assignment_answer_keys k on k.assignment_id=a.id where a.id=$1", [id]),
    classes: await allClasses(tx),
    acs: await tx.rows(`select ac.*,c.name,c.school_year,count(r.id) total,count(s.id) done,count(s.graded_at) graded,round(avg(s.score),2) avg from assignment_classes ac join classes c on c.id=ac.class_id
      left join assignment_recipients r on r.assignment_class_id=ac.id left join submissions s on s.assignment_recipient_id=r.id where ac.assignment_id=$1 group by ac.id,c.id order by c.name`, [id]),
    qs: await tx.rows<AQ>("select q.id,q.kind,q.stem,q.options,q.has_image,aq.position,aq.points,qa.answer from assignment_questions aq join questions q on q.id=aq.question_id left join question_answers qa on qa.question_id=q.id where aq.assignment_id=$1 order by aq.position", [id]),
  }));
  const { a } = d;
  if (!a) notFound();
  const free = d.classes.filter((c) => c.status === "active" && !d.acs.some((x) => x.class_id === c.id));
  const missing = d.qs.filter((q) => !q.answer).length;
  return (
    <>
      <Head title={a.title} sub={`${TYPE_LABEL[a.type]}, ${d.qs.length} câu. ${a.unlocked ? "Đáp án đã mở cho học sinh." : a.answer_key_visible_after ? `Đáp án mở từ ${fmtDateTime(a.answer_key_visible_after)}, sau khi mọi lớp hết hạn nộp.` : "Đáp án đang ẩn."}`}>
        <Link className="btn" href={`/admin/assignments/${id}/print`}>In</Link><Link className="btn btn-main" href={`/admin/grading?assignment=${id}`}>Chấm bài</Link></Head>
      <section className="mb-6"><h2 className="mb-3">Lớp nhận bài</h2>
        <div className="table-wrap"><table><thead><tr><th>Lớp</th><th>Mở lúc</th><th>Hạn nộp</th><th className="num">Đã nộp</th><th className="num">Đã chấm</th><th className="num">Điểm TB</th><th></th></tr></thead>
          <tbody>{d.acs.map((c) => <tr key={c.id}><td className="font-semibold">{c.name}</td><td>{fmtDateTime(c.published_at)}{new Date(c.published_at) > new Date() && <> <Badge>Chưa mở</Badge></>}</td>
            <td><ActionForm action={saveAssignmentClass} className="flex flex-wrap gap-2"><input type="hidden" name="ac" value={c.id} /><input className="field !w-auto !py-1" type="datetime-local" name="due_at" aria-label={`Hạn nộp lớp ${c.name}`} defaultValue={toLocalInput(c.due_at)} /><Submit className="btn btn-sm">Lưu</Submit></ActionForm></td>
            <td className="num">{c.done}/{c.total}</td><td className="num">{c.graded}</td><td className="num">{fmtScore(c.avg)}</td>
            <td><ActionForm action={saveAssignmentClass}><Submit className="btn btn-sm btn-danger" name="remove" value={c.id} disabled={c.done > 0} confirm={`Thu hồi bài khỏi lớp ${c.name}?`}>Thu hồi</Submit></ActionForm></td></tr>)}</tbody></table></div>
        {free.length > 0 && <ActionForm action={saveAssignmentClass} reset className="mt-3 flex flex-wrap items-end gap-3"><input type="hidden" name="assignment" value={id} />
          <label><span className="label">Giao thêm lớp</span><select className="field" name="class" required><option value="">Chọn lớp</option>{free.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.school_year})</option>)}</select></label>
          <label><span className="label">Hạn nộp</span><input className="field" type="datetime-local" name="due_at" /></label><Submit className="btn">Giao thêm</Submit></ActionForm>}
      </section>
      <details className="panel mb-6"><summary className="font-semibold text-cu">Sửa bài và đáp án</summary>
        <ActionForm action={updateAssignment} className="mt-4 grid gap-4 sm:grid-cols-2"><input type="hidden" name="id" value={id} />
          <label><span className="label">Tên bài</span><input className="field" name="title" required maxLength={200} defaultValue={a.title} /></label>
          <label><span className="label">Mở đáp án từ</span><input className="field" type="datetime-local" name="visible_after" defaultValue={toLocalInput(a.answer_key_visible_after)} /></label>
          <label className="sm:col-span-2"><span className="label">Yêu cầu hoặc nội dung</span><textarea className="field min-h-24" name="description" defaultValue={a.description} /></label>
          <label className="sm:col-span-2"><span className="label">Đáp án và lời giải chi tiết</span><textarea className="field min-h-24" name="answer_key" defaultValue={a.answer_key ?? ""} /></label>
          <div><Submit>Lưu</Submit></div></ActionForm>
        <ActionForm action={deleteAssignment} goto="/admin/assignments" className="mt-4"><input type="hidden" name="id" value={id} /><Submit className="btn btn-sm btn-danger" confirm="Xóa bài này? Chỉ xóa được khi chưa có bài nộp.">Xóa bài</Submit></ActionForm></details>
      {missing > 0 && <p className="mb-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{missing} câu chưa có đáp án nên chưa chấm tự động được. Nhập trong Ngân hàng đề.</p>}
      {a.description && <section className="panel mb-4 whitespace-pre-line">{a.description}</section>}
      <Questions list={d.qs} given={Object.fromEntries(d.qs.map((q) => [q.id, q.answer ?? ""]))} />
    </>
  );
}
