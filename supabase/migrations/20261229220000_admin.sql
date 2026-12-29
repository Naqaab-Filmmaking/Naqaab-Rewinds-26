-- The admin panel. Its door is not the visitors' sign-in: an admin has a password of their own, set once through a link that works one time.
-- Every function here checks the admin's session itself, and everything that is changed is written down in the same step. Nobody can edit that log.

create table admins (
  id uuid primary key default gen_random_uuid(),
  member text not null unique,               -- their Naqaab ID. Its emails in member_emails are what they sign in with
  name text not null check (length(name) between 2 and 60),
  role text not null default 'admin' check (role in ('superadmin', 'admin')),
  password text, invite text unique, invite_until timestamptz,   -- salted hash, and the hash of the link
  made_at timestamptz not null default now(), seen_at timestamptz
);
create unique index admins_one_superadmin on admins (role) where role = 'superadmin';
create table admin_sessions (hash text primary key, admin uuid not null references admins on delete cascade, made_at timestamptz not null default now(), seen_at timestamptz not null default now());
create index admin_sessions_admin on admin_sessions (admin);

create table admin_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  admin uuid, who text not null, action text not null,       -- no reference: the log outlives the admin
  person uuid, what text not null default '', before jsonb, after jsonb, reason text
);
create index admin_log_person on admin_log (person) where person is not null;
create or replace function log_stays() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and current_setting('rewind.scrub', true) = 'on' then return new; end if;
  perform stop('forbidden', 'The log can''t be changed.'); return null;
end $$;
create trigger log_stays before update or delete on admin_log for each row execute function log_stays();
create trigger log_stays_whole before truncate on admin_log for each statement execute function log_stays();
-- Whoever deletes their account is also gone from the log. What was done, when and by whom stays.
create or replace function log_forgets() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from admin_log where person = old.id) then
    perform set_config('rewind.scrub', 'on', true);
    update admin_log set what = 'Deleted person', before = null, after = null, reason = null, person = null where person = old.id;
    perform set_config('rewind.scrub', '', true);
  end if;
  return old;
end $$;
create trigger log_forgets after delete on people for each row execute function log_forgets();

-- Corrections to films. The public pages ask for them, and they are put on again after the film list is sent anew.
create table film_fixes (
  film text primary key references films on update cascade on delete cascade,
  changes jsonb not null default '{}',       -- title, out_on, languages, genres, poster
  people jsonb not null default '[]',        -- in order: [{"job", "was", "name"}]. No "was": added. No "name": taken away
  original jsonb not null, at timestamptz not null default now(), who text not null default ''
);

create or replace function is_board(post text) returns boolean language sql immutable set search_path = public as
$$ select coalesce(trim(post), '') <> '' and lower(trim(post)) not in ('workcom', 'workcomm', 'mancom', 'mancomm') $$;

-- Who is asking? Stops everybody without a session that is still good. "boss": only the superadmin.
create or replace function adm(p jsonb, boss boolean default false) returns admins language plpgsql set search_path = public as $$
declare a admins; h text := p->>'session';
begin
  select x.* into a from admin_sessions s join admins x on x.id = s.admin
    where s.hash = h and s.made_at > now() - interval '12 hours' and s.seen_at > now() - interval '3 hours'
      and (x.role = 'superadmin' or exists (select 1 from member_emails e where e.member = x.member and is_board(e.position)));
  if not found then perform stop('signin', 'Sign in again.'); end if;
  if boss and a.role <> 'superadmin' then perform stop('forbidden', 'Only the superadmin can do this.'); end if;
  update admin_sessions set seen_at = now() where hash = h and seen_at < now() - interval '1 minute';
  update admins set seen_at = now() where id = a.id and (seen_at is null or seen_at < now() - interval '1 minute');
  perform set_config('rewind.admin', 'on', true);   -- for this one step only: see only_while_open()
  return a;
end $$;
create or replace function note(a admins, action text, person uuid, what text, before jsonb default null, after jsonb default null, reason text default null) returns void language sql set search_path = public as
$$ insert into admin_log (admin, who, action, person, what, before, after, reason) values (a.id, a.name, action, person, coalesce(what, ''), before, after, nullif(trim(reason), '')) $$;
create or replace function why(p jsonb) returns text language plpgsql set search_path = public as $$
begin
  if length(trim(coalesce(p->>'reason', ''))) < 4 then perform stop('invalid', 'Write a short reason. It goes into the log.'); end if;
  return left(trim(p->>'reason'), 300);
end $$;

-- As before, and an admin may correct votes after voting has closed, until the results are published.
create or replace function only_while_open() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'reviews' and tg_op = 'UPDATE' then
    if to_jsonb(new) - 'hidden' - 'prize' = to_jsonb(old) - 'hidden' - 'prize' then return new; end if;
  end if;
  if current_setting('rewind.admin', true) = 'on' then
    if (select published from settings) then perform stop('closed', 'The results are public. Take them back first, then correct, count and publish again.'); end if;
    return coalesce(new, old);
  end if;
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  return coalesce(new, old);
end $$;

/* ---------- the door ---------- */

