import Link from "next/link";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { approvedPage } from "@/lib/session";
import { startPractice } from "../actions";

export const metadata = { title: "Luyện tập" };
export default async function Practice() {
  const u = await approvedPage();
  const d = await withUser(u.id, async (tx) => ({
    lessons: await tx.rows("select * from app.practice_lessons()"),
    recent: await tx.rows(`select s.id,s.created_at,s.lessons,count(*) n,count(i.answered_at) done,sum(i.ratio) pts from practice_sessions s join practice_items i on i.session_id=s.id where s.student_id=$1 group by s.id order by s.created_at desc limit 8`, [u.id]),
  }));
  const chapters = [...new Set(d.lessons.map((l) => l.chapter_no as number))], weak = d.lessons.filter((l) => l.pool > 0 && l.done >= 3 && l.pct < 60);
  return (
    <>
      <Head title="Luyện tập" sub="Làm câu hỏi từ ngân hàng của cô Hiền, biết đúng sai ngay sau mỗi câu. Điểm luyện tập không tính vào điểm lớp." />
      {weak.length > 0 && <p className="mb-5 rounded-lg bg-warn-soft px-4 py-3 text-warn">Em nên ôn thêm: {weak.map((l) => `Bài ${l.no}. ${l.title}`).join("; ")}.</p>}
      <ActionForm action={startPractice} goto="/student/practice/:id">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="space-y-4">{chapters.map((c) => {
            const ls = d.lessons.filter((l) => l.chapter_no === c), any = ls.some((l) => l.pool > 0);
            return (
              <fieldset key={c} className="panel !p-4"><legend className="sr-only">Chương {c}</legend><h2 className="mb-2 flex flex-wrap items-center gap-2 text-base">Chương {c}. {ls[0].chapter}{!any && <Badge>Chưa có câu luyện tập</Badge>}</h2>
                {any && <ul>{ls.map((l) => (
                  <li key={l.no}><label className={`flex items-center gap-3 rounded-lg px-2 py-2 ${l.pool ? "cursor-pointer hover:bg-paper has-checked:bg-cu-soft" : "opacity-60"}`}>
                    <input type="checkbox" name="lesson" value={l.no} disabled={!l.pool} className="size-4 shrink-0 accent-cu" /><span className="min-w-0 flex-1">Bài {l.no}. {l.title}</span>
                    <span className="shrink-0 text-right text-sm text-mute tabular-nums">{l.pool} câu{l.done > 0 && <span className="block">đã làm {l.done}, đúng {Math.round(l.pct)}%</span>}</span></label></li>))}</ul>}</fieldset>);
          })}</div>
          <div className="panel lg:sticky lg:top-24">
            <fieldset><legend className="label">Dạng câu</legend>{[["mcq", "Trắc nghiệm"], ["true_false", "Đúng/sai"], ["short", "Trả lời ngắn"]].map(([k, l]) => <label key={k} className="flex min-h-9 items-center gap-2"><input type="checkbox" name="kind" value={k} defaultChecked className="size-4 accent-cu" />{l}</label>)}</fieldset>
            <label className="mt-3 mb-4 block"><span className="label">Số câu</span><select className="field" name="count" defaultValue="10">{[5, 10, 15, 20, 30].map((n) => <option key={n}>{n}</option>)}</select></label>
            <Submit className="btn btn-main w-full">Bắt đầu</Submit></div>
        </div>
      </ActionForm>
      <h2 className="mt-8 mb-3">Lượt gần đây</h2>
      {d.recent.length ? <ul className="space-y-2">{d.recent.map((s) => <li key={s.id}><Link href={`/student/practice/${s.id}`} className="panel flex flex-wrap items-center justify-between gap-3 !py-3 hover:border-cu">
        <span><b>Bài {s.lessons.join(", ")}</b><span className="block text-sm text-mute">{fmtDateTime(s.created_at)}</span></span><span className="text-sm tabular-nums">{s.done < s.n ? `Làm tiếp, còn ${s.n - s.done} câu` : `Đúng ${Math.round((100 * s.pts) / s.n)}%`}</span></Link></li>)}</ul> : <Empty>Em chưa luyện tập lần nào. Chọn một bài ở trên để bắt đầu.</Empty>}
    </>
  );
}
