-- Deleting a person takes them off every list and stops their sign-in. Past salaries stay, so old totals never change.
alter table salary.assistants add column deleted_at timestamptz;

create function salary.set_deleted(p_id text, p_deleted boolean) returns void language plpgsql volatile set search_path = '' as $$
begin
  update salary.assistants set active = not p_deleted, deleted_at = case when p_deleted then now() end
    where id = p_id and (deleted_at is null) = p_deleted;
  if not found then raise exception 'Person not found. Press Refresh.'; end if;
  if p_deleted then delete from salary.sessions where account_id = p_id; else perform salary.ensure_account(p_id); end if;
  insert into salary.log (action, detail) values (case when p_deleted then 'assistant_delete' else 'assistant_restore' end, jsonb_build_object('id', p_id));
end $$;
revoke all on function salary.set_deleted(text, boolean) from public, anon, authenticated;

-- Two small changes inside longer functions.
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('salary.admin_view()'::regprocedure);
  n := replace(d, $a$'active', z.active,$a$, $a$'active', z.active, 'deleted', z.deleted_at is not null,$a$);
  if n = d then raise exception 'admin_view was not changed'; end if;
  execute n;
  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$  when 'account_issue' then$a$, $a$  when 'assistant_delete' then
    perform salary.set_deleted(v_id, true);
  when 'assistant_restore' then
    perform salary.set_deleted(v_id, false);
  when 'account_issue' then$a$);
  if n = d then raise exception 'salary_api was not changed'; end if;
  execute n;
end $patch$;
