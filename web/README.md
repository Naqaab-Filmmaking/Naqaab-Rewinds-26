# The site's own code

| File | Holds |
|---|---|
| `page.html` | The frame of the page, with places for the styles, the script and the films |
| `styles.css` | How it looks, on phones first and then on wider screens |
| `app.js` | How it works. Its headings follow the page: search, people, sentences, sorting and filtering, cards, the list, one film, filters, wiring |
| `vote.js` | Everything that needs the server: signing in, the guide, swiping, stars, My Rewind, awards, reviews, Letterboxd, the wrap and You. It is put into `app.js` at the line `/*VOTE*/`. Without the server the site is a plain list of films. The Letterboxd zip is opened in the browser, and only films from this year are sent. `near()` finds films that are spelled another way there (Angam or Ankam): the same sound is ticked, a merely close title is only suggested |
| `guess.js` | Which films someone probably watched, see below. Put in at `/*GUESS*/` |
| `swirl.js` | The endless spiral of about 250 posters on the wrap page and in the guide, drawn by the graphics card. Put in at `/*SWIRL*/` |
| `opening.js`, `opening.json` | The opening. The letters, the film scenes and their places are in the JSON file |
| `assets/` | Pictures and the heading font for the opening and the guide. `python pipeline/opening.py` makes the pictures, and `python pipeline/wall.py` makes the posters behind the sign-in and at the top of the films page (`own/`) and the sheet of 196 small posters for the spiral (`wall.webp`, `wall-s.webp` for phones, `wall.json`) |

After a change, run `python pipeline/build.py`. It puts the code and the data into `site/index.html`, and copies `assets/`. No framework and no other build tool is needed.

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

## The opening

Film scenes fly out of the dark and gather inside the letters, "naqaab's" is written above, the letters turn plain like a title card, and the camera goes through the I into the site.

| Visit | What plays |
|---|---|
| First on a device | All of it, about 8 seconds. A tap makes it faster, and there is a Skip button |
| Later ones, reloading, or a link to a film | Nothing. The name in the corner is drawn once |
| A device set to less motion, or without WebGL | A still title card |

`http://localhost:8027/?intro` always plays all of it. The times are in `T` at the top of `opening.js`. The next screen starts behind the still title, a second before the camera moves, so the browser has nothing left to prepare during the zoom. For other films, change the list in `pipeline/opening.py` and run it, then build.

## Rating films

| Where | How |
|---|---|
| Phone, "Swipe" | One poster at a time. Tap the stars, or pull the card to the left for "Not seen". Pulling it to the right asks for the stars |
| Phone, "All films" | Search, filters, the rows and the whole list |
| Laptop | One film at the top and the next five beside it, without an end. Below it the rows and the list. Keys: 1 to 5, left for not seen, right for next, Backspace for undo |

**Time to change your mind.** After the last tap a film stays for 2.6 seconds (`REST` in `vote.js`), and the Next button shows how much is left. Another tap on the stars starts the wait again, writing a review stops it, and Next skips it. Undo brings back up to 30 films. The rows and the list wait in the same way, so nothing moves under a finger.

**A rated film is gone from the films page.** It goes to **My Rewind**. Searching for it finds it too.

**My Rewind is a bookshelf.** There is one shelf for every rating, and each rating has its own name (`SAYS` in `vote.js`), from "All time favourite" to "Walked out". The films stand with their backs to the front. A tap pulls one out, a second tap opens it. Under the shelf are its stars and its review, and with other stars it walks over to its new shelf. At the end are films they may have watched too.

**Levels.** The number of films watched leads to the next name in `LEVELS`: Opening Show, Front Bench, First Day First Show, Silver Jubilee and so on. A new level is shown once, on the whole screen for five seconds, and any touch or key closes it. "Not seen" stays just as easy to press as the stars, and nothing is taken away for a break: stars for films nobody watched would spoil the vote.

**The wrap page.** In the spiral the films they rated are in colour and all others are grey. A tap on a film opens it, and with stars it turns to colour. What is in the wrap is not said anywhere.

"Not seen" is kept on the device only (`rewind-unseen`), and so is the choice between Swipe and All films (`rewind-view`).

## Films they probably watched

`guess.js` works out which films someone most likely watched. It is plain sums in their own browser, no AI service.

