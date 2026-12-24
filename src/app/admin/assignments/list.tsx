import Link from "next/link";
import { allClasses, ClassFilter, uuidOr } from "@/components/filters";
import { Empty } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDate, TYPE_LABEL } from "@/lib/format";
import { adminPage } from "@/lib/session";

export async function AssignmentList({ sp, type }: { sp: { year?: string; class?: string }; type?: string }) {
  const u = await adminPage(), cls = uuidOr(sp.class);
  const d = await withUser(u.id, async (tx) => ({
    classes: await allClasses(tx),
    rows: await tx.rows(`select a.id,a.title,a.type,a.created_at,app.answers_unlocked(a.id) unlocked,(select count(*) from assignment_questions q where q.assignment_id=a.id) questions,
        (select string_agg(c.name,', ' order by c.name) from assignment_classes ac join classes c on c.id=ac.class_id where ac.assignment_id=a.id) class_names,
        (select count(*) from assignment_classes ac join assignment_recipients r on r.assignment_class_id=ac.id where ac.assignment_id=a.id) total,
        (select count(*) from assignment_classes ac join assignment_recipients r on r.assignment_class_id=ac.id where ac.assignment_id=a.id and r.status<>'assigned') done
      from assignments a where ($1::text is null or a.type=$1) and (($2::uuid is null and $3::text is null) or exists(select 1 from assignment_classes ac join classes c on c.id=ac.class_id where ac.assignment_id=a.id and ($2::uuid is null or c.id=$2) and ($3::text is null or c.school_year=$3)))
      order by a.created_at desc`, [type ?? null, cls, sp.year || null]),
  }));
  return (
    <>
      <ClassFilter classes={d.classes} year={sp.year} cls={cls} />
      {d.rows.length ? <div className="table-wrap"><table>
        <thead><tr><th>Bài</th><th>Loại</th><th>Lớp nhận</th><th className="num">Số câu</th><th className="num">Đã nộp</th><th>Đáp án</th><th>Tạo ngày</th></tr></thead>
        <tbody>{d.rows.map((a) => <tr key={a.id}><td><Link className="font-semibold text-cu hover:underline" href={`/admin/assignments/${a.id}`}>{a.title}</Link></td><td>{TYPE_LABEL[a.type]}</td><td>{a.class_names ?? "Chưa giao"}</td><td className="num">{a.questions}</td><td className="num">{a.done}/{a.total}</td><td>{a.unlocked ? "Đã mở" : "Đang ẩn"}</td><td>{fmtDate(a.created_at)}</td></tr>)}</tbody></table></div>
        : <Empty>Chưa có bài nào trong mục này.</Empty>}
    </>
  );
}
