-- Daif Academy salary app. Everything lives in the private schema "salary".
-- The browser can only call public.salary_api(); it can never read these tables.
create schema if not exists salary;
revoke all on schema salary from public, anon, authenticated;

create table salary.assistants (
  id text primary key check (id = upper(btrim(id)) and id <> '' and id <> 'ADMIN'),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- One login per person. id is the assistant's ID, or ADMIN. link_key opens the personal page (it shows the
-- name and username only; the password is still needed). must_change blocks everything until both are changed.
create table salary.accounts (
  id text primary key,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  pass_hash text not null,
  must_change boolean not null default true,
  link_key text not null unique,
  issued_at timestamptz not null default now(),
  last_login timestamptz
);
create table salary.settings (
  only_row boolean primary key default true check (only_row),
  current_period text not null default '',
  ready boolean not null default false,
  top1 text not null default '', top2 text not null default '', top3 text not null default ''
);
create table salary.lines (
  no bigint generated always as identity primary key,
  assistant_id text not null references salary.assistants(id),
  name text not null default '',
  period text not null check (btrim(period) <> ''),
  dept text not null default '',
  amount numeric(12,2) not null,
  note text not null default '',
  chats numeric, rate numeric,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on salary.lines (assistant_id, period) where deleted_at is null;
create index on salary.lines (period) where deleted_at is null;
create table salary.receipts (
  assistant_id text not null references salary.assistants(id), period text not null,
  at timestamptz not null default now(), received boolean not null, received_date date, comment text not null default '',
  primary key (assistant_id, period)
);
create table salary.ratings (
  assistant_id text not null references salary.assistants(id), period text not null,
  at timestamptz not null default now(), stars int not null check (stars between 1 and 5),
  recs text not null default '', feedback text not null default '',
  primary key (assistant_id, period)
);
create table salary.complaints (
  no bigint generated always as identity primary key,
  assistant_id text not null references salary.assistants(id), period text not null,
  at timestamptz not null default now(), body text not null,
  status text not null default 'Open' check (status in ('Open','Resolved','Deleted by assistant','Deleted by admin')),
  reply text not null default '', reply_at timestamptz
);
create index on salary.complaints (assistant_id);
create table salary.notes (
  no bigint generated always as identity primary key,
  at timestamptz not null default now(), period text not null default '', assistant_id text not null default '',
  note text not null, fix_period text not null default '', status text not null default 'Open' check (status in ('Open','Done'))
);
create table salary.messages (
  assistant_id text not null references salary.assistants(id), period text not null,
  at timestamptz not null default now(), body text not null, primary key (assistant_id, period)
);
create table salary.sessions (
  token_hash bytea primary key,
  account_id text not null references salary.accounts(id) on delete cascade,
  expires_at timestamptz not null
);
create table salary.login_fails (id text primary key, fails int not null, until timestamptz not null);
-- Every admin change to salaries, settings and logins is kept here.
create table salary.log (
  no bigint generated always as identity primary key, at timestamptz not null default now(),
  action text not null, detail jsonb not null
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'salary' loop
    execute format('alter table salary.%I enable row level security', t);
    execute format('revoke all on salary.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function salary.clip(t text, n int default 1500) returns text language sql immutable set search_path = '' as
$$ select left(btrim(coalesce(t, '')), n) $$;

create function salary.temp_password() returns text language plpgsql volatile set search_path = '' as $$
declare c constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; o text := ''; v int;
begin
  while length(o) < 10 loop
    v := get_byte(extensions.gen_random_bytes(1), 0);
    if v < 248 then o := o || substr(c, v % 31 + 1, 1); end if;
  end loop;
  return left(o, 5) || '-' || right(o, 5);
end $$;

-- Gives a person a username (kept if they have one), a new temporary password and a personal link.
create function salary.issue_account(p_id text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_name text; v_user text; v_base text; v_pass text := salary.temp_password(); v_key text; i int := 1;
begin
  if p_id = 'ADMIN' then v_name := 'Admin';
  else select name into v_name from salary.assistants where id = p_id and active; end if;
  if v_name is null then raise exception 'Choose an assistant.'; end if;
  select username, link_key into v_user, v_key from salary.accounts where id = p_id;
  if v_user is null then
    v_base := left(btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '.', 'g'), '.'), 30);
    if length(v_base) < 3 then v_base := 'user.' || lower(p_id); end if;
    v_user := v_base;
    while exists (select 1 from salary.accounts where username = v_user) loop i := i + 1; v_user := v_base || i; end loop;
    v_key := encode(extensions.gen_random_bytes(16), 'hex');
  end if;
  insert into salary.accounts (id, username, pass_hash, link_key)
    values (p_id, v_user, extensions.crypt(v_pass, extensions.gen_salt('bf', 9)), v_key)
    on conflict (id) do update set pass_hash = excluded.pass_hash, must_change = true, issued_at = now();
  delete from salary.sessions where account_id = p_id;
  delete from salary.login_fails where id = v_user;
  return jsonb_build_object('id', p_id, 'name', v_name, 'username', v_user, 'password', v_pass, 'key', v_key);
end $$;

create function salary.login(p_user text, p_pass text) returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_user text := left(lower(btrim(coalesce(p_user, ''))), 40);
  v_pass text := left(coalesce(p_pass, ''), 72);
  v_fails int; v_token text; v_ok boolean; ac salary.accounts%rowtype;
  c_lock constant text := 'Too many wrong attempts. Try again in 15 minutes.';
begin
  if v_user = '' or v_pass = '' then return jsonb_build_object('ok', false, 'msg', 'Enter your username and password.'); end if;
  perform pg_advisory_xact_lock(hashtext('salary-login-' || v_user));
  delete from salary.login_fails where until < now();
  delete from salary.sessions where expires_at < now();
  select fails into v_fails from salary.login_fails where id = v_user;
  v_fails := coalesce(v_fails, 0);
  if v_fails >= 5 then return jsonb_build_object('ok', false, 'msg', c_lock); end if;

  select * into ac from salary.accounts x where x.username = v_user
    and (x.id = 'ADMIN' or exists (select 1 from salary.assistants z where z.id = x.id and z.active));
  -- an unknown username costs the same time as a wrong password
  v_ok := extensions.crypt(v_pass, coalesce(ac.pass_hash, '$2a$09$abcdefghijklmnopqrstuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu')) = ac.pass_hash;
  if v_ok is not true then
    insert into salary.login_fails as f values (v_user, 1, now() + interval '15 minutes')
      on conflict (id) do update set fails = f.fails + 1, until = excluded.until;
    return jsonb_build_object('ok', false, 'msg',
      case when v_fails < 4 then 'Wrong username or password. ' || (4 - v_fails) || ' attempt(s) left.' else c_lock end);
  end if;

  delete from salary.login_fails where id = v_user;
  update salary.accounts set last_login = now() where id = ac.id;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into salary.sessions values (extensions.digest(v_token, 'sha256'), ac.id, now() + interval '6 hours');
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

-- What one assistant may see: only their own rows, and nothing from a period that is not ready.
create function salary.my_view(p_id text) returns jsonb language sql stable set search_path = '' as $$
  with st as (select * from salary.settings where only_row),
  hidden as (select current_period as p from st where not ready)
  select jsonb_build_object(
    'id', a.id, 'name', a.name, 'current', st.current_period, 'ready', st.ready,
    'top', (select coalesce(jsonb_agg(t), '[]') from unnest(array[st.top1, st.top2, st.top3]) t where t <> ''),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('period', l.period, 'dept', l.dept, 'amount', l.amount,
        'note', l.note, 'chats', l.chats, 'rate', l.rate) order by l.no), '[]')
      from salary.lines l where l.assistant_id = a.id and l.deleted_at is null and l.period not in (select p from hidden)),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object('period', r.period, 'date', r.received_date, 'comment', r.comment, 'at', r.at)), '[]')
      from salary.receipts r where r.assistant_id = a.id and r.received),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('period', r.period, 'stars', r.stars, 'recs', r.recs, 'feedback', r.feedback)), '[]')
      from salary.ratings r where r.assistant_id = a.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('period', m.period, 'text', m.body)), '[]')
      from salary.messages m where m.assistant_id = a.id and m.period not in (select p from hidden)),
    'complaints', (select coalesce(jsonb_agg(jsonb_build_object('no', c.no, 'at', c.at, 'period', c.period, 'text', c.body,
        'status', c.status, 'reply', c.reply, 'replyAt', c.reply_at) order by c.no desc), '[]')
      from salary.complaints c where c.assistant_id = a.id and c.status not like 'Deleted%'))
  from salary.assistants a, st where a.id = p_id
