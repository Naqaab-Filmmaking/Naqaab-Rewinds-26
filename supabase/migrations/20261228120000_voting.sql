-- REWIND'26: people, star ratings, ballots and reviews.
-- Once this has run on Supabase, don't edit it: put a change in a new file in this folder. Write it so that running it twice does no harm.
--
-- Every rule of the vote is in here, so no bug in the website can break one:
--   one person per Gmail, voting only between opens_at and closes_at, counting only after it has closed.
-- Only our server can use these tables and functions. Visitors' browsers can't reach them.

create table if not exists settings (
  only_row boolean primary key default true check (only_row),
  opens_at timestamptz not null,
  closes_at timestamptz not null check (closes_at > opens_at),
  member_weight numeric not null default 1.5 check (member_weight between 1 and 3), -- ballots only, never star ratings
  least_ratings int not null default 5,   -- a film needs this many ratings to win anything decided by stars
  results jsonb,
  counted_at timestamptz,
  published boolean not null default false
);
insert into settings (opens_at, closes_at) values ('2026-12-31 00:00+05:30', '2027-01-04 00:00+05:30') on conflict do nothing;

-- needs: 'film' = pick a film; any other value = pick a person who did that job in the film.
create table if not exists awards (
  id text primary key, label text not null, needs text not null check (needs in ('film', 'actor', 'director', 'writer', 'music')),
  places int not null default 1 check (places between 1 and 5), sort int not null
);
insert into awards values
  ('top', 'Your top 3 films', 'film', 3, 1), ('actor', 'Best Actor', 'actor', 1, 2), ('actress', 'Best Actress', 'actor', 1, 3),
  ('director', 'Best Director', 'director', 1, 4), ('screenplay', 'Best Screenplay', 'writer', 1, 5), ('music', 'Best Music', 'music', 1, 6),
  ('rewind', 'The Rewind Award', 'film', 1, 7)
on conflict do nothing;

create table if not exists films (
  slug text primary key, title text not null, tmdb_id int unique, out_on date, -- no date: it can't be rated
  languages text[] not null default '{}', genres text[] not null default '{}'
);
create index if not exists films_title on films (lower(title)); -- for matching Letterboxd films
create table if not exists film_people (
  film text not null references films on update cascade, job text not null, name text not null, primary key (film, job, name)
);

create table if not exists member_gmails (gmail_key text primary key);

create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  gmail text not null, gmail_key text not null unique,   -- the key ignores dots and +tags, as Gmail does
  name text not null check (length(name) between 2 and 60),
  college text not null check (length(college) between 2 and 100),
  mahe boolean not null, year text, branch text,
  member boolean not null default false,
  twin_ok boolean not null default false,                -- may their Theatre Twin see their name?
  joined_at timestamptz not null default now()
);
create table if not exists sessions (hash text primary key, person uuid not null references people on delete cascade, made_at timestamptz not null default now());
create index if not exists sessions_person on sessions (person);

create table if not exists ratings (
  person uuid not null references people on delete cascade, film text not null references films on update cascade,
  stars numeric(2,1) not null check (stars between 0.5 and 5 and stars * 2 = floor(stars * 2)),
  at timestamptz not null default now(), primary key (person, film)
);
create index if not exists ratings_film on ratings (film);

create table if not exists picks (
  person uuid not null references people on delete cascade, award text not null references awards, place int not null default 1,
  film text not null references films on update cascade, name text not null default '',
  primary key (person, award, place), unique (person, award, film, name)
);

create table if not exists reviews (
  person uuid not null references people on delete cascade, film text not null references films on update cascade,
  body text not null check (length(body) between 20 and 1500), hidden boolean not null default false,
  at timestamptz not null default now(), primary key (person, film)
);
create index if not exists reviews_film on reviews (film, at desc);

create table if not exists hits (key text not null, slot bigint not null, n int not null, primary key (key, slot));

-- An error the visitor should see. The server turns the word before the colon into a status.
create or replace function stop(kind text, message text) returns void language plpgsql set search_path = public as $$
begin raise exception '%: %', kind, message using errcode = 'P0001'; end $$;

