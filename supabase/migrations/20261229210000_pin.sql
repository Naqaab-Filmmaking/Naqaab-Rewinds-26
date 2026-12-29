-- An optional PIN. Whoever sets one is asked for it when they sign in on another device, after everything else was right.
-- Only its salted hash is kept. The server compares it (server/app.js) and hands the same hash back as proof.
alter table people add column if not exists pin text;

create or replace function whoami(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(x) from (
    select q.id, q.name, q.college, q.mahe, q.member, q.twin_ok, q.pin is not null pin, f.id face, (select max(e.position) from member_emails e where e.member = q.member_id) "position"
    from sessions s join people q on q.id = s.person left join faces f on f.person = q.id where s.hash = p->>'session' and s.made_at > now() - interval '30 days') x $$;

-- As in 20261229190000_coming_back.sql, with the PIN before the way in. Without the right proof it answers with the hash and signs nobody in.
create or replace function join_rewind(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := email_key(p->>'email'); m text := (select member from member_emails where email_key = k); q people; who uuid;
begin
  for attempt in 1..2 loop   -- twice, in case someone taps the button twice and both arrive together
    select * into q from people where email_key = k or member_id = m order by email_key = k desc limit 1;
    if found then
      if not same_name(q.name, p->>'name') or lower(q.college) <> lower(p->>'college') or q.year is distinct from p->>'year' then
        perform stop('taken', 'This email has already joined, but with other details. Enter everything as you did the first time.');
      end if;
      if q.pin is not null and q.pin is distinct from p->>'proof' then return jsonb_build_object('id', q.id, 'pin', q.pin); end if;
      insert into sessions (hash, person) values (p->>'session', q.id);
      return jsonb_build_object('id', q.id, 'back', true);
    end if;
    if (p->>'back')::boolean then perform stop('unknown', 'Nobody has joined with this email yet. Check the spelling, or try your other email.'); end if;
    if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
    insert into people (email, email_key, name, college, mahe, year, branch, member_id, twin_ok)
    values (lower(p->>'email'), k, p->>'name', p->>'college', (p->>'mahe')::boolean, p->>'year', p->>'branch', m, coalesce((p->>'twin_ok')::boolean, true))
    on conflict do nothing returning id into who;
    if who is not null then
      insert into sessions (hash, person) values (p->>'session', who);
      return jsonb_build_object('id', who, 'back', false);
    end if;
  end loop;
  raise exception 'could not join';
end $$;

-- Sets it, changes it, or with null takes it away.
create or replace function save_pin(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin update people set pin = p->>'pin' where id = (p->>'person')::uuid; return jsonb_build_object('pin', p->>'pin' is not null); end $$;

-- For the team, when somebody forgot theirs.
create or replace function clear_pin(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := email_key(p->>'email'); n int;
begin
  update people set pin = null where pin is not null and (email_key = k or member_id = (select member from member_emails where email_key = k));
  get diagnostics n = row_count; return jsonb_build_object('cleared', n);
end $$;

revoke all on function save_pin(jsonb), clear_pin(jsonb) from public, anon, authenticated;
grant execute on function save_pin(jsonb), clear_pin(jsonb) to service_role;
