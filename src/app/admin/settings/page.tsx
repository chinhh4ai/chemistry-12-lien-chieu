import Link from "next/link";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Empty, Head, Pager } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { archiveYear, saveYear } from "../actions";

export const metadata = { title: "Cài đặt" };
const ENT: Record<string, string> = { class: "Lớp", member: "Thành viên lớp", request: "Yêu cầu vào lớp", assignment: "Bài tập", assignment_class: "Giao bài", answer: "Đáp án câu hỏi", answer_key: "Lời giải bài", submission: "Bài nộp", material: "Tài liệu", material_class: "Chia sẻ tài liệu", test_login: "Đăng nhập thử" };
const ACT: Record<string, string> = { created: "tạo mới", updated: "cập nhật", deleted: "xóa", active: "mở lại", locked: "khóa", archived: "lưu trữ", code_rotated: "đổi mã", approved: "duyệt", rejected: "từ chối", pending: "gửi yêu cầu", suspended: "tạm khóa", transferred: "chuyển lớp", graded: "chấm điểm", purged: "xóa vĩnh viễn, lưu bảng điểm" };
const SIZE = 30;
function diff(b: Record<string, unknown> | null, a: Record<string, unknown> | null) {
  const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(a ?? {})])].filter((k) => k !== "updated_at" && JSON.stringify(b?.[k]) !== JSON.stringify(a?.[k]) && !(!b && (a?.[k] == null || a[k] === "")));
  return keys.map((k) => `${k}: ${b ? `${JSON.stringify(b[k] ?? null)} → ` : ""}${a ? JSON.stringify(a[k] ?? null) : "đã xóa"}`).join("\n");
}
export default async function Settings({ searchParams }: { searchParams: Promise<{ page?: string; type?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, page = Math.max(1, Number(sp.page) || 1), type = sp.type && ENT[sp.type] ? sp.type : null;
  const d = await withUser(u.id, async (tx) => ({
    years: await tx.rows("select y.*,(select count(*) from classes c where c.school_year=y.name) n,(select count(*) from classes c where c.school_year=y.name and c.status<>'archived') live from school_years y order by name desc"),
    plan: await tx.rows("select program,chapter,week,lesson,periods,requirements from teaching_plan order by seq"),
    total: (await tx.one("select count(*) n from audit_logs where ($1::text is null or target_type=$1)", [type]))!.n as number,
    logs: await tx.rows(`select l.*,p.full_name actor from audit_logs l left join profiles p on p.id=l.actor_id where ($1::text is null or target_type=$1) order by l.created_at desc limit ${SIZE} offset ${(page - 1) * SIZE}`, [type]),
  }));
  return (
    <>
      <Head title="Cài đặt" />
      <section className="panel mb-6"><h2 className="mb-3">Năm học</h2>
        <ul className="mb-4 divide-y divide-line">{d.years.map((y) => <li key={y.name} className="flex flex-wrap items-center justify-between gap-3 py-2.5"><span><b>{y.name}</b> <span className="text-mute">{y.n} lớp</span> {y.is_current && <Badge s="active">Hiện tại</Badge>}</span>
          {y.live > 0 && <ActionForm action={archiveYear}><input type="hidden" name="name" value={y.name} /><Submit className="btn btn-sm" confirm={`Lưu trữ ${y.live} lớp của năm học ${y.name}? Học sinh chỉ còn xem lại.`}>Lưu trữ cả năm</Submit></ActionForm>}</li>)}</ul>
        <ActionForm action={saveYear} reset className="flex flex-wrap items-end gap-3"><label><span className="label">Thêm hoặc chọn năm học</span><input className="field" name="name" required pattern="\d{4}-\d{4}" placeholder="2027-2028" /></label>
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="current" className="size-4 accent-cu" />Đặt làm năm hiện tại</label><Submit>Lưu</Submit></ActionForm>
        <p className="hint mt-3">Mã tham gia của từng lớp đổi tại <Link className="font-semibold text-cu underline" href="/admin/classes">Quản lý lớp</Link>.</p></section>
      {d.plan.length > 0 && <section className="panel mb-6"><h2>Kế hoạch dạy học 2026–2027</h2><p className="text-sm text-mute">Trích từ KHDH của tổ Hóa – Sinh.</p>
        {[...new Set(d.plan.map((p) => p.program))].map((pr) => <details key={pr} className="mt-3"><summary className="font-semibold text-cu">{pr}</summary>
          <div className="table-wrap mt-3 max-h-[32rem] overflow-y-auto"><table><thead><tr><th>Tuần</th><th>Bài</th><th>Số tiết</th><th>Yêu cầu cần đạt</th></tr></thead><tbody>{d.plan.filter((p) => p.program === pr).map((p, i) => <tr key={i}><td className="align-top">{p.week}</td><td className="align-top font-semibold">{p.lesson}</td><td className="align-top">{p.periods}</td><td>{p.requirements && <details><summary className="text-cu">Xem</summary><p className="mt-1 whitespace-pre-line">{p.requirements}</p></details>}</td></tr>)}</tbody></table></div></details>)}</section>}
      <section id="audit"><h2 className="mb-1">Nhật ký hệ thống</h2><p className="mb-3 text-sm text-mute">Do cơ sở dữ liệu tự ghi. Không ai sửa hay xóa được từ ứng dụng.</p>
        <form action="#audit" className="mb-3 flex items-end gap-3"><label><span className="label">Đối tượng</span><select className="field" name="type" defaultValue={type ?? ""}><option value="">Tất cả</option>{Object.entries(ENT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><button className="btn">Lọc</button></form>
        {d.logs.length ? <div className="table-wrap"><table><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Thay đổi</th></tr></thead><tbody>
          {d.logs.map((l) => <tr key={l.id}><td className="align-top whitespace-nowrap">{fmtDateTime(l.created_at)}</td><td className="align-top">{l.actor}</td><td className="align-top font-semibold">{ENT[l.target_type]}: {ACT[l.action.split(".")[1]] ?? l.action}</td><td><details><summary className="text-cu">Chi tiết</summary><pre className="mt-1 max-w-xl text-[13px] whitespace-pre-wrap break-all">{diff(l.before_data, l.after_data)}</pre></details></td></tr>)}</tbody></table></div> : <Empty>Chưa có thao tác nào.</Empty>}
        <Pager page={page} pages={Math.ceil(d.total / SIZE)} href={(p) => `?${new URLSearchParams({ ...(type && { type }), page: String(p) })}#audit`} /></section>
    </>
  );
}
