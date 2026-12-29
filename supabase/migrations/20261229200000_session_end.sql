-- A sign-in ends after 30 days on the server too, as the cookie in the browser does.
create or replace function whoami(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select to_jsonb(x) from (
    select q.id, q.name, q.college, q.mahe, q.member, q.twin_ok, f.id face, (select max(e.position) from member_emails e where e.member = q.member_id) "position"
    from sessions s join people q on q.id = s.person left join faces f on f.person = q.id where s.hash = p->>'session' and s.made_at > now() - interval '30 days') x $$;
