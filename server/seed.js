// npm run seed: writes supabase/seed.sql, the film list for the voting database, from data/movies.db.
// Safe to send again: films are updated in place, and no rating, ballot or review is touched.
import { writeFile } from "node:fs/promises";
import { readFilms } from "./films.js";

const { films, people } = readFilms();
const quoted = (v) => `'${JSON.stringify(v).replaceAll("'", "''")}'`;
const parts = (rows, size = 1000) => Array.from({ length: Math.ceil(rows.length / size) }, (_, n) => rows.slice(n * size, (n + 1) * size));
const sql = [
  "-- Made by `npm run seed`. Don't edit it: change the films instead.", "begin;",
  ...parts(films).map((r) => `insert into films select * from jsonb_populate_recordset(null::films, ${quoted(r)}::jsonb)
  on conflict (slug) do update set title = excluded.title, tmdb_id = excluded.tmdb_id, out_on = excluded.out_on, languages = excluded.languages, genres = excluded.genres, poster = excluded.poster;`),
  "delete from film_people;", // so a corrected name doesn't leave the old one behind
  ...parts(people, 5000).map((r) => `insert into film_people select * from jsonb_populate_recordset(null::film_people, ${quoted(r)}::jsonb);`),
  "commit;", "",
].join("\n");
await writeFile(new URL("../supabase/seed.sql", import.meta.url), sql);
console.log(`${films.length} films and ${people.length} names, ${(sql.length / 1e6).toFixed(1)} MB, in supabase/seed.sql`);
