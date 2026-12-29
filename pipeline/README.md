# From the internet to the site

`python update.py` in the main folder runs these scripts in the right order. Only `build.py` is worth running on its own, after a change in `web/`.

| Step | Script | What it does |
|---|---|---|
| 1. Films | `fetch_lists.py`, `fetch_category.py`, `fetch_extra.py`, `fetch_infobox.py`, `fetch_wikidata.py` | Which films there are, with dates, languages and Wikipedia posters |
| 2. Posters | `fetch_posters.py`, `colors.py` | Posters Wikipedia does not have, and each poster's colours |
| 2b. Pictures | `pictures.py` | Up to nine stills from the trailers of the best-known films, without black frames, repeats or title cards where it can tell. On Windows it also reads the words in them (`words.ps1`) and keeps up to three clean ones per film, without titles, logos or subtitles, for the banner. Run `python pipeline/pictures.py 2500` now and then, then `python pipeline/wall.py` |
| 3. Stories | `fetch_texts.py` | What each film is about |
| 4. Credits | `fetch_credits.py` | Who made each film and plays in it, and who those people are |
| 5. People | `credits.py` | One entry per person, however many sources name them |
| 6. Similar films | `../taste/model.py` | See [taste](../taste/README.md) |
| 7. Build | `build.py`, with `people.py` | Writes `data/movies.db` and everything in `site/` |

Helpers: `net.py` keeps to each service's limit, `lists.py` and `wikitext.py` read Wikipedia pages, `makers.py` reads photographers' names.

The start of each script says what it reads and writes. What has been fetched stays in `data/cache/`, so an interrupted run carries on where it stopped.

## Where everything comes from

| What | Source |
|---|---|
| Films | English Wikipedia's lists and category of 2026 films, and Wikidata |
| Posters | The film's Wikipedia article, else Metahub, the picture server of Stremio's film catalogue, else the film's page on moviebuff.com or sacnilk.com. A poster counts only if title, year and director agree |
| Credits | Those lists, the film catalogue, Wikidata, and the film's Wikipedia articles in every language. For what they leave out: moviebuff.com and, for smaller Indian films, sacnilk.com. Then what was read by hand on cinematoday.jp (Japanese films), mydramalist.com (Korean, Chinese and Philippine films), festival pages and in articles (`by-hand/details.json`) |
| People | Name, short description and photo from Wikidata and Wikimedia Commons, with the photographer and licence |
| Synopses | Our own where there is one. Otherwise the site asks the film catalogue, then English Wikipedia, at the moment a film is opened |

Pages are read only where a site's `robots.txt` allows it, and with a pause between requests.

## How people are matched

One person gets one page, however many sources name them and however they spell the name.

1. **Inside one film,** the same or nearly the same name in two sources is one person. This is how a link, a Wikidata entry and a catalogue number come together.
2. **Between films,** the Wikidata entry or the catalogue number decides, then the person's page on moviebuff.com.
3. **By name alone** only where nobody has a number, and only if the films share a language or country and no second person fits.

When in doubt, two pages are kept instead of one wrong page. `python tests/people.py` measures how often the matching goes wrong. For example, it hides the numbers of 1,500 people known from several films and checks who is found again.

To join or separate people by hand, see `one_person`, `two_people` and `names.json` in [by-hand](../by-hand/README.md).
