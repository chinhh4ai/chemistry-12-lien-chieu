-- Hàm nghiệp vụ và trigger. Các hàm SECURITY DEFINER đều tự kiểm tra quyền.

create function app.admin_email() returns text language sql immutable as
$$ select 'lehien.11chd.dhsp@gmail.com'::text $$;

create function app.uid() returns uuid language sql stable as
$$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create function app.is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = app.uid() and role = 'admin' and email = app.admin_email())
$$;

create function app.require_admin() returns void language plpgsql stable as $$
begin
  if not app.is_admin() then raise exception 'Chỉ quản trị viên được thực hiện thao tác này.' using errcode = '42501'; end if;
end $$;

-- Vai trò luôn suy ra từ email, không ai ghi đè được.
create function app.tg_profile_role() returns trigger language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.role := case when new.email = app.admin_email() then 'admin' else 'student' end;
  new.updated_at := now();
  return new;
end $$;
create trigger profile_role before insert or update on profiles for each row execute function app.tg_profile_role();

insert into profiles(email, full_name, school) values (app.admin_email(), 'Cô Hiền', 'THPT Liên Chiểu');
insert into school_years(name, is_current) values ('2026-2027', true);

-- ───────── Đăng nhập & phiên ─────────
create function app.environment() returns text language sql stable security definer set search_path = public, pg_temp as
$$ select value from app_settings where key = 'environment' $$;

