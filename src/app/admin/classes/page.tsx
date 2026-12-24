import Link from "next/link";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { CLASS_STATUS } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { rotateCode, saveClass, setClassStatus } from "../actions";

export const metadata = { title: "Quản lý lớp" };
export default async function Classes({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const u = await adminPage();
  const { year } = await searchParams;
  const { years, rows } = await withUser(u.id, async (tx) => ({
    years: await tx.rows("select name,is_current from school_years order by name desc"),
    rows: await tx.rows("select c.*,(select count(*) from class_members m where m.class_id=c.id and m.status='approved') members from classes c where ($1::text is null or school_year=$1) order by c.school_year desc,c.status,c.name", [year || null]),
  }));
  return (
    <>
      <Head title="Quản lý lớp" sub="Khóa lớp: học sinh tạm thời không vào được. Lưu trữ: học sinh chỉ xem lại, không nộp bài.">
        <a className="btn" href={`/api/admin/export${year ? `?year=${year}` : ""}`}>Xuất điểm toàn hệ thống (XLSX)</a>
      </Head>
      <section className="panel mb-6"><h2 className="mb-3">Tạo lớp</h2>
        <ActionForm action={saveClass} reset className="flex flex-wrap items-end gap-3">
          <label><span className="label">Tên lớp</span><input className="field" name="name" required maxLength={60} placeholder="12A1" /></label>
          <label><span className="label">Năm học</span><select className="field" name="school_year">{years.map((y) => <option key={y.name}>{y.name}</option>)}</select></label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="requires_code" defaultChecked className="size-4 accent-cu" />Yêu cầu mã tham gia</label>
          <Submit>Tạo lớp</Submit>
        </ActionForm></section>
      <nav className="mb-3 flex flex-wrap gap-2" aria-label="Năm học"><Link className={`btn btn-sm ${!year ? "border-cu text-cu" : ""}`} href="/admin/classes">Tất cả</Link>
        {years.map((y) => <Link key={y.name} className={`btn btn-sm ${year === y.name ? "border-cu text-cu" : ""}`} href={`/admin/classes?year=${y.name}`}>{y.name}</Link>)}</nav>
      {rows.length ? <div className="table-wrap"><table>
        <thead><tr><th>Lớp</th><th>Năm học</th><th className="num">Học sinh</th><th>Mã tham gia</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.id}>
            <td><Link className="font-semibold text-cu hover:underline" href={`/admin/classes/${c.id}`}>{c.name}</Link></td><td>{c.school_year}</td><td className="num">{c.members}</td>
            <td><code className="font-semibold tracking-wide">{c.code}</code>{!c.requires_code && <span className="hint block">Không bắt buộc</span>}</td>
            <td><Badge s={c.status}>{CLASS_STATUS[c.status]}</Badge></td>
            <td><div className="flex flex-wrap gap-2">
              <ActionForm action={rotateCode}><input type="hidden" name="id" value={c.id} /><Submit className="btn btn-sm" confirm={`Đổi mã lớp ${c.name}? Mã cũ sẽ hết hiệu lực.`}>Đổi mã</Submit></ActionForm>
              <ActionForm action={setClassStatus} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={c.id} />
                {c.status !== "active" && <Submit className="btn btn-sm" name="status" value="active">Mở lại</Submit>}
                {c.status === "active" && <Submit className="btn btn-sm" name="status" value="locked" confirm={`Khóa lớp ${c.name}? Học sinh sẽ tạm thời không vào được.`}>Khóa</Submit>}
                {c.status !== "archived" && <Submit className="btn btn-sm" name="status" value="archived" confirm={`Lưu trữ lớp ${c.name}? Học sinh chỉ còn xem lại.`}>Lưu trữ</Submit>}
              </ActionForm>
              <Link className="btn btn-sm btn-danger" href={`/admin/classes/${c.id}#xoa`}>Xóa</Link></div></td>
          </tr>))}</tbody></table></div> : <Empty>Chưa có lớp nào trong mục này.</Empty>}
    </>
  );
}
