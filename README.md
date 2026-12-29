# Naqaab Rewinds'26

Every movie of 2026 in one place: what it is about, who made it, who plays in it, and a page for each of those people with all their films of the year.

## I want to...

| ... | Do this |
|---|---|
| See the site | Double-click `site/index.html`. Posters, photos and most synopses need an internet connection |
| Put it online | Upload everything inside `site/` to any web host. Turn on Brotli or gzip compression if the host does not do it already (most do) |
| Correct a film or a person | Edit a file in [by-hand](by-hand/README.md), then run `python update.py people` |
| Get new films and details | Run `python update.py` |
| Change how the site looks or works | Edit [web](web/README.md), then run `python pipeline/build.py` |
| Change which films count as similar | Edit [taste](taste/README.md), then run `python update.py taste` |
| Look something up in the database | Open `data/movies.db`. Tables and examples are in [data](data/README.md) |
| Check that all is well | Run the [tests](tests/README.md) |

## The folders

| Folder | Holds | Edit it? |
|---|---|---|
| `site/` | The finished site, and the only folder to host | No, every build writes it again |
| [`by-hand/`](by-hand/README.md) | Synopses, credits, spellings and corrections written by hand | **Yes.** Nothing can rebuild these files, so keep a copy |
| [`web/`](web/README.md) | The site's own code: page, styles, script | Yes |
| [`taste/`](taste/README.md) | Works out which films are alike and what a typed word means | Yes |
| [`pipeline/`](pipeline/README.md) | Fetches everything, matches the people, builds the database and the site | Only to change how it works |
| [`data/`](data/README.md) | The database, and everything fetched so far | No |
| [`tests/`](tests/README.md) | Checks of the finished site and database | Only with the code they check |
| [`server/`](server/README.md), `api/`, `supabase/` | Sign-in, ratings, ballots, reviews and results, with how to try it and put it live | Yes |
| `archive/` | The first list of films as an Excel file, from before the site. Nothing uses it | No |

How they work together:

```
the internet  ->  pipeline  ->  data  ->  pipeline  ->  site
                     ^           |           ^
                  by-hand      taste        web
```

## First time on a new computer

1. Install Python 3.12 or newer. The tests, and the colours of new posters, also need Microsoft Edge.
2. In this folder, run `pip install -r requirements.txt`.

To see the site as a host would serve it, run `python -m http.server 8026 --bind 127.0.0.1 --directory site` and open http://localhost:8026.

## The commands

Run them in this folder.

| Command | What it does |
|---|---|
| `python update.py` | Fetches what is new or missing, matches the people again, works out the similar films again and rebuilds the site |
| `python update.py people` | Fetches nothing. For after a change in `by-hand/`. Takes about 2 minutes |
| `python update.py taste` | Fetches nothing. For after a change in `taste/` |
| `python pipeline/build.py` | Fetches nothing. For after a change in `web/` |
| `python update.py gaps` | Asks again only about films that still miss a poster, date, cast or writer. Takes about 15 minutes |
| `python update.py --refresh` | Fetches everything again. Takes several hours, because Wikipedia allows 10 requests a minute |

If something goes wrong on the way, run the same command again. Everything fetched so far is kept.

## Rights

Film data comes from Wikipedia (CC BY-SA 4.0), Wikidata (CC0) and Stremio's film catalogue. Posters belong to their studios and photos to their photographers. Both are linked, not copied, and photographers are named on the site. Only the scenes in the opening, the sign-in and the guide and the sheet of posters for the spiral are small copies, in `web/assets`; they belong to their studios too. Texts read to find similar films stay in `data/cache` and are not on the site.