-- The kept password of whoever this email belongs to, for the server to compare. It never leaves the server.
create or replace function adm_door(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', a.id, 'password', a.password) from admins a join member_emails e on e.member = a.member
    where e.email_key = email_key(p->>'email') and a.password is not null and (a.role = 'superadmin' or is_board(e.position)) $$;
create or replace function adm_enter(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins;
begin
  select * into a from admins where id = (p->>'admin')::uuid and password = p->>'proof';
  if not found then
    select * into a from admins where id = (p->>'admin')::uuid;
    if found then perform note(a, 'Wrong password', null, ''); end if;
    return '{"in": false}';
  end if;
  delete from admin_sessions where made_at < now() - interval '12 hours';
  insert into admin_sessions (hash, admin) values (p->>'session', a.id);
  perform note(a, 'Signed in', null, '');
  return '{"in": true}';
end $$;
create or replace function adm_invited(p jsonb) returns jsonb language sql stable set search_path = public as
$$ select jsonb_build_object('name', name, 'role', role) from admins where invite = p->>'invite' and invite_until > now() $$;
create or replace function adm_welcome(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins;
begin
  update admins set password = p->>'password', invite = null, invite_until = null where invite = p->>'invite' and invite_until > now() returning * into a;
  if not found then perform stop('invalid', 'This link was used already or is too old. Ask for a new one.'); end if;
  delete from admin_sessions where admin = a.id;
  insert into admin_sessions (hash, admin) values (p->>'session', a.id);
  perform note(a, 'Set their password', null, '');
  return '{"in": true}';
end $$;
create or replace function adm_leave(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin delete from admin_sessions where hash = p->>'session'; return '{"out": true}'; end $$;
create or replace function adm_me(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p);
begin
  return jsonb_build_object('name', a.name, 'role', a.role, 'member', a.member, 'position', (select max(position) from member_emails where member = a.member),
    'settings', (select to_jsonb(s) - 'results' - 'only_row' from settings s), 'open', voting_open(), 'now', now(),
    'awards', (select jsonb_agg(to_jsonb(x) order by sort) from awards x),
    'reports', (select count(distinct review) from review_reports t join reviews r on r.id = t.review where not t.checked and not r.hidden));
end $$;
create or replace function adm_lock(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p);
begin return jsonb_build_object('id', a.id, 'password', a.password); end $$;
create or replace function adm_password(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p);
begin
  if a.password is distinct from p->>'proof' then perform stop('forbidden', 'That is not your password.'); end if;
  update admins set password = p->>'password' where id = a.id;
  delete from admin_sessions where admin = a.id and hash <> p->>'session';
  perform note(a, 'Changed their password', null, '');
  return '{"saved": true}';
end $$;

/* ---------- admins: only the superadmin ---------- */

-- Run on the team's own computer (npm run admin superadmin). The panel itself can never make a superadmin.
create or replace function make_superadmin(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins; m text := upper(trim(p->>'member'));
begin
  if not exists (select 1 from member_emails where member = m) then perform stop('invalid', 'Nobody in the member list has this Naqaab ID.'); end if;
  if exists (select 1 from admins where role = 'superadmin' and member <> m) then
    if not coalesce((p->>'replace')::boolean, false) then perform stop('invalid', 'There is a superadmin already. Add "replace" to hand it over.'); end if;
    update admins set role = 'admin' where role = 'superadmin';
  end if;
  insert into admins (member, name, role, invite, invite_until) values (m, p->>'name', 'superadmin', p->>'invite', now() + interval '48 hours')
    on conflict (member) do update set name = excluded.name, role = 'superadmin', password = null, invite = excluded.invite, invite_until = excluded.invite_until returning * into a;
  delete from admin_sessions where admin = a.id;
  perform note(a, 'Made superadmin on the team''s computer', null, a.name);
  return jsonb_build_object('name', a.name, 'member', a.member);
end $$;
create or replace function adm_admins(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p, true);
begin
  return jsonb_build_object(
    'admins', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'member', x.member, 'role', x.role, 'position', m.post, 'emails', m.emails, 'ready', x.password is not null,
        'invited', x.invite_until > now(), 'allowed', x.role = 'superadmin' or is_board(m.post), 'made_at', x.made_at, 'seen_at', x.seen_at,
        'devices', (select count(*) from admin_sessions s where s.admin = x.id and s.made_at > now() - interval '12 hours' and s.seen_at > now() - interval '3 hours')) order by x.role desc, x.made_at)
      from admins x left join lateral (select max(position) post, array_agg(e.email_key order by e.email_key) emails from member_emails e where e.member = x.member) m on true),
    'board', (select coalesce(jsonb_agg(jsonb_build_object('member', member, 'position', post, 'emails', emails, 'name', (select name from people q where q.member_id = y.member)) order by member), '[]') from (
      select member, max(position) post, array_agg(email_key order by email_key) emails from member_emails group by member) y where is_board(post) and not exists (select 1 from admins x where x.member = y.member)));
end $$;
-- Invites a board member, or gives an admin a new link. Until they use it the old password no longer works.
create or replace function adm_invite(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p, true); m text := upper(trim(p->>'member')); x admins;
begin
  if not exists (select 1 from member_emails where member = m and is_board(position)) then perform stop('invalid', 'Only board members can be admins.'); end if;
  if m = a.member then perform stop('invalid', 'This is you. Change your password instead.'); end if;
  insert into admins (member, name, invite, invite_until) values (m, p->>'name', p->>'invite', now() + interval '48 hours')
    on conflict (member) do update set name = excluded.name, password = null, invite = excluded.invite, invite_until = excluded.invite_until returning * into x;
  delete from admin_sessions where admin = x.id;
  perform note(a, 'Invited an admin', null, x.name || ', ' || m);
  return jsonb_build_object('name', x.name, 'until', x.invite_until);
end $$;
create or replace function adm_remove(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p, true); x admins;
begin
  delete from admins where id = (p->>'admin')::uuid and role <> 'superadmin' returning * into x;
  if not found then perform stop('invalid', 'There is no such admin, or it is the superadmin.'); end if;
  perform note(a, 'Removed an admin', null, x.name || ', ' || x.member);
  return '{"saved": true}';
end $$;

/* ---------- people ---------- */

create or replace function adm_people(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); q text := lower(trim(coalesce(p->>'q', ''))); kind text := coalesce(p->>'kind', 'all'); sort text := coalesce(p->>'sort', 'new'); size int := 50; r jsonb;
begin
  with n as (select person, count(*) n, avg(stars) mean from ratings group by person), b as (select person, count(*) n from picks group by person), v as (select person, count(*) n from reviews group by person),
  x as (select w.id, w.name, w.email, w.college, w.mahe, w.year, w.branch, w.member_id, w.joined_at, w.twin_ok, w.pin is not null pin, f.id face, (select max(e.position) from member_emails e where e.member = w.member_id) "position",
      coalesce(n.n, 0) ratings, round(n.mean, 1) mean, coalesce(b.n, 0) picks, coalesce(v.n, 0) reviews
    from people w left join faces f on f.person = w.id left join n on n.person = w.id left join b on b.person = w.id left join v on v.person = w.id
    where (q = '' or position(q in lower(w.name || ' ' || w.email || ' ' || w.college || ' ' || coalesce(w.member_id, '') || ' ' || coalesce(w.branch, ''))) > 0 or (position('@' in q) > 0 and w.email_key = email_key(q)))
      and (p->>'college' is null or w.college = p->>'college') and (p->>'year' is null or w.year = p->>'year')
      and case kind when 'mit' then w.year is not null when 'first' then w.year = '1st year' when 'members' then w.member when 'others' then not w.member when 'pin' then w.pin is not null
        when 'silent' then n.n is null when 'noballot' then b.n is null when 'ballot' then b.n is not null when 'reviews' then v.n is not null else true end),
  o as (select row_number() over (order by case when sort = 'name' then lower(name) when sort = 'college' then lower(college) end, case sort when 'ratings' then ratings when 'reviews' then reviews when 'picks' then picks end desc nulls last,
      case when sort = 'old' then joined_at end, joined_at desc, id) i, * from x)
  select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce((select jsonb_agg(to_jsonb(o) - 'i' order by i) from o where i > size * coalesce((p->>'page')::int, 0) and i <= size * (coalesce((p->>'page')::int, 0) + 1)), '[]')) into r;
  return r;
end $$;

create or replace function adm_person(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); w uuid := (p->>'person')::uuid; r jsonb;
begin
  select to_jsonb(q) - 'pin' - 'email_key' || jsonb_build_object('pin', q.pin is not null, 'face', (select id from faces where person = w), 'position', (select max(position) from member_emails where member = q.member_id),
    'member_emails', (select jsonb_agg(email_key order by email_key) from member_emails where member = q.member_id),
    'listed_as', (select member from member_emails where email_key = q.email_key),
    'devices', (select count(*) from sessions where person = w and made_at > now() - interval '30 days'), 'last_in', (select max(made_at) from sessions where person = w),
    'likes_given', (select count(*) from review_likes where person = w), 'reports_made', (select count(*) from review_reports where person = w),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('film', film, 'title', title, 'stars', stars, 'at', at) order by at desc, title), '[]') from ratings join films on slug = film where person = w),
    'picks', (select coalesce(jsonb_agg(jsonb_build_object('award', award, 'place', place, 'film', film, 'title', title, 'name', name)), '[]') from picks join films on slug = film where person = w),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'film', film, 'title', title, 'body', body, 'hidden', hidden, 'prize', prize, 'at', at, 'likes', (select count(*) from review_likes l where l.review = v.id)) order by at desc), '[]') from reviews v join films on slug = film where person = w),
    'log', (select coalesce(jsonb_agg(to_jsonb(l) - 'admin' order by l.id desc), '[]') from (select * from admin_log where person = w order by id desc limit 50) l)) into r from people q where id = w;
  if r is null then perform stop('unknown', 'This person is no longer here.'); end if;
  return r;
