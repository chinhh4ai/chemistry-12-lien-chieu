import type { NextRequest } from "next/server";
import { answer, assistantReady, classify, DAILY_LIMIT, FIXED, type Category, type Turn } from "@/lib/assistant";
import { errorMessage, withUser } from "@/lib/db";
import { showAnswer } from "@/lib/format";
import { getUser } from "@/lib/session";

const UUID = /^[0-9a-f-]{36}$/i;
const words = (s: string) => new Set(s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);
/** Tỉ lệ từ của đề bài xuất hiện trong tin nhắn: nhận ra em dán đề đang được giao. */
function overlap(stem: string, msg: Set<string>) {
  const w = [...words(stem)];
  return w.length < 5 ? 0 : w.filter((x) => msg.has(x)).length / w.length;
}
/** Dấu hiệu tự hại rõ ràng: phản hồi ngay, không phụ thuộc hạn mức hay API. */
const CRISIS = /tự tử|tự sát|tự hại|tự làm hại|(không|ko|k|chẳng|hết) (còn )?muốn sống|muốn chết|kết liễu/iu;
const deny = (msg: string, status: number) => Response.json({ error: msg }, { status });

export async function GET() {
  const u = await getUser();
  if (!u) return deny("Cần đăng nhập", 401);
  const rows = await withUser(u.id, (tx) => tx.rows(`select id,conversation_id,role,content,category,forwarded_at is not null forwarded from chat_messages
    where user_id=$1 and conversation_id=(select conversation_id from chat_messages where user_id=$1 order by created_at desc limit 1) and created_at>now()-interval '1 day' order by created_at limit 100`, [u.id]));
  return Response.json({ ready: assistantReady, limit: DAILY_LIMIT, messages: rows }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return deny("Forbidden", 403);
  const u = await getUser();
  if (!u) return deny("Em cần đăng nhập lại.", 401);
  if (!assistantReady) return deny("Trợ lý chưa được bật. Em hỏi trực tiếp cô Hiền nhé.", 503);
  const b = (await req.json().catch(() => null)) as { conversation?: string; message?: string; session?: string; question?: string } | null;
  const message = String(b?.message ?? "").trim(), conv = String(b?.conversation ?? "");
  if (!UUID.test(conv) || !message) return deny("Em nhập câu hỏi trước nhé.", 400);
  if (message.length > 2000) return deny("Câu hỏi dài quá 2.000 ký tự. Em rút gọn lại nhé.", 400);

  const crisis = CRISIS.test(message.normalize("NFC"));
  let id: string, history: Turn[], open: { stem: string; type: string }[], practice: any;
  try {
    ({ id, history, open, practice } = await withUser(u.id, async (tx) => {
      const past = await tx.rows<Turn>(`select role,content from (select * from chat_messages where user_id=$1 and conversation_id=$2 and category='chemistry' order by created_at desc limit 12) t order by created_at`, [u.id, conv]);
      while (past.length && past[0].role !== "user") past.shift();
      const p = UUID.test(b?.session ?? "") && UUID.test(b?.question ?? "") ? await tx.one(`select q.kind,q.stem,q.options,i.answer given,r.answer key,r.explanation from practice_items i join practice_sessions s on s.id=i.session_id and s.student_id=$3
        join questions q on q.id=i.question_id left join app.practice_review($1) r on r.question_id=i.question_id where i.session_id=$1 and i.question_id=$2`, [b!.session, b!.question, u.id]) : undefined;
      return {
        id: (await tx.one<{ id: string }>("select app.chat_add($1,'user',$2,null,$3) id", [conv, message, crisis ? 1_000_000 : DAILY_LIMIT]))!.id, history: past, practice: p,
        open: u.role === "student" ? await tx.rows<{ stem: string; type: string }>(`select distinct q.stem,a.type from assignment_recipients r join assignment_classes ac on ac.id=r.assignment_class_id join assignments a on a.id=ac.assignment_id
          join assignment_questions aq on aq.assignment_id=a.id join questions q on q.id=aq.question_id where r.student_id=$1 and (ac.due_at is null or ac.due_at>now()) and not app.answers_unlocked(a.id)`, [u.id]) : [],
      };
    }));
  } catch (e) { return deny(errorMessage(e), 429); }

  const save = (cat: string, text?: string) => withUser(u.id, async (tx) => {
    await tx.run("select app.chat_tag($1,$2)", [id, cat]);
    if (text) await tx.run("select app.chat_add($1,'assistant',$2,$3,0)", [conv, text, cat]);
  });

  let category: Category;
  try { category = crisis ? "self_harm" : await classify(message, history.slice(-2).map((t) => t.content).join("\n"), req.signal); }
  catch (e) {
    console.error("Trợ lý, phân loại lỗi:", e instanceof Error ? e.message : e);
    await save("error").catch(() => {});
    return deny("Trợ lý đang bận. Em thử lại sau ít phút nhé.", 502);
  }
  const headers = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no", "X-Category": category, "X-Message-Id": id };
  if (category !== "chemistry") {
    await save(category, FIXED[category]);
    return new Response(FIXED[category], { headers });
  }

  const msgWords = words(message), hit = open.filter((q) => overlap(q.stem, msgWords) >= 0.7);
  const notes: string[] = [];
  if (hit.some((q) => q.type === "exam")) notes.push("Nội dung em hỏi trùng với một đề kiểm tra đang mở của em. Không giải, không gợi ý, không xác nhận đáp án. Nhắc em tự làm và hẹn giải thích sau khi hết hạn nộp.");
  else if (hit.length) notes.push("Nội dung em hỏi trùng với bài tập cô Hiền đang giao và chưa hết hạn. Chỉ gợi ý kiến thức cần dùng và bước đầu tiên; không đưa đáp án, đáp số hay chọn phương án giúp em.");
  if (practice) {
    const o = (practice.options as string[]).map((x, i) => `${practice.kind === "mcq" ? "ABCD"[i] : "abcd"[i]}. ${x}`).join("\n");
    notes.push(`Em đang xem câu luyện tập sau.\n${practice.stem}\n${o}\n` + (practice.key
      ? `Em trả lời: ${showAnswer(practice.kind, practice.given)}. Đáp án trong ngân hàng: ${showAnswer(practice.kind, practice.key)}. Hãy tự giải để kiểm tra; nếu kết quả của bạn khác đáp án này, nói rõ là có thể đáp án sai và khuyên em báo cô Hiền.`
      : "Em chưa trả lời câu này nên chỉ gợi ý, không nói đáp án."));
  }
  const enc = new TextEncoder();
  let full = "";
  return new Response(new ReadableStream({
    async start(c) {
      try {
        for await (const t of answer(history, message, notes.join("\n\n"), req.signal)) { full += t; c.enqueue(enc.encode(t)); }
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("Trợ lý, trả lời lỗi:", e instanceof Error ? e.message : e);
          const m = `${full ? "\n\n" : ""}Trợ lý bị ngắt giữa chừng. Em thử hỏi lại nhé.`;
          full += m; c.enqueue(enc.encode(m));
        }
      }
      await save(category, full || undefined).catch((e) => console.error(e));
      try { c.close(); } catch { /* trình duyệt đã đóng */ }
    },
  }), { headers });
}
