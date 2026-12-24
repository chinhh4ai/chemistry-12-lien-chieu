import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/action-form";
import { Chem, Stem, type Q } from "@/components/chem";
import { withUser } from "@/lib/db";
import { adminPage } from "@/lib/session";

export const metadata = { title: "In bài" };
export default async function Print({ params }: { params: Promise<{ id: string }> }) {
  const u = await adminPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { a, qs } = await withUser(u.id, async (tx) => ({
    a: await tx.one("select * from assignments where id=$1", [id]),
    qs: await tx.rows<Q>("select q.id,q.kind,q.stem,q.options,q.has_image from assignment_questions aq join questions q on q.id=aq.question_id where aq.assignment_id=$1 order by aq.position", [id]),
  }));
  if (!a) notFound();
  return (
    <article className="bg-white p-6 print:p-0">
      <div className="no-print mb-6 flex gap-2"><Link className="btn" href={`/admin/assignments/${id}`}>Quay lại</Link><PrintButton /></div>
      <header className="mb-5 text-center"><p>Trường THPT Liên Chiểu, tổ Hóa – Sinh</p><h1 className="mt-1 uppercase">{a.title}</h1><p className="mt-3 text-left">Họ và tên: ............................................................ Lớp: ....................</p></header>
      {a.description && <p className="mb-4 whitespace-pre-line">{a.description}</p>}
      <ol className="space-y-3">{qs.map((q, i) => <li key={q.id} className="q-print"><b>Câu {i + 1}.</b> <Stem q={q} />
        {!q.has_image && q.options.length > 0 && <div className={`mt-1 grid gap-x-6 ${q.kind === "mcq" && q.options.every((o) => o.length < 60) ? "grid-cols-2" : ""}`}>{q.options.map((o, k) => <span key={k}><b>{q.kind === "mcq" ? `${"ABCD"[k]}.` : `${"abcd"[k]})`}</b> <Chem>{o}</Chem></span>)}</div>}
        {q.kind === "short" && <p className="mt-1">Đáp số: ................................</p>}</li>)}</ol>
    </article>
  );
}
