-- "Keep me signed in": 60 days on that device, counted again from every visit. Without it a sign-in still lasts 6 hours.
alter table salary.sessions add column keep boolean not null default false;
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$if a = 'login' then return salary.login(p->>'username', p->>'password'); end if;$a$,
    $a$if a = 'login' then
    r := salary.login(p->>'username', p->>'password');
    if p->>'keep' = 'true' and r->>'ok' = 'true' then
      update salary.sessions set keep = true, expires_at = now() + interval '60 days'
        where token_hash = extensions.digest(r->>'token', 'sha256');
    end if;
    return r;
  end if;$a$);
  if n = d then raise exception 'the sign-in was not changed'; end if; d := n;
  n := replace(d, $a$  select * into st from salary.settings where only_row;

  if a = 'account_save' then$a$, $a$  select * into st from salary.settings where only_row;
  if s.keep and s.expires_at < now() + interval '59 days' then
    update salary.sessions set expires_at = now() + interval '60 days' where token_hash = s.token_hash;
  end if;

  if a = 'account_save' then$a$);
  if n = d then raise exception 'the renewal was not added'; end if; d := n;
  n := replace(d, $a$'mustChange', true, 'username', ac.username,$a$, $a$'mustChange', true, 'username', ac.username, 'key', ac.link_key,$a$);
  if n = d then raise exception 'the first sign-in was not changed'; end if;
  execute n;
end $patch$;
