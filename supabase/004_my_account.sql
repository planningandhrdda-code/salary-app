-- "My account" shows each person their own personal link, and lets them change the username without a new password.
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$'role', 'assistant', 'username', ac.username)$a$, $a$'role', 'assistant', 'username', ac.username, 'key', ac.link_key)$a$);
  if n = d then raise exception 'the assistant view was not changed'; end if; d := n;
  n := replace(d, $a$'role', 'admin', 'username', ac.username)$a$, $a$'role', 'admin', 'username', ac.username, 'key', ac.link_key)$a$);
  if n = d then raise exception 'the admin view was not changed'; end if; d := n;
  n := replace(d, $a$if length(coalesce(p->>'password', '')) < 8 then$a$, $a$if (ac.must_change or coalesce(p->>'password', '') <> '') and length(coalesce(p->>'password', '')) < 8 then$a$);
  if n = d then raise exception 'the password check was not changed'; end if; d := n;
  n := replace(d, $a$pass_hash = extensions.crypt(left(p->>'password', 72), extensions.gen_salt('bf', 9)) where id = ac.id;$a$,
    $a$pass_hash = case when coalesce(p->>'password', '') = '' then pass_hash else extensions.crypt(left(p->>'password', 72), extensions.gen_salt('bf', 9)) end where id = ac.id;$a$);
  if n = d then raise exception 'the password change was not changed'; end if;
  execute n;
end $patch$;
