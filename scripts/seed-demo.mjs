// Dữ liệu minh họa, chỉ chạy khi DEMO_MODE=true trên database đã đánh dấu "demo".
// Câu chưa có đáp án trong inital.db được gán đáp án giả lập để thử chức năng chấm.
export async function seedDemo(db) {
  if ((await db.query("select 1 from app_settings where key='demo_seeded'")).rowCount) return;
  const admin = (await db.query("select id from profiles where role='admin'")).rows[0].id;
  const cls = {};
  for (let i = 1; i <= 5; i++) {
    cls[i] = (await db.query("insert into classes(name,code,school_year,teacher_id,requires_code) values($1,$2,'2026-2027',$3,$4) returning id",
      [`12A${i}`, `HOA12A${i}`, admin, i !== 5])).rows[0].id;
  }
  const names = ["Nguyễn Minh An", "Trần Gia Bảo", "Lê Khánh Chi", "Phạm Đức Duy", "Hoàng Thu Hà", "Võ Quốc Huy", "Đặng Ngọc Lan", "Bùi Hải Long",
    "Đỗ Phương Mai", "Ngô Nhật Nam", "Dương Bảo Ngọc", "Lý Thanh Phong", "Mai Anh Quân", "Phan Thảo Vy", "Hồ Tấn Tài", "Trương Yến Nhi"];
  const st = [];
  for (const [i, name] of names.entries()) {
    st.push((await db.query("insert into profiles(email,full_name,school) values($1,$2,'THPT Liên Chiểu') returning id", [`hocsinh${i + 1}@example.com`, name])).rows[0].id);
  }
  // 10 em đã duyệt (3 lớp đầu), 4 em chờ duyệt, 1 em bị từ chối, 1 em chưa đăng ký.
  for (let i = 0; i < 10; i++) {
    await db.query("insert into class_members(class_id,student_id,status,joined_at) values($1,$2,'approved',now()-interval '20 days')", [cls[(i % 3) + 1], st[i]]);
    await db.query("insert into join_requests(class_id,student_id,status,reviewed_by,reviewed_at,created_at) values($1,$2,'approved',$3,now()-interval '20 days',now()-interval '21 days')", [cls[(i % 3) + 1], st[i], admin]);
  }
  for (let i = 10; i < 14; i++) {
    await db.query("insert into class_members(class_id,student_id,status) values($1,$2,'pending')", [cls[(i % 4) + 1], st[i]]);
    await db.query("insert into join_requests(class_id,student_id,submitted_code) values($1,$2,$3)", [cls[(i % 4) + 1], st[i], `HOA12A${(i % 4) + 1}`]);
  }
  await db.query("insert into class_members(class_id,student_id,status) values($1,$2,'rejected')", [cls[1], st[14]]);
  await db.query("insert into join_requests(class_id,student_id,status,reviewed_by,reviewed_at,note) values($1,$2,'rejected',$3,now(),'Em ghi đúng họ tên theo danh sách lớp nhé.')", [cls[1], st[14], admin]);

  const { rows: mats } = await db.query("select id from materials where kind='theory' and chapter_no in (1,2)");
  for (const m of mats) for (const c of [1, 2, 3]) await db.query("insert into material_classes(material_id,class_id) values($1,$2)", [m.id, cls[c]]);

  const pick = async (lesson, kind, n) => (await db.query("select id,kind from questions where lesson_no=$1 and kind=$2 and not needs_review and not has_image order by seq limit $3", [lesson, kind, n])).rows;
  const make = async (title, type, desc, qs, visible) => {
    const id = (await db.query("insert into assignments(title,type,description,created_by,answer_key_visible_after) values($1,$2,$3,$4,$5) returning id", [title, type, desc, admin, visible])).rows[0].id;
    for (const [i, q] of qs.entries()) await db.query("insert into assignment_questions values($1,$2,$3,1)", [id, q.id, i + 1]);
    return id;
  };
  const day = 864e5, at = (d) => new Date(Date.now() + d * day);
  const fake = { mcq: "A", true_false: "DDSS", short: "4" };

  const q1 = [...await pick(1, "mcq", 6), ...await pick(1, "true_false", 2), ...await pick(1, "short", 2)];
  if (!q1.length) return console.warn("Chưa có câu hỏi, bỏ qua bài tập demo.");
  const past = await make("Kiểm tra 15 phút: Ester – Lipid", "exam", "Bài demo đã hết hạn.", q1, at(-1));
  for (const q of q1) await db.query("insert into question_answers(question_id,answer,explanation) values($1,$2,'Đáp án giả lập của chế độ demo.') on conflict do nothing", [q.id, fake[q.kind]]);
  const key = Object.fromEntries((await db.query("select question_id,answer from question_answers where question_id=any($1)", [q1.map((q) => q.id)])).rows.map((r) => [r.question_id, r.answer]));
  const wrong = { mcq: (a) => (a === "B" ? "C" : "B"), true_false: (a) => (a[0] === "D" ? "S" : "D") + a.slice(1), short: () => "0" };
  for (const c of [1, 2, 3]) await db.query("insert into assignment_classes(assignment_id,class_id,due_at,published_at) values($1,$2,$3,$4)", [past, cls[c], at(-2), at(-6)]);
  const { rows: rec } = await db.query("select r.id from assignment_recipients r join assignment_classes ac on ac.id=r.assignment_class_id where ac.assignment_id=$1 order by r.student_id", [past]);
  for (const [i, r] of rec.entries()) {
    if (i === rec.length - 1) continue; // một em không nộp
    const answers = Object.fromEntries(q1.map((q, k) => [q.id, (i * 7 + k * 5) % 10 < 6 ? key[q.id] : wrong[q.kind](key[q.id])]));
    const s = (await db.query("insert into submissions(assignment_recipient_id,content,submitted_at) values($1,$2,$3) returning id", [r.id, { answers, text: "" }, at(-3)])).rows[0].id;
    await db.query("update assignment_recipients set status='submitted' where id=$1", [r.id]);
    if (i < rec.length - 4) await db.query("update submissions set score=(select score from app.auto_score($1)), graded_at=now(), feedback='Em xem lại phần sai nhé.' where id=$1", [s]);
  }
  const q2 = [...await pick(4, "mcq", 8), ...await pick(4, "true_false", 2), ...await pick(4, "short", 2)];
  const hw = await make("Bài tập về nhà: Glucose và fructose", "homework", "Làm vào vở phần tính toán, điền kết quả vào ô trả lời.", q2, at(12));
  for (const c of [1, 2, 3]) await db.query("insert into assignment_classes(assignment_id,class_id,due_at) values($1,$2,$3)", [hw, cls[c], at(3 + c * 2)]);
  const ws = await make("Phiếu học tập: Điều chế xà phòng", "worksheet", "1. Vì sao phải thêm nước cất trong khi đun?\n2. Vai trò của dung dịch NaCl bão hòa là gì?\n3. Vẽ sơ đồ các bước thí nghiệm.", [], null);
  await db.query("insert into assignment_classes(assignment_id,class_id,due_at) values($1,$2,$3)", [ws, cls[1], at(5)]);
  await db.query("insert into app_settings values('demo_seeded','true')");
  console.log("Đã nạp dữ liệu demo.");
}
