-- Ứng dụng kết nối bằng role chem_app (không phải owner) nên mọi truy vấn đều qua RLS.
grant usage on schema public, app to chem_app;
revoke all on all functions in schema app from public;
grant execute on all functions in schema app to chem_app;
revoke execute on function app.notify(uuid,text,text,text,jsonb) from chem_app;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'schema_migrations' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Quản trị: đọc/ghi các bảng nghiệp vụ (không có quyền ghi profiles, audit_logs, sessions, app_settings).
do $$ declare t text; begin
  foreach t in array array['school_years','classes','class_members','materials','material_files','material_classes',
    'questions','question_images','question_answers','assignments','assignment_answer_keys','assignment_questions','assignment_classes'] loop
    execute format('grant select, insert, update, delete on %I to chem_app', t);
    execute format('create policy admin_all on %I for all to chem_app using ((select app.is_admin())) with check ((select app.is_admin()))', t);
  end loop;
end $$;
revoke insert, delete on class_members from chem_app;
revoke delete on classes from chem_app;

grant select on profiles, join_requests, assignment_recipients, audit_logs, chapters, lessons, teaching_plan, class_public to chem_app;
grant select, update (score, feedback, graded_at) on submissions to chem_app;
grant select, update (is_read) on notifications to chem_app;

create policy read_profiles on profiles for select to chem_app using (id = (select app.uid()) or (select app.is_admin()));
create policy read_requests on join_requests for select to chem_app using (student_id = (select app.uid()) or (select app.is_admin()));
create policy read_audit on audit_logs for select to chem_app using ((select app.is_admin()));
create policy read_plan on teaching_plan for select to chem_app using ((select app.is_admin()));
create policy read_chapters on chapters for select to chem_app using ((select app.uid()) is not null);
create policy read_lessons on lessons for select to chem_app using ((select app.uid()) is not null);
create policy read_years on school_years for select to chem_app using ((select app.uid()) is not null);
create policy own_notifications on notifications for select to chem_app using (recipient_id = (select app.uid()));
create policy own_notifications_read on notifications for update to chem_app using (recipient_id = (select app.uid())) with check (recipient_id = (select app.uid()));

create policy own_membership on class_members for select to chem_app using (student_id = (select app.uid()));
create policy student_materials on materials for select to chem_app using (app.sees_material(id));
create policy student_material_files on material_files for select to chem_app using (app.sees_material(material_id));
create policy student_material_classes on material_classes for select to chem_app using (app.has_class(class_id));
create policy student_assignments on assignments for select to chem_app using (app.sees_assignment(id));
create policy student_assignment_classes on assignment_classes for select to chem_app using (app.sees_assignment_class(id));
create policy student_assignment_questions on assignment_questions for select to chem_app using (app.sees_assignment(assignment_id));
create policy student_questions on questions for select to chem_app using (app.sees_question(id));
create policy student_question_images on question_images for select to chem_app using (app.sees_question(question_id));
create policy student_answers on question_answers for select to chem_app using (app.sees_answer(question_id));
create policy student_answer_keys on assignment_answer_keys for select to chem_app
  using (app.sees_assignment(assignment_id) and app.answers_unlocked(assignment_id));
create policy read_recipients on assignment_recipients for select to chem_app
  using ((select app.is_admin()) or (student_id = (select app.uid()) and app.sees_assignment_class(assignment_class_id)));
create policy read_submissions on submissions for select to chem_app
  using ((select app.is_admin()) or app.owns_recipient(assignment_recipient_id));
create policy grade_submissions on submissions for update to chem_app using ((select app.is_admin())) with check ((select app.is_admin()));
