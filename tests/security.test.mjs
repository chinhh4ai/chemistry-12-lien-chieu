// Kiểm thử phân quyền ngay tại database bằng đúng role mà ứng dụng dùng (chem_app).
// Cần database demo tạm, vì bài test có ghi dữ liệu:
//   TEST_ADMIN_URL=postgres://postgres:...@host/db  TEST_APP_URL=postgres://chem_app:...@host/db  npm test
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";

const own = new pg.Client(process.env.TEST_ADMIN_URL), app = new pg.Client(process.env.TEST_APP_URL);
const ids = {};
const one = async (q, p) => (await own.query(q, p)).rows[0];
/** Chạy như một người dùng rồi luôn hoàn tác. */
async function as(user, fn) {
  await app.query("begin");
  try { await app.query("select set_config('app.user_id',$1,true)", [user ?? ""]); return await fn((q, p) => app.query(q, p)); } finally { await app.query("rollback"); }
}
/** Chạy và lưu. */
async function commit(user, q, p) {
  await app.query("begin");
  try { await app.query("select set_config('app.user_id',$1,true)", [user]); const r = await app.query(q, p); await app.query("commit"); return r; } catch (e) { await app.query("rollback"); throw e; }
}
const denied = (p) => assert.rejects(p, (e) => ["42501", "P0001"].includes(e.code));

before(async () => {
  await own.connect(); await app.connect();
  assert.equal((await one("select value from app_settings where key='environment'")).value, "demo", "chỉ chạy trên database demo");
  const id = async (e) => (await one("select id from profiles where email=$1", [e])).id;
  Object.assign(ids, { admin: await id("lehien.11chd.dhsp@gmail.com"), ok: await id("hocsinh1@example.com"), other: await id("hocsinh2@example.com"), pending: await id("hocsinh11@example.com"), fresh: await id("hocsinh16@example.com") });
  ids.cls = Object.fromEntries((await own.query("select name,id from classes")).rows.map((r) => [r.name, r.id]));
  ids.open = (await one("select id from assignments where type='homework'")).id;
  ids.past = (await one("select id from assignments where type='exam'")).id;
});
after(async () => { await own.end(); await app.end(); });

