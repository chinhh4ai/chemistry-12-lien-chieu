# Chemistry 12 Liên Chiểu

Nền tảng học tập nhiều lớp với một quản trị viên duy nhất. Next.js, TypeScript, Tailwind, PostgreSQL (Row Level Security), Google OAuth, Docker Compose.

## Chạy thử (demo)

> Repo này không kèm `inital.db`, bộ PDF gốc và tệp đáp án. Cần chép `inital.db` vào thư mục gốc trước khi chạy, hoặc tạo lại từ file zip học liệu (xem mục *inital.db*).

```bash
cp .env.example .env
docker compose up -d --build
```

Mở http://localhost:3080 và chọn một tài khoản mẫu. Demo dùng database riêng `chemistry_demo`. Ai mở được trang đều đăng nhập được tài khoản mẫu, nên đừng để demo trên máy chủ công khai.

## Chạy thật

1. Vào [Google Cloud Console](https://console.cloud.google.com/apis/credentials), tạo **OAuth client ID** loại **Web application**.
   - Authorized redirect URI: `https://TEN-MIEN/api/auth/callback` (thử trên máy: `http://localhost:3080/api/auth/callback`).
   - Ở màn hình OAuth consent, chọn **External** rồi **Publish app**. Nếu để chế độ Testing, chỉ email trong danh sách test đăng nhập được.
2. Sửa `.env`:

   | Biến | Giá trị |
   |---|---|
   | `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` | Hai mật khẩu mạnh khác nhau, chỉ gồm chữ và số |
   | `APP_URL` | `https://TEN-MIEN`, khớp redirect URI. HTTPS bật cookie an toàn |
   | `DEMO_MODE` | `false` |
   | `POSTGRES_DB` | `chemistry` |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Lấy ở bước 1 |

3. Chạy `docker compose up -d --build`, đặt reverse proxy có HTTPS (Caddy, Nginx) trước cổng `APP_PORT`.
4. Đăng nhập bằng `lehien.11chd.dhsp@gmail.com`, tạo lớp và gửi mã lớp cho học sinh.

`POSTGRES_PASSWORD` chỉ có tác dụng lần đầu tạo volume. Muốn đổi sau đó phải đổi cả trong PostgreSQL.

## Tài khoản thử tạm thời

Đặt `TEST_LOGIN_USER` và `TEST_LOGIN_PASSWORD` trong `.env` để hiện ô đăng nhập thử với toàn quyền quản trị. Dùng được cả ở chế độ demo lẫn chạy thật. **Xóa trước khi cho học sinh sử dụng:** để trống hai giá trị rồi chạy `docker compose up -d`; ô đăng nhập biến mất và mọi phiên của tài khoản này hết hiệu lực ngay. Mỗi lần đăng nhập thử được ghi vào nhật ký.

## Trợ lý hóa học (chatbot)

1. Tạo API key tại https://platform.claude.com (tính phí theo lượng dùng), điền vào `ANTHROPIC_API_KEY` trong `.env`, chạy `docker compose up -d`. Để trống thì trợ lý tắt, các phần khác vẫn chạy.
2. Kiểm tra bộ chặn nội dung bằng 24 câu mẫu (có gọi API thật, cần bật tài khoản thử):

```bash
CHECK_USER=... CHECK_PASSWORD=... node tests/assistant-check.mjs http://localhost:3080
```

Cách hoạt động: mỗi tin nhắn được phân loại trước. Chỉ câu hỏi Hóa học mới được mô hình trả lời; nội dung ngoài phạm vi, bạo lực, tình dục, chế chất nguy hiểm nhận câu trả lời soạn sẵn và mời liên hệ cô Hiền. Không phân loại được thì không trả lời. Trợ lý không giải đề kiểm tra đang mở và chỉ gợi ý với bài tập chưa hết hạn. Không bộ lọc AI nào đúng tuyệt đối, nên cô Hiền xem được mọi cuộc trò chuyện ở mục *Trợ lý hóa học*.

- Mô hình mặc định `claude-opus-5-6` (Anthropic lưu dữ liệu 30 ngày). Nội dung tin nhắn được gửi tới Anthropic; tên và email học sinh thì không. Nhà trường nên thông báo cho học sinh và phụ huynh, và xem điều khoản của Anthropic về sản phẩm cho người dưới 18 tuổi.
- `CHAT_DAILY_LIMIT`: số câu mỗi em được hỏi trong 24 giờ, mặc định 40. Nên đặt thêm hạn mức chi tiêu trong Console.

## Luyện tập

Lấy câu đã có đáp án trong ngân hàng, trừ câu "nháp, không chắc", câu cần rà và câu nằm trong bài chưa mở đáp án. Đáp án nháp vẫn được dùng nhưng có ghi chú cho học sinh.

## inital.db

File SQLite trích từ file zip "PHỤ LỤC SK", gồm mọi thứ cần để dựng lại nội dung ở nơi khác (PDF nằm ngay trong file):

| Bảng | Nội dung |
|---|---|
| `materials` | 16 PDF gốc kèm phần chữ trích được |
| `questions` | 1.469 câu của 30 bài; 142 câu có hình, bảng hoặc sơ đồ kèm ảnh cắt từ bản gốc |
| `teaching_plan` | 87 dòng phân phối chương trình 2026–2027 (có và không học chuyên đề) |
| `chapters`, `lessons` | 8 chương, 30 bài |

**Tài liệu gốc không kèm đáp án.** Chương 1 và 2 (bài 1–7) có đáp án **nháp do AI giải**, chưa được giáo viên duyệt; các bài khác để trống. Lọc "Nháp, chưa duyệt" hoặc "Nháp không chắc" để rà, bấm "Xác nhận đúng" hoặc chọn đáp án khác. Nhập đáp án tại *Ngân hàng đề*: bấm trực tiếp từng câu hoặc dán cả bảng đáp án theo bài. 10 câu gắn `needs_review` do bản gốc trùng phương án hoặc dàn trang phức tạp; lọc bằng "Cần rà nội dung".

File này chỉ chứa học liệu, **không** chứa lớp, học sinh hay điểm. Để chuyển dữ liệu đang vận hành, dùng mục Sao lưu.

### Import ở nền tảng khác

Database phải là PostgreSQL 15 trở lên (Supabase, Neon, RDS, VPS). Cần Node 22.13+:

```bash
npm ci
```

```bash
MIGRATION_DATABASE_URL='postgres://OWNER:...@HOST/DB' DATABASE_URL='postgres://chem_app:MAT_KHAU_MOI@HOST/DB' DATABASE_SSL=true INITIAL_DB=./inital.db npm run db:setup
```

Lệnh tạo schema, role `chem_app` với mật khẩu lấy từ `DATABASE_URL`, rồi nạp `inital.db`. Chạy lại an toàn: chỉ thêm bản ghi còn thiếu, không ghi đè nội dung cô đã sửa. Tuy vậy, tài liệu đã xóa sẽ được thêm lại nếu nạp một `inital.db` có nội dung khác.

- Web chỉ cần `DATABASE_URL` (tài khoản `chem_app`), `DATABASE_SSL`, `APP_URL`, `GOOGLE_*`. Đừng đưa `MIGRATION_DATABASE_URL` cho web.
- Supabase: dùng *session pooler*; tên người dùng dạng `postgres.REF` và `chem_app.REF`. Ứng dụng tự xác thực Google, không dùng Supabase Auth.
- Chứng chỉ tự ký: thêm `DATABASE_SSL_INSECURE=true` (chỉ dùng trong mạng nội bộ).

Tạo lại `inital.db` từ zip: `pip install pymupdf` rồi `python -I tools/extract/extract.py FILE.zip inital.db`, sau đó `python -I tools/answers/apply.py inital.db tools/answers/ch1-2.txt` để ghi lại đáp án nháp.

## Sao lưu dữ liệu đang vận hành

```bash
docker compose exec -T db pg_dump -U postgres -Fc chemistry > backup.dump
```

Khôi phục: chạy `db:setup` trên database mới trước để có role `chem_app`, sau đó `pg_restore --clean --if-exists -d ...`.

## Phân quyền

| Quy tắc | Nơi thực thi |
|---|---|
| Vai trò suy ra từ email Google đã xác minh | Trigger `profile_role`, chạy cả khi ghi bằng quyền owner |
| Chỉ admin được gọi mutation quản trị | `asAdmin()` ở server, và RLS + `app.is_admin()` (kiểm tra cả role lẫn email) |
| Học sinh chỉ thấy lớp đã duyệt | RLS theo từng `class_members`; web kết nối bằng `chem_app`, không phải owner |
| Đáp án ẩn | Bảng riêng `question_answers`, `assignment_answer_keys`. Mở khi đến giờ hẹn **và** mọi lớp được giao đã hết hạn |
| Nhật ký, thông báo | Trigger trong database; `chem_app` không có quyền sửa hay xóa `audit_logs` |

- **Khóa lớp:** học sinh tạm thời không vào được. **Lưu trữ:** chỉ xem lại, không nộp bài. **Xóa lớp:** xóa hẳn bài nộp của lớp, phải gõ lại tên lớp; bảng điểm được chụp lại trong nhật ký.
- **Chuyển lớp:** lớp cũ ghi "đã chuyển", bài đã nộp được giữ. Bài giao cho cả hai lớp được mang sang lớp mới.
- **Chấm đúng/sai:** đúng 1, 2, 3, 4 ý được 10%, 25%, 50%, 100% điểm câu.

## Kiểm thử phân quyền

Các bài test chạy bằng đúng role của web, cần một database demo **tạm** (test có ghi dữ liệu):

```bash
docker run -d --name chem-test -e POSTGRES_PASSWORD=dev -p 127.0.0.1:5544:5432 postgres:17-alpine
```

```bash
DEMO_MODE=true MIGRATION_DATABASE_URL=postgres://postgres:dev@127.0.0.1:5544/chem_test DATABASE_URL=postgres://chem_app:apppw@127.0.0.1:5544/chem_test npm run db:setup
```

```bash
TEST_ADMIN_URL=postgres://postgres:dev@127.0.0.1:5544/chem_test TEST_APP_URL=postgres://chem_app:apppw@127.0.0.1:5544/chem_test npm test
```

Kiểm tra tay khi chạy thật: đăng nhập bằng một Gmail khác, xác nhận chỉ thấy trang đăng ký, mở `/admin` bị đưa về trang học sinh; sau đó dùng tài khoản cô Hiền duyệt và xem học sinh vào được lớp.

## Nguồn ảnh

Hai ảnh trong `public/` lấy từ Wikimedia Commons, đều thuộc phạm vi công cộng: chân dung Dmitri Mendeleev năm 1897 (`File:DIMendeleevCab.jpg`) và bản in bảng tuần hoàn 1869 (`File:Mendeleev's 1869 periodic table.png`).

## Cấu trúc

```
db/migrations/     schema, hàm nghiệp vụ và trigger, RLS
scripts/           db-setup (migration + import), seed-demo
tools/extract/     trích zip thành inital.db
src/lib/           kết nối DB, phiên, định dạng, xuất CSV/XLSX
src/app/           login, student, admin, api
tests/             kiểm thử phân quyền tại database
```
