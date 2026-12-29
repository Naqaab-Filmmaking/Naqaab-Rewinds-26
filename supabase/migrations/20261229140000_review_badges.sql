-- Reviews by Naqaab members also say their position, for the badge: Workcomm, Mancomm or the board post.
create or replace function film_reviews(p jsonb) returns jsonb language sql stable set search_path = public as $$
  with x as (
    select r.id, q.name, q.college, q.member, (select max(e.position) from member_emails e where e.member = q.member_id) "position", f.id face, r.body, s.stars, r.at, (select count(*) from review_likes l where l.review = r.id) likes, count(*) over () total
    from reviews r join people q on q.id = r.person left join faces f on f.person = r.person left join ratings s on s.person = r.person and s.film = r.film
    where r.film = p->>'film' and not r.hidden),
  shown as (
    select row_number() over (order by case when p->>'sort' = 'top' then likes end desc nulls last, at desc, id) n, x.* from x
    order by n limit 20 offset 20 * coalesce((p->>'page')::int, 0))
  select jsonb_build_object('reviews', coalesce(jsonb_agg(to_jsonb(shown) - 'n' - 'total' order by n), '[]'),
    'total', (select count(*) from x), 'more', coalesce(max(n) < max(total), false)) from shown $$;
