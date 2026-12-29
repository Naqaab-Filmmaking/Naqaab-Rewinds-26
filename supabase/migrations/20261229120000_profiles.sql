-- Profiles: a member's position in the club, a profile picture, and sharing with a Theatre Twin on from the start.

alter table member_emails add column position text;   -- "Workcom", "Mancom", or what a board member does
alter table people alter column twin_ok set default true;

-- One small square picture each. Its id is random and new with every picture, so an address says nothing about whose it is and may be cached for good.
create table faces (
  person uuid primary key references people on delete cascade, id uuid not null unique default gen_random_uuid(),
  picture bytea not null check (length(picture) between 100 and 60000), at timestamptz not null default now()
);

create or replace function join_rewind(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := email_key(p->>'email'); m text := (select member from member_emails where email_key = k); q people; who uuid;
begin
  for attempt in 1..2 loop   -- twice, in case someone taps the button twice and both arrive together
    select * into q from people where email_key = k or member_id = m order by email_key = k desc limit 1;
    if found then
      if lower(q.name) <> lower(p->>'name') or lower(q.college) <> lower(p->>'college') then
        perform stop('taken', 'This email has already joined. To get back in, enter the same name and college as the first time.');
      end if;
      insert into sessions (hash, person) values (p->>'session', q.id);
      return jsonb_build_object('id', q.id, 'back', true);
    end if;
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

create or replace function whoami(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(x) from (
    select q.id, q.name, q.college, q.mahe, q.member, q.twin_ok, f.id face, (select max(e.position) from member_emails e where e.member = q.member_id) "position"
    from sessions s join people q on q.id = s.person left join faces f on f.person = q.id where s.hash = p->>'session') x $$;

-- members: [{"member": "NQ0001", "email": "...", "position": "Mancom"}]
create or replace function set_members(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare twice int;
begin
  if jsonb_array_length(p->'members') = 0 then perform stop('invalid', 'That list is empty.'); end if;
  delete from member_emails where true;
  insert into member_emails (email_key, member, position) select distinct on (1) email_key(e->>'email'), e->>'member', nullif(e->>'position', '') from jsonb_array_elements(p->'members') e order by 1, 2;
  update people q set member_id = null where member_id is not null and not exists (select 1 from member_emails e where e.member = q.member_id);
  update people q set member_id = x.member from (
    select distinct on (e.member) e.member, w.id from member_emails e join people w on w.email_key = e.email_key order by e.member, w.joined_at, w.id) x
    where q.id = x.id and q.member_id is null and not exists (select 1 from people o where o.member_id = x.member);
  select count(*) into twice from people w join member_emails e on e.email_key = w.email_key where w.member_id is null;
  return jsonb_build_object('members', (select count(distinct member) from member_emails), 'emails', (select count(*) from member_emails),
    'joined', (select count(*) from people where member), 'joined_twice', twice);
end $$;

-- picture: base64, or empty to take it away.
create function save_face(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; new_id uuid;
begin
  delete from faces where person = who;
  if p->>'picture' <> '' then insert into faces (person, picture) values (who, decode(p->>'picture', 'base64')) returning id into new_id; end if;
  return jsonb_build_object('face', new_id);
end $$;
create function face_picture(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(replace(encode(picture, 'base64'), E'\n', '')) from faces where id = (p->>'id')::uuid $$;
-- For the team: takes away the picture of whoever wrote this review.
create function remove_face(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  delete from faces using reviews r where r.id = (p->>'review')::uuid and faces.person = r.person;
  if not found then perform stop('invalid', 'There is no such review, or its writer has no picture.'); end if;
  return '{"saved": true}';
end $$;

create or replace function film_reviews(p jsonb) returns jsonb language sql stable set search_path = public as $$
  with x as (
    select r.id, q.name, q.college, q.member, f.id face, r.body, s.stars, r.at, (select count(*) from review_likes l where l.review = r.id) likes, count(*) over () total
    from reviews r join people q on q.id = r.person left join faces f on f.person = r.person left join ratings s on s.person = r.person and s.film = r.film
    where r.film = p->>'film' and not r.hidden),
  shown as (
    select row_number() over (order by case when p->>'sort' = 'top' then likes end desc nulls last, at desc, id) n, x.* from x
    order by n limit 20 offset 20 * coalesce((p->>'page')::int, 0))
  select jsonb_build_object('reviews', coalesce(jsonb_agg(to_jsonb(shown) - 'n' - 'total' order by n), '[]'),
    'total', (select count(*) from x), 'more', coalesce(max(n) < max(total), false)) from shown $$;

-- How many people here watched each film, for guessing what else someone saw. In steps of 5, and only from 5 people up,
-- so it never points at one person. It says nothing about the stars they gave.
create function seen_counts(p jsonb default '{}') returns jsonb language sql stable set search_path = public as $$
  with n as (select film, count(*) / 5 * 5 seen from ratings group by film having count(*) >= 5)
  select jsonb_build_object('people', (select count(distinct person) / 5 * 5 from ratings), 'films', coalesce((select jsonb_object_agg(film, seen) from n), '{}')) $$;

do $$ declare t text; begin
  alter table faces enable row level security;
  revoke all on faces from public, anon, authenticated;
  grant select, insert, update, delete on faces to service_role;
  foreach t in array array['save_face', 'face_picture', 'remove_face', 'seen_counts'] loop
    execute format('revoke all on function %I(jsonb) from public, anon, authenticated', t);
    execute format('grant execute on function %I(jsonb) to service_role', t);
  end loop;
end $$;
