# The site's own code

| File | Holds |
|---|---|
| `page.html` | The frame of the page, with places for the styles, the script and the films |
| `styles.css` | How it looks, on phones first and then on wider screens |
| `app.js` | How it works. Its headings follow the page: search, people, sentences, sorting and filtering, cards, the list, one film, filters, wiring |

After a change, run `python pipeline/build.py`. It puts these three files and the data into `site/index.html`. No framework and no other build tool is needed.

## What the search box understands

Titles and names, also with spelling mistakes, and whole sentences. Every part has to fit the same film.

| Typed | Finds |
|---|---|
| `music by Anirudh`, `directed by Nolan starring Matt Damon` | Films where that person did that job |
| `Tamil thriller Anirudh`, `Zendaya Tom Holland` | Films that fit all of it |
| `composer of Peddi`, `Ramayana cast` | The people |
| `Malayalam actresses`, `horror directors` | The best-known people who do that |
| `movies like Drishyam 3` | Similar films |
| `heist`, `scary`, `films about lawyers` | Films about it, also when the title does not say so |

Everyday words and what they stand for are in `EVERYDAY` in `taste/sense.py` (then run `python update.py taste`). Nicknames such as SRK, and names such as Kollywood, are in `NICK` and `ALIAS` in `web/app.js`. `python tests/search.py` checks the answers against the database.

## How the site stays fast

- `site/index.html` holds the whole list. Only the cards near the screen exist, but the scrollbar covers every film.
- The first eight cards are written into the HTML, so they show before any script runs.
- Everything else comes in small files when it is asked for: `site/film/` (credits and our synopses, 25 films a file), `site/who/` (people), `site/names/` (people in the search box), `site/sense/` (what everyday words mean) and `site/alike/` (similar films).
- Posters use Wikipedia's 250-pixel copy when there is one, about a third of the size of the original. If a copy fails, or Wikipedia is slow to send it, the original loads instead.
- Each card starts in colours taken from its own poster.
- Search uses an index of every word in titles, original titles, directors, languages, countries and genres. It allows for typing slips and for the different ways Indian titles are spelled in English.

## Rules this site keeps

- Phones first. Everything that can be tapped is at least 44 pixels high.
- One list of all films, with English one tap away.
- No release dates, sources, scores or group names in view.
- No long dashes in any text.
- Posters and photos are linked, not copied. The right picture or none.
