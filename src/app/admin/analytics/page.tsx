import { allClasses, ClassFilter, uuidOr } from "@/components/filters";
import { Bar, Empty, Head } from "@/components/ui";
import { withUser } from "@/lib/db";
import { fmtScore } from "@/lib/format";
import { adminPage } from "@/lib/session";

export const metadata = { title: "Phân tích năng lực" };
export default async function Analytics({ searchParams }: { searchParams: Promise<{ year?: string; class?: string; student?: string }> }) {
  const u = await adminPage();
  const sp = await searchParams, cls = uuidOr(sp.class), stu = uuidOr(sp.student), year = sp.year || null;
  const d = await withUser(u.id, async (tx) => ({
    classes: await allClasses(tx),
    byClass: await tx.rows(`select c.id,c.name,c.school_year,count(r.id) assigned,count(s.id) done,round(avg(s.score),2) avg from classes c left join assignment_classes ac on ac.class_id=c.id and ac.due_at<=now()
      left join assignment_recipients r on r.assignment_class_id=ac.id left join submissions s on s.assignment_recipient_id=r.id where ($1::text is null or c.school_year=$1) and ($2::uuid is null or c.id=$2) group by c.id order by avg desc nulls last,c.name`, [year, cls]),
    students: await tx.rows(`select p.id,p.full_name,c.name class_name,count(s.id) done,count(r.id) assigned,round(avg(s.score),2) avg from class_members m join profiles p on p.id=m.student_id join classes c on c.id=m.class_id
      left join assignment_classes ac on ac.class_id=c.id left join assignment_recipients r on r.assignment_class_id=ac.id and r.student_id=p.id left join submissions s on s.assignment_recipient_id=r.id and s.graded_at is not null
      where m.status='approved' and ($1::text is null or c.school_year=$1) and ($2::uuid is null or c.id=$2) group by p.id,c.id order by avg nulls last,p.full_name limit 300`, [year, cls]),
    lessons: await tx.rows(`select l.no,l.title,count(*) n,100*avg(app.answer_ratio(q.kind,s.content->'answers'->>(q.id::text),qa.answer)) pct from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id
      join assignment_classes ac on ac.id=r.assignment_class_id join classes c on c.id=ac.class_id join assignment_questions aq on aq.assignment_id=ac.assignment_id join questions q on q.id=aq.question_id join question_answers qa on qa.question_id=q.id join lessons l on l.no=q.lesson_no
      where s.graded_at is not null and ($1::text is null or c.school_year=$1) and ($2::uuid is null or c.id=$2) and ($3::uuid is null or r.student_id=$3) group by l.no order by l.no`, [year, cls, stu]),
  }));
  const who = d.students.find((s) => s.id === stu);
  const link = (id: string) => "?" + new URLSearchParams({ ...(sp.year && { year: sp.year }), ...(cls && { class: cls }), ...(id && { student: id }) }) + "#bai";
  return (
    <>
      <Head title="Phân tích năng lực" sub="So sánh giữa các lớp và xem từng học sinh theo bài học. Chỉ tính bài đã chấm." />
      <ClassFilter classes={d.classes} year={sp.year} cls={cls} />
      <section className="panel mb-6"><h2 className="mb-4">Điểm trung bình theo lớp</h2>
        <div className="table-wrap border-0"><table><thead><tr><th>Lớp</th><th className="w-1/2">So sánh</th><th className="num">Điểm TB</th><th className="num">Tỉ lệ nộp</th></tr></thead>
          <tbody>{d.byClass.map((c) => <tr key={c.id}><td className="font-semibold">{c.name} <span className="font-normal text-mute">{c.school_year}</span></td><td><span className="block h-3 rounded-r bg-paper"><span className="block h-3 rounded-r bg-cu" style={{ width: `${(c.avg ?? 0) * 10}%` }} /></span></td><td className="num font-semibold">{fmtScore(c.avg)}</td><td className="num">{c.assigned ? `${Math.round((100 * c.done) / c.assigned)}%` : "–"}</td></tr>)}</tbody></table></div></section>
      <section className="panel mb-6" id="bai"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2>Tỉ lệ đúng theo bài học{who ? `: ${who.full_name}` : ""}</h2>{who && <a className="btn btn-sm" href={link("")}>Xem cả lớp</a>}</div>
        {d.lessons.length ? <div className="space-y-3">{d.lessons.map((l) => <Bar key={l.no} value={l.pct} label={`Bài ${l.no}. ${l.title}`} />)}</div> : <Empty>Chưa có bài đã chấm với câu hỏi có đáp án.</Empty>}</section>
      <h2 className="mb-1">Từng học sinh</h2><p className="mb-3 text-sm text-mute">Xếp từ điểm thấp lên để thấy ngay em cần hỗ trợ.</p>
      {d.students.length ? <div className="table-wrap"><table><thead><tr><th>Học sinh</th><th>Lớp</th><th className="num">Bài đã chấm</th><th className="num">Điểm TB</th><th></th></tr></thead>
        <tbody>{d.students.map((s) => <tr key={s.id + s.class_name}><td className="font-semibold">{s.full_name}</td><td>{s.class_name}</td><td className="num">{s.done}/{s.assigned}</td><td className="num font-semibold">{fmtScore(s.avg)}</td><td><a className="btn btn-sm" href={link(s.id)}>Theo bài học</a></td></tr>)}</tbody></table></div> : <Empty>Chưa có học sinh được duyệt.</Empty>}
    </>
  );
}
