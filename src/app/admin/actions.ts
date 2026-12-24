"use server";
import { randomInt } from "node:crypto";
import { act, type Result } from "@/lib/action";
import { UserError, type Tx } from "@/lib/db";
import { fromLocalInput, normalizeAnswer } from "@/lib/format";
import { asAdmin } from "@/lib/session";

const UUID = /^[0-9a-f-]{36}$/i;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const ids = (f: FormData, k: string) => f.getAll(k).map(String).filter((x) => UUID.test(x));
const need = (n: number, msg = "Không tìm thấy bản ghi.") => { if (!n) throw new UserError(msg); };
const newCode = () => Array.from({ length: 8 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");

// ───── Lớp ─────
export async function saveClass(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx, u) => {
    const id = str(f, "id"), name = str(f, "name"), year = str(f, "school_year"), rc = f.get("requires_code") === "on";
    if (!name) throw new UserError("Nhập tên lớp.");
    if (id) { need(await tx.run("update classes set name=$2,school_year=$3,requires_code=$4 where id=$1", [id, name, year, rc])); return `Đã lưu lớp ${name}.`; }
    const code = newCode();
    await tx.run("insert into classes(name,code,school_year,requires_code,teacher_id) values($1,$2,$3,$4,$5)", [name, code, year, rc, u.id]);
    return `Đã tạo lớp ${name}. Mã tham gia: ${code}`;
  }));
}
export async function setClassStatus(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    need(await tx.run("update classes set status=$2 where id=$1", [str(f, "id"), str(f, "status")]));
    return { active: "Đã mở lại lớp.", locked: "Đã khóa lớp. Học sinh tạm thời không vào được.", archived: "Đã lưu trữ lớp. Học sinh chỉ xem lại được." }[str(f, "status")] ?? "Đã lưu.";
  }));
}
export async function deleteClass(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const r = await tx.one<{ n: string }>("select app.delete_class($1,$2) n", [str(f, "id"), str(f, "confirm_name")]);
    return `Đã xóa lớp ${r!.n}. Bảng điểm cũ còn trong nhật ký hệ thống.`;
  }));
}
export async function rotateCode(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const code = newCode();
    need(await tx.run("update classes set code=$2 where id=$1", [str(f, "id"), code]));
    return `Mã mới: ${code}. Mã cũ không còn dùng được.`;
  }));
}
export async function setMemberStatus(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const to = str(f, "status");
    if (!["approved", "suspended"].includes(to)) throw new UserError("Trạng thái không hợp lệ.");
    need(await tx.run("update class_members set status=$2, updated_at=now(), transferred_to=null where id=$1 and status in('approved','suspended')", [str(f, "id"), to]));
    return to === "approved" ? "Đã mở lại quyền học." : "Đã tạm khóa học sinh ở lớp này.";
  }));
}
export async function transferStudent(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    if (!UUID.test(str(f, "to"))) throw new UserError("Chọn lớp chuyển đến.");
    await tx.run("select app.transfer_student($1,$2,$3)", [str(f, "student"), str(f, "from"), str(f, "to")]);
    return "Đã chuyển lớp. Bài đã nộp được giữ nguyên.";
  }));
}

// ───── Duyệt học sinh ─────
export async function reviewRequests(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const list = ids(f, "id"), ok = str(f, "decision") === "approve";
    if (!list.length) throw new UserError("Chọn ít nhất một yêu cầu.");
    const r = await tx.one<{ n: number }>("select app.review_requests($1,$2,$3) n", [list, ok, str(f, "note")]);
    need(r!.n, "Các yêu cầu này đã được xử lý trước đó.");
    return `Đã ${ok ? "duyệt" : "từ chối"} ${r!.n} yêu cầu và gửi thông báo cho học sinh.`;
  }));
}

