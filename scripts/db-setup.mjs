// Tạo schema, role chem_app, nạp inital.db và (tùy chọn) dữ liệu demo. Chạy lại nhiều lần vẫn an toàn.
//   MIGRATION_DATABASE_URL  tài khoản owner của database
//   DATABASE_URL            tài khoản chem_app mà ứng dụng dùng (mật khẩu lấy từ đây)
//   INITIAL_DB              đường dẫn inital.db (mặc định ./inital.db)
//   DEMO_MODE               true => đánh dấu database là demo và nạp dữ liệu mẫu
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";
import { seedDemo } from "./seed-demo.mjs";

const { MIGRATION_DATABASE_URL, DATABASE_URL, INITIAL_DB = "inital.db", DEMO_MODE } = process.env;
if (!MIGRATION_DATABASE_URL || !DATABASE_URL) throw new Error("Thiếu MIGRATION_DATABASE_URL hoặc DATABASE_URL");
const appUrl = new URL(DATABASE_URL);
if (decodeURIComponent(appUrl.username).split(".")[0] !== "chem_app") throw new Error("DATABASE_URL phải dùng tài khoản chem_app để RLS có hiệu lực");
const environment = DEMO_MODE === "true" ? "demo" : "production";

const ssl = process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: process.env.DATABASE_SSL_INSECURE !== "true" } : undefined;
let db = new pg.Client({ connectionString: MIGRATION_DATABASE_URL, ssl });
try {
  await db.connect();
} catch (e) {
  if (e.code !== "3D000") throw e; // database chưa tồn tại (ví dụ đổi POSTGRES_DB trên volume cũ): tạo mới
  const url = new URL(MIGRATION_DATABASE_URL), name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";
  const root = new pg.Client({ connectionString: url.href, ssl });
  await root.connect();
  await root.query(`create database ${root.escapeIdentifier(name)}`);
  await root.end();
  console.log("Đã tạo database", name);
  db = new pg.Client({ connectionString: MIGRATION_DATABASE_URL, ssl });
  await db.connect();
}
await db.query("select pg_advisory_lock(20262027)");

const pw = db.escapeLiteral(decodeURIComponent(appUrl.password));
const { rowCount: hasRole } = await db.query("select 1 from pg_roles where rolname='chem_app'");
await db.query(`${hasRole ? "alter" : "create"} role chem_app login password ${pw}`);

await db.query("create table if not exists schema_migrations(name text primary key, applied_at timestamptz not null default now())");
const dir = new URL("../db/migrations/", import.meta.url);
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if ((await db.query("select 1 from schema_migrations where name=$1", [f])).rowCount) continue;
  await tx(async () => {
    await db.query(readFileSync(new URL(f, dir), "utf8"));
    await db.query("insert into schema_migrations(name) values($1)", [f]);
  });
  console.log("migration:", f);
}

await db.query("insert into app_settings values('environment',$1) on conflict do nothing", [environment]);
const env = (await db.query("select value from app_settings where key='environment'")).rows[0].value;
if (env !== environment) {
  throw new Error(`Database này là "${env}" nhưng DEMO_MODE yêu cầu "${environment}". Hãy dùng database khác để dữ liệu demo và thật không lẫn nhau.`);
}

if (existsSync(INITIAL_DB)) await importInitial(INITIAL_DB);
else console.warn(`Không thấy ${INITIAL_DB}, bỏ qua bước nạp học liệu.`);
if (environment === "demo") {
  await tx(() => seedDemo(db));
  // Bài demo đã chấm bằng đáp án giả lập cũ: tính lại theo đáp án hiện có.
  await db.query(`update submissions s set score=x.score from (select t.id,a.score from submissions t, app.auto_score(t.id) a) x
    where x.id=s.id and s.feedback='Em xem lại phần sai nhé.' and x.score is not null and s.score is distinct from x.score`);
}
await db.end();
console.log(`Database sẵn sàng (${environment}).`);

async function tx(fn) {
  await db.query("begin");
  try { await fn(); await db.query("commit"); } catch (e) { await db.query("rollback"); throw e; }
}

// Chỉ thêm bản ghi chưa có: chỉnh sửa của giáo viên trong ứng dụng không bị ghi đè.
async function importInitial(path) {
  const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
  if ((await db.query("select 1 from app_settings where key='content_hash' and value=$1", [hash])).rowCount) return console.log("inital.db đã được nạp trước đó.");
  const src = new DatabaseSync(path, { readOnly: true });
  if (src.prepare("select value from meta where key='format'").get()?.value !== "chem12-content") throw new Error(`${path} không đúng định dạng`);
  const n = {};
  await tx(async () => {
    for (const r of src.prepare("select * from chapters").all()) await db.query("insert into chapters values($1,$2) on conflict do nothing", [r.no, r.title]);
    for (const r of src.prepare("select * from lessons").all()) await db.query("insert into lessons values($1,$2,$3) on conflict do nothing", [r.no, r.chapter_no, r.title]);
    for (const r of src.prepare("select * from teaching_plan").iterate()) {
      await db.query("insert into teaching_plan values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing",
        [r.id, r.seq, r.program, r.chapter, r.week, r.lesson, r.periods, r.requirements, r.digital_competence]);
    }
    n.materials = 0; n.questions = 0; n.answers = 0;
    for (const r of src.prepare("select * from materials").iterate()) {
      const q = await db.query(`insert into materials(id,title,kind,chapter_no,filename,mime,size_bytes,page_count) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing`,
        [r.id, r.title, r.kind, r.chapter_no, r.filename, r.mime, r.size_bytes, r.page_count]);
      if (q.rowCount) { await db.query("insert into material_files values($1,$2)", [r.id, Buffer.from(r.data)]); n.materials++; }
    }
    for (const r of src.prepare("select * from questions").iterate()) {
      const q = await db.query(`insert into questions(id,lesson_no,part,seq,kind,stem,options,source_page,needs_review,has_image) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict do nothing`,
        [r.id, r.lesson_no, r.part, r.seq, r.kind, r.stem, r.options, r.source_page, !!r.needs_review, !!r.image]);
      if (q.rowCount) {
        n.questions++;
        if (r.image) await db.query("insert into question_images values($1,$2)", [r.id, Buffer.from(r.image)]);
      } else {
        // Sửa câu bị nhận nhầm dạng hoặc dính chữ thừa ở lần trích cũ; câu khác giữ nguyên bản của giáo viên.
        await db.query(`update questions set kind=$2,stem=$3,options=$4 where id=$1 and (kind<>$2 or options::text ~ 'Từ câu \\d+ đên|A\\. K₂SO₄\\. B\\.')`, [r.id, r.kind, r.stem, r.options]);
      }
      // Không đè đáp án giáo viên đã nhập; chỉ thay đáp án giả lập của demo.
      if (r.answer) n.answers += (await db.query(`insert into question_answers(question_id,answer,review) values($1,$2,$3) on conflict(question_id) do update
        set answer=excluded.answer, review=excluded.review, explanation='' where question_answers.explanation='Đáp án giả lập của chế độ demo.'`, [r.id, r.answer, r.answer_review ?? null])).rowCount;
    }
    await db.query("insert into app_settings values('content_hash',$1) on conflict(key) do update set value=excluded.value", [hash]);
  });
  src.close();
  console.log("Đã nạp inital.db:", n);
}
