-- Everyone who has joined can write reviews, whatever their college is.
create or replace function save_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; words text := p->>'body';
begin
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  if words = '' then delete from reviews where person = who and film = p->>'film'; return '{"saved": false}'; end if;
  if not exists (select 1 from films where slug = p->>'film' and out_on <= (now() at time zone 'Asia/Kolkata')::date) then perform stop('invalid', 'This film can''t be reviewed.'); end if;
  insert into reviews (person, film, body) values (who, p->>'film', words) on conflict (person, film) do update set body = excluded.body, at = now();
  return '{"saved": true}';
end $$;
