import Link from "next/link";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, fmtScore, RECIPIENT_STATUS, TYPE_LABEL } from "@/lib/format";
import { approvedPage } from "@/lib/session";

export const metadata = { title: "Bài được giao" };
export default async function Home() {
  const u = await approvedPage();
  const rows = await withUser(u.id, (tx) => tx.rows(`select r.id,r.status,a.title,a.type,ac.due_at,c.name class_name,c.status class_status,s.score,
      (ac.due_at is not null and ac.due_at<=now()) late, app.answers_unlocked(a.id) unlocked
    from assignment_recipients r join assignment_classes ac on ac.id=r.assignment_class_id join assignments a on a.id=ac.assignment_id
      join class_public c on c.id=ac.class_id left join submissions s on s.assignment_recipient_id=r.id
    order by ac.due_at nulls last`));
  const todo = rows.filter((r) => r.status === "assigned" && !r.late && r.class_status === "active");
  const rest = rows.filter((r) => !todo.includes(r)).reverse();
  const Item = ({ r }: { r: any }) => (
    <li><Link href={`/student/work/${r.id}`} className="panel flex flex-wrap items-center justify-between gap-3 hover:border-cu">
      <span><b className="block">{r.title}</b><span className="text-sm text-mute">{TYPE_LABEL[r.type]}, lớp {r.class_name}. Hạn nộp: {fmtDateTime(r.due_at)}</span></span>
      <span className="flex items-center gap-2">{r.unlocked && <Badge>Có đáp án</Badge>}
        {r.status === "graded" ? <b className="text-lg tabular-nums">{fmtScore(r.score)}/10</b> : <Badge s={r.status === "assigned" && r.late ? "locked" : r.status}>{r.status === "assigned" && r.late ? "Quá hạn" : RECIPIENT_STATUS[r.status]}</Badge>}</span>
    </Link></li>
  );
  return (
    <>
      <Head title={`Xin chào, ${u.full_name}!`} sub={todo.length ? `Em còn ${todo.length} bài cần nộp.` : "Em đã hoàn thành mọi bài đang mở."} />
      <h2 className="mb-3">Cần làm</h2>
      {todo.length ? <ul className="space-y-3">{todo.map((r) => <Item key={r.id} r={r} />)}</ul> : <Empty>Không có bài nào đang chờ.</Empty>}
      {rest.length > 0 && <><h2 className="mt-8 mb-3">Đã nộp và đã qua</h2><ul className="space-y-3">{rest.map((r) => <Item key={r.id} r={r} />)}</ul></>}
    </>
  );
}
