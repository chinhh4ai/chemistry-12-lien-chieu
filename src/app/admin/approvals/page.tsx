import { ActionForm, SelectAll, Submit } from "@/components/action-form";
import { allClasses, ClassFilter, uuidOr } from "@/components/filters";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { adminPage } from "@/lib/session";
import { reviewRequests } from "../actions";

export const metadata = { title: "Duyệt học sinh" };
export default async function Approvals({ searchParams }: { searchParams: Promise<{ class?: string; year?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, cls = uuidOr(sp.class);
  const d = await withUser(u.id, async (tx) => {
    const q = (w: string, tail: string) => tx.rows(`select j.*,p.full_name,p.email,p.school,c.name class_name,c.school_year,(j.submitted_code=c.code) code_ok from join_requests j join profiles p on p.id=j.student_id join classes c on c.id=j.class_id
      where ${w} and ($1::uuid is null or c.id=$1) and ($2::text is null or c.school_year=$2) ${tail}`, [cls, sp.year || null]);
    return { classes: await allClasses(tx), pending: await q("j.status='pending'", "order by j.created_at"), done: await q("j.status<>'pending'", "order by j.reviewed_at desc limit 20") };
  });
  return (
    <>
      <Head title="Duyệt học sinh" sub="Học sinh nhận thông báo ngay khi được duyệt hoặc bị từ chối. Mọi quyết định đều được ghi nhật ký." />
      <ClassFilter classes={d.classes} year={sp.year} cls={cls} />
      {d.pending.length ? (
        <ActionForm action={reviewRequests}>
          <div className="table-wrap"><table>
            <thead><tr><th className="w-10"><SelectAll name="id" label="Chọn tất cả" /></th><th>Học sinh</th><th>Trường</th><th>Lớp</th><th>Mã đã nhập</th><th>Gửi lúc</th></tr></thead>
            <tbody>{d.pending.map((r) => (
              <tr key={r.id}><td><input type="checkbox" name="id" value={r.id} aria-label={`Chọn ${r.full_name}`} className="size-4 accent-cu" /></td>
                <td><b>{r.full_name}</b><span className="block text-mute">{r.email}</span></td><td>{r.school}</td><td>{r.class_name}<span className="block text-mute">{r.school_year}</span></td>
                <td>{r.submitted_code ? <><code>{r.submitted_code}</code>{!r.code_ok && <span className="hint block">Mã cũ</span>}</> : "Không yêu cầu"}</td><td>{fmtDateTime(r.created_at)}</td></tr>))}</tbody></table></div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-64 flex-1"><span className="label">Lời nhắn (không bắt buộc)</span><input className="field" name="note" maxLength={300} placeholder="Ví dụ: Em ghi đúng họ tên theo danh sách lớp" /></label>
            <Submit name="decision" value="approve">Duyệt đã chọn</Submit>
            <Submit className="btn btn-danger" name="decision" value="reject" confirm="Từ chối các yêu cầu đã chọn?">Từ chối đã chọn</Submit>
          </div>
        </ActionForm>
      ) : <Empty>Không còn yêu cầu nào chờ duyệt.</Empty>}
      {d.done.length > 0 && <><h2 className="mt-8 mb-3">Đã xử lý gần đây</h2>
        <div className="table-wrap"><table><thead><tr><th>Học sinh</th><th>Lớp</th><th>Kết quả</th><th>Lời nhắn</th><th>Lúc</th></tr></thead>
          <tbody>{d.done.map((r) => <tr key={r.id}><td><b>{r.full_name}</b></td><td>{r.class_name}</td><td><Badge s={r.status}>{r.status === "approved" ? "Đã duyệt" : "Từ chối"}</Badge></td><td>{r.note}</td><td>{fmtDateTime(r.reviewed_at)}</td></tr>)}</tbody></table></div></>}
    </>
  );
}
