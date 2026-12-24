import Link from "next/link";
import { notFound } from "next/navigation";
import { Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { approvedPage } from "@/lib/session";
import { Runner, type Item } from "./runner";

export const metadata = { title: "Luyện tập" };
export default async function Run({ params }: { params: Promise<{ id: string }> }) {
  const u = await approvedPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await withUser(u.id, async (tx) => {
    const s = await tx.one("select lessons from practice_sessions where id=$1 and student_id=$2", [id, u.id]);
    return s && { s, items: await tx.rows<Item>(`select q.id,q.kind,q.stem,q.options,q.has_image,q.lesson_no,i.answer given,i.ratio,r.answer key,r.explanation,r.draft from practice_items i join questions q on q.id=i.question_id
      left join app.practice_review($1) r on r.question_id=i.question_id where i.session_id=$1 order by i.position`, [id]) };
  });
  if (!d) notFound();
  return <><Head title={`Luyện tập bài ${d.s.lessons.join(", ")}`}><Link className="btn" href="/student/practice">Chọn bài khác</Link></Head><Runner session={id} items={d.items} /></>;
}
