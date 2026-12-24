import type { NextRequest } from "next/server";
import { withUser } from "@/lib/db";
import { getUser, isAdmin } from "@/lib/session";
import { toCsv, toXlsx, type Cell } from "@/lib/xlsx";

/** Bảng điểm: mỗi học sinh một dòng, mỗi bài một cột. Không có classId => toàn hệ thống theo năm học. */
export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!isAdmin(u)) return new Response("Không có quyền", { status: 403 });
  const p = req.nextUrl.searchParams;
  const classId = p.get("classId") || null, year = p.get("year") || null, csv = p.get("format") === "csv";
  if (classId && !/^[0-9a-f-]{36}$/i.test(classId)) return new Response("Lớp không hợp lệ", { status: 400 });
  const { classes, cols, people, scores } = await withUser(u.id, async (tx) => ({
    classes: await tx.rows("select id,name,school_year from classes where ($1::uuid is null or id=$1) and ($2::text is null or school_year=$2) order by school_year desc,name", [classId, year]),
    cols: await tx.rows("select ac.id,ac.class_id,a.title from assignment_classes ac join assignments a on a.id=ac.assignment_id order by a.created_at"),
    people: await tx.rows("select m.class_id,p.id,p.full_name,p.email,p.school,m.status from class_members m join profiles p on p.id=m.student_id where m.status in('approved','suspended') order by p.full_name"),
    scores: await tx.rows("select r.assignment_class_id ac,r.student_id s,s.score from assignment_recipients r join submissions s on s.assignment_recipient_id=r.id"),
  }));
  const score = new Map(scores.map((s) => [`${s.ac}/${s.s}`, s.score as number | null]));
  const sheets = classes.map((c) => {
    const cc = cols.filter((x) => x.class_id === c.id);
    const rows: Cell[][] = [["Lớp", "Năm học", "Họ và tên", "Email", "Trường", "Trạng thái", ...cc.map((x) => x.title), "Điểm trung bình"]];
    for (const s of people.filter((x) => x.class_id === c.id)) {
      const marks = cc.map((x) => (score.has(`${x.id}/${s.id}`) ? score.get(`${x.id}/${s.id}`) ?? "Chờ chấm" : ""));
      const nums = marks.filter((m): m is number => typeof m === "number");
      rows.push([c.name, c.school_year, s.full_name, s.email, s.school, s.status === "approved" ? "Đang học" : "Tạm khóa/đã chuyển", ...marks, nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : ""]);
    }
    return { name: c.name, rows };
  });
  if (!sheets.length) sheets.push({ name: "Bảng điểm", rows: [["Chưa có lớp"]] });
  const base = `bang-diem-${(classId ? classes[0]?.name ?? "lop" : "toan-he-thong").replace(/[^\w-]+/g, "-")}`;
  const body = csv ? toCsv(sheets.flatMap((s, i) => (i ? [[], ...s.rows] : s.rows))) : toXlsx(sheets);
  return new Response(body, { headers: {
    "Content-Type": csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${base}.${csv ? "csv" : "xlsx"}"`, "Cache-Control": "no-store",
  } });
}
