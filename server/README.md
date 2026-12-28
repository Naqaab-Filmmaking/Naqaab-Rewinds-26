# Sign-in, ratings, ballots, reviews and results

The film pages stay plain files. Only this part needs a database.

| Where | What |
|---|---|
| `../supabase/migrations/` | The database, with every rule of the vote: one person per email, voting only between the two dates, counting only afterwards |
| `app.js` | Every address under `/api`: who may call it and what it accepts |
| `colleges.js` | The college list. The first one, MIT Manipal, is the only one asked for year and branch |
| `letterboxd.js` | Reads someone's public Letterboxd feed by username |
| `films.js`, `seed.js` | The film list for the vote, from `../data/movies.db` |
| `admin.js` | What the team runs: dates, members, counting, publishing |
| `local.js`, `dev.js` | The same database and site on your own computer |
| `../api/[action].js` | Where Vercel starts all this |

## Try it on this computer

Once: `npm install`. Then `npm run dev` and open http://localhost:8027. Voting is always open there, and nothing leaves the computer. `npm test` goes through the whole vote in about 15 seconds.

## Put it live

1. In Supabase, make a new project in **Mumbai** (not the Naqaab website's one). Its region can't be changed later.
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
| `POST /api/join` | `{name, email, college, otherCollege?, year?, branch?, twinOk?}`. Joins, or signs in again when the email is known and the name and college match (`back: true`) |
| `POST /api/signout` | Signs out on this device |
| `POST /api/twin` | `{ok: true}`: may their Theatre Twin see their name? |
| `POST /api/ratings` | `{ratings: {"film-address": 4.5}}`, up to 300 at once; 0 takes one back |
| `POST /api/ballot` | `{picks: [{award, place?, film, name?}]}`, the whole ballot each time |
| `POST /api/review` | `{film, body}`; an empty body deletes it |
| `GET /api/reviews?film=` | The reviews of one film |
| `POST /api/letterboxd` | `{username}`, or `{films: [{title, year, stars}]}` from an export. Answers with the matches and saves nothing |
| `GET /api/wrap` | Their movie wrap and Theatre Twin |
| `POST /api/forget` | Deletes them and everything they gave, while voting is open |
| `GET /api/results` | The results, once published. With titles, posters and the prize reviews, so the Naqaab website needs only this one |

An error always comes as `{error: "words for the visitor"}`.

## Who gets in

- An email is a Gmail (`@gmail.com`) or a learner ID (`@learner.manipal.edu`). Dots and capitals in a Gmail make no difference: it is still one person.
- No code is sent, so an email isn't proof of who someone is. To get back in on another device they enter the same name and college too, and can try 10 times in 10 minutes.
- The member list is a CSV with one person per line, their Naqaab ID first and any of their emails after it. Both emails lead to the same account, so a member has one ballot. Send the list again whenever it changes: people who already joined are marked too.

## How votes are counted

- **Ballot.** A top 3 gives 3, 2 and 1 points, any other award 1. A Naqaab member's ballot counts `member_weight` times (1.5). Ties go to the one with more first places, then more voters, then the place is shared.
- **Star ratings.** Everyone counts the same. A film needs `least_ratings` (5). Ten average ratings are added to each film before comparing, so a handful of friends can't lift one to the top.
- **Hidden Gem.** The best of the films rated by at most a tenth of the voters. **Most Divisive** has the widest spread of stars.
- No AI anywhere. The same votes always give the same result.

`awards` and `settings` in the database hold the awards, the dates and these numbers, so changing them needs no code.
