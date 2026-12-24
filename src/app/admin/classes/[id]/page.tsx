import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/action-form";
import { allClasses } from "@/components/filters";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { CLASS_STATUS, fmtDate, fmtDateTime, fmtScore, MEMBER_STATUS } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { deleteClass, saveClass, setMemberStatus, transferStudent } from "../../actions";

export const metadata = { title: "Chi tiết lớp" };
export default async function ClassDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await adminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await withUser(u.id, async (tx) => ({
    classes: await allClasses(tx),
    years: await tx.rows("select name from school_years order by name desc"),
    members: await tx.rows(`select m.id,m.status,m.joined_at,m.transferred_to,t.name to_name,p.id pid,p.full_name,p.email,p.school,
        (select round(avg(s.score),2) from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id where ac.class_id=m.class_id and r.student_id=p.id and s.graded_at is not null) avg
      from class_members m join profiles p on p.id=m.student_id left join classes t on t.id=m.transferred_to where m.class_id=$1 order by array_position(array['pending','approved','suspended','rejected','incomplete'],m.status),p.full_name`, [id]),
    work: await tx.rows(`select a.id,a.title,ac.due_at,count(r.id) total,count(s.id) done,round(avg(s.score),2) avg from assignment_classes ac join assignments a on a.id=ac.assignment_id
      left join assignment_recipients r on r.assignment_class_id=ac.id left join submissions s on s.assignment_recipient_id=r.id where ac.class_id=$1 group by a.id,ac.id order by a.created_at desc`, [id]),
    subs: (await tx.one("select count(*) n,count(s.graded_at) g from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id where ac.class_id=$1", [id]))!,
  }));
  const c = d.classes.find((x) => x.id === id);
  if (!c) notFound();
  const targets = d.classes.filter((x) => x.id !== id && x.status === "active");
  return (
    <>
      <Head title={`Lớp ${c.name}`} sub={`Năm học ${c.school_year}. ${CLASS_STATUS[c.status]}. Mã tham gia: ${c.code}`}>
        <a className="btn" href={`/api/admin/export?classId=${id}&format=csv`}>Xuất CSV</a><a className="btn btn-main" href={`/api/admin/export?classId=${id}`}>Xuất bảng điểm XLSX</a>
      </Head>
      <h2 className="mb-3">Học sinh</h2>
      {d.members.length ? <div className="table-wrap"><table>
        <thead><tr><th>Họ và tên</th><th>Trường</th><th>Vào lớp</th><th className="num">Điểm TB</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>{d.members.map((m) => (
          <tr key={m.id}>
            <td><b>{m.full_name}</b><span className="block text-mute">{m.email}</span></td><td>{m.school}</td><td>{fmtDate(m.joined_at)}</td><td className="num">{fmtScore(m.avg)}</td>
            <td><Badge s={m.status}>{m.transferred_to ? `Chuyển sang ${m.to_name}` : MEMBER_STATUS[m.status]}</Badge></td>
            <td>{m.status === "pending" ? <Link className="btn btn-sm" href={`/admin/approvals?class=${id}`}>Xem yêu cầu</Link> : ["approved", "suspended"].includes(m.status) && !m.transferred_to ? (
              <div className="flex flex-wrap items-start gap-2">
                <ActionForm action={setMemberStatus}><input type="hidden" name="id" value={m.id} />
                  {m.status === "approved" ? <Submit className="btn btn-sm" name="status" value="suspended" confirm={`Tạm khóa ${m.full_name} ở lớp này?`}>Tạm khóa</Submit> : <Submit className="btn btn-sm" name="status" value="approved">Mở lại</Submit>}</ActionForm>
                <details><summary className="btn btn-sm list-none">Chuyển lớp</summary>
                  <ActionForm action={transferStudent} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="student" value={m.pid} /><input type="hidden" name="from" value={id} />
                    <select className="field !w-auto !py-1" name="to" aria-label="Lớp chuyển đến" required><option value="">Chọn lớp</option>{targets.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.school_year})</option>)}</select>
                    <Submit className="btn btn-sm btn-main">Chuyển</Submit></ActionForm></details>
              </div>) : null}</td>
          </tr>))}</tbody></table></div> : <Empty>Chưa có học sinh. Đưa mã <b>{c.code}</b> cho lớp để các em đăng ký.</Empty>}
      <h2 className="mt-8 mb-3">Bài đã giao</h2>
      {d.work.length ? <div className="table-wrap"><table><thead><tr><th>Bài</th><th>Hạn nộp</th><th className="num">Đã nộp</th><th className="num">Điểm TB</th></tr></thead>
        <tbody>{d.work.map((w) => <tr key={w.id}><td><Link className="font-semibold text-cu hover:underline" href={`/admin/assignments/${w.id}`}>{w.title}</Link></td><td>{fmtDateTime(w.due_at)}</td><td className="num">{w.done}/{w.total}</td><td className="num">{fmtScore(w.avg)}</td></tr>)}</tbody></table></div> : <Empty>Chưa giao bài nào cho lớp này.</Empty>}
      <section className="panel mt-8"><h2 className="mb-3">Sửa thông tin lớp</h2>
        <ActionForm action={saveClass} className="flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={id} />
          <label><span className="label">Tên lớp</span><input className="field" name="name" defaultValue={c.name} required maxLength={60} /></label>
          <label><span className="label">Năm học</span><select className="field" name="school_year" defaultValue={c.school_year}>{d.years.map((y) => <option key={y.name}>{y.name}</option>)}</select></label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="requires_code" defaultChecked={c.requires_code} className="size-4 accent-cu" />Yêu cầu mã tham gia</label>
          <Submit>Lưu</Submit></ActionForm></section>
      <section className="mt-8 rounded-xl border border-phph/40 bg-white p-5" id="xoa"><h2 className="text-phph">Xóa lớp</h2>
        <p className="mt-1 max-w-[70ch] text-sm">Xóa hẳn lớp cùng {d.members.length} bản ghi thành viên và <b>{d.subs.n} bài nộp</b> ({d.subs.g} bài đã chấm). Không khôi phục được. Tài khoản học sinh, bài tập và tài liệu dùng chung vẫn còn.</p>
        <p className="mt-1 max-w-[70ch] text-sm text-mute">Nếu chỉ muốn kết thúc năm học, hãy dùng Lưu trữ ở trang Quản lý lớp. {d.subs.n > 0 && "Nên xuất bảng điểm trước khi xóa."}</p>
        <ActionForm action={deleteClass} goto="/admin/classes" className="mt-4 flex flex-wrap items-end gap-3"><input type="hidden" name="id" value={id} />
          <label><span className="label">Nhập lại tên lớp <code>{c.name}</code> để xác nhận</span><input className="field" name="confirm_name" required autoComplete="off" /></label>
          <Submit className="btn btn-danger">Xóa vĩnh viễn</Submit></ActionForm></section>
    </>
  );
}