$$;

create function salary.admin_view() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'current', st.current_period, 'ready', st.ready, 'top', jsonb_build_array(st.top1, st.top2, st.top3),
    'roster', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'active', z.active, 'username', x.username,
        'mustChange', x.must_change, 'key', x.link_key, 'lastLogin', x.last_login) order by z.id), '[]')
      from salary.assistants z left join salary.accounts x on x.id = z.id),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('no', no, 'id', assistant_id, 'name', name, 'period', period, 'dept', dept,
        'amount', amount, 'note', note, 'chats', chats, 'rate', rate) order by no), '[]') from salary.lines where deleted_at is null),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object('id', assistant_id, 'period', period, 'date', received_date, 'comment', comment)), '[]')
      from salary.receipts where received),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('id', assistant_id, 'period', period, 'stars', stars, 'recs', recs, 'feedback', feedback)), '[]')
      from salary.ratings),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', assistant_id, 'period', period, 'text', body, 'at', at)), '[]') from salary.messages),
    'complaints', (select coalesce(jsonb_agg(jsonb_build_object('no', no, 'at', at, 'id', assistant_id, 'period', period, 'text', body,
        'status', status, 'reply', reply, 'replyAt', reply_at) order by no desc), '[]') from salary.complaints where status not like 'Deleted%'),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('no', no, 'at', at, 'period', period, 'id', assistant_id, 'note', note,
        'fixPeriod', fix_period, 'status', status) order by no desc), '[]') from salary.notes))
  from salary.settings st where only_row