// ───── Học liệu ─────
export async function uploadMaterial(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const file = f.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Chọn tệp để tải lên.");
    if (file.size > 25 * 1048576) throw new UserError("Tệp tối đa 25 MB.");
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const OFFICE: Record<string, string> = {
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
    // Xác định loại theo nội dung, không tin mime trình duyệt gửi lên.
    const mime = ext === "pdf" && buf.subarray(0, 5).toString() === "%PDF-" ? "application/pdf" : OFFICE[ext] && buf.subarray(0, 2).toString() === "PK" ? OFFICE[ext] : null;
    if (!mime) throw new UserError("Chỉ nhận PDF, DOCX, PPTX hoặc XLSX.");
    const m = await tx.one<{ id: string }>("insert into materials(title,kind,chapter_no,filename,mime,size_bytes) values($1,$2,$3,$4,$5,$6) returning id",
      [str(f, "title") || file.name.replace(/\.\w+$/, ""), str(f, "kind"), Number(str(f, "chapter")) || null, file.name.slice(-200), mime, file.size]);
    await tx.run("insert into material_files values($1,$2)", [m!.id, buf]);
    for (const c of ids(f, "class")) await tx.run("insert into material_classes(material_id,class_id) values($1,$2)", [m!.id, c]);
    return "Đã tải tài liệu lên kho.";
  }));
}
export async function setMaterialClasses(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const id = str(f, "id"), list = ids(f, "class");
    await tx.run("delete from material_classes where material_id=$1 and class_id<>all($2::uuid[])", [id, list]);
    await tx.run("insert into material_classes(material_id,class_id) select $1,unnest($2::uuid[]) on conflict do nothing", [id, list]);
    return list.length ? `Đã chia sẻ cho ${list.length} lớp.` : "Đã gỡ khỏi tất cả các lớp.";
  }));
}
export async function deleteMaterial(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => { need(await tx.run("delete from materials where id=$1", [str(f, "id")])); return "Đã xóa tài liệu."; }));
}

// ───── Ngân hàng đề ─────
async function putAnswer(tx: Tx, qid: string, kind: string, raw: string, explanation?: string) {
  const a = normalizeAnswer(kind, raw);
  if (!a) throw new UserError({ mcq: "Đáp án phải là A, B, C hoặc D.", true_false: "Đáp án đúng/sai gồm 4 ký tự, ví dụ ĐSĐĐ.", short: "Nhập đáp án ngắn (tối đa 60 ký tự)." }[kind] ?? "Đáp án chưa hợp lệ.");
  await tx.run(`insert into question_answers(question_id,answer,explanation) values($1,$2,coalesce($3,'')) on conflict(question_id) do update set answer=excluded.answer, explanation=coalesce($3,question_answers.explanation), review=null, updated_at=now()`, [qid, a, explanation ?? null]);
}
export async function saveAnswer(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const q = await tx.one("select id,kind from questions where id=$1", [str(f, "id")]);
    if (!q) throw new UserError("Không tìm thấy câu hỏi.");
    if (!str(f, "answer")) { await tx.run("delete from question_answers where question_id=$1", [q.id]); return "Đã xóa đáp án."; }
    await putAnswer(tx, q.id, q.kind, str(f, "answer"), f.has("explanation") ? str(f, "explanation") : undefined);
    return "Đã lưu đáp án.";
  }));
}
/** Dán cả bảng đáp án của một phần: "1A 2B 3C", "1. ĐSĐS", "4: 2,5". */
export async function bulkAnswers(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const lesson = Number(str(f, "lesson")), part = Number(str(f, "part")), text = str(f, "text");
    const re = part === 3 ? /(?:^|[\n;|])\s*(\d+)\s*[.:)\-\s]\s*([^\n;|]+)/g : part === 2 ? /(\d+)\s*[.:)\-]?\s*((?:[ĐDS][\s,]*){4})(?![ĐDS])/gi : /(\d+)\s*[.:)\-]?\s*([ABCD])(?![a-zà-ỹ])/gi;
    const found = [...text.matchAll(re)];
    if (!found.length) throw new UserError("Không đọc được đáp án nào. Xem lại mẫu nhập bên dưới.");
    const qs = new Map((await tx.rows("select id,kind,seq from questions where lesson_no=$1 and part=$2", [lesson, part])).map((q) => [q.seq as number, q]));
    let n = 0; const skipped: string[] = [];
    for (const m of found) {
      const q = qs.get(Number(m[1]));
      if (!q || !normalizeAnswer(q.kind, m[2])) { skipped.push(m[1]); continue; }
      await putAnswer(tx, q.id, q.kind, m[2]); n++;
    }
    return `Đã lưu ${n} đáp án.` + (skipped.length ? ` Bỏ qua câu ${skipped.join(", ")} (không khớp dạng câu).` : "");
  }));
}
export async function saveQuestion(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const id = str(f, "id"), kind = str(f, "kind"), stem = str(f, "stem");
    const options = kind === "short" ? [] : ["o0", "o1", "o2", "o3"].map((k) => str(f, k));
    if (stem.length < 3) throw new UserError("Nhập nội dung câu hỏi.");
    if (options.some((o) => !o)) throw new UserError("Nhập đủ bốn phương án/ý.");
    const lesson = Number(str(f, "lesson")), part = { mcq: 1, true_false: 2, short: 3 }[kind];
    if (id) { need(await tx.run("update questions set stem=$2,options=$3,needs_review=false where id=$1", [id, stem, JSON.stringify(options)])); return "Đã lưu câu hỏi."; }
    const q = await tx.one<{ id: string }>("insert into questions(lesson_no,part,seq,kind,stem,options) select $1,$2,coalesce(max(seq),0)+1,$3,$4,$5 from questions where lesson_no=$1 and part=$2 returning id", [lesson, part, kind, stem, JSON.stringify(options)]);
    if (str(f, "answer")) await putAnswer(tx, q!.id, kind, str(f, "answer"));
    return "Đã thêm câu hỏi vào ngân hàng.";
  }));
}

