-- Sign-in by Gmail or learner email, one account per member, review prizes, and posters for the results.

-- The same mailbox always gives the same key: Gmail ignores dots, and both ignore +tags.
create function email_key(mail text) returns text language sql immutable set search_path = public as $$
  select case when host in ('gmail.com', 'googlemail.com') then replace(box, '.', '') || '@gmail.com' else box || '@' || host end
  from (select split_part(split_part(lower(trim(mail)), '@', 1), '+', 1) box, split_part(lower(trim(mail)), '@', 2) host) x $$;

-- Members: every email of one person carries the same Naqaab ID, so two emails never make two members.
alter table member_gmails rename to member_emails;
alter table member_emails rename column gmail_key to email_key;
alter table member_emails add column member text not null;

alter table people rename column gmail to email;
alter table people rename column gmail_key to email_key;
alter table people add constraint email_format check (email ~ '^[a-z0-9]+(\.[a-z0-9]+)*(\+[a-z0-9._-]+)?@(gmail|googlemail)\.com$' or email ~ '^[a-z0-9]+([._-][a-z0-9]+)*@learner\.manipal\.edu$');
alter table people drop column member;
alter table people add column member_id text unique;
alter table people add column member boolean not null generated always as (member_id is not null) stored;

drop function gmail_key(text);

-- Joins, or signs in again. Without a code by email, typing an address proves nothing,
-- so getting back into an account takes the same name and college too.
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
    values (lower(p->>'email'), k, p->>'name', p->>'college', (p->>'mahe')::boolean, p->>'year', p->>'branch', m, coalesce((p->>'twin_ok')::boolean, false))
    on conflict do nothing returning id into who;
    if who is not null then
      insert into sessions (hash, person) values (p->>'session', who);
      return jsonb_build_object('id', who, 'back', false);
    end if;
  end loop;
  raise exception 'could not join';
end $$;

create function sign_out(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin delete from sessions where hash = p->>'session'; return '{"out": true}'; end $$;

create function save_twin_choice(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin update people set twin_ok = (p->>'twin_ok')::boolean where id = (p->>'person')::uuid; return jsonb_build_object('twin_ok', (p->>'twin_ok')::boolean); end $$;

-- Replaces the whole member list, and marks people who joined before it was sent. members: [{"member": "NQ0001", "email": "..."}]
create function set_members(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare twice int;
begin
  if jsonb_array_length(p->'members') = 0 then perform stop('invalid', 'That list is empty.'); end if;
  delete from member_emails where true;
  insert into member_emails (email_key, member) select distinct on (1) email_key(e->>'email'), e->>'member' from jsonb_array_elements(p->'members') e order by 1, 2;
  update people q set member_id = null where member_id is not null and not exists (select 1 from member_emails e where e.member = q.member_id);
  update people q set member_id = x.member from (
    select distinct on (e.member) e.member, w.id from member_emails e join people w on w.email_key = e.email_key order by e.member, w.joined_at, w.id) x
    where q.id = x.id and q.member_id is null and not exists (select 1 from people o where o.member_id = x.member);
  select count(*) into twice from people w join member_emails e on e.email_key = w.email_key where w.member_id is null;
  return jsonb_build_object('members', (select count(distinct member) from member_emails), 'emails', (select count(*) from member_emails),
    'joined', (select count(*) from people where member), 'joined_twice', twice);
end $$;

-- Review prizes: first, second and third, chosen by the team. Allowed after voting has closed, like hiding a review.
alter table reviews add column prize int unique check (prize between 1 and 3);
create or replace function only_while_open() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'reviews' and tg_op = 'UPDATE' then
    if to_jsonb(new) - 'hidden' - 'prize' = to_jsonb(old) - 'hidden' - 'prize' then return new; end if;
  end if;
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  return coalesce(new, old);
end $$;
create function set_prize(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  update reviews set prize = null where prize = (p->>'prize')::int;
  update reviews set prize = (p->>'prize')::int where person = (p->>'person')::uuid and film = p->>'film' and not hidden;
  if not found then perform stop('invalid', 'There is no such review, or it is hidden.'); end if;
  return '{"saved": true}';
end $$;

-- The results page is on another website, so the results bring their own titles and posters.
alter table films add column poster text;
create or replace function published_results(p jsonb default '{}') returns jsonb language sql stable set search_path = public as $$
  with r as (
    select results || jsonb_build_object('reviews', coalesce((select jsonb_agg(jsonb_build_object('place', v.prize, 'name', q.name, 'college', q.college, 'member', q.member, 'film', v.film, 'body', v.body) order by v.prize)
      from reviews v join people q on q.id = v.person where v.prize is not null and not v.hidden), '[]')) j from settings where published)
  select j || jsonb_build_object('films', coalesce((select jsonb_object_agg(slug, jsonb_build_object('title', title, 'poster', poster)) from films
    where slug in (select x #>> '{}' from jsonb_path_query(j, '$.**.film') x)), '{}')) from r $$;

do $$ declare t text; begin
  foreach t in array array['sign_out(jsonb)','save_twin_choice(jsonb)','set_members(jsonb)','set_prize(jsonb)','email_key(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', t);
    execute format('grant execute on function %s to service_role', t);
  end loop;
end $$;
