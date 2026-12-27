-- The manager can see each assistant's password, as in Ask Nova Tracker (asked for on 27 December 2026).
-- Signing in still checks the bcrypt hash. This table is only for showing. The admin's own password is never kept.
-- What someone typed is kept only when their page told them so first: it then sends "told".
create table salary.passwords (
  account_id text primary key references salary.accounts(id) on delete cascade check (account_id <> 'ADMIN'),
  password text not null, temporary boolean not null, at timestamptz not null default now()
);
alter table salary.passwords enable row level security;
revoke all on salary.passwords from public, anon, authenticated;

create function salary.keep_password(p_id text, p_pass text, p_temporary boolean) returns void language sql volatile set search_path = '' as $$
  insert into salary.passwords (account_id, password, temporary) select p_id, p_pass, p_temporary where p_id <> 'ADMIN'
    on conflict (account_id) do update set password = excluded.password, temporary = excluded.temporary, at = now()
$$;
revoke all on function salary.keep_password(text, text, boolean) from public, anon, authenticated;

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('salary.issue_account(text)'::regprocedure);
  n := replace(d, $a$  delete from salary.sessions where account_id = p_id;$a$, $a$  perform salary.keep_password(p_id, v_pass, true);
  delete from salary.sessions where account_id = p_id;$a$);
  if n = d then raise exception 'issue_account was not changed'; end if;
  execute n;

  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$    r := salary.login(p->>'username', p->>'password');$a$, $a$    r := salary.login(p->>'username', p->>'password');
    if p->>'told' = 'true' and r->>'ok' = 'true' then
      select x.* into ac from salary.accounts x join salary.sessions z on z.account_id = x.id where z.token_hash = extensions.digest(r->>'token', 'sha256');
      if not ac.must_change and not exists (select 1 from salary.passwords where account_id = ac.id) then
        v_text := left(p->>'password', 72);
        if extensions.crypt(v_text, ac.pass_hash) <> ac.pass_hash then v_text := left(salary.tidy(p->>'password'), 72); end if;
        perform salary.keep_password(ac.id, v_text, false);
      end if;
    end if;$a$);
  if n = d then raise exception 'the sign-in was not changed'; end if; d := n;
  n := replace(d, $a$    delete from salary.sessions where account_id = ac.id and token_hash <> s.token_hash;$a$, $a$    if coalesce(p->>'password', '') <> '' then
      if p->>'told' = 'true' then perform salary.keep_password(ac.id, left(p->>'password', 72), false);
      else delete from salary.passwords where account_id = ac.id; end if;
    end if;
    delete from salary.sessions where account_id = ac.id and token_hash <> s.token_hash;$a$);
  if n = d then raise exception 'the password change was not changed'; end if; d := n;
  n := replace(d, $a$  case a
  when 'open' then null;
  when 'note_add' then$a$, $a$  if a = 'passwords' then
    return (select coalesce(jsonb_object_agg(account_id, password), '{}') from salary.passwords);
  end if;
  case a
  when 'open' then null;
  when 'note_add' then$a$);
  if n = d then raise exception 'the list was not added'; end if;
  execute n;
end $patch$;
