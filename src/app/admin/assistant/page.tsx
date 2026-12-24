import { Badge, Empty, Head, Pager } from "@/components/ui";
import { assistantReady, DAILY_LIMIT } from "@/lib/assistant";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { adminPage } from "@/lib/session";

export const metadata = { title: "Trợ lý hóa học" };
const CAT: Record<string, string> = { chemistry: "Hóa học", greeting: "Chào hỏi", off_topic: "Ngoài phạm vi", unsafe: "Bị chặn", self_harm: "Cần quan tâm", error: "Lỗi" };
const SIZE = 25;
export default async function Page({ searchParams }: { searchParams: Promise<{ cat?: string; page?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, page = Math.max(1, Number(sp.page) || 1), cat = sp.cat === "sent" || CAT[sp.cat ?? ""] ? sp.cat! : null;
  const d = await withUser(u.id, async (tx) => {
    const w = "from chat_messages q join profiles p on p.id=q.user_id where q.role='user' and ($1::text is null or (case $1 when 'sent' then q.forwarded_at is not null else q.category=$1 end))";
    return {
      total: (await tx.one(`select count(*) n ${w}`, [cat]))!.n as number,
      rows: await tx.rows(`select q.*,p.full_name,p.email,(select a.content from chat_messages a where a.conversation_id=q.conversation_id and a.user_id=q.user_id and a.role='assistant' and a.created_at>q.created_at order by a.created_at limit 1) reply ${w} order by q.created_at desc limit ${SIZE} offset ${(page - 1) * SIZE}`, [cat]),
    };
  });
  return (
    <>
      <Head title="Trợ lý hóa học" sub={`Câu hỏi của học sinh và câu trả lời của trợ lý. Mỗi em hỏi tối đa ${DAILY_LIMIT} câu trong 24 giờ.`} />
      {!assistantReady && <p className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-warn">Trợ lý đang tắt vì chưa có ANTHROPIC_API_KEY trong file .env. Xem README để bật.</p>}
      <form className="mb-5 flex items-end gap-3"><label><span className="label">Loại</span><select className="field" name="cat" defaultValue={cat ?? ""}><option value="">Tất cả</option><option value="sent">Gửi cho cô</option>{Object.entries(CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><button className="btn">Lọc</button></form>
      {d.rows.length ? <ul className="space-y-3">{d.rows.map((m) => (
        <li key={m.id} className="panel !p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span><b>{m.full_name}</b> <span className="text-sm text-mute">{m.email}, {fmtDateTime(m.created_at)}</span></span>
          <span className="flex gap-2">{m.forwarded_at && <Badge s="submitted">Gửi cho cô</Badge>}<Badge s={{ self_harm: "pending", unsafe: "locked", off_topic: "locked", chemistry: "active" }[m.category as string]}>{CAT[m.category] ?? "Đang xử lý"}</Badge></span></div>
          <p className="mt-2 break-words whitespace-pre-line">{m.content}</p>{m.reply && <details className="mt-2"><summary className="text-sm font-semibold text-cu">Câu trả lời</summary><p className="mt-1 text-sm break-words whitespace-pre-line text-mute">{m.reply}</p></details>}</li>))}</ul> : <Empty>Chưa có câu hỏi nào trong mục này.</Empty>}
      <Pager page={page} pages={Math.ceil(d.total / SIZE)} href={(p) => `?${new URLSearchParams({ ...(cat && { cat }), page: String(p) })}`} />
    </>
  );
}
