import { notFound } from "next/navigation";
import { Chem } from "@/components/chem";
import { Questions, type AQ } from "@/components/question-answer";
import { Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, fmtScore, TYPE_LABEL } from "@/lib/format";
import { approvedPage } from "@/lib/session";
import { WorkForm } from "./work-form";

export const metadata = { title: "Làm bài" };
export default async function Work({ params }: { params: Promise<{ id: string }> }) {
  const u = await approvedPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await withUser(u.id, async (tx) => {
    const a = await tx.one(`select r.id,r.status,a.id aid,a.title,a.type,a.description,ac.due_at,c.status class_status,app.answers_unlocked(a.id) unlocked,
        (ac.due_at is not null and ac.due_at<=now()) late,s.content,s.score,s.feedback,s.submitted_at,s.graded_at,k.content answer_key
      from assignment_recipients r join assignment_classes ac on ac.id=r.assignment_class_id join assignments a on a.id=ac.assignment_id join class_public c on c.id=ac.class_id
      left join submissions s on s.assignment_recipient_id=r.id left join assignment_answer_keys k on k.assignment_id=a.id where r.id=$1`, [id]);
    if (!a) return null;
    // RLS trả answer = null khi chưa mở đáp án.
    const qs = await tx.rows<AQ>(`select q.id,q.kind,q.stem,q.options,q.has_image,aq.position,aq.points,qa.answer,qa.explanation from assignment_questions aq
      join questions q on q.id=aq.question_id left join question_answers qa on qa.question_id=q.id where aq.assignment_id=$1 order by aq.position`, [a.aid]);
    return { a, qs };
  });
  if (!d) notFound();
  const { a, qs } = d;
  const open = !a.late && !a.unlocked && a.status !== "graded" && a.class_status === "active";
  const text = a.content?.text ?? "", given = a.content?.answers ?? {};
  return (
    <>
      <Head title={a.title} sub={`${TYPE_LABEL[a.type]}. Hạn nộp: ${fmtDateTime(a.due_at)}.${a.submitted_at ? ` Đã nộp lúc ${fmtDateTime(a.submitted_at)}.` : ""}`} />
      {a.graded_at && <section className="panel mb-5"><h2>Điểm: <span className="tabular-nums">{fmtScore(a.score)}/10</span></h2>{a.feedback && <p className="mt-1">Cô nhận xét: {a.feedback}</p>}</section>}
      {!open && !a.graded_at && <p className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-warn">{a.submitted_at ? "Bài của em đang chờ cô chấm." : "Bài này không còn nhận bài nộp."}</p>}
      {a.description && <section className="panel mb-5"><h2 className="mb-1">Yêu cầu</h2><Chem>{a.description}</Chem></section>}
      {open ? (
        <WorkForm recipient={a.id} submitted={!!a.submitted_at} total={qs.length}>
          <Questions list={qs} given={given} editable />
          <label className="panel mt-4 block"><span className="label">{qs.length ? "Phần trình bày thêm (không bắt buộc)" : "Bài làm của em"}</span><textarea className="field min-h-32" name="text" maxLength={20000} defaultValue={text} /></label>
        </WorkForm>
      ) : (
        <>
          {a.answer_key && <section className="panel mb-5"><h2 className="mb-1">Đáp án và lời giải</h2><Chem>{a.answer_key}</Chem></section>}
          <Questions list={qs} given={given} showGiven />
          {text && <section className="panel mt-4"><h2 className="mb-1">Bài viết của em</h2><p className="whitespace-pre-line">{text}</p></section>}
        </>
      )}
    </>
  );
}
