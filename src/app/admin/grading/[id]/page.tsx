import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/action-form";
import { Questions, type AQ } from "@/components/question-answer";
import { Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, fmtScore } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { gradeSubmission } from "../../actions";

export const metadata = { title: "Chấm bài" };
export default async function Grade({ params }: { params: Promise<{ id: string }> }) {
  const u = await adminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await withUser(u.id, async (tx) => {
    const s = await tx.one(`select s.*,a.id aid,a.title,p.full_name,c.name class_name,x.score auto,x.missing,x.total from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id
      join assignments a on a.id=ac.assignment_id join classes c on c.id=ac.class_id join profiles p on p.id=r.student_id left join lateral app.auto_score(s.id) x on true where s.id=$1`, [id]);
    return s && {
      s, qs: await tx.rows<AQ>("select q.id,q.kind,q.stem,q.options,q.has_image,aq.position,aq.points,qa.answer,qa.explanation from assignment_questions aq join questions q on q.id=aq.question_id left join question_answers qa on qa.question_id=q.id where aq.assignment_id=$1 order by aq.position", [s.aid]),
      next: await tx.one("select s.id from submissions s where s.graded_at is null and s.id<>$1 order by s.submitted_at limit 1", [id]),
    };
  });
  if (!d) notFound();
  const { s } = d;
  return (
    <>
      <Head title={s.full_name} sub={`${s.title}, lớp ${s.class_name}. Nộp lúc ${fmtDateTime(s.submitted_at)}.${s.graded_at ? ` Đã chấm lúc ${fmtDateTime(s.graded_at)}.` : ""}`}>
        <Link className="btn" href="/admin/grading">Danh sách</Link>{d.next && <Link className="btn" href={`/admin/grading/${d.next.id}`}>Bài tiếp theo</Link>}</Head>
      <section className="panel mb-6">
        <ActionForm action={gradeSubmission} className="flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={id} />
          <label><span className="label">Điểm (0–10)</span><input className="field !w-28" name="score" required inputMode="decimal" defaultValue={s.score ?? s.auto ?? ""} /></label>
          <label className="min-w-60 flex-1"><span className="label">Nhận xét</span><input className="field" name="feedback" maxLength={2000} defaultValue={s.feedback} /></label>
          <Submit>Lưu điểm</Submit></ActionForm>
        {s.total > 0 && <p className="hint mt-2">{s.missing ? `${s.missing}/${s.total} câu chưa có đáp án nên chưa tính được điểm tự động.` : `Điểm tính tự động: ${fmtScore(s.auto)}/10.`}</p>}
      </section>
      {s.content.text && <section className="panel mb-6"><h2 className="mb-1">Bài viết</h2><p className="whitespace-pre-line">{s.content.text}</p></section>}
      <Questions list={d.qs} given={s.content.answers} showGiven />
    </>
  );
}