create function app.login_google(p_sub text, p_email text, p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v profiles;
begin
  if app.environment() is distinct from 'production' then raise exception 'Cơ sở dữ liệu demo không nhận đăng nhập Google.'; end if;
  select * into v from profiles where google_sub = p_sub;
  if found then
    if v.email <> lower(p_email) then update profiles set email = p_email where id = v.id; end if;
    return v.id;
  end if;
  select * into v from profiles where email = lower(p_email);
  if found then
    if v.google_sub is not null then raise exception 'Email này đã gắn với một tài khoản Google khác.'; end if;
    update profiles set google_sub = p_sub where id = v.id;
    return v.id;
  end if;
  insert into profiles(email, google_sub, full_name) values (p_email, p_sub, left(coalesce(p_name, ''), 120)) returning * into v;
  return v.id;
end $$;

create function app.login_demo(p_email text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  if app.environment() is distinct from 'demo' then raise exception 'Đăng nhập demo bị tắt trên cơ sở dữ liệu thật.'; end if;
  select id into v from profiles where email = lower(p_email);
  if v is null then raise exception 'Tài khoản demo không tồn tại.'; end if;
  return v;
end $$;

create function app.session_create(p_user uuid, p_hash text, p_days int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from sessions where expires_at < now();
  insert into sessions(token_hash, user_id, expires_at) values (p_hash, p_user, now() + make_interval(days => p_days));
end $$;

create function app.session_user(p_hash text) returns table(id uuid, email text, full_name text, school text, role text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.email, p.full_name, p.school, p.role from sessions s join profiles p on p.id = s.user_id
  where s.token_hash = p_hash and s.expires_at > now()
$$;

create function app.session_delete(p_hash text) returns void language sql security definer set search_path = public, pg_temp as
$$ delete from sessions where token_hash = p_hash $$;

-- ───────── Quyền truy cập của học sinh ─────────
-- locked: khóa toàn bộ truy cập lớp; archived: chỉ xem lại.
create function app.has_class(p_class uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from class_members m join classes c on c.id = m.class_id
    where m.class_id = p_class and m.student_id = app.uid() and m.status = 'approved' and c.status <> 'locked')
$$;

create function app.sees_assignment(p_assignment uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_classes ac join assignment_recipients r on r.assignment_class_id = ac.id
    where ac.assignment_id = p_assignment and r.student_id = app.uid() and ac.published_at <= now() and app.has_class(ac.class_id))
$$;

create function app.sees_assignment_class(p_ac uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_classes ac where ac.id = p_ac and ac.published_at <= now() and app.has_class(ac.class_id))
$$;

-- Đáp án mở khi giáo viên đã hẹn giờ mở VÀ mọi lớp được giao đều đã hết hạn nộp
-- (tránh lớp nộp trước chuyển đáp án cho lớp nộp sau).
create function app.answers_unlocked(p_assignment uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignments a where a.id = p_assignment and a.answer_key_visible_after <= now())
     and not exists (select 1 from assignment_classes ac where ac.assignment_id = p_assignment and ac.due_at > now())
$$;

create function app.sees_question(p_q uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_questions aq where aq.question_id = p_q and app.sees_assignment(aq.assignment_id))
$$;

-- Câu hỏi có thể nằm trong nhiều bài: nếu còn bài khác chưa hết hạn thì vẫn ẩn.
create function app.sees_answer(p_q uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_questions aq where aq.question_id = p_q
                 and app.sees_assignment(aq.assignment_id) and app.answers_unlocked(aq.assignment_id))
     and not exists (select 1 from assignment_questions aq join assignment_classes ac on ac.assignment_id = aq.assignment_id
                 where aq.question_id = p_q and app.has_class(ac.class_id)
                   and (ac.due_at is null or ac.due_at > now()) and not app.answers_unlocked(aq.assignment_id))
$$;

create function app.sees_material(p_m uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from material_classes mc where mc.material_id = p_m and app.has_class(mc.class_id))
$$;

create function app.owns_recipient(p_r uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from assignment_recipients r where r.id = p_r and r.student_id = app.uid() and app.sees_assignment_class(r.assignment_class_id))
$$;

-- Danh sách lớp cho học sinh: không bao giờ lộ mã tham gia.
create view class_public as
  select id, name, school_year, status, requires_code from classes where app.uid() is not null;

-- ───────── Thông báo & audit ─────────
create function app.notify(p_to uuid, p_type text, p_title text, p_msg text, p_meta jsonb default '{}') returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into notifications(recipient_id, actor_id, type, title, message, metadata) values (p_to, app.uid(), p_type, p_title, p_msg, p_meta)
$$;

create function app.tg_audit() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o jsonb; n jsonb; act text; tid uuid; ent text := tg_argv[0];
begin
  if app.uid() is null then return null; end if;           -- script import/seed
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and (o - 'updated_at') = (n - 'updated_at') then return null; end if;
  act := case tg_op when 'INSERT' then 'created' when 'DELETE' then 'deleted' else 'updated' end;
  if ent in ('class','member','request') and tg_op = 'UPDATE' and o->>'status' <> n->>'status' then act := n->>'status'; end if;
  if ent = 'member' and tg_op = 'INSERT' then act := n->>'status'; end if;
  if ent = 'class' and tg_op = 'UPDATE' and o->>'code' <> n->>'code' then act := 'code_rotated'; end if;
  if ent = 'submission' then
    if tg_op = 'UPDATE' and (o->'score', o->'feedback', o->'graded_at') is distinct from (n->'score', n->'feedback', n->'graded_at')
      then act := 'graded'; else return null; end if;
    o := o - 'content'; n := n - 'content';
  end if;
  tid := coalesce(n, o)->>coalesce(tg_argv[1], 'id');
  insert into audit_logs(actor_id, action, target_type, target_id, before_data, after_data)
    values (app.uid(), ent || '.' || act, ent, tid, o, n);
  return null;
end $$;

create trigger audit after insert or update or delete on classes for each row execute function app.tg_audit('class');
create trigger audit after insert or update or delete on class_members for each row execute function app.tg_audit('member');
create trigger audit after update on join_requests for each row execute function app.tg_audit('request');
create trigger audit after insert or update or delete on assignments for each row execute function app.tg_audit('assignment');
create trigger audit after insert or update or delete on assignment_classes for each row execute function app.tg_audit('assignment_class');
create trigger audit after insert or update or delete on question_answers for each row execute function app.tg_audit('answer', 'question_id');
create trigger audit after insert or update or delete on assignment_answer_keys for each row execute function app.tg_audit('answer_key', 'assignment_id');
create trigger audit after update on submissions for each row execute function app.tg_audit('submission');
create trigger audit after insert or update or delete on materials for each row execute function app.tg_audit('material');
create trigger audit after insert or delete on material_classes for each row execute function app.tg_audit('material_class', 'material_id');

create function app.tg_request_notify() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; s text;
begin
  select name into c from classes where id = new.class_id;
  if tg_op = 'INSERT' and new.status = 'pending' then
    select full_name into s from profiles where id = new.student_id;
    perform app.notify(p.id, 'join_request', 'Yêu cầu vào lớp ' || c, s || ' đang chờ duyệt.', jsonb_build_object('request_id', new.id, 'class_id', new.class_id))
      from profiles p where p.role = 'admin';
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'approved' then
    perform app.notify(new.student_id, 'join_approved', 'Em đã được vào lớp ' || c, 'Cô Hiền đã duyệt yêu cầu. Em có thể vào học ngay.', jsonb_build_object('class_id', new.class_id));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'rejected' then
    perform app.notify(new.student_id, 'join_rejected', 'Yêu cầu vào lớp ' || c || ' chưa được duyệt',
      coalesce(nullif(new.note, ''), 'Em kiểm tra lại thông tin rồi đăng ký lại.'), jsonb_build_object('class_id', new.class_id));
  end if;
  return null;
end $$;
create trigger notify_request after insert or update on join_requests for each row execute function app.tg_request_notify();

-- ───────── Giao bài: tự sinh người nhận ─────────
create function app.tg_assign_recipients() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into assignment_recipients(assignment_class_id, student_id)
    select new.id, student_id from class_members where class_id = new.class_id and status = 'approved' on conflict do nothing;
  return null;
end $$;
create trigger recipients after insert on assignment_classes for each row execute function app.tg_assign_recipients();

create function app.tg_member_recipients() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'approved' then
    insert into assignment_recipients(assignment_class_id, student_id)
      select id, new.student_id from assignment_classes where class_id = new.class_id on conflict do nothing;
  end if;
  return null;
end $$;
create trigger recipients after insert or update of status on class_members for each row execute function app.tg_member_recipients();

create function app.tg_graded() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v record;
begin
  if new.graded_at is not null and (old.graded_at, old.score, old.feedback) is distinct from (new.graded_at, new.score, new.feedback) then
    update assignment_recipients set status = 'graded' where id = new.assignment_recipient_id;
    select r.student_id, a.title into v from assignment_recipients r
      join assignment_classes ac on ac.id = r.assignment_class_id join assignments a on a.id = ac.assignment_id where r.id = new.assignment_recipient_id;
    perform app.notify(v.student_id, 'graded', 'Đã có điểm: ' || v.title, 'Điểm của em: ' || replace(trim_scale(new.score)::text, '.', ',') || '/10',
      jsonb_build_object('recipient_id', new.assignment_recipient_id));
  end if;
  return null;
end $$;
create trigger graded after update on submissions for each row execute function app.tg_graded();

-- ───────── Thao tác của học sinh ─────────
create function app.request_join(p_name text, p_school text, p_class uuid, p_code text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles; c classes; st text;
begin
  select * into me from profiles where id = app.uid();
  if me.id is null or me.role <> 'student' then raise exception 'Chỉ học sinh được đăng ký vào lớp.'; end if;
  if length(trim(p_name)) not between 2 and 120 then raise exception 'Em nhập họ và tên đầy đủ.'; end if;
  if length(trim(p_school)) not between 2 and 160 then raise exception 'Em nhập tên trường THPT.'; end if;
  select * into c from classes where id = p_class;
  if c.id is null or c.status <> 'active' then raise exception 'Lớp này hiện không nhận đăng ký.'; end if;
  if c.requires_code and upper(trim(coalesce(p_code, ''))) <> c.code then raise exception 'Mã lớp học chưa đúng. Em hỏi lại cô Hiền.'; end if;
  select status into st from class_members where class_id = p_class and student_id = me.id for update;
  if st = 'approved' then raise exception 'Em đã là thành viên lớp này.'; end if;
  if st = 'pending' then raise exception 'Yêu cầu của em đang chờ duyệt.'; end if;
  if st = 'suspended' then raise exception 'Em đang bị tạm khóa ở lớp này. Em liên hệ cô Hiền.'; end if;
  update profiles set full_name = trim(p_name), school = trim(p_school) where id = me.id;
  insert into class_members(class_id, student_id, status) values (p_class, me.id, 'pending')
    on conflict (class_id, student_id) do update set status = 'pending', updated_at = now();
  insert into join_requests(class_id, student_id, submitted_code) values (p_class, me.id, nullif(upper(trim(p_code)), ''));
end $$;

create function app.submit_work(p_recipient uuid, p_answers jsonb, p_text text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v record; clean jsonb;
begin
  if not app.owns_recipient(p_recipient) then raise exception 'Em không có quyền nộp bài này.' using errcode = '42501'; end if;
  select ac.assignment_id, ac.due_at, c.status as class_status, r.status into v from assignment_recipients r
    join assignment_classes ac on ac.id = r.assignment_class_id join classes c on c.id = ac.class_id where r.id = p_recipient for update of r;
  if v.class_status <> 'active' then raise exception 'Lớp đã đóng, không nhận bài nộp.'; end if;
  if v.due_at <= now() then raise exception 'Đã quá hạn nộp bài.'; end if;
  if v.status = 'graded' then raise exception 'Bài đã được chấm, không nộp lại được.'; end if;
  if app.answers_unlocked(v.assignment_id) then raise exception 'Đáp án đã mở, không nhận bài nộp nữa.'; end if;
  select coalesce(jsonb_object_agg(aq.question_id, left(p_answers->>(aq.question_id::text), 60)), '{}') into clean
    from assignment_questions aq where aq.assignment_id = v.assignment_id and coalesce(p_answers->>(aq.question_id::text), '') <> '';
  if clean = '{}' and length(trim(coalesce(p_text, ''))) = 0 then raise exception 'Em chưa trả lời câu nào.'; end if;
  if length(p_text) > 20000 then raise exception 'Bài viết quá dài (tối đa 20.000 ký tự).'; end if;
  insert into submissions(assignment_recipient_id, content) values (p_recipient, jsonb_build_object('answers', clean, 'text', trim(coalesce(p_text, ''))))
    on conflict (assignment_recipient_id) do update set content = excluded.content, submitted_at = now();
  update assignment_recipients set status = 'submitted' where id = p_recipient;
end $$;

-- ───────── Thao tác của quản trị ─────────
create function app.review_requests(p_ids uuid[], p_approve boolean, p_note text) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; st text := case when p_approve then 'approved' else 'rejected' end;
begin
  perform app.require_admin();
  for r in select * from join_requests where id = any(p_ids) and status = 'pending' for update loop
    update join_requests set status = st, reviewed_by = app.uid(), reviewed_at = now(), note = nullif(trim(p_note), '') where id = r.id;
    update class_members set status = st, joined_at = case when p_approve then now() end, updated_at = now(), transferred_to = null
      where class_id = r.class_id and student_id = r.student_id;
    n := n + 1;
  end loop;
  return n;
end $$;

create function app.transfer_student(p_student uuid, p_from uuid, p_to uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a text; b text;
begin
  perform app.require_admin();
  if p_from = p_to then raise exception 'Hãy chọn một lớp khác.'; end if;
  select name into a from classes where id = p_from;
  select name into b from classes where id = p_to and status = 'active';
  if b is null then raise exception 'Lớp chuyển đến phải đang hoạt động.'; end if;
  update class_members set status = 'suspended', transferred_to = p_to, updated_at = now()
    where class_id = p_from and student_id = p_student and status in ('approved','suspended');
  if not found then raise exception 'Học sinh không thuộc lớp chuyển đi.'; end if;
  -- Bài giao cho cả hai lớp: mang theo bài làm sang lớp mới, không phải làm lại.
  update assignment_recipients r set assignment_class_id = dst.id
    from assignment_classes src join assignment_classes dst on dst.assignment_id = src.assignment_id and dst.class_id = p_to
    where r.assignment_class_id = src.id and src.class_id = p_from and r.student_id = p_student
      and not exists (select 1 from assignment_recipients x where x.assignment_class_id = dst.id and x.student_id = p_student);
  insert into class_members(class_id, student_id, status, joined_at) values (p_to, p_student, 'approved', now())
    on conflict (class_id, student_id) do update set status = 'approved', joined_at = now(), updated_at = now(), transferred_to = null;
  update join_requests set status = 'approved', reviewed_by = app.uid(), reviewed_at = now()
    where class_id = p_to and student_id = p_student and status = 'pending';
  insert into audit_logs(actor_id, action, target_type, target_id, before_data, after_data)
    values (app.uid(), 'member.transferred', 'member', p_student, jsonb_build_object('class_id', p_from, 'class', a), jsonb_build_object('class_id', p_to, 'class', b));
  perform app.notify(p_student, 'transferred', 'Em được chuyển sang lớp ' || b, 'Từ lớp ' || a || '. Kết quả đã nộp vẫn được giữ.', jsonb_build_object('class_id', p_to));
end $$;

-- ───────── Chấm tự động ─────────
-- Trả 0..1. Đúng/sai theo thang của Bộ: đúng 1/2/3/4 ý được 0,1/0,25/0,5/1.
create function app.answer_ratio(p_kind text, p_given text, p_key text) returns numeric language plpgsql immutable as $$
declare k int := 0;
begin
  if p_key is null then return null; end if;
  if coalesce(p_given, '') = '' then return 0; end if;
  if p_kind = 'true_false' then
    for i in 1..4 loop if substr(p_given, i, 1) = substr(p_key, i, 1) then k := k + 1; end if; end loop;
    return (array[0, 0.1, 0.25, 0.5, 1])[k + 1];
  elsif p_kind = 'short' then
    p_given := translate(lower(p_given), ',− ', '.-'); p_key := translate(lower(p_key), ',− ', '.-');
    if p_given ~ '^-?\d+(\.\d+)?$' and p_key ~ '^-?\d+(\.\d+)?$' then return (p_given::numeric = p_key::numeric)::int; end if;
    return (p_given = p_key)::int;
  end if;
  return (upper(trim(p_given)) = upper(trim(p_key)))::int;
end $$;

-- score = null nếu bài còn câu chưa có đáp án hoặc không có câu hỏi trắc nghiệm.
create function app.auto_score(p_submission uuid) returns table(score numeric, missing int, total int)
language sql stable as $$
  select case when count(*) > 0 and count(*) = count(qa.answer)
           then round(10 * sum(aq.points * app.answer_ratio(q.kind, s.content->'answers'->>(q.id::text), qa.answer)) / sum(aq.points), 2) end,
         (count(*) - count(qa.answer))::int, count(*)::int
  from submissions s join assignment_recipients r on r.id = s.assignment_recipient_id
    join assignment_classes ac on ac.id = r.assignment_class_id
    join assignment_questions aq on aq.assignment_id = ac.assignment_id
    join questions q on q.id = aq.question_id left join question_answers qa on qa.question_id = q.id
  where s.id = p_submission
$$;
