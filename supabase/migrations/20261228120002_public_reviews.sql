-- Public reviews: likes, reports, and pages of 20, by most liked or newest.

alter table reviews add column id uuid not null unique default gen_random_uuid();   -- so a like never shows who wrote the review

create table review_likes (
  review uuid not null references reviews (id) on delete cascade, person uuid not null references people on delete cascade,
  primary key (review, person)
);
create index review_likes_person on review_likes (person);

create table review_reports (
  review uuid not null references reviews (id) on delete cascade, person uuid not null references people on delete cascade,
  reason text not null check (reason in ('rude', 'spoiler', 'spam', 'other')), at timestamptz not null default now(),
  checked boolean not null default false,   -- the team looked at it and kept the review
  primary key (review, person)
);
create index review_reports_person on review_reports (person);

-- The same for every reader, so it can be cached. p: film, sort ('top' or 'new'), page from 0.
create or replace function film_reviews(p jsonb) returns jsonb language sql stable set search_path = public as $$
  with x as (
    select r.id, q.name, q.college, q.member, r.body, s.stars, r.at, (select count(*) from review_likes l where l.review = r.id) likes, count(*) over () total
    from reviews r join people q on q.id = r.person left join ratings s on s.person = r.person and s.film = r.film
    where r.film = p->>'film' and not r.hidden),
  shown as (
    select row_number() over (order by case when p->>'sort' = 'top' then likes end desc nulls last, at desc, id) n, x.* from x
    order by n limit 20 offset 20 * coalesce((p->>'page')::int, 0))
  select jsonb_build_object('reviews', coalesce(jsonb_agg(to_jsonb(shown) - 'n' - 'total' order by n), '[]'),
    'total', (select count(*) from x), 'more', coalesce(max(n) < max(total), false)) from shown $$;

create or replace function my_votes(p jsonb) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ratings', coalesce((select jsonb_object_agg(film, stars) from ratings where person = (p->>'person')::uuid), '{}'),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('award', award, 'place', place, 'film', film, 'name', name) order by award, place) from picks where person = (p->>'person')::uuid), '[]'),
    'reviews', coalesce((select jsonb_object_agg(film, body) from reviews where person = (p->>'person')::uuid), '{}'),
    'review_ids', coalesce((select jsonb_object_agg(film, id) from reviews where person = (p->>'person')::uuid), '{}'),
    'liked', coalesce((select jsonb_agg(review order by review) from review_likes where person = (p->>'person')::uuid), '[]')) $$;

create function like_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; r reviews;
begin
  select * into r from reviews where id = (p->>'review')::uuid and not hidden;
  if not found then perform stop('invalid', 'This review is no longer here.'); end if;
  if r.person = who then perform stop('invalid', 'You can''t like your own review.'); end if;
  if (p->>'on')::boolean then insert into review_likes values (r.id, who) on conflict do nothing;
  else delete from review_likes where review = r.id and person = who; end if;
  return jsonb_build_object('likes', (select count(*) from review_likes where review = r.id));
end $$;

-- A report never hides a review by itself, or a few people together could silence anyone. The team decides.
create function report_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare who uuid := (p->>'person')::uuid; r reviews;
begin
  select * into r from reviews where id = (p->>'review')::uuid and not hidden;
  if not found then perform stop('invalid', 'This review is no longer here.'); end if;
  if r.person = who then perform stop('invalid', 'This is your own review. You can delete it instead.'); end if;
  insert into review_reports (review, person, reason) values (r.id, who, p->>'reason') on conflict do nothing;
  return '{"reported": true}';
end $$;

-- For the team: what is waiting to be looked at, the most reported first.
create function open_reports(p jsonb default '{}') returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.reports desc, x.id), '[]') from (
    select r.id, r.film, q.name, r.body, count(*) reports, string_agg(distinct t.reason, ', ') reasons
    from review_reports t join reviews r on r.id = t.review join people q on q.id = r.person where not t.checked and not r.hidden group by r.id, r.film, q.name, r.body) x $$;
-- verdict: 'hide', 'show' (undo a hide) or 'keep' (nothing wrong with it).
create function judge_review(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  if p->>'verdict' not in ('hide', 'show', 'keep') then perform stop('invalid', 'Say hide, show or keep.'); end if;
  update reviews set hidden = case p->>'verdict' when 'hide' then true when 'show' then false else hidden end where id = (p->>'review')::uuid;
  if not found then perform stop('invalid', 'There is no such review.'); end if;
  update review_reports set checked = true where review = (p->>'review')::uuid;
  return '{"saved": true}';
end $$;

create or replace function set_prize(p jsonb) returns jsonb language plpgsql set search_path = public as $$
begin
  update reviews set prize = null where prize = (p->>'prize')::int;
  update reviews set prize = (p->>'prize')::int where id = (p->>'review')::uuid and not hidden;
  if not found then perform stop('invalid', 'There is no such review, or it is hidden.'); end if;
  return '{"saved": true}';
end $$;

do $$ declare t text; begin
  foreach t in array array['review_likes', 'review_reports'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t);
  end loop;
  foreach t in array array['like_review', 'report_review', 'open_reports', 'judge_review'] loop
    execute format('revoke all on function %I(jsonb) from public, anon, authenticated', t);
    execute format('grant execute on function %I(jsonb) to service_role', t);
  end loop;
end $$;