// ───── Giao bài ─────
export async function pickRandom(input: { lessons: number[]; mcq: number; tf: number; short: number; answered: boolean }) {
  return asAdmin(async (tx) => {
    const out: string[] = [];
    for (const [kind, n] of [["mcq", input.mcq], ["true_false", input.tf], ["short", input.short]] as const) {
      const r = await tx.rows<{ id: string }>(`select q.id from questions q where kind=$1 and lesson_no=any($2::int[]) and not needs_review
        and (not $3 or exists(select 1 from question_answers a where a.question_id=q.id)) order by random() limit $4`, [kind, input.lessons.map(Number), !!input.answered, Math.max(0, Math.min(60, Number(n) || 0))]);
      out.push(...r.map((x) => x.id));
    }
    return out;
  });
}
export async function describeQuestions(list: string[]) {
  return asAdmin((tx) => tx.rows<{ id: string; stem: string; kind: string; lesson_no: number; answered: boolean }>(
    "select q.id,left(q.stem,160) stem,q.kind,q.lesson_no,(a.question_id is not null) answered from questions q left join question_answers a on a.question_id=q.id where q.id=any($1::uuid[])", [list.filter((x) => UUID.test(x)).slice(0, 200)]));
}
export async function createAssignment(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx, u) => {
    const title = str(f, "title"), desc = str(f, "description"), qs = [...new Set(ids(f, "question"))], classes = ids(f, "class");
    if (!title) throw new UserError("Nhập tên bài.");
    if (!qs.length && !desc) throw new UserError("Thêm câu hỏi hoặc nhập nội dung yêu cầu.");
    if (!classes.length) throw new UserError("Chọn ít nhất một lớp nhận bài.");
    const a = await tx.one<{ id: string }>("insert into assignments(title,description,type,answer_key_visible_after,created_by) values($1,$2,$3,$4,$5) returning id", [title, desc, str(f, "type"), fromLocalInput(f.get("visible_after")), u.id]);
    // Thứ tự theo cấu trúc đề: phần 1, 2, 3; trong mỗi phần giữ thứ tự đã chọn.
    await tx.run(`insert into assignment_questions(assignment_id,question_id,position,points)
      select $1,q.id,row_number() over(order by q.part,x.ord),case q.kind when 'mcq' then $3::numeric when 'true_false' then $4::numeric else $5::numeric end
      from unnest($2::uuid[]) with ordinality x(id,ord) join questions q on q.id=x.id`, [a!.id, qs, ...["p_mcq", "p_tf", "p_short"].map((k) => Number(str(f, k).replace(",", ".")) || 1)]);
    if (str(f, "answer_key")) await tx.run("insert into assignment_answer_keys values($1,$2)", [a!.id, str(f, "answer_key")]);
    const publish = fromLocalInput(f.get("published_at")) ?? new Date();
    for (const c of classes) {
      const due = fromLocalInput(f.get(`due_${c}`));
      if (due && due <= publish) throw new UserError("Hạn nộp phải sau thời điểm mở bài.");
      await tx.run("insert into assignment_classes(assignment_id,class_id,due_at,published_at) values($1,$2,$3,$4)", [a!.id, c, due, publish]);
    }
    return { msg: `Đã giao "${title}" cho ${classes.length} lớp.`, id: a!.id };
  }));
}
export async function updateAssignment(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const id = str(f, "id"), key = str(f, "answer_key");
    need(await tx.run("update assignments set title=$2,description=$3,answer_key_visible_after=$4 where id=$1", [id, str(f, "title"), str(f, "description"), fromLocalInput(f.get("visible_after"))]));
    if (key) await tx.run("insert into assignment_answer_keys values($1,$2) on conflict(assignment_id) do update set content=excluded.content", [id, key]);
    else await tx.run("delete from assignment_answer_keys where assignment_id=$1", [id]);
    return "Đã lưu bài.";
  }));
}
export async function saveAssignmentClass(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const due = fromLocalInput(f.get("due_at"));
    if (str(f, "remove")) { need(await tx.run("delete from assignment_classes where id=$1", [str(f, "remove")])); return "Đã thu hồi bài khỏi lớp."; }
    if (str(f, "ac")) { need(await tx.run("update assignment_classes set due_at=$2 where id=$1", [str(f, "ac"), due])); return "Đã đổi hạn nộp."; }
    if (!UUID.test(str(f, "class"))) throw new UserError("Chọn lớp.");
    await tx.run("insert into assignment_classes(assignment_id,class_id,due_at) values($1,$2,$3)", [str(f, "assignment"), str(f, "class"), due]);
    return "Đã giao thêm lớp.";
  }));
}
export async function deleteAssignment(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => { need(await tx.run("delete from assignments where id=$1", [str(f, "id")])); return "Đã xóa bài."; }));
}