end $$;

create or replace function adm_person_save(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); w uuid := (p->>'person')::uuid; c jsonb := p->'changes'; o people; n people; k text;
begin
  select * into o from people where id = w for update;
  if not found then perform stop('unknown', 'This person is no longer here.'); end if;
  n := o;
  if c ? 'name' then n.name := c->>'name'; end if;
  if c ? 'college' then n.college := c->>'college'; n.mahe := (c->>'mahe')::boolean; end if;
  if c ? 'year' then n.year := c->>'year'; end if;
  if c ? 'branch' then n.branch := c->>'branch'; end if;
  if c ? 'twin_ok' then n.twin_ok := (c->>'twin_ok')::boolean; end if;
  if c ? 'member_id' then
    n.member_id := upper(nullif(trim(c->>'member_id'), ''));
    if n.member_id is not null and not exists (select 1 from member_emails where member = n.member_id) then perform stop('invalid', 'Nobody in the member list has this Naqaab ID.'); end if;
  end if;
  if c ? 'email' then
    n.email := lower(c->>'email'); k := email_key(n.email); n.email_key := k;
    if n.member_id is null and not c ? 'member_id' then select member into n.member_id from member_emails e where e.email_key = k and not exists (select 1 from people y where y.member_id = e.member); end if;
  end if;
  if (n.year is null) <> (n.branch is null) then perform stop('invalid', 'Students of MIT Manipal need both a year and a branch.'); end if;
  if n.year is not null and o.year is null and not c ? 'college' then perform stop('invalid', 'Only students of MIT Manipal have a year and a branch here.'); end if;
  begin
    update people set name = n.name, college = n.college, mahe = n.mahe, year = n.year, branch = n.branch, twin_ok = n.twin_ok, member_id = n.member_id, email = n.email, email_key = n.email_key where id = w;
  exception when unique_violation then perform stop('invalid', 'Somebody else already has this email or this Naqaab ID.');
  end;
  perform note(a, 'Corrected a person', w, o.name, (select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(o) - 'pin' - 'email_key' - 'member') where value is distinct from to_jsonb(n)->key),
    (select jsonb_object_agg(key, value) from jsonb_each(to_jsonb(n) - 'pin' - 'email_key' - 'member') where value is distinct from to_jsonb(o)->key), p->>'reason');
  return '{"saved": true}';
end $$;

create or replace function adm_person_act(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); w uuid := (p->>'person')::uuid; o people; did text := p->>'act'; r text;
begin
  select * into o from people where id = w for update;
  if not found then perform stop('unknown', 'This person is no longer here.'); end if;
  if did = 'pin' then update people set pin = null where id = w; perform note(a, 'Took away a PIN', w, o.name);
  elsif did = 'face' then delete from faces where person = w; perform note(a, 'Took away a picture', w, o.name);
  elsif did = 'signout' then delete from sessions where person = w; perform note(a, 'Signed someone out everywhere', w, o.name);
  elsif did = 'delete' then
    r := why(p);
    perform note(a, 'Deleted a person', null, 'With ' || (select count(*) from ratings where person = w) || ' ratings, ' || (select count(*) from picks where person = w) || ' picks and ' || (select count(*) from reviews where person = w) || ' reviews', null, null, r);
    delete from people where id = w;
  else perform stop('invalid', 'That can''t be done.'); end if;
  return '{"saved": true}';
end $$;

/* ---------- votes: every correction needs a reason ---------- */

create or replace function adm_rating(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); w uuid := (p->>'person')::uuid; f text := p->>'film'; s numeric := (p->>'stars')::numeric; r text := why(p); old numeric; t text;
begin
  select title into t from films where slug = f and out_on <= (now() at time zone 'Asia/Kolkata')::date;
  if t is null then perform stop('invalid', 'This film can''t be rated.'); end if;
  if not exists (select 1 from people where id = w) then perform stop('unknown', 'This person is no longer here.'); end if;
  select stars into old from ratings where person = w and film = f;
  if s = 0 then delete from ratings where person = w and film = f;
  else insert into ratings (person, film, stars) values (w, f, s) on conflict (person, film) do update set stars = excluded.stars, at = now(); end if;
  perform note(a, 'Changed a star rating', w, t, jsonb_build_object('stars', old), jsonb_build_object('stars', nullif(s, 0)), r);
  return '{"saved": true}';
end $$;
create or replace function adm_pick(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); w uuid := (p->>'person')::uuid; g awards; pl int := coalesce((p->>'place')::int, 1); f text := nullif(p->>'film', ''); nm text := coalesce(p->>'name', ''); r text := why(p); old jsonb;
begin
  select * into g from awards where id = p->>'award';
  if not found or pl not between 1 and g.places then perform stop('invalid', 'Which award?'); end if;
  if not exists (select 1 from people where id = w) then perform stop('unknown', 'This person is no longer here.'); end if;
  if f is not null then
    if not exists (select 1 from films where slug = f and out_on <= (now() at time zone 'Asia/Kolkata')::date) then perform stop('invalid', 'This film can''t be picked.'); end if;
    if g.needs = 'film' then nm := ''; elsif not exists (select 1 from film_people where film = f and job = g.needs and name = nm) then perform stop('invalid', 'This person is not listed for that film.'); end if;
  end if;
  select jsonb_build_object('film', film, 'name', name) into old from picks where person = w and award = g.id and place = pl;
  delete from picks where person = w and award = g.id and place = pl;
  if f is not null then
    begin insert into picks values (w, g.id, pl, f, nm); exception when unique_violation then perform stop('invalid', 'They already picked this one for another place.'); end;
  end if;
  perform note(a, 'Changed a pick', w, g.label || case when g.places > 1 then ', number ' || pl else '' end, old, case when f is not null then jsonb_build_object('film', f, 'name', nm) end, r);
  return '{"saved": true}';
end $$;

/* ---------- films ---------- */

