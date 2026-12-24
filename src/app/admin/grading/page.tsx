import Link from "next/link";
import { ActionForm, SelectAll, Submit } from "@/components/action-form";
import { allClasses, ClassFilter, uuidOr } from "@/components/filters";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, fmtScore } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { autoGrade } from "../actions";

export const metadata = { title: "Chấm bài" };
export default async function Grading({ searchParams }: { searchParams: Promise<{ year?: string; class?: string; assignment?: string; state?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, cls = uuidOr(sp.class), asg = uuidOr(sp.assignment), state = sp.state ?? "todo";
  const d = await withUser(u.id, async (tx) => ({
    classes: await allClasses(tx),
    asgs: await tx.rows("select id,title from assignments order by created_at desc"),
    rows: await tx.rows(`select s.id,s.submitted_at,s.graded_at,s.score,s.content->>'text'<>'' has_text,a.title,c.name class_name,p.full_name,x.score auto,x.missing,x.total
      from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id join assignments a on a.id=ac.assignment_id join classes c on c.id=ac.class_id join profiles p on p.id=r.student_id
        left join lateral app.auto_score(s.id) x on true
      where ($1::uuid is null or c.id=$1) and ($2::text is null or c.school_year=$2) and ($3::uuid is null or a.id=$3) and (case $4 when 'todo' then s.graded_at is null when 'done' then s.graded_at is not null else true end)
      order by s.graded_at nulls first,s.submitted_at limit 200`, [cls, sp.year || null, asg, state]),
  }));
  return (
    <>
      <Head title="Chấm bài" sub="Bài toàn trắc nghiệm và đủ đáp án có thể chấm tự động. Học sinh chỉ thấy điểm sau khi cô lưu." />
      <ClassFilter classes={d.classes} year={sp.year} cls={cls}>
        <label className="max-w-72"><span className="label">Bài</span><select className="field" name="assignment" defaultValue={asg ?? ""}><option value="">Tất cả</option>{d.asgs.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></label>
        <label><span className="label">Trạng thái</span><select className="field" name="state" defaultValue={state}><option value="todo">Chờ chấm</option><option value="done">Đã chấm</option><option value="all">Tất cả</option></select></label>
      </ClassFilter>
      {d.rows.length ? <ActionForm action={autoGrade}>
        <div className="table-wrap"><table>
          <thead><tr><th className="w-10"><SelectAll name="id" label="Chọn tất cả" /></th><th>Học sinh</th><th>Bài</th><th>Nộp lúc</th><th>Chấm tự động</th><th className="num">Điểm</th><th></th></tr></thead>
          <tbody>{d.rows.map((s) => { const can = !s.graded_at && s.auto != null && !s.has_text; return (
            <tr key={s.id}><td><input type="checkbox" name="id" value={s.id} disabled={!can} aria-label={`Chọn bài của ${s.full_name}`} className="size-4 accent-cu" /></td>
              <td><b>{s.full_name}</b><span className="block text-mute">{s.class_name}</span></td><td>{s.title}</td><td>{fmtDateTime(s.submitted_at)}</td>
              <td>{!s.total ? "Bài tự luận" : s.missing ? `Thiếu ${s.missing} đáp án` : `${fmtScore(s.auto)}/10${s.has_text ? ", có phần viết" : ""}`}</td>
              <td className="num">{s.graded_at ? <b>{fmtScore(s.score)}</b> : <Badge s="submitted">Chờ chấm</Badge>}</td>
              <td><Link className="btn btn-sm" href={`/admin/grading/${s.id}`}>{s.graded_at ? "Xem" : "Chấm"}</Link></td></tr>); })}</tbody></table></div>
        <div className="mt-4"><Submit>Chấm tự động các bài đã chọn</Submit></div>
      </ActionForm> : <Empty>{state === "todo" ? "Không còn bài nào chờ chấm." : "Không có bài nộp phù hợp."}</Empty>}
    </>
  );
}