$$;

-- The one door into the schema.
create function public.salary_api(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  a text := p->>'action';
  s salary.sessions%rowtype;
  ac salary.accounts%rowtype;
  me text;
  v_period text := btrim(coalesce(p->>'period', ''));
  v_id text := upper(btrim(coalesce(p->>'id', '')));
  v_text text;
  v_no bigint;
  v_n int;
  v_new jsonb;
  r jsonb;
  st salary.settings%rowtype;
begin
  if a = 'login' then return salary.login(p->>'username', p->>'password'); end if;
  if a = 'link' then
    select jsonb_build_object('username', x.username, 'name', coalesce(z.name, 'Admin'), 'first', x.must_change) into r
      from salary.accounts x left join salary.assistants z on z.id = x.id
      where x.link_key = coalesce(p->>'key', '') and (z.active or x.id = 'ADMIN');
    if r is null then raise exception 'This personal link does not work. Ask for a new one.'; end if;
    return r;
  end if;

  select * into s from salary.sessions
    where token_hash = extensions.digest(coalesce(p->>'token', ''), 'sha256') and expires_at > now();
  if not found then raise exception 'SESSION_EXPIRED'; end if;
  if a = 'logout' then delete from salary.sessions where token_hash = s.token_hash; return 'true'::jsonb; end if;
  select * into ac from salary.accounts where id = s.account_id;
  select * into st from salary.settings where only_row;

  if a = 'account_save' then
    v_text := lower(btrim(coalesce(p->>'username', '')));
    if extensions.crypt(left(coalesce(p->>'current', ''), 72), ac.pass_hash) <> ac.pass_hash then raise exception 'Your current password is not right.'; end if;
    if v_text !~ '^[a-z0-9][a-z0-9._-]{2,39}$' then raise exception 'Username: 3 to 40 English letters or numbers, no spaces.'; end if;
    if length(coalesce(p->>'password', '')) < 8 then raise exception 'Use at least 8 characters in the password.'; end if;
    if lower(p->>'password') = v_text or p->>'password' = p->>'current' then raise exception 'Choose a new password that is different.'; end if;
    if exists (select 1 from salary.accounts where username = v_text and id <> ac.id) then raise exception 'This username is taken. Try another one.'; end if;
    update salary.accounts set username = v_text, must_change = false,
      pass_hash = extensions.crypt(left(p->>'password', 72), extensions.gen_salt('bf', 9)) where id = ac.id;
    delete from salary.sessions where account_id = ac.id and token_hash <> s.token_hash;
    ac.must_change := false; ac.username := v_text; a := 'open';
  end if;
  if ac.must_change then
    return jsonb_build_object('mustChange', true, 'username', ac.username, 'name',
      coalesce((select name from salary.assistants where id = ac.id), 'Admin'));
  end if;

  if ac.id <> 'ADMIN' then
    me := ac.id;
    if not exists (select 1 from salary.assistants where id = me and active) then raise exception 'SESSION_EXPIRED'; end if;
    if a <> 'open' then
      if a <> 'complaint_delete' and v_period <> st.current_period
         and not exists (select 1 from salary.lines where assistant_id = me and period = v_period and deleted_at is null) then
        raise exception 'Invalid period.';
      end if;
      case a
      when 'receipt_save' then
        if (v_period = st.current_period and not st.ready)
           or not exists (select 1 from salary.lines where assistant_id = me and period = v_period and deleted_at is null) then
          raise exception 'This salary is not available yet.';
        end if;
        if coalesce(p->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Choose the date you received your salary.'; end if;
        insert into salary.receipts values (me, v_period, now(), true, (p->>'date')::date, salary.clip(p->>'comment'))
          on conflict (assistant_id, period) do update set at = now(), received = true,
            received_date = excluded.received_date, comment = excluded.comment;
      when 'receipt_undo' then
        update salary.receipts set at = now(), received = false, received_date = null, comment = 'Undone by assistant'
          where assistant_id = me and period = v_period;
      when 'receipt_comment_delete' then
        update salary.receipts set comment = '' where assistant_id = me and period = v_period;
      when 'complaint_add' then
        v_text := salary.clip(p->>'text');
        if v_text = '' then raise exception 'Write your problem first.'; end if;
        if (select count(*) from salary.complaints where assistant_id = me and at > now() - interval '1 day') >= 20 then
          raise exception 'Too many reports today. Try again tomorrow.';
        end if;
        insert into salary.complaints (assistant_id, period, body) values (me, v_period, v_text);
      when 'complaint_delete' then
        update salary.complaints set status = 'Deleted by assistant'
          where no = (p->>'no')::bigint and assistant_id = me and status not like 'Deleted%';
        if not found then raise exception 'Report not found.'; end if;
      when 'rating_save' then
        if coalesce(p->>'stars', '') !~ '^[1-5]$' then raise exception 'Choose from 1 to 5 stars.'; end if;
        insert into salary.ratings values (me, v_period, now(), (p->>'stars')::int, salary.clip(p->>'recs'), salary.clip(p->>'feedback'))
          on conflict (assistant_id, period) do update set at = now(), stars = excluded.stars, recs = excluded.recs, feedback = excluded.feedback;
      when 'rating_undo' then
        delete from salary.ratings where assistant_id = me and period = v_period;
      else raise exception 'FORBIDDEN';
      end case;
    end if;
    return salary.my_view(me) || jsonb_build_object('role', 'assistant', 'username', ac.username);
  end if;

  -- admin
  v_no := case when coalesce(p->>'no', '') ~ '^\d+$' then (p->>'no')::bigint end;
  case a
  when 'open' then null;
  when 'note_add' then
    v_text := salary.clip(p->>'text');
    if v_text = '' then raise exception 'Write the note first.'; end if;
    insert into salary.notes (period, assistant_id, note, fix_period) values (v_period, v_id, v_text, salary.clip(p->>'fixPeriod', 60));
  when 'note_status' then
    update salary.notes set status = case when p->>'status' = 'Done' then 'Done' else 'Open' end where no = v_no;
    if not found then raise exception 'Note not found.'; end if;
  when 'complaint_update' then
    v_text := salary.clip(p->>'reply');
    update salary.complaints set status = case when p->>'status' = 'Resolved' then 'Resolved' else 'Open' end,
      reply = v_text, reply_at = case when v_text <> '' then now() end where no = v_no and status not like 'Deleted%';
    if not found then raise exception 'This complaint was deleted. Press Refresh.'; end if;
  when 'complaint_remove' then
    update salary.complaints set status = 'Deleted by admin' where no = v_no;
  when 'receipt_comment_remove' then
    update salary.receipts set comment = '' where assistant_id = v_id and period = v_period;
  when 'rating_remove' then
    delete from salary.ratings where assistant_id = v_id and period = v_period;
  when 'message_save' then
    if not exists (select 1 from salary.assistants where id = v_id) then raise exception 'Choose an assistant.'; end if;
    v_text := salary.clip(p->>'text', 3000);
    if v_text = '' then delete from salary.messages where assistant_id = v_id and period = v_period;
    else insert into salary.messages values (v_id, v_period, now(), v_text)
      on conflict (assistant_id, period) do update set at = now(), body = excluded.body;
    end if;
  when 'settings_save' then
    if v_period = '' then raise exception 'Write the current period.'; end if;
    if v_period !~* '(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC).*\d{4}' then
      raise exception 'Write the period like DEC 2026-JAN 2027.';
    end if;
    update salary.settings set current_period = salary.clip(v_period, 60), ready = coalesce((p->>'ready')::boolean, false),
      top1 = salary.clip(p->'top'->>0, 80), top2 = salary.clip(p->'top'->>1, 80), top3 = salary.clip(p->'top'->>2, 80) where only_row;
    insert into salary.log (action, detail) values (a, jsonb_build_object('before', to_jsonb(st), 'after', p - 'token'));
  when 'lines_import' then
    if v_period = '' or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') = 0 then
      raise exception 'There are no rows to add.';
    end if;
    perform pg_advisory_xact_lock(hashtext('salary-import'));
    if exists (select 1 from salary.lines where period = v_period and deleted_at is null) and not coalesce((p->>'append')::boolean, false) then
      raise exception 'This period already has salary rows. Nothing was added.';
    end if;
    select string_agg(distinct coalesce(x->>'id', '(blank)'), ', ') into v_text from jsonb_array_elements(p->'rows') x
      where not exists (select 1 from salary.assistants z where z.id = upper(btrim(x->>'id')));
    if v_text is not null then raise exception 'These IDs are not in Assistants: %. Nothing was added.', v_text; end if;
    insert into salary.lines (assistant_id, name, period, dept, amount, note, chats, rate)
      select z.id, z.name, v_period, salary.clip(x->>'dept', 200), (x->>'amount')::numeric, salary.clip(x->>'note'),
             nullif(x->>'chats', '')::numeric, nullif(x->>'rate', '')::numeric
      from jsonb_array_elements(p->'rows') with ordinality e(x, i) join salary.assistants z on z.id = upper(btrim(x->>'id')) order by i;
    get diagnostics v_n = row_count;
    insert into salary.log (action, detail) values (a, jsonb_build_object('period', v_period, 'rows', v_n));
  when 'line_save' then
    if coalesce(p->>'amount', '') !~ '^-?\d+(\.\d+)?$' then raise exception 'Write the amount as a number.'; end if;
    if salary.clip(p->>'dept') = '' then raise exception 'Write the department or task.'; end if;
    if v_no is null then
      if v_period = '' then raise exception 'Choose a period.'; end if;
      insert into salary.lines (assistant_id, name, period, dept, amount, note, chats, rate)
        select id, name, v_period, salary.clip(p->>'dept', 200), (p->>'amount')::numeric, salary.clip(p->>'note'),
          nullif(p->>'chats', '')::numeric, nullif(p->>'rate', '')::numeric from salary.assistants where id = v_id;
      if not found then raise exception 'Choose an assistant.'; end if;
      insert into salary.log (action, detail) values (a, p - 'token');
    else
      select to_jsonb(l) into r from salary.lines l where no = v_no and deleted_at is null;
      if r is null then raise exception 'Line not found. Press Refresh.'; end if;
      update salary.lines set dept = salary.clip(p->>'dept', 200), amount = (p->>'amount')::numeric, note = salary.clip(p->>'note'),
        chats = nullif(p->>'chats', '')::numeric, rate = nullif(p->>'rate', '')::numeric where no = v_no;
      insert into salary.log (action, detail) values (a, jsonb_build_object('before', r, 'after', p - 'token'));
    end if;
  when 'line_delete' then
    update salary.lines set deleted_at = now() where no = v_no and deleted_at is null;
    if not found then raise exception 'Line not found. Press Refresh.'; end if;
    insert into salary.log (action, detail) values (a, jsonb_build_object('no', v_no));
  when 'assistant_save' then
    v_text := salary.clip(p->>'name', 80);
    if v_id !~ '^[A-Z]\d{2,4}$' then raise exception 'Write the ID like A46.'; end if;
    if v_text = '' then raise exception 'Write the name.'; end if;
    if exists (select 1 from salary.assistants where id = v_id) then
      update salary.assistants set name = v_text, active = coalesce((p->>'active')::boolean, active) where id = v_id;
    else
      insert into salary.assistants (id, name) values (v_id, v_text);
    end if;
    insert into salary.log (action, detail) values (a, p - 'token');
  when 'account_issue' then
    if v_id = 'ADMIN' then raise exception 'Choose an assistant.'; end if;
    v_new := salary.issue_account(v_id);
    insert into salary.log (action, detail) values (a, jsonb_build_object('id', v_id));
  else raise exception 'FORBIDDEN';
  end case;
  r := salary.admin_view() || jsonb_build_object('role', 'admin', 'username', ac.username);
  if v_new is not null then r := r || jsonb_build_object('newAccount', v_new); end if;
  return r;
end $$;

revoke all on all functions in schema salary from public, anon, authenticated;
revoke all on function public.salary_api(jsonb) from public, authenticated;
grant execute on function public.salary_api(jsonb) to anon;
