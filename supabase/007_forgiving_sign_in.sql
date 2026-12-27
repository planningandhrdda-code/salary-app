-- Tested on the local copy. Not yet applied to production (27 December 2026).
-- A space or an invisible character that comes along when a login is copied from a message is not a wrong password.
-- What was typed is always tried first, so a password someone chose with spaces in it still works.
create function salary.tidy(t text) returns text language sql immutable set search_path = '' as
$$ select regexp_replace(regexp_replace(coalesce(t, ''), '[\s\u00a0\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]+', '', 'g'), '[\u2010-\u2015]', '-', 'g') $$;

create function salary.pass_ok(p_typed text, p_hash text, p_temporary boolean) returns boolean language plpgsql stable set search_path = '' as $$
declare v text := left(coalesce(p_typed, ''), 72); t text := left(salary.tidy(p_typed), 72);
begin
  if extensions.crypt(v, p_hash) = p_hash then return true; end if;
  if p_temporary then t := lower(t); end if; -- the ones the app makes have no capitals
  return t <> '' and t <> v and extensions.crypt(t, p_hash) = p_hash;
end $$;
revoke all on function salary.tidy(text), salary.pass_ok(text, text, boolean) from public;

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('salary.login(text,text)'::regprocedure);
  n := replace(d, $a$left(lower(btrim(coalesce(p_user, ''))), 40)$a$, $a$left(lower(salary.tidy(p_user)), 40)$a$);
  if n = d then raise exception 'the username was not changed'; end if; d := n;
  n := replace(d, $a$v_pass text := left(coalesce(p_pass, ''), 72);$a$, $a$v_pass text := coalesce(p_pass, '');$a$);
  if n = d then raise exception 'the password was not changed'; end if; d := n;
  n := replace(d, $a$extensions.crypt(v_pass, coalesce(ac.pass_hash, '$2a$09$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu')) = ac.pass_hash;$a$,
    $a$salary.pass_ok(v_pass, coalesce(ac.pass_hash, '$2a$09$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu'), coalesce(ac.must_change, false)) and ac.pass_hash is not null;$a$);
  if n = d then raise exception 'the check was not changed'; end if;
  execute n;
  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$if extensions.crypt(left(coalesce(p->>'current', ''), 72), ac.pass_hash) <> ac.pass_hash then$a$, $a$if not salary.pass_ok(p->>'current', ac.pass_hash, ac.must_change) then$a$);
  if n = d then raise exception 'the current password was not changed'; end if;
  execute n;
end $patch$;
