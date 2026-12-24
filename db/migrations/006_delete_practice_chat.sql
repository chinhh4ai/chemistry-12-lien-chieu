-- ───────── Xóa lớp ─────────
-- Xóa hẳn lớp cùng bài nộp của lớp. Tài khoản học sinh, bài tập và học liệu dùng chung vẫn còn.
-- Bảng điểm được chụp lại trong audit_logs trước khi xóa.
create function app.delete_class(p_class uuid, p_confirm text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare c classes; snap jsonb;
begin
  perform app.require_admin();
  select * into c from classes where id = p_class for update;
  if c.id is null then raise exception 'Không tìm thấy lớp.'; end if;
  if trim(coalesce(p_confirm, '')) <> c.name then raise exception 'Tên lớp nhập lại chưa khớp, chưa xóa gì.'; end if;
  select jsonb_build_object('class', c.name, 'school_year', c.school_year,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'email', p.email, 'status', m.status)), '[]') from class_members m join profiles p on p.id = m.student_id where m.class_id = p_class),
    'grades', (select coalesce(jsonb_agg(jsonb_build_object('email', p.email, 'assignment', a.title, 'score', s.score, 'submitted_at', s.submitted_at)), '[]')
      from submissions s join assignment_recipients r on r.id = s.assignment_recipient_id join assignment_classes ac on ac.id = r.assignment_class_id
        join assignments a on a.id = ac.assignment_id join profiles p on p.id = r.student_id where ac.class_id = p_class)) into snap;
  insert into audit_logs(actor_id, action, target_type, target_id, before_data) values (app.uid(), 'class.purged', 'class', p_class, snap);
  perform app.notify(student_id, 'class_deleted', 'Lớp ' || c.name || ' đã được đóng', 'Em liên hệ cô Hiền nếu cần đăng ký lớp khác.') from class_members where class_id = p_class and status = 'approved';
  delete from submissions s using assignment_recipients r, assignment_classes ac where r.id = s.assignment_recipient_id and ac.id = r.assignment_class_id and ac.class_id = p_class;
  delete from assignment_classes where class_id = p_class;
  delete from join_requests where class_id = p_class;
  update class_members set transferred_to = null where transferred_to = p_class;
  delete from class_members where class_id = p_class;
  delete from classes where id = p_class;
  return c.name;
end $$;

-- ───────── Luyện tập ─────────
create table practice_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  lessons int[] not null,
  created_at timestamptz not null default now()
);
create index on practice_sessions(student_id, created_at desc);
create table practice_items (
  session_id uuid not null references practice_sessions(id) on delete cascade,
  question_id uuid not null references questions(id) on delete cascade,
  position int not null,
  answer text,
  ratio numeric(4,2),
  answered_at timestamptz,
  primary key (session_id, question_id)
);
create index on practice_items(question_id);

create function app.can_practice() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from class_members where student_id = app.uid() and status = 'approved' and app.has_class(class_id))
$$;
-- Chỉ dùng câu đã có đáp án đủ tin, và không nằm trong bài nào còn giấu đáp án (tránh lộ đề đang giao).
create function app.practice_ok(p_q uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from questions q join question_answers a on a.question_id = q.id where q.id = p_q and not q.needs_review and a.review is distinct from 'unsure')
     and not exists (select 1 from assignment_questions aq where aq.question_id = p_q and not app.answers_unlocked(aq.assignment_id))
$$;
create or replace function app.sees_question(p_q uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_questions aq where aq.question_id = p_q and app.sees_assignment(aq.assignment_id))
      or (app.can_practice() and exists (select 1 from practice_items i join practice_sessions s on s.id = i.session_id where i.question_id = p_q and s.student_id = app.uid()))
$$;

