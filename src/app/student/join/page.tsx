import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime, MEMBER_STATUS } from "@/lib/format";
import { studentPage } from "@/lib/session";
import { JoinForm } from "./join-form";

export const metadata = { title: "Hồ sơ và lớp" };
export default async function Join() {
  const u = await studentPage();
  const { mine, open } = await withUser(u.id, async (tx) => ({
    mine: await tx.rows(`select m.status, m.updated_at, m.transferred_to, c.name, c.school_year, c.status class_status, c.id,
      (select note from join_requests j where j.class_id=m.class_id and j.status='rejected' order by reviewed_at desc limit 1) note,
      (select created_at from join_requests j where j.class_id=m.class_id order by created_at desc limit 1) sent_at
      from class_members m join class_public c on c.id=m.class_id order by m.updated_at desc`),
    open: await tx.rows("select id,name,school_year,requires_code from class_public where status='active' order by school_year desc,name"),
  }));
  const blocked = new Set(mine.filter((m) => ["approved", "pending", "suspended"].includes(m.status)).map((m) => m.id));
  const choices = open.filter((c) => !blocked.has(c.id)) as any[];
  const approved = mine.some((m) => m.status === "approved");
  const pending = mine.some((m) => m.status === "pending");
  return (
    <>
      <Head title={approved ? "Hồ sơ và lớp" : pending ? "Yêu cầu đang chờ duyệt" : "Đăng ký vào lớp"}
        sub={approved ? undefined : pending ? "Khi cô Hiền duyệt, bài giảng, bài tập và điểm số sẽ mở ngay tại đây." : "Em điền thông tin để cô Hiền duyệt vào lớp."} />
      {mine.length > 0 && (
        <section className="panel mb-6">
          <h2>Lớp của em</h2>
          <ul className="mt-2 divide-y divide-line">
            {mine.map((m) => (
              <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div><b>{m.name}</b> <span className="text-mute">năm học {m.school_year}</span>
                  <p className="text-sm text-mute">
                    {m.status === "pending" && `Gửi lúc ${fmtDateTime(m.sent_at)}.`}
                    {m.status === "rejected" && `Lý do: ${m.note || "cô chưa ghi chú"}. Em có thể đăng ký lại.`}
                    {m.status === "suspended" && (m.transferred_to ? "Em đã chuyển sang lớp khác." : "Em liên hệ cô Hiền để mở lại.")}
                    {m.status === "approved" && m.class_status === "locked" && "Cô đang tạm khóa lớp này."}
                    {m.status === "approved" && m.class_status === "archived" && "Lớp đã kết thúc, em chỉ xem lại được."}
                  </p></div>
                <Badge s={m.status}>{m.transferred_to ? "Đã chuyển lớp" : MEMBER_STATUS[m.status]}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel">
        <h2 className="mb-4">{mine.length ? "Đăng ký lớp khác" : "Thông tin học sinh"}</h2>
        {choices.length ? <JoinForm classes={choices} user={u} /> : <Empty>Hiện chưa có lớp nào nhận đăng ký.</Empty>}
      </section>
    </>
  );
}
