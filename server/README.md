# Sign-in, ratings, ballots, reviews and results

The film pages stay plain files. Only this part needs a database.

| Where | What |
|---|---|
| `../supabase/migrations/` | The database, with every rule of the vote: one person per email, voting only between the two dates, counting only afterwards |
| `app.js` | Every address under `/api`: who may call it and what it accepts |
| `colleges.js` | The college list: the colleges of MAHE, then well-known ones in the rest of India. Visitors can type another one. The part in brackets and the city make the tag, such as VIT Chennai. The first, MIT Manipal, is the only one asked for year and branch |
| `letterboxd.js` | Reads someone's public Letterboxd feed by username |
| `members.js`, `members.py` | Reads the member list. `python server/members.py <spreadsheet>` makes it from the Naqaab Database, into `.private/`, which never goes into git |
| `films.js`, `seed.js` | The film list for the vote, from `../data/movies.db` |
| `panel.js` | Every address under `/api/admin`, for the admin panel. It also hands out the page itself, `../web/admin/`, to browsers of admins only |
| `admin.js` | What the team runs: dates, members, counting, publishing, and making the superadmin |
| `local.js`, `dev.js` | The same database and site on your own computer |
| `../api/[action].js`, `../api/admin/[action].js`, `../api/door.js` | Where Vercel starts all this |

## Try it on this computer

Once: `npm install`. Then `npm run dev` and open http://localhost:8027. Voting is always open there, and nothing leaves the computer. `npm test` goes through the whole vote and the admin panel in about half a minute.

For the admin panel on this computer, put `{"member": "NQ0001", "name": "Asha"}` into `.private/local-admin.json`. The next start writes the link to choose a password into `.private/local-admin-link.txt`.

## Put it live

