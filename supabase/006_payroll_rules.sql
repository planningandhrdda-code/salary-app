-- Payroll rules: how each department is paid. Only the admin can read or change them, and every older version is kept.
create table salary.rules (
  no bigint generated always as identity primary key,
  title text not null, grp text not null check (grp in ('fixed', 'task', 'monthly', 'hr', 'stopped')),
  items jsonb not null default '[]', notes text not null default '', at timestamptz not null default now(), deleted_at timestamptz
);
create unique index rules_title on salary.rules (lower(title)) where deleted_at is null;
create table salary.rules_old (rule_no bigint not null, was jsonb not null, at timestamptz not null default now());
alter table salary.rules enable row level security;
alter table salary.rules_old enable row level security;
revoke all on salary.rules, salary.rules_old from public, anon, authenticated;

-- One rule: a title, a group, up to 40 rows of who or what, how much and a remark, and free notes.
create function salary.save_rule(p jsonb) returns void language plpgsql volatile set search_path = '' as $$
declare v_no bigint := nullif(p->>'no', '')::bigint; v_title text := salary.clip(p->>'title', 80); v_items jsonb; o salary.rules%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext('salary-rules'));
  if v_title = '' then raise exception 'Write the department name.'; end if;
  if coalesce(p->>'grp', '') not in ('fixed', 'task', 'monthly', 'hr', 'stopped') then raise exception 'Choose how it is paid.'; end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') > 40 then raise exception 'Up to 40 rows in one department.'; end if;
  if exists (select 1 from salary.rules where lower(title) = lower(v_title) and deleted_at is null and no is distinct from v_no) then
    raise exception '% is already on the page. Edit it there.', v_title;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', salary.clip(x->>'name', 120), 'amount', salary.clip(x->>'amount', 60), 'note', salary.clip(x->>'note', 300)) order by i), '[]')
    into v_items from jsonb_array_elements(p->'items') with ordinality e(x, i) where salary.clip(x->>'name') <> '' or salary.clip(x->>'amount') <> '';
  if exists (select 1 from jsonb_array_elements(v_items) x where x->>'name' = '') then raise exception 'A row has an amount but no name.'; end if;
  if v_no is null then
    insert into salary.rules (title, grp, items, notes) values (v_title, p->>'grp', v_items, salary.clip(p->>'notes', 3000)) returning no into v_no;
  else
    select * into o from salary.rules where no = v_no and deleted_at is null for update;
    if not found then raise exception 'Department not found. Press Refresh.'; end if;
    insert into salary.rules_old (rule_no, was) values (v_no, to_jsonb(o));
    update salary.rules set title = v_title, grp = p->>'grp', items = v_items, notes = salary.clip(p->>'notes', 3000), at = now() where no = v_no;
  end if;
  insert into salary.log (action, detail) values ('rule_save', jsonb_build_object('no', v_no, 'title', v_title));
end $$;

create function salary.delete_rule(p_no bigint) returns void language plpgsql volatile set search_path = '' as $$
begin
  update salary.rules set deleted_at = now() where no = p_no and deleted_at is null;
  if not found then raise exception 'Department not found. Press Refresh.'; end if;
  insert into salary.log (action, detail) values ('rule_delete', jsonb_build_object('no', p_no));
end $$;
revoke all on function salary.save_rule(jsonb), salary.delete_rule(bigint) from public, anon, authenticated;

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('salary.admin_view()'::regprocedure);
  n := replace(d, $a$'current', st.current_period,$a$, $a$'rules', (select coalesce(jsonb_agg(jsonb_build_object('no', no, 'title', title, 'grp', grp, 'items', items, 'notes', notes, 'at', at) order by no), '[]')
      from salary.rules where deleted_at is null),
    'current', st.current_period,$a$);
  if n = d then raise exception 'admin_view was not changed'; end if;
  execute n;
  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$  when 'account_issue' then$a$, $a$  when 'rule_save' then
    perform salary.save_rule(p);
  when 'rule_delete' then
    perform salary.delete_rule(nullif(p->>'no', '')::bigint);
  when 'account_issue' then$a$);
  if n = d then raise exception 'salary_api was not changed'; end if;
  execute n;
end $patch$;
