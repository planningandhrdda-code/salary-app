-- Phone notifications for the three steps of a period (asked for on 27 December 2026):
-- salaries are being prepared, they are with the accountant, they can be collected. Each is sent once for a period.
-- pg_net calls the "salary-push" function, which sends to every phone and browser that allowed it. No amounts are ever sent.
create table salary.push_secret (
  only_row boolean primary key default true check (only_row), url text not null default '',
  hook_key text not null default encode(extensions.gen_random_bytes(24), 'hex'), vapid_public text, vapid_private text
);
insert into salary.push_secret default values;
create table salary.phones (
  no bigint generated always as identity primary key, account_id text not null references salary.accounts(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null, device text not null default '',
  at timestamptz not null default now(), tested_at timestamptz
);
create index on salary.phones (account_id);
create table salary.notices (
  no bigint generated always as identity primary key, kind text not null check (kind in ('preparing', 'accountant', 'ready')), period text not null,
  at timestamptz not null default now(), phones int, sent int, old boolean not null default false, unique (period, kind)
);
alter table salary.push_secret enable row level security;
alter table salary.phones enable row level security;
alter table salary.notices enable row level security;
revoke all on salary.push_secret, salary.phones, salary.notices from public, anon, authenticated;
-- Periods from before this must not send anything when they are hidden and shown again.
insert into salary.notices (kind, period, old) select 'ready', period, true from salary.lines where deleted_at is null group by period order by min(no);

-- The words, in one place: the page shows them before sending, and the function sends them.
create function salary.notice_text(p_kind text) returns jsonb language sql immutable set search_path = '' as $$
  select case p_kind
    when 'preparing' then jsonb_build_object('title', 'Salaries are being prepared', 'body', 'We are working on this month''s salaries now. We will let you know at every step.')
    when 'accountant' then jsonb_build_object('title', 'Salaries are with the accountant', 'body', 'This month''s salaries are finished and the accountant is processing them now.')
    when 'ready' then jsonb_build_object('title', 'Your salary is ready', 'body', E'You can come to the office to collect it. Open the app to see the details.\nكل شهر وانتم طيبين ♥') end
$$;

create function salary.push_call(p_body jsonb) returns void language plpgsql volatile set search_path = '' as $$
declare s salary.push_secret%rowtype;
begin
  select * into s from salary.push_secret where only_row;
  if s.url <> '' then
    perform net.http_post(url := s.url, body := p_body, headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-key', s.hook_key), timeout_milliseconds := 30000);
  end if;
end $$;

-- Sends a step once. "Ready" goes only when the period has salaries.
create function salary.tell(p_kind text, p_period text) returns void language plpgsql volatile set search_path = '' as $$
declare v_no bigint;
begin
  if p_kind = 'ready' and not exists (select 1 from salary.lines where period = p_period and deleted_at is null) then return; end if;
  insert into salary.notices (kind, period) values (p_kind, p_period) on conflict (period, kind) do nothing returning no into v_no;
  if v_no is null then return; end if;
  insert into salary.log (action, detail) values ('notice', jsonb_build_object('kind', p_kind, 'period', p_period));
  perform salary.push_call(jsonb_build_object('notice', v_no));
end $$;

-- Who gets a step: the team, or for "ready" the people who have a salary in the period. The admin gets all three.
create function salary.notice_phones(p_no bigint) returns setof salary.phones language sql stable set search_path = '' as $$
  select f.* from salary.notices n cross join salary.phones f left join salary.assistants z on z.id = f.account_id
    where n.no = p_no and (f.account_id = 'ADMIN' or (z.active and z.deleted_at is null and (n.kind <> 'ready'
      or exists (select 1 from salary.lines l where l.assistant_id = z.id and l.period = n.period and l.deleted_at is null))))
$$;

-- The step the team is told about now, or null when the last period is out.
create function salary.step() returns jsonb language sql stable set search_path = '' as $$
  select case when kind = 'ready' then null else salary.notice_text(kind) || jsonb_build_object('kind', kind, 'period', period) end from salary.notices order by no desc limit 1
$$;

create function salary.phone_action(a text, p_account text, p jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_end text := coalesce(p->>'endpoint', ''); v_no bigint;
begin
  if a = 'phone_key' then return to_jsonb((select vapid_public from salary.push_secret where only_row)); end if;
  if a = 'phone_off' then delete from salary.phones where endpoint = v_end and account_id = p_account; return 'true'::jsonb; end if;
  if a = 'phone_test' then
    update salary.phones set tested_at = now() where endpoint = v_end and account_id = p_account and coalesce(tested_at, '-infinity') < now() - interval '15 seconds' returning no into v_no;
    if v_no is null then raise exception 'Wait a few seconds, then try again.'; end if;
    perform salary.push_call(jsonb_build_object('phone', v_no));
    return 'true'::jsonb;
  end if;
  -- only the browsers' own notification services
  if length(v_end) > 1000 or v_end !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/'
     or coalesce(p->>'p256dh', '') !~ '^[A-Za-z0-9_=-]{80,100}$' or coalesce(p->>'auth', '') !~ '^[A-Za-z0-9_=-]{16,40}$' then
    raise exception 'This browser cannot get notifications.';
  end if;
  insert into salary.phones (account_id, endpoint, p256dh, auth, device) values (p_account, v_end, p->>'p256dh', p->>'auth', left(coalesce(p->>'device', ''), 40))
    on conflict (endpoint) do update set account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, at = now();
  delete from salary.phones where no in (select no from salary.phones where account_id = p_account order by at desc offset 10);
  return 'true'::jsonb;
end $$;
revoke all on function salary.notice_text(text), salary.push_call(jsonb), salary.tell(text, text), salary.notice_phones(bigint), salary.step(), salary.phone_action(text, text, jsonb) from public, anon, authenticated;

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('salary.admin_view()'::regprocedure);
  n := replace(d, $a$'current', st.current_period,$a$, $a$'notices', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'period', period, 'at', at, 'phones', phones, 'sent', sent, 'old', old) order by no), '[]') from salary.notices),
    'texts', (select jsonb_object_agg(k, salary.notice_text(k)) from unnest(array['preparing', 'accountant', 'ready']) k),
    'phones', (select count(distinct account_id) from salary.phones where account_id <> 'ADMIN'),
    'current', st.current_period,$a$);
  if n = d then raise exception 'admin_view was not changed'; end if;
  execute n;

  d := pg_get_functiondef('salary.create_period(jsonb)'::regprocedure);
  n := replace(d, $a$  delete from salary.draft where only_row;
  insert into salary.log$a$, $a$  delete from salary.draft where only_row;
  if coalesce((p->>'show')::boolean, false) then perform salary.tell('ready', v_period); end if;
  insert into salary.log$a$);
  if n = d then raise exception 'create_period was not changed'; end if;
  execute n;

  d := pg_get_functiondef('public.salary_api(jsonb)'::regprocedure);
  n := replace(d, $a$  if ac.id <> 'ADMIN' then
    me := ac.id;
    if not exists (select 1 from salary.assistants where id = me and active) then raise exception 'SESSION_EXPIRED'; end if;$a$, $a$  if ac.id <> 'ADMIN' then
    me := ac.id;
    if not exists (select 1 from salary.assistants where id = me and active) then raise exception 'SESSION_EXPIRED'; end if;
  end if;
  if a in ('phone_key', 'phone_on', 'phone_off', 'phone_test') then return salary.phone_action(a, ac.id, p); end if;
  if ac.id <> 'ADMIN' then$a$);
  if n = d then raise exception 'the phone actions were not added'; end if; d := n;
  n := replace(d, $a$'role', 'assistant', 'username', ac.username,$a$, $a$'role', 'assistant', 'step', salary.step(), 'username', ac.username,$a$);
  if n = d then raise exception 'the assistant view was not changed'; end if; d := n;
  n := replace(d, $a$    insert into salary.log (action, detail) values (a, jsonb_build_object('before', to_jsonb(st), 'after', p - 'token'));
  when 'draft_save' then$a$, $a$    insert into salary.log (action, detail) values (a, jsonb_build_object('before', to_jsonb(st), 'after', p - 'token'));
    if coalesce((p->>'ready')::boolean, false) then perform salary.tell('ready', salary.clip(v_period, 60)); end if;
  when 'notice_send' then
    if p->>'kind' = 'preparing' then
      if v_period !~* '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC).*\d{4}' then raise exception 'Write the period like DEC 2026-JAN 2027.'; end if;
      if exists (select 1 from salary.lines where upper(period) = upper(v_period) and deleted_at is null) then raise exception '% already has salaries.', v_period; end if;
    elsif p->>'kind' = 'accountant' then
      if v_period <> st.current_period or st.ready or not exists (select 1 from salary.lines where period = v_period and deleted_at is null) then
        raise exception 'Create the period first. This can only be sent before the salaries are shown.';
      end if;
    else raise exception 'Unknown step.'; end if;
    perform salary.tell(p->>'kind', salary.clip(v_period, 60));
  when 'draft_save' then$a$);
  if n = d then raise exception 'the steps were not added'; end if;
  execute n;
end $patch$;