1. The Supabase project (not the Naqaab website's one) is in **Mumbai** (`ap-south-1`). `vercel.json` runs the API there too (`bom1`), because one request asks the database several times. If the project ever moves, change `regions` with it.
2. `npx supabase login`, then `npx supabase link --project-ref <the project's ref>`.
3. `npm run seed`, then `npx supabase db push --remote --include-seed`. Without `--remote` it only looks for a database on this computer. This makes the tables and loads the films.
4. Copy `.env.example` to `.env.local` and fill in the address and the secret key. That file never goes into git. Then `npm run admin members <member list as CSV>` and `npm run admin status`.
5. In Vercel, import this repository and add the same two values under Environment Variables.

After a change to the films, send the list again with `npm run admin films`: a film's address never changes, so votes stay with the right film.

## What the site can ask

| Address | Does |
|---|---|
| `GET /api/status` | Dates, awards, colleges and years |
| `GET /api/me` | Who is signed in, with their ratings, ballot and reviews |
| `POST /api/join` | `{name, email, college, otherCollege?, year?, branch?, twinOk?}`. Joins, or signs in again when the email is known and the name and college match (`back: true`). Someone who set a PIN gets `{joined: false, pin: true}` first, and is let in when the same request comes again with `pin` |
| `POST /api/pin` | `{pin: "4821"}` sets or changes their PIN for new devices, an empty one takes it away |
| `POST /api/signout` | Signs out on this device |
| `POST /api/twin` | `{ok: true}`: may their Theatre Twin see their name? |
| `POST /api/face` | `{picture}`: their profile picture, a square JPEG in base64 that the page has already made small. Empty takes it away |
| `GET /api/face?id=` | That picture |
| `GET /api/seen` | How many voters watched each film, in steps of 5, for the suggestions |
| `POST /api/ratings` | `{ratings: {"film-address": 4.5}}`, up to 300 at once; 0 takes one back |
| `POST /api/ballot` | `{picks: [{award, place?, film, name?}]}`, the whole ballot each time |
| `POST /api/review` | `{film, body}`; an empty body deletes it |
| `GET /api/reviews?film=&sort=&page=` | One film's reviews, for anyone, signed in or not. `sort` is `top` (most liked) or `new`; 20 to a page |
| `POST /api/like` | `{review, on}`: like a review, or take it back |
| `POST /api/report` | `{review, reason}`: rude, spoiler, spam or other |
| `POST /api/letterboxd` | `{username}`, or `{films: [{title, year, stars}]}` from an export, with 0 stars for a film that was only marked as watched. Answers with the matches and saves nothing |
| `GET /api/wrap` | Their movie wrap and Theatre Twin |
| `POST /api/forget` | Deletes them and everything they gave, while voting is open |
| `GET /api/fixes` | What the team corrected on films since the pages were built |
| `GET /api/results` | The results, once published. With titles, posters and the prize reviews, so the Naqaab website needs only this one |

An error always comes as `{error: "words for the visitor"}`.

## Who gets in

- An email is a Gmail (`@gmail.com`) or a learner ID (`@learner.manipal.edu`). Dots and capitals in a Gmail make no difference: it is still one person.
- No code is sent, so an email isn't proof of who someone is. To get back in on another device they enter the same name and college too, and at MIT Manipal the year of study, and can try 10 times in 10 minutes. A shorter name counts (Asha for Asha Rao), another name, college or year doesn't, and the answer never says which one was wrong. With `back: true` ("I have been here before") nobody new is made: an email nobody joined with gets a 404, so someone who types their other email doesn't end up with a second, empty account. The branch isn't asked again. If someone can't remember what they entered, `npm run admin people` shows it.
- **An optional PIN.** Anyone can add four digits in their profile. Only then, and only after every other detail was right, a new device asks for it: ten tries a day. It is kept as a salted hash, and very easy ones (1111, 1234) are refused. Someone who forgot it changes it on a device where they are signed in, or the team takes it away with `npm run admin no-pin <email>`, after making sure it is really them.
- The member list is a CSV with one person per line: Naqaab ID, position and any of their emails. The position is a badge on their profile, on My Rewind and beside their reviews, where everyone sees it: Naqaab Workcomm, Naqaab Mancomm, or for the board what they do, such as Naqaab President. Both emails lead to the same account, so a member has one ballot. Send the list again whenever it changes: people who already joined are marked too.

## The admin panel

It is at `/admin`, and no page links to it. For everyone but the admins that address does not exist: they get the same "Nothing plays here" page as for any wrong address, and so does every request to `/api/admin`. There is one superadmin. Other admins can only be board members (any position but Workcom and Mancom), and only the superadmin adds or removes them.

1. **The first time.** `npm run admin superadmin <Naqaab ID> <name>` prints a link. It works once, for 48 hours, and is for choosing a password. Nobody else may see it. Run it again if the password is ever lost.
2. **Other admins.** On the Admins page: Make admin, then send them the link it shows. "New link" also ends their old password and signs them out.

| | Admin | Superadmin |
|---|---|---|
| See everything, save lists as CSV | yes | yes |
| Correct people, votes, films, reviews and members, give prizes, count | yes | yes |
| Correct the emails or position of an admin | no | yes |
| Add and remove admins, change dates and weights, publish or take back results | no | yes |

- **Who sees the page.** A browser gets a key (a cookie no script can read) when a good link is opened in it, and a new one at every sign-in. A key lasts 180 days. A browser that is signed in on the voting site with an admin's own account sees the page too. That only opens the door: the password is asked for all the same. Taking an admin away, a new link, or leaving the board ends their keys at once, and a changed password ends those of their other browsers. So on a new device an admin either signs in on the voting site with their PIN and goes to `/admin`, or needs a new link.
- **Nobody can take an admin's account.** Friends know an admin's name, email and college, and no code is sent. So that account can only be joined or opened in a browser with the admin's key, or with the PIN they set. An admin should join from the browser they opened their link in, and add a PIN.
- **What this is not.** The code is public on GitHub, so somebody can read there that an admin page exists. What keeps them out is the key and the password, not the secret address.
- **The lock.** An admin signs in with an email from the member list and their own password of 12 characters or more, kept as a salted hash. The voting site's own sign-in opens nothing here. A session ends after 12 hours, or 3 hours without use. Who leaves the board is out at once. The database checks the session and the role again for every single request.
- **The log.** Every change is written down in the same step: who, when, what it was before and after. Nobody can edit or empty it, and votes, deletions, dates and taking results back need a reason. When someone deletes their account, their details go from the log too.
- **Votes** can be corrected after voting has closed as well, but not while the results are public. After a correction the panel asks for a new count before it publishes. Results only ever come from the votes; there is nothing to type them into.
- **Films.** A corrected name takes its votes along. Corrections show on the site within a few minutes, stay when the film list is sent again, and can all be put back.
- **Members.** `npm run admin members` replaces the whole list, so put changes made in the panel into the CSV first (Save as CSV on that page shows them).

## Public reviews

Everyone can read them. They show the name, college, member tag, star rating and likes, never an email. Anyone signed in can write, like or report. `npm run admin reviews` and `npm run admin people` save the college, year and branch of each person for the team, so it can choose the prize winners among them. The page tells only MIT Manipal students about rewards. A report hides nothing by itself: `npm run admin reports` lists them, and the team hides or keeps each one. A picture shows next to the name if they added one; `npm run admin remove-face <review>` takes it away. Likes don't decide the prizes.

## How votes are counted

- **Ballot.** A top 3 gives 3, 2 and 1 points, any other award 1. A Naqaab member's ballot counts `member_weight` times (1.5). Ties go to the one with more first places, then more voters, then the place is shared.
- **Star ratings.** Everyone counts the same. A film needs `least_ratings` (5). Ten average ratings are added to each film before comparing, so a handful of friends can't lift one to the top.
- **Hidden Gem.** The best of the films rated by at most a tenth of the voters. **Most Divisive** has the widest spread of stars.
- No AI anywhere. The same votes always give the same result.

`awards` and `settings` in the database hold the awards, the dates and these numbers, so changing them needs no code.
