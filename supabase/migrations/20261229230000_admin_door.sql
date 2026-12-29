-- The admin page is only there for browsers that belong to an admin. Everyone else is told that there is no such page.
-- A browser belongs to an admin when it holds a key, which it gets with the link that made them an admin and again each time they sign in there,
-- or when it is signed in on the voting site with that admin's own account. The password is still asked for after that.
create table admin_keys (hash text primary key, admin uuid not null references admins on delete cascade, made_at timestamptz not null default now());
create index admin_keys_admin on admin_keys (admin);

-- A new link ends the old password, and with it every browser that had a key.
create function keys_end() returns trigger language plpgsql set search_path = public as $$
begin delete from admin_keys where admin = new.id; return new; end $$;
create trigger keys_end after update of invite on admins for each row when (new.invite is not null and new.invite is distinct from old.invite) execute function keys_end();

create function still_admin(a admins) returns boolean language sql stable set search_path = public as
$$ select a.role = 'superadmin' or exists (select 1 from member_emails e where e.member = a.member and is_board(e.position)) $$;
-- An account only counts from the moment its owner was an admin: see join_rewind below for how it is made sure that it is theirs.
create function adm_reach(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('in', exists (select 1 from admin_keys k join admins a on a.id = k.admin where k.hash = p->>'key' and k.made_at > now() - interval '180 days' and still_admin(a))
    or exists (select 1 from sessions s join people q on q.id = s.person join admins a on a.member = q.member_id where s.hash = p->>'visitor' and s.made_at > greatest(a.made_at, now() - interval '30 days') and still_admin(a))) $$;
-- The link of somebody who was made an admin opens the page for this browser. It is used up only when they choose their password.
create function adm_knock(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins;
begin
  select * into a from admins where invite = p->>'invite' and invite_until > now();
  if not found then return '{"in": false}'; end if;
  delete from admin_keys where made_at < now() - interval '180 days';
  insert into admin_keys (hash, admin) values (p->>'key', a.id) on conflict (hash) do update set admin = excluded.admin, made_at = now();
  return '{"in": true}';
end $$;
-- After signing in, this browser gets a new key for another 180 days and its old one ends. "only": all others lose theirs.
create function adm_keep(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p);
begin
  if (p->>'only')::boolean then delete from admin_keys where admin = a.id and hash is distinct from p->>'key'; end if;
  delete from admin_keys where admin = a.id and hash = p->>'was';
  if p->>'key' is not null then insert into admin_keys (hash, admin) values (p->>'key', a.id) on conflict (hash) do update set made_at = now() where admin_keys.admin = excluded.admin; end if;
  return '{"saved": true}';
end $$;

-- As in 20261229210000_pin.sql. New: no code is sent to an email, so nobody may take the account of an admin just by knowing their details.
-- It is opened in a browser that has that admin's key, or with the PIN they set.
create or replace function join_rewind(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := email_key(p->>'email'); m text := (select member from member_emails where email_key = k); q people; who uuid; theirs boolean;
begin
  theirs := not exists (select 1 from admins a where a.member = m and still_admin(a)) or exists (select 1 from admin_keys d join admins a on a.id = d.admin where d.hash = p->>'key' and a.member = m and d.made_at > now() - interval '180 days');
  for attempt in 1..2 loop   -- twice, in case someone taps the button twice and both arrive together
    select * into q from people where email_key = k or member_id = m order by email_key = k desc limit 1;
    if found then
      if not same_name(q.name, p->>'name') or lower(q.college) <> lower(p->>'college') or q.year is distinct from p->>'year' then
        perform stop('taken', 'This email has already joined, but with other details. Enter everything as you did the first time.');
      end if;
      if not theirs and q.pin is null then perform stop('forbidden', 'This email belongs to the Rewinds team. Sign in on the device you opened your team link on.'); end if;
      if q.pin is not null and q.pin is distinct from p->>'proof' then return jsonb_build_object('id', q.id, 'pin', q.pin); end if;
      insert into sessions (hash, person) values (p->>'session', q.id);
      return jsonb_build_object('id', q.id, 'back', true);
    end if;
    if (p->>'back')::boolean then perform stop('unknown', 'Nobody has joined with this email yet. Check the spelling, or try your other email.'); end if;
    if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
    if not theirs then perform stop('forbidden', 'This email belongs to the Rewinds team. Sign in on the device you opened your team link on.'); end if;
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

do $$ declare t text; begin
  alter table admin_keys enable row level security;
  revoke all on admin_keys from public, anon, authenticated, service_role;
  grant select, insert, update, delete on admin_keys to service_role;
  for t in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('keys_end', 'still_admin', 'adm_reach', 'adm_knock', 'adm_keep', 'join_rewind') loop
    execute format('revoke all on function %s from public, anon, authenticated', t);
    execute format('grant execute on function %s to service_role', t);
  end loop;
end $$;
