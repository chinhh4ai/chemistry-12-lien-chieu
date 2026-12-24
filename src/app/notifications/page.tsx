import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/action-form";
import { Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { getUser, homeOf } from "@/lib/session";
import { markAllRead } from "./actions";

export const metadata = { title: "Thông báo" };
const link = (type: string, admin: boolean, m: Record<string, string>) => (admin ? (type === "join_request" ? "/admin/approvals" : "/admin/assistant") : type === "graded" ? `/student/work/${m.recipient_id}` : "/student");

export default async function Notifications() {
  const u = await getUser();
  if (!u) redirect("/");
  const rows = await withUser(u.id, (tx) => tx.rows("select * from notifications order by created_at desc limit 100"));
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Head title="Thông báo"><Link href={homeOf(u)} className="btn">Quay lại</Link>
        {rows.some((r) => !r.is_read) && <ActionForm action={markAllRead}><Submit>Đánh dấu đã đọc</Submit></ActionForm>}</Head>
      {rows.length ? (
        <ul className="panel divide-y divide-line !py-1">
          {rows.map((n) => (
            <li key={n.id} className="py-3.5">
              <Link href={link(n.type, u.role === "admin", n.metadata)} className={`hover:text-cu ${n.is_read ? "" : "font-semibold"}`}>{n.title}{!n.is_read && <span className="ml-2 text-[13px] text-phph">Mới</span>}</Link>
              <p className="text-sm text-mute">{n.message}</p><time className="hint">{fmtDateTime(n.created_at)}</time>
            </li>
          ))}
        </ul>
      ) : <Empty>Chưa có thông báo nào.</Empty>}
    </main>
  );
}