test("vai trò suy ra từ email, không ghi đè được kể cả bằng quyền owner", async () => {
  await own.query("begin");
  const s = await one("insert into profiles(email,role) values('KeGian@Example.com','admin') returning role,email");
  assert.deepEqual(s, { role: "student", email: "kegian@example.com" });
  assert.equal((await one("update profiles set role='admin' where email='hocsinh1@example.com' returning role")).role, "student");
  await own.query("rollback");
});
test("học sinh không sửa được vai trò, trạng thái duyệt hay điểm", async () => {
  await denied(as(ids.ok, (q) => q("update profiles set role='admin' where id=$1", [ids.ok])));
  for (const sql of ["update class_members set status='approved'", "update submissions set score=10", "update classes set status='active'", "update question_answers set answer='A'"]) {
    assert.equal((await as(ids.pending, (q) => q(sql))).rowCount, 0, sql);
  }
  await denied(as(ids.pending, (q) => q("update join_requests set status='approved'")));
  await denied(as(ids.pending, (q) => q("insert into class_members(class_id,student_id,status) values($1,$2,'approved')", [ids.cls["12A1"], ids.pending])));
  await denied(as(ids.ok, (q) => q("insert into classes(name,code,school_year,teacher_id) values('X','ABCDEFGH','2026-2027',$1)", [ids.ok])));
});
test("học sinh không gọi được hàm quản trị", async () => {
  await denied(as(ids.pending, (q) => q("select app.review_requests(array(select id from join_requests),true,'')")));
  await denied(as(ids.ok, (q) => q("select app.transfer_student($1,$2,$3)", [ids.ok, ids.cls["12A1"], ids.cls["12A2"]])));
  await denied(as(ids.ok, (q) => q("select app.notify($1,'x','x','x')", [ids.other])));
});
test("chưa đăng nhập, chờ duyệt hoặc mới: không thấy học liệu, bài, câu hỏi", async () => {
  for (const u of [null, ids.pending, ids.fresh]) for (const t of ["materials", "material_files", "assignments", "assignment_classes", "assignment_recipients", "submissions", "questions", "question_images", "question_answers", "audit_logs", "classes", "teaching_plan"]) {
    assert.equal((await as(u, (q) => q(`select count(*)::int n from ${t}`))).rows[0].n, 0, `${t}`);
  }
});
test("học sinh chỉ thấy dữ liệu của mình và lớp mình, không thấy mã lớp", async () => {
  await as(ids.ok, async (q) => {
    assert.deepEqual((await q("select id from profiles")).rows, [{ id: ids.ok }]);
    assert.ok((await q("select student_id from assignment_recipients")).rows.every((r) => r.student_id === ids.ok));
    assert.equal((await q("select 1 from classes")).rowCount, 0);
    assert.ok(!(await q("select * from class_public")).fields.some((f) => f.name === "code"));
    assert.ok((await q("select 1 from materials")).rowCount > 0);
    await denied(q("select * from sessions"));
  });
});
test("đáp án ẩn khi còn hạn, mở khi đủ điều kiện, và ẩn lại nếu câu nằm trong bài còn hạn", async () => {
  const count = (u) => as(u, async (q) => (await q("select count(*)::int n from question_answers")).rows[0].n);
  const past = (await one("select count(*)::int n from assignment_questions where assignment_id=$1", [ids.past])).n;
  assert.equal(await count(ids.ok), past);
  const { question_id } = await one("select question_id from assignment_questions where assignment_id=$1 limit 1", [ids.open]);
  await own.query("insert into question_answers(question_id,answer) values($1,'B') on conflict do nothing", [question_id]);
  await own.query("insert into assignment_answer_keys values($1,'bí mật') on conflict do nothing", [ids.open]);
  assert.equal(await count(ids.ok), past);
  assert.equal((await as(ids.ok, (q) => q("select 1 from assignment_answer_keys"))).rowCount, 0);
  // Giờ mở đã tới nhưng lớp khác chưa hết hạn: vẫn ẩn.
  await own.query("update assignments set answer_key_visible_after=now()-interval '1 hour' where id=$1", [ids.open]);
  await own.query("update assignment_classes set due_at=now()-interval '1 minute' where assignment_id=$1 and class_id=$2", [ids.open, ids.cls["12A1"]]);
  assert.equal(await count(ids.ok), past);
  // Câu của đề cũ được dùng lại trong bài còn hạn: ẩn trở lại.
  const old = (await one("select question_id from assignment_questions where assignment_id=$1 limit 1", [ids.past])).question_id;
  const again = (await one("insert into assignments(title,type,created_by) values('Dùng lại','homework',$1) returning id", [ids.admin])).id;
  await own.query("insert into assignment_questions values($1,$2,1)", [again, old]);
  await own.query("insert into assignment_classes(assignment_id,class_id,due_at) values($1,$2,now()+interval '1 day')", [again, ids.cls["12A1"]]);
  assert.equal(await count(ids.ok), past - 1);
  await own.query("delete from assignments where id=$1", [again]);
  await own.query("update assignments set answer_key_visible_after=now()+interval '12 days' where id=$1", [ids.open]);
  await own.query("update assignment_classes set due_at=now()+interval '5 days' where assignment_id=$1", [ids.open]);
});
test("nộp bài: chỉ bài của mình, còn hạn, chưa chấm", async () => {
  const rec = async (a, s) => (await one("select r.id from assignment_recipients r join assignment_classes ac on ac.id=r.assignment_class_id where ac.assignment_id=$1 and r.student_id=$2", [a, s])).id;
  const mine = await rec(ids.open, ids.ok), theirs = await rec(ids.open, ids.other), late = await rec(ids.past, ids.ok);
  const { question_id } = await one("select question_id from assignment_questions where assignment_id=$1 limit 1", [ids.open]);
  const body = JSON.stringify({ [question_id]: "B", "00000000-0000-0000-0000-000000000000": "x" });
  await denied(commit(ids.ok, "select app.submit_work($1,$2,'')", [theirs, body]));
  await denied(commit(ids.ok, "select app.submit_work($1,$2,'')", [late, body]));
  await commit(ids.ok, "select app.submit_work($1,$2,'')", [mine, body]);
  assert.deepEqual((await one("select content from submissions where assignment_recipient_id=$1", [mine])).content, { answers: { [question_id]: "B" }, text: "" });
  await denied(as(ids.ok, (q) => q("update submissions set content='{}'")));
});
test("đăng ký: sai mã bị chặn; duyệt hàng loạt gửi thông báo, ghi audit, giao bài", async () => {
  await denied(commit(ids.fresh, "select app.request_join('Em Mới','THPT',$1,'SAI')", [ids.cls["12A1"]]));
  await commit(ids.fresh, "select app.request_join('Em Mới','THPT Liên Chiểu',$1,'hoa12a1')", [ids.cls["12A1"]]);
  assert.ok((await as(ids.admin, (q) => q("select 1 from notifications where type='join_request' and message like 'Em Mới%'"))).rowCount);
  const list = (await own.query("select id from join_requests where student_id=any($1) and status='pending'", [[ids.fresh, ids.pending]])).rows.map((r) => r.id);
  assert.equal((await commit(ids.admin, "select app.review_requests($1,true,'') n", [list])).rows[0].n, 2);
  for (const u of [ids.fresh, ids.pending]) assert.equal((await as(u, (q) => q("select 1 from notifications where type='join_approved'"))).rowCount, 1);
  assert.equal((await one("select count(*)::int n from audit_logs where action='request.approved' and target_id=any($1) and actor_id=$2", [list, ids.admin])).n, 2);
  assert.ok((await as(ids.fresh, (q) => q("select 1 from assignment_recipients"))).rowCount > 0);
});
test("tạm khóa ở lớp này không ảnh hưởng lớp khác; khóa lớp chặn truy cập", async () => {
  const sees = () => as(ids.ok, async (q) => (await q("select count(*)::int n from assignments")).rows[0].n);
  const before = await sees();
  await own.query("insert into class_members(class_id,student_id,status) values($1,$2,'approved')", [ids.cls["12A2"], ids.ok]);
  await commit(ids.admin, "update class_members set status='suspended' where class_id=$1 and student_id=$2", [ids.cls["12A1"], ids.ok]);
  assert.ok((await sees()) > 0);
  await commit(ids.admin, "update classes set status='locked' where id=$1", [ids.cls["12A2"]]);
  assert.equal(await sees(), 0);
  assert.ok(await one("select 1 from audit_logs where action='class.locked' and target_id=$1", [ids.cls["12A2"]]));
  await commit(ids.admin, "update classes set status='active' where id=$1", [ids.cls["12A2"]]);
  await own.query("delete from assignment_recipients r using assignment_classes ac where ac.id=r.assignment_class_id and ac.class_id=$1 and r.student_id=$2", [ids.cls["12A2"], ids.ok]);
  await own.query("delete from class_members where class_id=$1 and student_id=$2", [ids.cls["12A2"], ids.ok]);
  await commit(ids.admin, "update class_members set status='approved' where class_id=$1 and student_id=$2", [ids.cls["12A1"], ids.ok]);
  assert.equal(await sees(), before);
});
test("chuyển lớp giữ nguyên bài đã nộp", async () => {
  const subs = () => one("select count(*)::int n, sum(s.score) t from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id where r.student_id=$1", [ids.ok]);
  const before = await subs();
  await commit(ids.admin, "select app.transfer_student($1,$2,$3)", [ids.ok, ids.cls["12A1"], ids.cls["12A2"]]);
  assert.deepEqual(await subs(), before);
  assert.equal((await as(ids.ok, (q) => q("select 1 from submissions"))).rowCount, before.n);
  assert.ok(await one("select 1 from audit_logs where action='member.transferred' and target_id=$1", [ids.ok]));
});
test("chấm điểm và đổi đáp án đều ghi audit; audit không sửa, xóa được", async () => {
  const s = await one("select id from submissions where graded_at is null limit 1");
  await commit(ids.admin, "update submissions set score=8.5,graded_at=now() where id=$1", [s.id]);
  assert.ok(await one("select 1 from audit_logs where action='submission.graded' and target_id=$1", [s.id]));
  const q = await one("select question_id from question_answers limit 1");
  await commit(ids.admin, "update question_answers set answer='C' where question_id=$1", [q.question_id]);
  assert.ok(await one("select 1 from audit_logs where action='answer.updated' and target_id=$1", [q.question_id]));
  for (const sql of ["delete from audit_logs", "update audit_logs set action='x'", "insert into audit_logs(action,target_type) values('x','x')"]) await denied(as(ids.admin, (x) => x(sql)));
});
test("bài đã có người nộp thì không xóa được", async () => {
  await assert.rejects(commit(ids.admin, "delete from assignments where id=$1", [ids.past]), (e) => ["23503", "23001"].includes(e.code));
});
test("chấm tự động đúng thang điểm", async () => {
  const r = async (k, g, a) => Number((await one("select app.answer_ratio($1,$2,$3) v", [k, g, a])).v);
  assert.deepEqual([await r("mcq", "b", "B"), await r("mcq", "A", "B"), await r("mcq", "", "B")], [1, 0, 0]);
  assert.deepEqual(await Promise.all(["DDDD", "DDDS", "DDSS", "DSSS", "SSSS", "D---"].map((g) => r("true_false", g, "DDDD"))), [1, 0.5, 0.25, 0.1, 0, 0.1]);
  assert.deepEqual([await r("short", "2,50", "2.5"), await r("short", "−0,21", "-0.21"), await r("short", "3", "2,5")], [1, 1, 0]);
});
test("đáp án nháp được nạp cho đúng chương 1 và 2", async () => {
  const r = await one("select count(*)::int n, count(a.review)::int drafts from questions q join question_answers a on a.question_id=q.id where lesson_no<=7");
  assert.equal(r.n, (await one("select count(*)::int n from questions where lesson_no<=7")).n);
  assert.ok(r.drafts >= r.n - 1);
  assert.equal((await one("select count(*)::int n from question_answers a join questions q on q.id=a.question_id where q.lesson_no>7 and a.review is not null")).n, 0);
});
test("luyện tập: không lộ câu đang giao, chỉ hiện đáp án sau khi trả lời", async () => {
  await denied(as(ids.other, (q) => q("select app.practice_ok($1)", [ids.open])));
  const ghost = (await one("insert into profiles(email,full_name) values('nguoila@example.com','Lạ') returning id")).id;
  await denied(commit(ghost, "select app.practice_start(array[4],array['mcq'],5)"));
  const sid = (await commit(ids.other, "select app.practice_start(array[4],array['mcq','true_false','short'],30) id")).rows[0].id;
  assert.equal((await one("select count(*)::int n from practice_items i join assignment_questions aq on aq.question_id=i.question_id where i.session_id=$1 and aq.assignment_id=$2", [sid, ids.open])).n, 0);
  const it = await one("select i.question_id q,a.answer from practice_items i join question_answers a on a.question_id=i.question_id where session_id=$1 order by position limit 1", [sid]);
  const see = (u, sql, p) => as(u, (q) => q(sql, p));
  assert.equal((await see(ids.other, "select 1 from questions where id=$1", [it.q])).rowCount, 1);
  assert.equal((await see(ids.other, "select 1 from question_answers where question_id=$1", [it.q])).rowCount, 0);
  assert.equal((await see(ids.other, "select * from app.practice_review($1)", [sid])).rowCount, 0);
  await denied(commit(ids.pending, "select * from app.practice_answer($1,$2,'A')", [sid, it.q]));
  assert.equal(Number((await commit(ids.other, "select * from app.practice_answer($1,$2,$3)", [sid, it.q, it.answer])).rows[0].ratio), 1);
  assert.equal(Number((await commit(ids.other, "select * from app.practice_answer($1,$2,'sai')", [sid, it.q])).rows[0].ratio), 1, "không sửa được câu đã trả lời");
  assert.equal((await see(ids.pending, "select 1 from practice_items where session_id=$1", [sid])).rowCount, 0);
  const next = (await one("select question_id q from practice_items where session_id=$1 and answered_at is null limit 1", [sid])).q;
  const a = (await one("insert into assignments(title,type,created_by) values('Mới giao','exam',$1) returning id", [ids.admin])).id;
  await own.query("insert into assignment_questions values($1,$2,1)", [a, next]);
  await denied(commit(ids.other, "select * from app.practice_answer($1,$2,'A')", [sid, next]));
  await own.query("delete from assignments where id=$1", [a]);
});
test("trợ lý: giới hạn lượt, chỉ thấy tin của mình, báo động gửi cô Hiền", async () => {
  const conv = "11111111-1111-4111-8111-111111111111";
  const add = (u, lim) => commit(u, "select app.chat_add($1,'user','xin chào',null,$2) id", [conv, lim]);
  const id = (await add(ids.other, 2)).rows[0].id; await add(ids.other, 2);
  await denied(add(ids.other, 2));
  assert.equal((await as(ids.pending, (q) => q("select 1 from chat_messages"))).rowCount, 0);
  await denied(as(ids.other, (q) => q("insert into chat_messages(user_id,conversation_id,role,content) values($1,$2,'assistant','x')", [ids.other, conv])));
  await commit(ids.other, "select app.chat_tag($1,'self_harm')", [id]);
  await commit(ids.other, "select app.chat_forward($1)", [id]);
  await denied(commit(ids.other, "select app.chat_forward($1)", [id]));
  assert.deepEqual((await as(ids.admin, (q) => q("select type from notifications where type in ('assistant_alert','student_question') order by type"))).rows.map((r) => r.type), ["assistant_alert", "student_question"]);
});
test("xóa lớp: chỉ admin, phải gõ đúng tên, giữ lại bảng điểm trong audit", async () => {
  const c = ids.cls["12A3"], n = (await one("select count(*)::int n from submissions s join assignment_recipients r on r.id=s.assignment_recipient_id join assignment_classes ac on ac.id=r.assignment_class_id where ac.class_id=$1", [c])).n;
  assert.ok(n > 0);
  await denied(commit(ids.ok, "select app.delete_class($1,'12A3')", [c]));
  await denied(commit(ids.admin, "select app.delete_class($1,'12a3')", [c]));
  await denied(as(ids.admin, (q) => q("delete from classes where id=$1", [c])));
  const before = await one("select (select count(*) from profiles)::int p,(select count(*) from assignments)::int a,(select count(*) from submissions)::int s");
  await commit(ids.admin, "select app.delete_class($1,'12A3')", [c]);
  const after = await one("select (select count(*) from profiles)::int p,(select count(*) from assignments)::int a,(select count(*) from submissions)::int s");
  assert.deepEqual(after, { p: before.p, a: before.a, s: before.s - n });
  assert.equal((await one("select jsonb_array_length(before_data->'grades') n from audit_logs where action='class.purged' and target_id=$1", [c])).n, n);
});
test("demo và thật tách nhau: database demo từ chối đăng nhập Google", async () => {
  await denied(as(null, (q) => q("select app.login_google('1','lehien.11chd.dhsp@gmail.com','x')")));
});
