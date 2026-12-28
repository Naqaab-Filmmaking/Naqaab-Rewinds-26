// A real Postgres that runs inside Node, with the same supabase/migrations as the live site. For tests and `npm run dev` only.
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { explain, use } from "./db.js";

export async function openLocal(folder) {
  const db = await PGlite.create(folder);
  await db.exec(`do $$ declare r text; begin foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end $$;`);
  await migrate(db);
  use(async (name, p) => {
    if (!/^[a-z_]+$/.test(name)) throw new Error(name);
    try { return (await db.query(`select ${name}($1::jsonb) as r`, [JSON.stringify(p)])).rows[0].r; } catch (e) { throw explain(e.message); }
  });
  return db;
}
export async function migrate(db) {
  const folder = new URL("../supabase/migrations/", import.meta.url);
  await db.exec("create schema if not exists local; create table if not exists local.migrations (name text primary key)");   // each file runs once, as on Supabase
  const done = new Set((await db.query("select name from local.migrations")).rows.map((r) => r.name));
  for (const f of (await readdir(folder)).sort().filter((f) => !done.has(f))) {
    await db.exec(await readFile(new URL(f, folder), "utf8")).catch((e) => { throw new Error(`${f}, letter ${e.position}: ${e.message}`); });
    await db.query("insert into local.migrations values ($1)", [f]);
  }
}
export async function fillLocal(db, { films, people }) {
  await db.query(`insert into films select * from jsonb_populate_recordset(null::films, $1::jsonb) on conflict (slug) do nothing`, [JSON.stringify(films)]);
  await db.query(`insert into film_people select * from jsonb_populate_recordset(null::film_people, $1::jsonb) on conflict do nothing`, [JSON.stringify(people)]);
}
