# Sign-in, ratings, ballots, reviews and results

The film pages stay plain files. Only this part needs a database.

| Where | What |
|---|---|
| `../supabase/schema.sql` | The database, with every rule of the vote: one person per Gmail, voting only between the two dates, counting only afterwards |
| `app.js` | Every address under `/api`: who may call it and what it accepts |
| `colleges.js` | The college list. The first one, MIT Manipal, is the only one asked for year and branch |
| `letterboxd.js` | Reads someone's public Letterboxd feed by username |
| `films.js` | The film list for the vote, from `../data/movies.db` |
| `admin.js` | What the team runs: dates, members, counting, publishing |
| `local.js`, `dev.js` | The same database and site on your own computer |
| `../api/[action].js` | Where Vercel starts all this |

## Try it on this computer

Once: `npm install`. Then `npm run dev` and open http://localhost:8027. Voting is always open there, and nothing leaves the computer. `npm test` goes through the whole vote in about 15 seconds.

## Put it live

1. In Supabase, make a new project in **Mumbai** (not the Naqaab website's one).
2. SQL Editor: paste all of `supabase/schema.sql` and run it.
3. Copy `.env.example` to `.env.local` and fill in the address and the secret key. That file never goes into git.
4. `npm run admin films`, then `npm run admin members <file with the Gmails>`, then `npm run admin status`.
5. In Vercel, import this repository and add the same two values under Environment Variables.

Send the film list again after a change to the films: a film's address never changes, so votes stay with the right film.

## What the site can ask

| Address | Does |
|---|---|
| `GET /api/status` | Dates, awards, colleges and years |
| `GET /api/me` | Who is signed in, with their ratings, ballot and reviews |
| `POST /api/join` | `{name, gmail, college, otherCollege?, year?, branch?, twinOk?}` |
| `POST /api/ratings` | `{ratings: {"film-address": 4.5}}`, up to 300 at once; 0 takes one back |
| `POST /api/ballot` | `{picks: [{award, place?, film, name?}]}`, the whole ballot each time |
| `POST /api/review` | `{film, body}`; an empty body deletes it |
| `GET /api/reviews?film=` | The reviews of one film |
| `POST /api/letterboxd` | `{username}`, or `{films: [{title, year, stars}]}` from an export. Answers with the matches and saves nothing |
| `GET /api/wrap` | Their movie wrap and Theatre Twin |
| `POST /api/forget` | Deletes them and everything they gave, while voting is open |
| `GET /api/results` | The results, once published. The Naqaab website reads this one |

An error always comes as `{error: "words for the visitor"}`.

## How votes are counted

- **Ballot.** A top 3 gives 3, 2 and 1 points, any other award 1. A Naqaab member's ballot counts `member_weight` times (1.5). Ties go to the one with more first places, then more voters, then the place is shared.
- **Star ratings.** Everyone counts the same. A film needs `least_ratings` (5). Ten average ratings are added to each film before comparing, so a handful of friends can't lift one to the top.
- **Hidden Gem.** The best of the films rated by at most a tenth of the voters. **Most Divisive** has the widest spread of stars.
- No AI anywhere. The same votes always give the same result.

`awards` and `settings` in the database hold the awards, the dates and these numbers, so changing them needs no code.
