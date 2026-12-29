-- Coming back on another phone or computer: small differences in the name are fine, the college and the year of study must be the same, and "I have been here before" never makes a second account.

-- The same person? Every word of the shorter name must be in the longer one, and one of them must be a whole word of three letters or more.
-- So "Asha", "Asha R" and "asharao" are Asha Rao. "Asha Iyer" and "A R" are not.
create or replace function same_name(a text, b text) returns boolean language sql immutable set search_path = public as $$
  with x as (select array_remove(regexp_split_to_array(lower(a), '[\s.,]+'), '') a, array_remove(regexp_split_to_array(lower(b), '[\s.,]+'), '') b),
    y as (select a, b, case when cardinality(a) <= cardinality(b) then a else b end few, case when cardinality(a) <= cardinality(b) then b else a end more from x)
  select array_to_string(a, '') = array_to_string(b, '') or (
    exists (select 1 from unnest(few) w where length(w) > 2 and w = any (more))
    and not exists (select 1 from unnest(few) w where not exists (select 1 from unnest(more) m where m = w or (least(length(m), length(w)) = 1 and left(m, 1) = left(w, 1))))) from y $$;

-- Joins, or signs in again. With "back" it only signs in.
create or replace function join_rewind(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := email_key(p->>'email'); m text := (select member from member_emails where email_key = k); q people; who uuid;
begin
  for attempt in 1..2 loop   -- twice, in case someone taps the button twice and both arrive together
    select * into q from people where email_key = k or member_id = m order by email_key = k desc limit 1;
    if found then
      if not same_name(q.name, p->>'name') or lower(q.college) <> lower(p->>'college') or q.year is distinct from p->>'year' then
        perform stop('taken', 'This email has already joined, but with other details. Enter everything as you did the first time.');
      end if;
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

revoke all on function same_name(text, text) from public, anon, authenticated;
grant execute on function same_name(text, text) to service_role;