create or replace function adm_films(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); q text := lower(trim(coalesce(p->>'q', ''))); kind text := coalesce(p->>'kind', 'all'); sort text := coalesce(p->>'sort', 'ratings'); size int := 50; r jsonb;
begin
  with n as (select film, count(*) n, avg(stars) mean from ratings group by film), b as (select film, count(*) n from picks group by film), v as (select film, count(*) n from reviews group by film),
  x as (select f.slug, f.title, f.poster, f.out_on, f.languages, f.genres, coalesce(n.n, 0) ratings, round(n.mean, 2) mean, coalesce(b.n, 0) picks, coalesce(v.n, 0) reviews, exists (select 1 from film_fixes y where y.film = f.slug) fixed
    from films f left join n on n.film = f.slug left join b on b.film = f.slug left join v on v.film = f.slug
    where (q = '' or position(q in lower(f.title)) > 0 or position(q in f.slug) > 0 or exists (select 1 from film_people y where y.film = f.slug and length(q) > 3 and position(q in lower(y.name)) > 0))
      and (p->>'language' is null or p->>'language' = any (f.languages))
      and case kind when 'rated' then n.n is not null when 'fixed' then exists (select 1 from film_fixes y where y.film = f.slug) when 'nodate' then f.out_on is null when 'noposter' then f.poster is null
        when 'nopeople' then not exists (select 1 from film_people y where y.film = f.slug) else true end),
  o as (select row_number() over (order by case when q <> '' and lower(title) = q then 0 when q <> '' and position(q in lower(title)) = 1 then 1 else 2 end, case sort when 'ratings' then ratings when 'reviews' then reviews when 'picks' then picks when 'mean' then mean end desc nulls last, lower(title), slug) i, * from x)
  select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce((select jsonb_agg(to_jsonb(o) - 'i' order by i) from o where i > size * coalesce((p->>'page')::int, 0) and i <= size * (coalesce((p->>'page')::int, 0) + 1)), '[]'),
    'languages', (select jsonb_agg(l order by n desc, l) from (select l, count(*) n from films, unnest(languages) l group by l) y)) into r;
  return r;
end $$;
create or replace function adm_film(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); f text := p->>'film'; r jsonb;
begin
  select to_jsonb(x) || jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object('job', y.job, 'name', y.name, 'votes', (select count(*) from picks v join awards g on g.id = v.award where v.film = f and v.name = y.name and g.needs = y.job)) order by y.job, y.name), '[]') from film_people y where y.film = f),
    'stars', (select coalesce(jsonb_object_agg(stars, n), '{}') from (select stars, count(*) n from ratings where film = f group by stars) y),
    'mean', (select round(avg(stars), 2) from ratings where film = f), 'count', (select count(*) from ratings where film = f),
    'raters', (select coalesce(jsonb_agg(to_jsonb(y) order by y.at desc), '[]') from (select w.id, w.name, w.college, v.stars, v.at from ratings v join people w on w.id = v.person where v.film = f order by v.at desc limit 100) y),
    'picks', (select coalesce(jsonb_agg(to_jsonb(y) order by y.sort, y.n desc, y.name), '[]') from (select g.sort, g.label, v.name, count(*) n, count(*) filter (where v.place = 1) firsts from picks v join awards g on g.id = v.award where v.film = f group by 1, 2, 3) y),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(y) order by y.at desc), '[]') from (select v.id, w.id person, w.name, w.college, v.body, v.hidden, v.prize, v.at from reviews v join people w on w.id = v.person where v.film = f order by v.at desc limit 50) y),
    'fix', (select to_jsonb(y) from film_fixes y where y.film = f)) into r from films x where slug = f;
  if r is null then perform stop('unknown', 'There is no such film.'); end if;
  return r;
end $$;

-- One correction to who made a film. Votes for that name go with it. "loose": no questions, for putting corrections on again.
create or replace function fix_person(f text, d jsonb, loose boolean default false) returns void language plpgsql set search_path = public as $$
declare j text := d->>'job'; was text := nullif(d->>'was', ''); nm text := nullif(d->>'name', ''); n int;
begin
  if nm is not null then insert into film_people values (f, j, nm) on conflict do nothing; end if;
  if was is not null and was is distinct from nm then
    select count(*) into n from picks v join awards g on g.id = v.award where v.film = f and v.name = was and g.needs = j;
    if n > 0 and nm is null then
      if loose then return; end if;
      perform stop('invalid', was || ' has ' || n || case when n = 1 then ' vote' else ' votes' end || ' for this film. Correct the name instead of taking it away.');
    end if;
    if n > 0 then update picks v set name = nm from awards g where g.id = v.award and v.film = f and v.name = was and g.needs = j; end if;
    delete from film_people where film = f and job = j and name = was;
  end if;
end $$;
create or replace function put_film(f text, c jsonb) returns void language sql set search_path = public as $$
  update films set title = case when c ? 'title' then c->>'title' else title end, out_on = case when c ? 'out_on' then (c->>'out_on')::date else out_on end, poster = case when c ? 'poster' then c->>'poster' else poster end,
    languages = case when c ? 'languages' then array(select jsonb_array_elements_text(c->'languages')) else languages end, genres = case when c ? 'genres' then array(select jsonb_array_elements_text(c->'genres')) else genres end where slug = f $$;
create or replace function adm_film_save(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); f text := p->>'film'; c jsonb := coalesce(p->'changes', '{}'); d jsonb; o jsonb;
begin
  select jsonb_build_object('title', title, 'out_on', out_on, 'languages', languages, 'genres', genres, 'poster', poster) into o from films where slug = f for update;
  if o is not null then o := o || jsonb_build_object('people', (select coalesce(jsonb_agg(jsonb_build_array(job, name)), '[]') from film_people where film = f)); end if;
  if o is null then perform stop('unknown', 'There is no such film.'); end if;
  if (select published from settings) then perform stop('closed', 'The results are public. Take them back first.'); end if;
  if c ? 'out_on' and (c->>'out_on' is null or (c->>'out_on')::date > (now() at time zone 'Asia/Kolkata')::date) and (exists (select 1 from ratings where film = f) or exists (select 1 from picks where film = f)) then
    perform stop('invalid', 'This film has votes, so its date can''t be empty or in the future.'); end if;
  perform put_film(f, c);
  for d in select * from jsonb_array_elements(coalesce(p->'people', '[]')) loop perform fix_person(f, d); end loop;
  insert into film_fixes (film, changes, people, original, who) values (f, c, coalesce(p->'people', '[]'), o, a.name)
    on conflict (film) do update set changes = film_fixes.changes || excluded.changes, people = film_fixes.people || excluded.people, at = now(), who = excluded.who;
  perform note(a, 'Corrected a film', null, o->>'title', (select jsonb_object_agg(key, o->key) from jsonb_object_keys(c) key), nullif(c || case when jsonb_array_length(coalesce(p->'people', '[]')) > 0 then jsonb_build_object('people', p->'people') else '{}' end, '{}'), p->>'reason');
  return '{"saved": true}';
