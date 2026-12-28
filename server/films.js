// What the voting database needs to know about films, read from data/movies.db.
import { DatabaseSync } from "node:sqlite";

export function readFilms(file = new URL("../data/movies.db", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")) {
  const db = new DatabaseSync(decodeURIComponent(file), { readOnly: true });
  const group = (sql) => { const m = new Map(); for (const { id, v } of db.prepare(sql).iterate()) m.set(id, [...(m.get(id) ?? []), v]); return m; };
  const languages = group("SELECT movie_id id, language v FROM movie_languages"), genres = group("SELECT movie_id id, genre v FROM movie_genres");
  const films = [], slugs = new Map();
  for (const f of db.prepare("SELECT id, slug, title, tmdb_id, release_date, poster_url FROM movies").iterate()) {
    slugs.set(f.id, f.slug);
    // "2026" and "2026-10" count from their first day. A film without any date can't be rated.
    const out_on = f.release_date ? `${f.release_date}-01-01`.slice(0, 10) : null;
    films.push({ slug: f.slug, title: f.title, tmdb_id: f.tmdb_id, out_on, languages: languages.get(f.id) ?? [], genres: genres.get(f.id) ?? [], poster: f.poster_url });
  }
  const JOB = { actor: "actor", director: "director", screenplay: "writer", writer: "writer", story: "writer", music: "music" }, people = new Map();
  for (const c of db.prepare("SELECT c.movie_id, c.role, p.name FROM credits c JOIN people p ON p.id = c.person_id").iterate()) {
    const row = { film: slugs.get(c.movie_id), job: JOB[c.role], name: c.name };
    people.set(`${row.film}|${row.job}|${row.name}`, row);
  }
  db.close();
  return { films, people: [...people.values()] };
}