create or replace function voting_open() returns boolean language sql stable set search_path = public as
$$ select now() >= opens_at and now() < closes_at from settings $$;

-- The last word on time: outside voting hours nothing about a vote can be added, changed or removed, not even by us by accident.
create or replace function only_while_open() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'reviews' and tg_op = 'UPDATE' then
    if to_jsonb(new) - 'hidden' = to_jsonb(old) - 'hidden' then return new; end if;  -- hiding a rude review is always possible
  end if;
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  return coalesce(new, old);
end $$;
create or replace trigger open_only before insert or update or delete on ratings for each row execute function only_while_open();
create or replace trigger open_only before insert or update or delete on picks for each row execute function only_while_open();
create or replace trigger open_only before insert or update or delete on reviews for each row execute function only_while_open();

create or replace function gmail_key(mail text) returns text language sql immutable set search_path = public as
$$ select replace(split_part(split_part(lower(trim(mail)), '@', 1), '+', 1), '.', '') $$;

-- True while this key has been used no more than `most` times in the current stretch of `secs` seconds.
create or replace function under_limit(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare used int; s bigint := floor(extract(epoch from now()) / (p->>'secs')::int);
begin
  insert into hits values (p->>'key', s, 1) on conflict (key, slot) do update set n = hits.n + 1 returning n into used;
  if used = 1 then delete from hits where key = p->>'key' and slot < s; end if;
  return to_jsonb(used <= (p->>'most')::int);
end $$;

create or replace function join_rewind(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare k text := gmail_key(p->>'gmail'); who uuid;
begin
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  insert into people (gmail, gmail_key, name, college, mahe, year, branch, member, twin_ok)
  values (lower(p->>'gmail'), k, p->>'name', p->>'college', (p->>'mahe')::boolean, p->>'year', p->>'branch',
          exists (select 1 from member_gmails where gmail_key = k), coalesce((p->>'twin_ok')::boolean, false))
  on conflict (gmail_key) do nothing returning id into who;
  -- Typing a Gmail proves nothing, so it never opens an account that already exists.
  if who is null then perform stop('taken', 'This Gmail has already joined. Open REWIND on the phone or computer you used first.'); end if;
  insert into sessions (hash, person) values (p->>'session', who);
  return jsonb_build_object('id', who);
end $$;

create or replace function whoami(p jsonb) returns jsonb language sql stable set search_path = public as
$$ select to_jsonb(x) from (select q.id, q.name, q.college, q.mahe, q.member, q.twin_ok from sessions s join people q on q.id = s.person where s.hash = p->>'session') x $$;

create or replace function my_votes(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ratings', coalesce((select jsonb_object_agg(film, stars) from ratings where person = (p->>'person')::uuid), '{}'),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('award', award, 'place', place, 'film', film, 'name', name) order by award, place) from picks where person = (p->>'person')::uuid), '[]'),
    'reviews', coalesce((select jsonb_object_agg(film, body) from reviews where person = (p->>'person')::uuid), '{}')) $$;

-- ratings: {"film-address": stars}, where 0 takes a rating back. All of them are saved, or none.
create or replace function save_ratings(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; wrong text;
begin
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  perform 1 from people where id = who for update;   -- two tabs at once wait for each other
  select key into wrong from jsonb_each_text(p->'ratings') r left join films f on f.slug = r.key
    where f.slug is null or f.out_on is null or f.out_on > (now() at time zone 'Asia/Kolkata')::date limit 1;
  if wrong is not null then perform stop('invalid', 'This film can''t be rated: ' || wrong); end if;
  delete from ratings using jsonb_each_text(p->'ratings') r where person = who and film = r.key and r.value::numeric = 0;
  insert into ratings (person, film, stars) select who, key, value::numeric from jsonb_each_text(p->'ratings') where value::numeric <> 0
    on conflict (person, film) do update set stars = excluded.stars, at = now() where ratings.stars <> excluded.stars;
  return jsonb_build_object('rated', (select count(*) from ratings where person = who));
end $$;

-- The whole ballot at once: what is sent replaces what was there. Awards may be left empty.
create or replace function save_ballot(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; wrong text;
begin
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  perform 1 from people where id = who for update;   -- two taps at once wait for each other
  select coalesce(a.label, v.award) into wrong from jsonb_to_recordset(p->'picks') v(award text, place int, film text, name text)
    left join awards a on a.id = v.award left join films f on f.slug = v.film
    where a.id is null or v.place not between 1 and a.places or f.out_on is null or f.out_on > (now() at time zone 'Asia/Kolkata')::date
      or case when a.needs = 'film' then coalesce(v.name, '') <> ''
              else not exists (select 1 from film_people x where x.film = v.film and x.job = a.needs and x.name = v.name) end limit 1;
  if wrong is not null then perform stop('invalid', 'Please check your pick for: ' || wrong); end if;
  delete from picks where person = who;
  begin
    insert into picks select who, award, place, film, coalesce(name, '') from jsonb_to_recordset(p->'picks') v(award text, place int, film text, name text);
  exception when unique_violation then perform stop('invalid', 'You can''t pick the same one twice for one award.');
  end;
  return jsonb_build_object('saved', (select count(*) from picks where person = who));
end $$;

create or replace function save_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; words text := p->>'body';
begin
  if not voting_open() then perform stop('closed', 'Voting is not open.'); end if;
  if not (select mahe from people where id = who) then perform stop('forbidden', 'Reviews are for students of MAHE colleges.'); end if;
  if words = '' then delete from reviews where person = who and film = p->>'film'; return '{"saved": false}'; end if;
  if not exists (select 1 from films where slug = p->>'film' and out_on <= (now() at time zone 'Asia/Kolkata')::date) then perform stop('invalid', 'This film can''t be reviewed.'); end if;
  insert into reviews (person, film, body) values (who, p->>'film', words) on conflict (person, film) do update set body = excluded.body, at = now();
  return '{"saved": true}';
end $$;

create or replace function film_reviews(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select q.name, q.college, q.member, r.body, s.stars from reviews r join people q on q.id = r.person
    left join ratings s on s.person = r.person and s.film = r.film where r.film = p->>'film' and not r.hidden order by r.at desc limit 50) x $$;

-- Films from a Letterboxd account, matched to ours by TMDB number, else by title. Films of other years never match.
create or replace function match_films(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_object_agg(slug, stars), '{}') from (
    select distinct on (f.slug) f.slug, v.stars from (select e->>'title' title, (e->>'year')::int "year", (e->>'tmdb')::int tmdb, (e->>'stars')::numeric stars, ord from jsonb_array_elements(p->'films') with ordinality x(e, ord)) v
    join lateral (
      select slug from films where tmdb_id = v.tmdb
      union all
      select min(slug) from films where v.year = 2026 and lower(title) = lower(v.title)
        and not exists (select 1 from films where tmdb_id = v.tmdb) having count(*) = 1   -- two films of that name: leave it to the person
      limit 1) f on f.slug is not null
    order by f.slug, v.ord) x $$;

create or replace function forget_me(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin delete from people where id = (p->>'person')::uuid; return '{"gone": true}'; end $$;

-- Someone's year. What everybody else thought stays secret until voting has closed.
create or replace function my_wrap(p jsonb) returns jsonb language plpgsql stable set search_path = public as $$
declare who uuid := (p->>'person')::uuid; closed boolean := (select now() >= closes_at from settings); least int := (select least_ratings from settings); r jsonb; t record; mine boolean := (select twin_ok from people where id = who);
begin
  select jsonb_build_object('films', count(*), 'average', round(avg(stars), 1)) into r from ratings where person = who;
  r := r || jsonb_build_object(
    'top', coalesce((select jsonb_agg(film) from (select film from ratings where person = who order by stars desc, at, film limit 3) x), '[]'),
    'languages', coalesce((select jsonb_agg(jsonb_build_array(l, n)) from (select l, count(*) n from ratings join films on slug = film, unnest(languages) l where person = who group by l order by n desc, l limit 5) x), '[]'),
    'genres', coalesce((select jsonb_agg(jsonb_build_array(g, n)) from (select g, count(*) n from ratings join films on slug = film, unnest(genres) g where person = who group by g order by n desc, g limit 5) x), '[]'));
  if closed then
    r := r || jsonb_build_object('hot_take', (select to_jsonb(x) from (
      select m.film, m.stars mine, round(avg(o.stars), 1) others from ratings m join ratings o on o.film = m.film and o.person <> who
      where m.person = who group by m.film, m.stars having count(*) >= least order by abs(m.stars - avg(o.stars)) desc, m.film limit 1) x));
  end if;
  -- The Theatre Twin: at least 5 films in common; the closer the stars and the more films shared, the better.
  select q.name, q.college, q.twin_ok, count(*)::int shared, round(100 * (1 - avg(abs(m.stars - o.stars)) / 4.5))::int likeness into t
    from ratings m join ratings o on o.film = m.film and o.person <> who join people q on q.id = o.person where m.person = who
    group by q.id having count(*) >= 5 order by (1 - avg(abs(m.stars - o.stars)) / 4.5) * count(*) / (count(*) + 3.0) desc, q.id limit 1;
  if t.shared is not null then
    r := r || jsonb_build_object('twin', jsonb_build_object('shared', t.shared, 'likeness', t.likeness) || case when mine and t.twin_ok then jsonb_build_object('name', t.name, 'college', t.college) else '{}' end);
  end if;
  return r;
end $$;

-- Counts everything, by rule alone. The same votes always give the same result, and equal scores share a place.
create or replace function count_votes(p jsonb default '{}') returns jsonb language plpgsql set search_path = public as $$
declare s settings; r jsonb;
begin
  select * into s from settings;
  if now() < s.closes_at then perform stop('closed', 'Counting starts when voting has closed.'); end if;
  if s.published then perform stop('closed', 'The results are published, so they are final.'); end if;
  with points as (  -- 3, 2 and 1 points for a top 3; one point for any other pick; members count member_weight times
    select v.award, v.film, v.name, sum((a.places + 1 - v.place) * case when q.member then s.member_weight else 1 end) points, count(*) filter (where v.place = 1) firsts, count(*) voters
    from picks v join awards a on a.id = v.award join people q on q.id = v.person group by 1, 2, 3),
  ranked as (select *, rank() over (partition by award order by points desc, firsts desc, voters desc) place from points),
  ballot as (select jsonb_object_agg(award, list) j from (select award, jsonb_agg(jsonb_build_object('place', place, 'film', film, 'name', name, 'points', points, 'voters', voters) order by place, film, name) list from ranked where place <= 5 group by award) x),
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
  update settings set results = r, counted_at = now();
  return r;
end $$;

create or replace function published_results(p jsonb default '{}') returns jsonb language sql stable set search_path = public as
$$ select results from settings where published $$;

create or replace function rewind_status(p jsonb default '{}') returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('opens_at', opens_at, 'closes_at', closes_at, 'open', voting_open(), 'published', published, 'member_weight', member_weight,
    'awards', (select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'needs', needs, 'places', places) order by sort) from awards)) from settings $$;

-- Nobody but our server gets in: not visitors, and not anyone holding the public key.
do $$ declare t text; begin
  foreach t in array array['settings','awards','films','film_people','member_gmails','people','sessions','ratings','picks','reviews','hits'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t);
  end loop;
  foreach t in array array['under_limit','join_rewind','whoami','my_votes','save_ratings','save_ballot','save_review','film_reviews','match_films','forget_me','my_wrap','count_votes','published_results','rewind_status'] loop
    execute format('revoke all on function %I(jsonb) from public, anon, authenticated', t);
    execute format('grant execute on function %I(jsonb) to service_role', t);
  end loop;
  revoke all on function stop(text, text), voting_open(), gmail_key(text), only_while_open() from public, anon, authenticated;
  grant execute on function stop(text, text), voting_open(), gmail_key(text), only_while_open() to service_role;
end $$;