end $$;
create or replace function adm_film_undo(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); x film_fixes; d jsonb;
begin
  select * into x from film_fixes where film = p->>'film' for update;
  if not found then perform stop('invalid', 'This film has no corrections.'); end if;
  if (select published from settings) then perform stop('closed', 'The results are public. Take them back first.'); end if;
  perform put_film(x.film, x.original);
  for d in select e from jsonb_array_elements(x.people) with ordinality y(e, i) order by i desc loop perform fix_person(x.film, jsonb_build_object('job', d->>'job', 'was', d->>'name', 'name', d->>'was')); end loop;
  insert into film_people select x.film, y->>0, y->>1 from jsonb_array_elements(x.original->'people') y on conflict do nothing;   -- two names that were made one are two again
  delete from film_fixes where film = x.film;
  perform note(a, 'Undid all corrections of a film', null, x.original->>'title', x.changes || jsonb_build_object('people', x.people), x.original - 'people');
  return '{"saved": true}';
end $$;
-- After the film list was sent anew (npm run admin films): the corrections go on again.
create or replace function apply_film_fixes(p jsonb default '{}') returns jsonb language plpgsql set search_path = public as $$
declare x film_fixes; d jsonb;
begin
  perform set_config('rewind.admin', 'on', true);
  for x in select * from film_fixes loop
    -- What came with the new list is what "put everything back" goes back to. A value that is still our own correction isn't news.
    update film_fixes y set original = y.original || (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(jsonb_build_object('title', f.title, 'out_on', f.out_on, 'languages', f.languages, 'genres', f.genres, 'poster', f.poster))
      where value is distinct from x.changes->key) from films f where f.slug = x.film and y.film = x.film;
    perform put_film(x.film, x.changes);
    for d in select * from jsonb_array_elements(x.people) loop perform fix_person(x.film, d, true); end loop;
  end loop;
  return jsonb_build_object('films', (select count(*) from film_fixes));
end $$;
-- For the public pages, so a correction shows there too.
create or replace function film_changes(p jsonb default '{}') returns jsonb language sql stable set search_path = public as
$$ select coalesce(jsonb_object_agg(film, changes || case when people <> '[]' then jsonb_build_object('people', people) else '{}' end), '{}') from film_fixes $$;

/* ---------- reviews ---------- */

create or replace function adm_reviews(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); q text := lower(trim(coalesce(p->>'q', ''))); kind text := coalesce(p->>'kind', 'all'); sort text := coalesce(p->>'sort', 'new'); size int := 30; r jsonb;
begin
  with x as (select v.id, v.film, f.title, f.poster, v.body, v.hidden, v.prize, v.at, w.id person, w.name, w.college, w.mahe, w.year, w.branch, w.member, c.id face, s.stars, (select count(*) from review_likes l where l.review = v.id) likes,
      (select count(*) from review_reports t where t.review = v.id and not t.checked) reports, (select string_agg(distinct t.reason, ', ') from review_reports t where t.review = v.id and not t.checked) reasons, (select count(*) from review_reports t where t.review = v.id) all_reports
    from reviews v join people w on w.id = v.person join films f on f.slug = v.film left join faces c on c.person = w.id left join ratings s on s.person = v.person and s.film = v.film
    where q = '' or position(q in lower(v.body || ' ' || w.name || ' ' || f.title || ' ' || w.college)) > 0),
  y as (select * from x where case kind when 'reported' then reports > 0 and not hidden when 'hidden' then hidden when 'prize' then prize is not null when 'mit' then year is not null when 'members' then member else true end),
  o as (select row_number() over (order by case when kind = 'prize' then prize end, case sort when 'likes' then likes when 'long' then length(body) when 'reports' then all_reports end desc nulls last, at desc, id) i, * from y)
  select jsonb_build_object('total', (select count(*) from y), 'rows', coalesce((select jsonb_agg(to_jsonb(o) - 'i' order by i) from o where i > size * coalesce((p->>'page')::int, 0) and i <= size * (coalesce((p->>'page')::int, 0) + 1)), '[]')) into r;
  return r;
end $$;
create or replace function adm_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); v reviews; did text := p->>'act'; t text; n int;
begin
  select * into v from reviews where id = (p->>'review')::uuid for update;
  if not found then perform stop('unknown', 'This review is no longer here.'); end if;
  select title into t from films where slug = v.film;
  if did in ('hide', 'show', 'keep') then
    perform judge_review(jsonb_build_object('review', v.id, 'verdict', did));
    if did = 'hide' then update reviews set prize = null where id = v.id and prize is not null; end if;
    perform note(a, case did when 'hide' then 'Hid a review' when 'show' then 'Showed a review again' else 'Kept a reported review' end, v.person, t, null, null, p->>'reason');
  elsif did = 'prize' then
    n := (p->>'prize')::int;
    if n = 0 then update reviews set prize = null where id = v.id; else perform set_prize(jsonb_build_object('review', v.id, 'prize', n)); end if;
    perform note(a, 'Changed a review prize', v.person, t, jsonb_build_object('prize', v.prize), jsonb_build_object('prize', nullif(n, 0)));
  elsif did = 'edit' then
    update reviews set body = p->>'body' where id = v.id;
    perform note(a, 'Corrected a review', v.person, t, jsonb_build_object('body', v.body), jsonb_build_object('body', p->>'body'), why(p));
  elsif did = 'delete' then
    perform note(a, 'Deleted a review', v.person, t, jsonb_build_object('body', v.body), null, why(p));
    delete from reviews where id = v.id;
  else perform stop('invalid', 'That can''t be done.'); end if;
  return '{"saved": true}';
end $$;

/* ---------- results ---------- */

-- The count itself, by the same rules as ever, down to any place. count_votes keeps it; the panel looks at it.
create or replace function tally(deep int default 5) returns jsonb language plpgsql stable set search_path = public as $$
declare s settings; r jsonb;
begin
  select * into s from settings;
  with points as (  -- 3, 2 and 1 points for a top 3; one point for any other pick; members count member_weight times
    select v.award, v.film, v.name, sum((a.places + 1 - v.place) * case when q.member then s.member_weight else 1 end) points, count(*) filter (where v.place = 1) firsts, count(*) voters
    from picks v join awards a on a.id = v.award join people q on q.id = v.person group by 1, 2, 3),
  ranked as (select *, rank() over (partition by award order by points desc, firsts desc, voters desc) place from points),
  ballot as (select jsonb_object_agg(award, list) j from (select award, jsonb_agg(jsonb_build_object('place', place, 'film', film, 'name', name, 'points', points, 'voters', voters) order by place, film, name) list from ranked where place <= deep group by award) x),
  overall as (select avg(stars) mean, count(distinct person) raters from ratings),
  scored as (  -- few ratings pull a film towards the average of all films, so three friends can't make a winner
    select film, count(*) n, avg(stars) average, stddev_pop(stars) spread, (sum(stars) + 10 * (select mean from overall)) / (count(*) + 10) score from ratings group by film having count(*) >= s.least_ratings),
  tongues as (select l, film, n, average, rank() over (partition by l order by score desc, n desc) place from scored join films on slug = film, unnest(languages) l),
  gem as (select film, n, average, rank() over (order by score desc, n desc) place from scored where n <= greatest(s.least_ratings, (select raters from overall) * 0.1)),
  split as (select film, n, average, spread, rank() over (order by spread desc, n desc) place from scored where n >= 2 * s.least_ratings)
  select jsonb_build_object('ballot', coalesce((select j from ballot), '{}'),
    'languages', coalesce((select jsonb_object_agg(l, films) from (select l, jsonb_agg(jsonb_build_object('film', film, 'ratings', n, 'average', round(average, 2)) order by film) films from tongues where place = 1 group by l) x), '{}'),
    'hidden_gem', coalesce((select jsonb_agg(jsonb_build_object('film', film, 'ratings', n, 'average', round(average, 2)) order by film) from gem where place = 1), '[]'),
    'most_divisive', coalesce((select jsonb_agg(jsonb_build_object('film', film, 'ratings', n, 'spread', round(spread, 2)) order by film) from split where place = 1), '[]'),
    'totals', jsonb_build_object('people', (select count(*) from people), 'ballots', (select count(distinct person) from picks), 'ratings', (select count(*) from ratings), 'reviews', (select count(*) from reviews where not hidden)),
    'member_weight', s.member_weight) into r;
  return r;
