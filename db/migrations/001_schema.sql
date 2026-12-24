-- Chemistry 12 Liên Chiểu – schema chính
create schema if not exists app;

create table app_settings (
  key text primary key,
  value text not null
);

create table profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  google_sub text unique,
  full_name text not null default '',
  school text not null default '',
  role text not null default 'student' check (role in ('admin','student')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions(user_id);

create table school_years (
  name text primary key check (name ~ '^\d{4}-\d{4}$'),
  is_current boolean not null default false
);
create unique index one_current_year on school_years(is_current) where is_current;

create table classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  code text not null unique check (length(code) between 6 and 20),
  requires_code boolean not null default true,
  school_year text not null references school_years(name),
  status text not null default 'active' check (status in ('active','archived','locked')),
  teacher_id uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (school_year, name)
);
create index on classes(teacher_id);

create table class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id),
  student_id uuid not null references profiles(id),
  status text not null default 'incomplete'
    check (status in ('incomplete','pending','approved','rejected','suspended')),
  transferred_to uuid references classes(id),
  joined_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (class_id, student_id)
);
create index on class_members(student_id, status);

create table join_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id),
  student_id uuid not null references profiles(id),
  submitted_code text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
create unique index one_pending_request on join_requests(class_id, student_id) where status = 'pending';
create index on join_requests(status, created_at);
create index on join_requests(student_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references profiles(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  type text not null,
  title text not null,
  message text not null default '',
  metadata jsonb not null default '{}',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on notifications(recipient_id, is_read, created_at desc);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  action text not null,
  target_type text not null,
  target_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index on audit_logs(created_at desc);
create index on audit_logs(target_type, target_id);

-- ───────── Học liệu & ngân hàng câu hỏi ─────────
create table chapters (no int primary key, title text not null);
create table lessons (
  no int primary key,
  chapter_no int not null references chapters(no),
  title text not null
);

create table teaching_plan (
  id uuid primary key,
  seq int not null,
  program text not null, chapter text not null, week text not null, lesson text not null,
  periods text not null, requirements text not null, digital_competence text not null
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  kind text not null check (kind in ('theory','exercise','worksheet','plan','other')),
  chapter_no int references chapters(no),
  filename text not null,
  mime text not null,
  size_bytes int not null,
  page_count int,
  created_at timestamptz not null default now()
);
create table material_files (
  material_id uuid primary key references materials(id) on delete cascade,
  data bytea not null
);
alter table material_files alter column data set storage external;
create table material_classes (
  material_id uuid not null references materials(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (material_id, class_id)
);
create index on material_classes(class_id);

create function app.plain(t text) returns text language sql immutable parallel safe as $$
  select lower(translate(t, '₀₁₂₃₄₅₆₇₈₉₊₋⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ₙ', '0123456789+-0123456789+-n'))
$$;

create table questions (
  id uuid primary key default gen_random_uuid(),
  lesson_no int not null references lessons(no),
  part int not null check (part between 1 and 3),
  seq int not null,
  kind text not null check (kind in ('mcq','true_false','short')),
  stem text not null,
  options jsonb not null default '[]',
  source_page int,
  needs_review boolean not null default false,
  has_image boolean not null default false,
  search_text text generated always as (app.plain(stem || ' ' || options::text)) stored,
  created_at timestamptz not null default now()
);
create index on questions(lesson_no, part, seq);
create table question_images (
  question_id uuid primary key references questions(id) on delete cascade,
  data bytea not null
);
-- Đáp án nằm ở bảng riêng để RLS ẩn được độc lập với đề.
create table question_answers (
  question_id uuid primary key references questions(id) on delete cascade,
  answer text not null,
  explanation text not null default '',
  updated_at timestamptz not null default now()
);

-- ───────── Bài tập ─────────
create table assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  description text not null default '',
  type text not null check (type in ('homework','worksheet','exam')),
  answer_key_visible_after timestamptz,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create table assignment_answer_keys (
  assignment_id uuid primary key references assignments(id) on delete cascade,
  content text not null
);
create table assignment_questions (
  assignment_id uuid not null references assignments(id) on delete cascade,
  question_id uuid not null references questions(id),
  position int not null,
  points numeric(5,2) not null default 1 check (points > 0),
  primary key (assignment_id, question_id)
);
create index on assignment_questions(question_id);

create table assignment_classes (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references assignments(id) on delete cascade,
  class_id uuid not null references classes(id),
  due_at timestamptz,
  published_at timestamptz default now(),
  unique (assignment_id, class_id)
);
create index on assignment_classes(class_id);

create table assignment_recipients (
  id uuid primary key default gen_random_uuid(),
  assignment_class_id uuid not null references assignment_classes(id) on delete cascade,
  student_id uuid not null references profiles(id),
  status text not null default 'assigned' check (status in ('assigned','submitted','graded')),
  unique (assignment_class_id, student_id)
);
create index on assignment_recipients(student_id);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  -- restrict: không thể xóa bài/lớp làm mất lịch sử nộp bài
  assignment_recipient_id uuid not null unique references assignment_recipients(id) on delete restrict,
  content jsonb not null,
  score numeric(4,2) check (score between 0 and 10),
  feedback text not null default '',
  submitted_at timestamptz not null default now(),
  graded_at timestamptz
);