1. **A chance for every film.** It starts from how many people in India looked the film up on Wikipedia this year (`pipeline/views.py`). Once ten people have voted, `/api/seen` tells how many voters watched each film, and those real numbers take over.
2. **How close two films are.** They are close when they share a language, a kind (28 of them, found by `taste/guess.py`), a star, director or composer, or are in each other's list of similar films.
3. **Every answer counts, all of them together.** A film they watched lifts the films close to it, "Not seen" lowers them. The sums are a Gaussian process with yes and no answers. Not having seen one very big film says little, and having seen a little known one says a lot.
4. **It notices when it is wrong.** When more misses come in a row than it expected, it turns away from what was just turned down and tries something else.
5. **It does not explain itself.** A film comes without a reason. Only after the stars there may be a small true fact, such as "Your 3rd film with Akshay Kumar this year".

It gives the film they are asked about, the rows (after three answers) and the order "For you".

**How good it is.** Tried on invented people who were not used for tuning, against the version before it. The numbers are how many of their films had come up:

| Questions | 15 | 30 | 50 |
|---|---|---|---|
| Written by hand, 144 films: before | 30 | 56 | 94 |
| now | 36 | 69 | 100 |
| Made by a script, 620 films: before | 73 | 126 | 183 |
| now | 70 | 141 | 182 |

Its limit: the sums say what is likely, not what is true, and invented people are not students. The real test starts with the first votes.

## How the site stays fast

- `site/index.html` holds the whole list. Only the cards near the screen exist, but the scrollbar covers every film.
- The first eight cards are written into the HTML, so they show before any script runs.
- Everything else comes in small files when it is asked for: `site/film/` (credits, our synopses and stills from the trailers for the banner, 25 films a file), `site/who/` (people), `site/names/` (people in the search box), `site/sense/` (what everyday words mean) and `site/alike/` (similar films). `site/watch.js` holds the starting numbers for the films they probably watched.
- Posters use Wikipedia's 250-pixel copy when there is one, about a third of the size of the original. If a copy fails, or Wikipedia is slow to send it, the original loads instead.
- Each card starts in colours taken from its own poster.
- Search uses an index of every word in titles, original titles, directors, languages, countries and genres. It allows for typing slips and for the different ways Indian titles are spelled in English.

- If the voting service does not answer, the page asks again, then shows the plain list and keeps asking behind it.

## Where the pictures go

A film's pictures are never listed under the film. They are used in the shape a place needs:

- **Rows.** Now and then a card is wide: as high as a poster and twice as broad (`sug`).
- **Banner.** The pictures take turns (`turns`): on the films page stills from that film's trailer, on My Rewind the person's best films, and before voting opens the best-known ones. It rests while a window is open, when the page is scrolled down or in another tab, and for people who asked their device for less motion or less data. Trailer stills need a fast connection.
- **My Rewind.** The film that is pulled out of a shelf opens to its wide picture (`view`).

## After a refresh

The page keeps what it last showed on the device (`remember` and `resume` in `vote.js`): the person, their stars, the film in front, the ones coming up, the rows and how far down they were. It draws that at once, then asks the server, and draws again only when something is different. So a slow server, or none, takes nothing away. Signing out clears it, in every open tab. The 120 best-known films have a still and a poster in `assets/own/`, and about 300 more a still, because the other site can take five seconds for one picture.

`pipeline/build.py` also writes into the page which scripts belong to it, by their fingerprints (`guard`). Any other script is never run. A new outside address for the page to read from has to be added there.

`python pipeline/icon.py "path to NQ Logo Transparent White.png"` makes the picture on the browser tab.

## The admin panel

`admin/` is a page of its own at `/admin`, with its own styles and script. It is not copied into `site/`, because everything there is open to everybody: `../server/panel.js` hands it out, and only to browsers of admins. Everyone else gets `404.html`, the same page as for any address that does not exist. Film corrections made there reach the public page through `corrected()` in `app.js`. How it is locked is in `../server/README.md`.

## Rules this site keeps

- Phones first. Everything that can be tapped is at least 44 pixels high.
- One list of all films, with English one tap away.
- No release dates, sources, scores or group names in view.
- No long dashes in any text.
- No dates of the vote, and nothing about what is inside the wrap.
- Posters and photos are linked, not copied. The scenes in the opening and the guide, the wall behind the sign-in and the sheet of posters for the spiral are the exception: they are small copies, so nothing stutters. The right picture or none.
- Every row of films that goes sideways is handled by `rails()` in `app.js`: a finger swipes it, and with a mouse there are arrows at the ends and the row can be dragged. Call it after making a new row, and add the row to `RAILS`.
- The page asks `/api/status` and `/api/me` while it is still loading (the small script in the head of `page.html`). An answer that takes over 12 seconds counts as lost, and the page asks again.