end $$;
create or replace function count_votes(p jsonb default '{}') returns jsonb language plpgsql set search_path = public as $$
declare s settings; r jsonb;
begin
  select * into s from settings;
  if now() < s.closes_at then perform stop('closed', 'Counting starts when voting has closed.'); end if;
  if s.published then perform stop('closed', 'The results are published, so they are final.'); end if;
  r := tally(5);
  update settings set results = r, counted_at = now() where only_row;   -- Supabase refuses an update that has no "where"
  return r;
end $$;
create or replace function adm_results(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); s settings; now_ jsonb := tally(20); r jsonb;
begin
  select * into s from settings;
  r := jsonb_build_object('now', now_, 'counted_at', s.counted_at, 'published', s.published, 'closed', now() >= s.closes_at, 'counted', s.results is not null,
    'stale', s.results is not null and s.results is distinct from tally(5),
    'by_hand', (select count(*) from admin_log where action in ('Changed a star rating', 'Changed a pick', 'Deleted a person')),
    'prizes', (select coalesce(jsonb_agg(jsonb_build_object('prize', v.prize, 'id', v.id, 'person', w.id, 'name', w.name, 'college', w.college, 'film', v.film, 'body', v.body) order by v.prize), '[]') from reviews v join people w on w.id = v.person where v.prize is not null),
    'best', (with m as (select avg(stars) mean from ratings) select coalesce(jsonb_agg(to_jsonb(x) order by x.score desc, x.ratings desc), '[]') from (
      select film, count(*) ratings, round(avg(stars), 2) average, round((sum(stars) + 10 * (select mean from m)) / (count(*) + 10), 3) score from ratings group by film having count(*) >= s.least_ratings order by 4 desc, 2 desc limit 25) x));
  return r || jsonb_build_object('titles', (select coalesce(jsonb_object_agg(slug, jsonb_build_object('title', title, 'poster', poster)), '{}') from films where slug in (select x #>> '{}' from jsonb_path_query(r, '$.**.film') x)));
end $$;
create or replace function adm_count(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); r jsonb;
begin r := count_votes(); perform note(a, 'Counted the votes', null, '', null, r->'totals'); return '{"saved": true}'; end $$;
create or replace function adm_publish(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p, true); s settings; live boolean := (p->>'on')::boolean;
begin
  select * into s from settings for update;
  if live then
    if s.results is null then perform stop('invalid', 'Count the votes first.'); end if;
    if s.results is distinct from tally(5) then perform stop('invalid', 'Something changed after the last count. Count again first.'); end if;
  end if;
  update settings set published = live where only_row;
  perform note(a, case when live then 'Published the results' else 'Took the results back' end, null, '', null, null, p->>'reason');
  return '{"saved": true}';
end $$;
create or replace function adm_settings(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p, true); o settings; n settings; c jsonb := p->'changes';
begin
  select * into o from settings for update;
  if o.published then perform stop('closed', 'The results are public. Take them back first.'); end if;
  if coalesce((c->>'closes_at')::timestamptz, o.closes_at) <= coalesce((c->>'opens_at')::timestamptz, o.opens_at) then perform stop('invalid', 'Voting has to close after it opens.'); end if;
  update settings set opens_at = coalesce((c->>'opens_at')::timestamptz, opens_at), closes_at = coalesce((c->>'closes_at')::timestamptz, closes_at),
    member_weight = coalesce((c->>'member_weight')::numeric, member_weight), least_ratings = coalesce((c->>'least_ratings')::int, least_ratings) where only_row returning * into n;
  perform note(a, 'Changed the settings', null, '', (select jsonb_object_agg(key, to_jsonb(o)->key) from jsonb_object_keys(c) key), (select jsonb_object_agg(key, to_jsonb(n)->key) from jsonb_object_keys(c) key), why(p));
  return '{"saved": true}';
end $$;

/* ---------- the member list ---------- */

create or replace function link_members() returns void language sql set search_path = public as $$
  update people q set member_id = null where member_id is not null and not exists (select 1 from member_emails e where e.member = q.member_id);
  update people q set member_id = x.member from (
    select distinct on (e.member) e.member, w.id from member_emails e join people w on w.email_key = e.email_key order by e.member, w.joined_at, w.id) x
    where q.id = x.id and q.member_id is null and not exists (select 1 from people o where o.member_id = x.member) $$;
create or replace function adm_members(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('member', m.member, 'position', m.post, 'board', is_board(m.post), 'emails', m.emails, 'person', w.id, 'name', w.name, 'ratings', (select count(*) from ratings r where r.person = w.id), 'picks', (select count(*) from picks r where r.person = w.id),
      'admin', (select role from admins x where x.member = m.member)) order by m.member), '[]')
    from (select member, max(position) post, array_agg(email_key order by email_key) emails from member_emails group by member) m left join people w on w.member_id = m.member);
end $$;
create or replace function adm_member_save(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); m text := p->>'member'; o jsonb; e text; taken text;
begin
  -- What an admin signs in with is for the superadmin alone to change.
  if a.role <> 'superadmin' and (exists (select 1 from admins where member = m) or exists (select 1 from admins x join member_emails y on y.member = x.member where y.email_key in (select email_key(z) from jsonb_array_elements_text(p->'emails') z))) then
    perform stop('forbidden', 'Only the superadmin can change this one: it belongs to an admin.'); end if;
  select jsonb_build_object('position', max(position), 'emails', jsonb_agg(email_key order by email_key)) into o from member_emails where member = m;
  if exists (select 1 from admins where member = m and role = 'superadmin') and jsonb_array_length(p->'emails') = 0 then perform stop('invalid', 'The superadmin needs an email here.'); end if;
  if coalesce((p->>'new')::boolean, false) and o->>'emails' is not null then perform stop('invalid', 'This Naqaab ID is in the list already.'); end if;
  select z, y.member into e, taken from jsonb_array_elements_text(p->'emails') z join member_emails y on y.email_key = email_key(z) where y.member <> m limit 1;
  if taken is not null then perform stop('invalid', e || ' belongs to ' || taken || '.'); end if;
  delete from member_emails where member = m;
  insert into member_emails (email_key, member, position) select distinct email_key(z), m, nullif(trim(p->>'position'), '') from jsonb_array_elements_text(p->'emails') z;
  perform link_members();
  perform note(a, case when jsonb_array_length(p->'emails') = 0 then 'Took a member off the list' when o->>'emails' is null then 'Added a member' else 'Corrected a member' end, null, m, o,
    case when jsonb_array_length(p->'emails') > 0 then jsonb_build_object('position', p->>'position', 'emails', p->'emails') end, p->>'reason');
  return '{"saved": true}';
end $$;

/* ---------- numbers ---------- */

create or replace function adm_overview(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); s settings; slots int := (select sum(places) from awards); first_hour timestamptz; last_hour timestamptz; r jsonb;
begin
  select * into s from settings;
  last_hour := date_trunc('hour', least(now(), greatest(s.closes_at, now() - interval '1 hour')));
  first_hour := greatest(date_trunc('hour', least(coalesce((select min(joined_at) from people), now()), now())), last_hour - interval '119 hours');
  with n as (select w.id, w.member, w.college, w.year, w.branch, coalesce(x.n, 0) n, coalesce(b.n, 0) b, coalesce(v.n, 0) v from people w
      left join (select person, count(*) n from ratings group by person) x on x.person = w.id left join (select person, count(*) n from picks group by person) b on b.person = w.id left join (select person, count(*) n from reviews group by person) v on v.person = w.id),
  f as (select film, count(*) n, avg(stars) mean from ratings group by film),
  hours as (select generate_series(first_hour, last_hour, interval '1 hour') h)
  select jsonb_build_object('totals', jsonb_build_object('people', count(*), 'members', count(*) filter (where member), 'member_list', (select count(distinct member) from member_emails), 'ballots', count(*) filter (where b > 0), 'full_ballots', count(*) filter (where b >= slots), 'ratings', coalesce(sum(n), 0),
      'reviews', coalesce(sum(v), 0), 'mean', (select round(avg(stars), 2) from ratings), 'films', (select count(*) from f), 'all_films', (select count(*) from films), 'colleges', count(distinct lower(college)), 'today', (select count(*) from people where (joined_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
      'active', (select count(*) from (select person from ratings where at > now() - interval '1 hour' union select person from reviews where at > now() - interval '1 hour' union select id from people where joined_at > now() - interval '1 hour') z),
      'likes', (select count(*) from review_likes), 'hidden', (select count(*) from reviews where hidden), 'pins', (select count(*) from people where pin is not null), 'pictures', (select count(*) from faces), 'fixed', (select count(*) from film_fixes),
      'reports', (select count(distinct t.review) from review_reports t join reviews y on y.id = t.review where not t.checked and not y.hidden)),
    'steps', jsonb_build_array(jsonb_build_array('Joined', count(*)), jsonb_build_array('Rated a film', count(*) filter (where n > 0)), jsonb_build_array('Rated 10 or more', count(*) filter (where n >= 10)), jsonb_build_array('Picked an award', count(*) filter (where b > 0)), jsonb_build_array('Finished the ballot', count(*) filter (where b >= slots)), jsonb_build_array('Wrote a review', count(*) filter (where v > 0))),
    'watched', jsonb_build_array(jsonb_build_array('None', count(*) filter (where n = 0)), jsonb_build_array('1 to 4', count(*) filter (where n between 1 and 4)), jsonb_build_array('5 to 9', count(*) filter (where n between 5 and 9)), jsonb_build_array('10 to 24', count(*) filter (where n between 10 and 24)), jsonb_build_array('25 to 49', count(*) filter (where n between 25 and 49)), jsonb_build_array('50 to 99', count(*) filter (where n between 50 and 99)), jsonb_build_array('100 and more', count(*) filter (where n >= 100))),
    'kinds', jsonb_build_array(jsonb_build_object('who', 'Naqaab members', 'people', count(*) filter (where member), 'mean', round(avg(n) filter (where member), 1), 'ballots', count(*) filter (where member and b > 0)), jsonb_build_object('who', 'Everyone else', 'people', count(*) filter (where not member), 'mean', round(avg(n) filter (where not member), 1), 'ballots', count(*) filter (where not member and b > 0))),
    'colleges', (select coalesce(jsonb_agg(to_jsonb(x) order by x.people desc, x.college), '[]') from (select min(college) college, count(*) people, sum(n) ratings, sum(v) reviews, count(*) filter (where b > 0) ballots from n group by lower(college) order by 2 desc, 1 limit 15) x),
    'years', (select coalesce(jsonb_agg(jsonb_build_array(year, c) order by year), '[]') from (select year, count(*) c from n where year is not null group by year) x),
    'branches', (select coalesce(jsonb_agg(jsonb_build_array(branch, c) order by c desc, branch), '[]') from (select min(branch) branch, count(*) c from n where branch is not null group by lower(trim(branch)) order by 2 desc, 1 limit 10) x),
    'stars', (select coalesce(jsonb_object_agg(stars, c), '{}') from (select stars, count(*) c from ratings group by stars) x),
    'joins', (select jsonb_agg(jsonb_build_array(h, coalesce(c, 0)) order by h) from hours left join (select date_trunc('hour', joined_at) t, count(*) c from people where joined_at >= first_hour group by 1) x on t = h),
    'votes', (select jsonb_agg(jsonb_build_array(h, coalesce(c, 0)) order by h) from hours left join (select date_trunc('hour', at) t, count(*) c from ratings where at >= first_hour group by 1) x on t = h),
    'clock', (select jsonb_agg(jsonb_build_array(g, coalesce(c, 0)) order by g) from generate_series(0, 23) g left join (select extract(hour from at at time zone 'Asia/Kolkata')::int t, count(*) c from ratings group by 1) x on t = g),
    'top', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc, x.title), '[]') from (select film, title, poster, n, round(mean, 2) mean from f join films on slug = film order by n desc, title limit 10) x),
    'talked', (select coalesce(jsonb_agg(to_jsonb(x) order by x.n desc, x.title), '[]') from (select film, title, poster, count(*) n from reviews join films on slug = film where not hidden group by 1, 2, 3 order by 4 desc, 2 limit 10) x),
    'languages', (select coalesce(jsonb_agg(jsonb_build_array(l, c, m) order by c desc), '[]') from (select l, sum(n) c, round(sum(n * mean) / sum(n), 2) m from f join films on slug = film, unnest(languages) l group by l order by 2 desc limit 12) x),
    'genres', (select coalesce(jsonb_agg(jsonb_build_array(l, c, m) order by c desc), '[]') from (select l, sum(n) c, round(sum(n * mean) / sum(n), 2) m from f join films on slug = film, unnest(genres) l group by l order by 2 desc limit 12) x)) into r from n;
  return r;
