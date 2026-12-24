import { ClipboardList, GraduationCap, UserCheck, Users } from "lucide-react";
import Link from "next/link";
import { allClasses, ClassFilter, uuidOr } from "@/components/filters";
import { Empty, Head, Tile } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { adminPage } from "@/lib/session";

export const metadata = { title: "Tổng quan" };
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ year?: string; class?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, cls = uuidOr(sp.class), year = sp.year || null;
  const d = await withUser(u.id, async (tx) => ({
    classes: await allClasses(tx),
    list: await tx.rows(`select c.id,c.name,c.school_year,c.status,
        (select count(*) from class_members m where m.class_id=c.id and m.status='approved') members,
        (select count(*) from join_requests j where j.class_id=c.id and j.status='pending') pending,
        (select count(*) from assignment_classes ac where ac.class_id=c.id and ac.published_at<=now() and (ac.due_at is null or ac.due_at>now())) open,
        (select count(*) from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id where ac.class_id=c.id and s.graded_at is null) ungraded
      from classes c where ($1::text is null or c.school_year=$1) and ($2::uuid is null or c.id=$2) order by c.status,c.school_year desc,c.name`, [year, cls]),
    totals: await tx.one(`with c as (select id from classes where ($1::text is null or school_year=$1) and ($2::uuid is null or id=$2))
      select (select count(*) from c) classes,(select count(distinct student_id) from class_members where status='approved' and class_id in(select id from c)) students,
        (select count(*) from join_requests where status='pending' and class_id in(select id from c)) pending,
        (select count(distinct assignment_id) from assignment_classes where class_id in(select id from c) and published_at<=now() and (due_at is null or due_at>now())) open`, [year, cls]),
    due: await tx.rows(`select a.id,a.title,c.name,ac.due_at,(select count(*) from assignment_recipients r where r.assignment_class_id=ac.id) total,(select count(*) from assignment_recipients r where r.assignment_class_id=ac.id and r.status<>'assigned') done
      from assignment_classes ac join assignments a on a.id=ac.assignment_id join classes c on c.id=ac.class_id
      where ac.due_at>now() and ($1::text is null or c.school_year=$1) and ($2::uuid is null or c.id=$2) order by ac.due_at limit 6`, [year, cls]),
    noKey: (await tx.one("select count(*) n from questions q where not exists(select 1 from question_answers a where a.question_id=q.id)"))!.n as number,
  }));
  const t = d.totals!;
  const stats = [["Tổng số lớp", t.classes, "/admin/classes", GraduationCap], ["Học sinh đã duyệt", t.students, "/admin/classes", Users], ["Yêu cầu chờ duyệt", t.pending, "/admin/approvals", UserCheck], ["Bài tập đang giao", t.open, "/admin/assignments", ClipboardList]] as const;
  return (
    <>
      <Head title="Xin chào, cô Hiền!" sub={`${u.email}, quản trị viên hệ thống`} />
      <ClassFilter classes={d.classes} year={sp.year} cls={cls} />
      <div className="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([l, v, h, Icon]) => (
          <Link key={l} href={h} className="panel hover:border-cu"><span className="flex items-start justify-between gap-2 text-sm text-mute">{l}<Icon size={20} strokeWidth={1.8} aria-hidden className={`shrink-0 ${l === "Yêu cầu chờ duyệt" && v > 0 ? "text-phph" : "text-cu"}`} /></span>
            <span className={`mt-1 block text-3xl font-bold tabular-nums ${l === "Yêu cầu chờ duyệt" && v > 0 ? "text-phph" : ""}`}>{v}</span></Link>
        ))}
      </div>
      <h2 className="mb-3">Các lớp</h2>
      {d.list.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {d.list.map((c) => (
            <li key={c.id}><Link href={`/admin/classes/${c.id}`} className={`panel flex items-center gap-4 !p-4 hover:border-cu ${c.status !== "active" ? "opacity-70" : ""}`}>
              <Tile no={c.members} sym={c.name.length > 6 ? c.name.slice(0, 5) + "…" : c.name} />
              <span className="min-w-0 text-sm"><b className="block text-base">{c.members} học sinh</b>
                <span className="text-mute">{c.open} bài đang mở{c.status === "locked" ? ", đã khóa" : c.status === "archived" ? ", đã lưu trữ" : ""}</span>
                {(c.pending > 0 || c.ungraded > 0) && <span className="block font-semibold text-phph">{[c.pending && `${c.pending} chờ duyệt`, c.ungraded && `${c.ungraded} bài chờ chấm`].filter(Boolean).join(", ")}</span>}</span>
            </Link></li>))}
        </ul>
      ) : <Empty>Chưa có lớp nào. <Link className="font-semibold text-cu underline" href="/admin/classes">Tạo lớp đầu tiên</Link></Empty>}
      {d.due.length > 0 && <><h2 className="mt-8 mb-3">Sắp đến hạn</h2>
        <div className="table-wrap"><table><thead><tr><th>Bài</th><th>Lớp</th><th>Hạn nộp</th><th className="num">Đã nộp</th></tr></thead><tbody>
          {d.due.map((r, i) => <tr key={i}><td><Link className="font-semibold text-cu hover:underline" href={`/admin/assignments/${r.id}`}>{r.title}</Link></td><td>{r.name}</td><td>{fmtDateTime(r.due_at)}</td><td className="num">{r.done}/{r.total}</td></tr>)}
        </tbody></table></div></>}
      {d.noKey > 0 && <p className="mt-6 text-sm text-mute">{d.noKey.toLocaleString("vi-VN")} câu trong ngân hàng đề chưa có đáp án vì tài liệu gốc không kèm. <Link className="font-semibold text-cu underline" href="/admin/questions?state=missing">Nhập đáp án</Link> để dùng chấm tự động.</p>}
    </>
  );
}
