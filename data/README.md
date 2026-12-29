# The database, and everything fetched

Nothing here is edited by hand: an update writes it again.

| File | Holds |
|---|---|
| `movies.db` | The database, described below |
| `addresses.json` | The address of every film, for good. Votes are saved under it, so never delete this file |
| `credits.json` | Films and people after matching |
| `taste.json`, `taste.npz`, `sense.json` | What `taste/` worked out: similar films, the coordinates of every film, the meaning of words |
| `cache/` | Everything fetched so far. Deleting it costs a full refresh of several hours |

## The database

Open it with any SQLite program, such as DB Browser for SQLite.

| Table | Holds |
|---|---|
| `movies` | One row per film: title, release date, `first_shown` (an earlier premiere, if any), status, poster and links, with the IMDb, Wikidata and TMDB numbers (`tmdb_id` is the one Letterboxd uses) |
| `movie_languages`, `movie_countries`, `movie_genres`, `movie_sources` | One row per film and value |
| `people` | One row per person: name, other spellings, a short description, photo with photographer and licence, Wikidata and catalogue numbers |
| `credits` | Who did what in which film: actor (with character), director, screenplay, writer, story, music |
| `movie_pictures` | Links to stills from the trailers, in the order the film window shows them |
| `synopses` | The synopsis, or where the site gets it from |
| `movie_taste`, `movie_themes`, `movie_groups`, `taste_groups`, `similar_movies` | The similar-films model |
| `movie_search`, `people_search` | Full-text indexes |

Four views join these tables, ready to read: `all_movies`, `film_credits` (one line per film), `filmographies` (one line per person and film) and `similar_titles`.

```sql
-- Everything A. R. Rahman did in 2026
SELECT title, role, release_date FROM filmographies WHERE name = 'A. R. Rahman' ORDER BY release_date;

-- Who made a film
SELECT * FROM film_credits WHERE title = 'Project Hail Mary';

-- Tamil films released in October
SELECT title, release_date, director FROM all_movies
WHERE languages LIKE '%Tamil%' AND release_date LIKE '2026-10%' ORDER BY release_date;

-- Films like Project Hail Mary, and why
SELECT similar_title, likeness, because FROM similar_titles WHERE title = 'Project Hail Mary' ORDER BY place;
```

## What is in `cache/`

| From | Files |
|---|---|
| Wikipedia's film lists and category | `lists/`, `category.json`, `linked.json`, `infobox.json` |
| Wikipedias in other languages | `foreign.json`, `foreign_checked.json`, `articles/` |
| Wikidata | the files starting with `wd_`, `people.json`, `links.json`, `tmdb_people.json` |
| The film catalogue | `posters.json`, `poster_images.json`, `texts.json`, `credits.json` |
| Other sources of stories and credits | `plots.json`, `sources.json`, `india.json`, `moviebuff.json` |
| Pictures | `colors.json` (poster colours), `photos.json` (photographers and licences) |
| Wikipedia's most-read articles in India, every third day of 2026 | `views.json`, from `pipeline/views.py` |
| Notes between the steps | `report.json` (all films as last built), `need_infobox.json` |
