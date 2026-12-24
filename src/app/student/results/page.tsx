import Link from "next/link";
import { Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDate, fmtScore } from "@/lib/format";
import { approvedPage } from "@/lib/session";

export const metadata = { title: "Kết quả" };
export default async function Results() {
  const u = await approvedPage();
  const rows = await withUser(u.id, (tx) => tx.rows(`select r.id,a.title,c.name class_name,s.score,s.feedback,s.graded_at from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id
    join assignment_classes ac on ac.id=r.assignment_class_id join assignments a on a.id=ac.assignment_id join class_public c on c.id=ac.class_id where s.graded_at is not null order by s.graded_at desc`));
  const avg = rows.length ? rows.reduce((a, r) => a + r.score, 0) / rows.length : null;
  return (
    <>
      <Head title="Kết quả" sub={avg == null ? undefined : `Điểm trung bình ${fmtScore(Math.round(avg * 100) / 100)} trên ${rows.length} bài đã chấm.`} />
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>Bài</th><th>Lớp</th><th>Nhận xét</th><th>Ngày chấm</th><th className="num">Điểm</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td><Link className="font-semibold text-cu hover:underline" href={`/student/work/${r.id}`}>{r.title}</Link></td><td>{r.class_name}</td><td>{r.feedback}</td><td>{fmtDate(r.graded_at)}</td><td className="num font-semibold">{fmtScore(r.score)}</td></tr>)}</tbody></table></div>
        : <Empty>Chưa có bài nào được chấm.</Empty>}
    </>
  );
}