// ───── Chấm bài ─────
export async function gradeSubmission(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const raw = str(f, "score").replace(",", "."), score = Number(raw);
    if (!raw || !(score >= 0 && score <= 10)) throw new UserError("Điểm từ 0 đến 10.");
    need(await tx.run("update submissions set score=$2,feedback=$3,graded_at=now() where id=$1", [str(f, "id"), score, str(f, "feedback")]));
    return "Đã lưu điểm và báo cho học sinh.";
  }));
}
export async function autoGrade(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const list = ids(f, "id");
    if (!list.length) throw new UserError("Chọn ít nhất một bài.");
    const n = await tx.run(`update submissions s set score=x.score, graded_at=now() from (select t.id, a.score from unnest($1::uuid[]) t(id), app.auto_score(t.id) a) x
      where s.id=x.id and x.score is not null and s.graded_at is null and s.content->>'text'=''`, [list]);
    const left = list.length - n;
    return `Đã chấm tự động ${n} bài.` + (left ? ` ${left} bài cần chấm tay (có phần tự luận hoặc câu chưa có đáp án).` : "");
  }));
}

// ───── Cài đặt ─────
export async function saveYear(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const y = str(f, "name"), m = /^(\d{4})-(\d{4})$/.exec(y);
    if (!m || +m[2] !== +m[1] + 1) throw new UserError("Năm học theo mẫu 2027-2028.");
    await tx.run("insert into school_years(name) values($1) on conflict do nothing", [y]);
    if (f.get("current") === "on") {
      await tx.run("update school_years set is_current=false where is_current");
      await tx.run("update school_years set is_current=true where name=$1", [y]);
    }
    return `Đã lưu năm học ${y}.`;
  }));
}
export async function archiveYear(_: unknown, f: FormData): Promise<Result> {
  return act(() => asAdmin(async (tx) => {
    const n = await tx.run("update classes set status='archived' where school_year=$1 and status<>'archived'", [str(f, "name")]);
    return `Đã lưu trữ ${n} lớp của năm học ${str(f, "name")}.`;
  }));
}