end $$;

-- Is every detail sound? "bad" should be empty. "look" is worth a look and often fine.
create or replace function adm_checks(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); today date := (now() at time zone 'Asia/Kolkata')::date; r jsonb;
begin
  with w as (select id, name, college, member_id, email_key, year, branch from people),
  found as (
    select 1 k, 'bad' kind, 'Votes for somebody not listed in that film' title, v.person, w.name, v.film, v.name detail from picks v join w on w.id = v.person join awards g on g.id = v.award where g.needs <> 'film' and not exists (select 1 from film_people x where x.film = v.film and x.job = g.needs and x.name = v.name)
    union all select 2, 'bad', 'Votes for a film that is not out', x.person, w.name, x.film, 'No date, or a later one' from (select person, film from ratings union select person, film from picks) x join w on w.id = x.person join films f on f.slug = x.film where f.out_on is null or f.out_on > today
    union all select 3, 'bad', 'MIT Manipal students without year or branch', id, name, null, coalesce(year, 'no year') || ', ' || coalesce(branch, 'no branch') from w where (year is null) <> (branch is null)
    union all select 4, 'look', 'Members who joined a second time', w.id, w.name, null, e.member from w join member_emails e on e.email_key = w.email_key where w.member_id is distinct from e.member
    union all select 5, 'look', 'Same name and college more than once', w.id, w.name, null, w.college from w where exists (select 1 from w o where o.id <> w.id and lower(o.name) = lower(w.name) and lower(o.college) = lower(w.college))
    union all select 6, 'look', 'More than 60 ratings within one minute (a Letterboxd import looks the same)', w.id, w.name, null, max(x.c) || ' in a minute' from (select person, count(*) c from ratings group by person, date_trunc('minute', at) having count(*) > 60) x join w on w.id = x.person group by w.id, w.name
    union all select 7, 'look', 'Ten or more films, all with the same stars', w.id, w.name, null, count(*) || ' films, all ' || min(r1.stars) from ratings r1 join w on w.id = r1.person group by w.id, w.name having count(*) >= 10 and min(stars) = max(stars)
    union all select 8, 'look', 'A ballot, but no film rated', w.id, w.name, null, count(*) || ' picks' from picks v join w on w.id = v.person where not exists (select 1 from ratings x where x.person = w.id) group by w.id, w.name
    union all select 9, 'look', 'Films with votes but no poster', null, null, f.slug, 'No poster' from films f where f.poster is null and exists (select 1 from ratings x where x.film = f.slug))
  select jsonb_agg(jsonb_build_object('title', t.title, 'kind', t.kind, 'count', (select count(*) from found where k = t.k), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('person', y.person, 'name', y.name, 'film', y.film, 'filmtitle', (select title from films where slug = y.film), 'detail', y.detail)), '[]') from (select * from found where k = t.k order by name, film limit 50) y)) order by t.k) into r
    from (values (1, 'bad', 'Votes for somebody not listed in that film'), (2, 'bad', 'Votes for a film that is not out'), (3, 'bad', 'MIT Manipal students without year or branch'), (4, 'look', 'Members who joined a second time'), (5, 'look', 'Same name and college more than once'), (6, 'look', 'More than 60 ratings within one minute (a Letterboxd import looks the same)'), (7, 'look', 'Ten or more films, all with the same stars'), (8, 'look', 'A ballot, but no film rated'), (9, 'look', 'Films with votes but no poster')) t(k, kind, title);
  return r;
