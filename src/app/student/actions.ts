"use server";
import { act, type Result } from "@/lib/action";
import { errorMessage, UserError, withUser } from "@/lib/db";
import { asStudent, getUser } from "@/lib/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function requestJoin(_: unknown, f: FormData): Promise<Result> {
  return act(() => asStudent(async (tx) => {
    if (!str(f, "class")) throw new UserError("Em chọn lớp đăng ký.");
    await tx.run("select app.request_join($1,$2,$3,$4)", [str(f, "full_name"), str(f, "school"), str(f, "class"), str(f, "code")]);
    return "Đã gửi yêu cầu. Em chờ cô Hiền duyệt nhé.";
  }));
}
export async function submitWork(_: unknown, f: FormData): Promise<Result> {
  return act(() => asStudent(async (tx) => {
    const answers = Object.fromEntries([...f.entries()].filter(([k, v]) => k.startsWith("q_") && String(v).replace(/-/g, "").trim()).map(([k, v]) => [k.slice(2), String(v).trim()]));
    await tx.run("select app.submit_work($1,$2,$3)", [str(f, "recipient"), JSON.stringify(answers), str(f, "text")]);
    return "Đã nộp bài. Em có thể sửa và nộp lại trước hạn, khi cô chưa chấm.";
  }));
}

export async function startPractice(_: unknown, f: FormData): Promise<Result> {
  return act(() => asStudent(async (tx) => {
    const lessons = f.getAll("lesson").map(Number).filter(Number.isInteger), kinds = f.getAll("kind").map(String).filter((k) => ["mcq", "true_false", "short"].includes(k));
    if (!lessons.length) throw new UserError("Em chọn ít nhất một bài.");
    if (!kinds.length) throw new UserError("Em chọn ít nhất một dạng câu.");
    const r = await tx.one<{ id: string }>("select app.practice_start($1,$2,$3) id", [lessons, kinds, Number(f.get("count")) || 10]);
    return { msg: "Bắt đầu luyện tập nào!", id: r!.id };
  }));
}
export type Checked = { ratio: number; answer: string; explanation: string; draft: boolean };
export async function checkPractice(session: string, question: string, answer: string): Promise<{ ok: true; r: Checked } | { ok: false; msg: string }> {
  try { return { ok: true, r: (await asStudent((tx) => tx.one<Checked>("select * from app.practice_answer($1,$2,$3)", [session, question, answer])))! }; }
  catch (e) { return { ok: false, msg: errorMessage(e) }; }
}
export async function forwardQuestion(id: string): Promise<Result> {
  return act(async () => {
    const u = await getUser();
    if (!u) throw new UserError("Em cần đăng nhập lại.");
    await withUser(u.id, (tx) => tx.run("select app.chat_forward($1)", [id]));
    return "Đã gửi câu hỏi cho cô Hiền.";
  });
}