create function app.practice_lessons() returns table(no int, title text, chapter_no int, chapter text, pool int, mcq int, true_false int, short int, done int, pct numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.no, l.title, c.no, c.title, count(q.id)::int, count(q.id) filter (where q.kind = 'mcq')::int, count(q.id) filter (where q.kind = 'true_false')::int, count(q.id) filter (where q.kind = 'short')::int,
    coalesce(max(m.done), 0)::int, max(m.pct)
  from lessons l join chapters c on c.no = l.chapter_no
    left join questions q on q.lesson_no = l.no and app.practice_ok(q.id)
    left join lateral (select count(distinct i.question_id) done, 100 * avg(i.ratio) pct from practice_items i join practice_sessions s on s.id = i.session_id join questions x on x.id = i.question_id
      where s.student_id = app.uid() and i.answered_at is not null and x.lesson_no = l.no) m on true
  where app.can_practice() group by l.no, c.no order by l.no
$$;

create function app.practice_start(p_lessons int[], p_kinds text[], p_count int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare sid uuid;
begin
  if not app.can_practice() then raise exception 'Em cần được duyệt vào lớp trước khi luyện tập.'; end if;
  if (select count(*) from practice_sessions where student_id = app.uid() and created_at > now() - interval '1 day') >= 100 then raise exception 'Hôm nay em đã tạo rất nhiều lượt luyện tập. Mai em quay lại nhé.'; end if;
  insert into practice_sessions(student_id, lessons) values (app.uid(), p_lessons) returning id into sid;
  -- Ưu tiên câu chưa làm, rồi câu làm sai, sau cùng mới đến câu đã đúng.
  insert into practice_items(session_id, question_id, position)
    select sid, id, row_number() over (order by part, rnd) from (
      select q.id, q.part, random() rnd from questions q
        left join lateral (select i.ratio from practice_items i join practice_sessions s on s.id = i.session_id where i.question_id = q.id and s.student_id = app.uid() and i.answered_at is not null order by i.answered_at desc limit 1) last on true
      where q.lesson_no = any(p_lessons) and q.kind = any(p_kinds) and app.practice_ok(q.id)
      order by case when last.ratio is null then 0 when last.ratio < 1 then 1 else 2 end, random() limit least(greatest(coalesce(p_count, 10), 1), 30)) t;
  if not found then raise exception 'Các bài em chọn chưa có câu luyện tập phù hợp.'; end if;
  return sid;
end $$;

create function app.practice_answer(p_session uuid, p_question uuid, p_answer text) returns table(ratio numeric, answer text, explanation text, draft boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
declare i practice_items; k question_answers; q_kind text;
begin
  select it.* into i from practice_items it join practice_sessions s on s.id = it.session_id where it.session_id = p_session and it.question_id = p_question and s.student_id = app.uid() for update of it;
  if i.question_id is null or not app.can_practice() then raise exception 'Không tìm thấy câu luyện tập này.'; end if;
  if not app.practice_ok(p_question) then raise exception 'Câu này vừa được dùng trong bài cô giao nên tạm ẩn. Em làm câu khác nhé.'; end if;
  select * into k from question_answers where question_id = p_question;
  select kind into q_kind from questions where id = p_question;
  if i.answered_at is null then
    if length(trim(coalesce(p_answer, ''))) not between 1 and 60 then raise exception 'Em chưa trả lời câu này.'; end if;
    update practice_items it set answer = trim(p_answer), ratio = app.answer_ratio(q_kind, trim(p_answer), k.answer), answered_at = now()
      where it.session_id = p_session and it.question_id = p_question returning it.* into i;
  end if;
  return query select i.ratio, k.answer, k.explanation, k.review is not null;
end $$;

create function app.practice_review(p_session uuid) returns table(question_id uuid, answer text, explanation text, draft boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.question_id, k.answer, k.explanation, k.review is not null from practice_items i join practice_sessions s on s.id = i.session_id join question_answers k on k.question_id = i.question_id
  where i.session_id = p_session and s.student_id = app.uid() and i.answered_at is not null and app.can_practice() and app.practice_ok(i.question_id)
$$;

-- ───────── Trợ lý hóa học ─────────
create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  category text check (category in ('chemistry','greeting','off_topic','unsafe','self_harm','error')),
  forwarded_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index on chat_messages(user_id, created_at desc);
create index on chat_messages(category, created_at desc);

create function app.chat_add(p_conversation uuid, p_role text, p_content text, p_category text, p_limit int) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  if not (app.can_practice() or app.is_admin()) then raise exception 'Trợ lý chỉ dành cho học sinh đã được duyệt vào lớp.'; end if;
  if p_role = 'user' then
    perform pg_advisory_xact_lock(hashtext('chat' || app.uid()::text));
    if (select count(*) from chat_messages where user_id = app.uid() and role = 'user' and created_at > now() - interval '1 day') >= p_limit then
      raise exception 'Em đã dùng hết % lượt hỏi trong 24 giờ. Em quay lại sau hoặc hỏi cô Hiền nhé.', p_limit;
    end if;
  end if;
  insert into chat_messages(user_id, conversation_id, role, content, category) values (app.uid(), p_conversation, p_role, left(p_content, 20000), p_category) returning id into v;
  return v;
end $$;

create function app.chat_tag(p_id uuid, p_category text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update chat_messages set category = p_category where id = p_id and user_id = app.uid() and role = 'user';
  if found and p_category = 'self_harm' then
    perform app.notify(a.id, 'assistant_alert', 'Cần quan tâm: ' || s.full_name, 'Em học sinh vừa nhắn cho trợ lý nội dung có dấu hiệu khủng hoảng tinh thần. Cô xem và liên hệ em sớm.', jsonb_build_object('message_id', p_id))
      from profiles a, profiles s where a.role = 'admin' and s.id = app.uid();
  end if;
end $$;

create function app.chat_forward(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m chat_messages;
begin
  if (select count(*) from chat_messages where user_id = app.uid() and forwarded_at > now() - interval '1 day') >= 10 then raise exception 'Hôm nay em đã gửi cô 10 câu hỏi. Em gặp cô trên lớp nhé.'; end if;
  update chat_messages set forwarded_at = now() where id = p_id and user_id = app.uid() and role = 'user' and forwarded_at is null returning * into m;
  if m.id is null then raise exception 'Câu hỏi này đã được gửi cho cô.'; end if;
  perform app.notify(a.id, 'student_question', 'Câu hỏi từ ' || s.full_name, left(m.content, 500), jsonb_build_object('message_id', p_id)) from profiles a, profiles s where a.role = 'admin' and s.id = app.uid();
end $$;

alter table practice_sessions enable row level security;
alter table practice_items enable row level security;
alter table chat_messages enable row level security;
grant select on practice_sessions, practice_items, chat_messages to chem_app;
create policy read_practice on practice_sessions for select to chem_app using (student_id = (select app.uid()) or (select app.is_admin()));
create policy read_practice_items on practice_items for select to chem_app using ((select app.is_admin()) or exists (select 1 from practice_sessions s where s.id = session_id and s.student_id = (select app.uid())));
create policy read_chat on chat_messages for select to chem_app using (user_id = (select app.uid()) or (select app.is_admin()));

revoke all on function app.delete_class(uuid,text), app.can_practice(), app.practice_ok(uuid), app.practice_lessons(), app.practice_start(int[],text[],int), app.practice_answer(uuid,uuid,text),
  app.practice_review(uuid), app.chat_add(uuid,text,text,text,int), app.chat_tag(uuid,text), app.chat_forward(uuid) from public;
grant execute on function app.delete_class(uuid,text), app.can_practice(), app.practice_lessons(), app.practice_start(int[],text[],int), app.practice_answer(uuid,uuid,text),
  app.practice_review(uuid), app.chat_add(uuid,text,text,text,int), app.chat_tag(uuid,text), app.chat_forward(uuid) to chem_app;