end $$;

create or replace function adm_log(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); size int := 50; q text := lower(trim(coalesce(p->>'q', ''))); r jsonb;
begin
  with x as (select * from admin_log l where (q = '' or position(q in lower(l.who || ' ' || l.action || ' ' || l.what || ' ' || coalesce(l.reason, ''))) > 0) and (p->>'kind' is distinct from 'changes' or l.action not in ('Signed in', 'Wrong password', 'Exported a list')))
  select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce((select jsonb_agg(to_jsonb(y) - 'admin' || jsonb_build_object('name', (select name from people where id = y.person)) order by y.id desc) from (select * from x order by id desc limit size offset size * coalesce((p->>'page')::int, 0)) y), '[]')) into r;
  return r;
end $$;

-- Lists to save as files, 4,000 lines at a time. The first part is noted in the log.
create or replace function adm_export(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare a admins := adm(p); what text := p->>'what'; size int := 4000; skip int := size * coalesce((p->>'page')::int, 0); r jsonb;
begin
  if skip = 0 then perform note(a, 'Exported a list', null, what); end if;
  if what = 'people' then select jsonb_agg(l order by i) into r from (select w.joined_at i, jsonb_build_array(w.name, w.email, w.college, case when w.mahe then 'yes' end, w.year, w.branch, w.member_id, (select max(position) from member_emails e where e.member = w.member_id), w.joined_at,
      (select count(*) from ratings x where x.person = w.id), (select count(*) from picks x where x.person = w.id), (select count(*) from reviews x where x.person = w.id)) l from people w order by w.joined_at, w.id limit size offset skip) y;
  elsif what = 'ratings' then select jsonb_agg(l) into r from (select jsonb_build_array(w.name, w.email, f.title, v.film, v.stars, v.at) l from ratings v join people w on w.id = v.person join films f on f.slug = v.film order by v.person, v.film limit size offset skip) y;
  elsif what = 'ballots' then select jsonb_agg(l) into r from (select jsonb_build_array(w.name, w.email, case when w.member then 'yes' end, g.label, v.place, f.title, v.name) l from picks v join people w on w.id = v.person join films f on f.slug = v.film join awards g on g.id = v.award order by v.person, g.sort, v.place limit size offset skip) y;
  elsif what = 'reviews' then select jsonb_agg(l) into r from (select jsonb_build_array(f.title, w.name, w.email, w.college, w.year, w.branch, v.body, (select count(*) from review_likes x where x.review = v.id), case when v.hidden then 'yes' end, v.prize, v.at) l from reviews v join people w on w.id = v.person join films f on f.slug = v.film order by v.film, v.id limit size offset skip) y;
  elsif what = 'films' then select jsonb_agg(l) into r from (select jsonb_build_array(f.title, f.slug, f.out_on, array_to_string(f.languages, ', '), array_to_string(f.genres, ', '), (select count(*) from ratings x where x.film = f.slug), (select round(avg(stars), 2) from ratings x where x.film = f.slug), (select count(*) from picks x where x.film = f.slug), (select count(*) from reviews x where x.film = f.slug)) l from films f order by f.title, f.slug limit size offset skip) y;
  elsif what = 'log' then select jsonb_agg(l) into r from (select jsonb_build_array(at, who, action, l0.what, before, after, reason) l from admin_log l0 order by id limit size offset skip) y;
  else perform stop('invalid', 'Which list?'); end if;
  return coalesce(r, '[]');
end $$;

/* ---------- only our server gets in ---------- */
do $$ declare t text; begin
  foreach t in array array['admins', 'admin_sessions', 'admin_log', 'film_fixes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated, service_role', t);
  end loop;
  grant select, insert, update, delete on admins, admin_sessions, film_fixes to service_role;
  grant select, insert on admin_log to service_role;   -- never to change it
  for t in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'adm\_%' or p.proname in ('adm', 'note', 'why', 'is_board', 'log_stays', 'log_forgets', 'make_superadmin', 'fix_person', 'put_film', 'apply_film_fixes', 'film_changes', 'tally', 'link_members')) loop
    execute format('revoke all on function %s from public, anon, authenticated', t);
    execute format('grant execute on function %s to service_role', t);
  end loop;
end $$;
