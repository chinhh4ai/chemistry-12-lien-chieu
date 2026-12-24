-- Phiên đăng nhập thử (tài khoản trong .env). Web từ chối các phiên này ngay khi cấu hình bị xóa.
alter table sessions add column is_test boolean not null default false;

create function app.session_create_test(p_hash text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  select id into v from profiles where email = app.admin_email();
  insert into sessions(token_hash, user_id, expires_at, is_test) values (p_hash, v, now() + interval '1 day', true);
  insert into audit_logs(actor_id, action, target_type, target_id) values (v, 'test_login.created', 'test_login', v);
end $$;

drop function app.session_user(text);
create function app.session_user(p_hash text) returns table(id uuid, email text, full_name text, school text, role text, is_test boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.email, p.full_name, p.school, p.role, s.is_test from sessions s join profiles p on p.id = s.user_id
  where s.token_hash = p_hash and s.expires_at > now()
$$;
revoke all on function app.session_create_test(text), app.session_user(text) from public;
grant execute on function app.session_create_test(text), app.session_user(text) to chem_app;
