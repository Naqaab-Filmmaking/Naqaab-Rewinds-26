// What the team runs on this computer. It needs .env.local, and works on the live database.
//
//   npm run admin status                    dates, and how many people, ballots, ratings and reviews
//   npm run admin films                     send the film list (run again after a change to the films)
//   npm run admin members <file>            the member list, from a CSV: one person per line, with their Naqaab ID and position first (server/members.py makes it). Replaces the old list
//   npm run admin dates <opens> <closes>    such as 2026-12-31T00:00+05:30 2027-01-04T00:00+05:30
//   npm run admin first-years               MIT first years, saved to .private/first-years.csv
//   npm run admin people                    everyone who joined, with college, year and branch, saved to .private/people.csv
//   npm run admin reviews                   every review with the college, year and branch of the writer, saved to .private/reviews.csv
//   npm run admin reports                   reviews that people reported, the most reported first
//   npm run admin hide <review>             take a review off the site (the ID is in reports and reviews.csv)
//   npm run admin show <review>             put it back
//   npm run admin keep <review>             nothing wrong with it: drops it from the reports
//   npm run admin remove-face <review>      take away the profile picture of whoever wrote it
//   npm run admin no-pin <email>            takes away the PIN of somebody who forgot it. Make sure it is really them
//   npm run admin superadmin <Naqaab ID> <name>   makes the one superadmin of the admin panel and prints a link to choose a password. Run it again for a new link
//   npm run admin prize <review> <1-3>      give a review a prize; shown with the results
//   npm run admin count                     count the votes, once voting has closed, and show the winners
//   npm run admin publish                   let everyone see the results. This makes them final
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { rpc } from "./db.js";
import { readMembers } from "./members.js";
import { readFilms } from "./films.js";

const ROOT = path.resolve(import.meta.dirname, ".."), PRIVATE = path.join(ROOT, ".private");
try { process.loadEnvFile(path.join(ROOT, ".env.local")); } catch { /* said below */ }
const { SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: KEY } = process.env;
if (!URL_ || !KEY) { console.error("Fill in .env.local first (see .env.example)."); process.exit(1); }

async function table(query, method = "GET", body, prefer) {
  const res = await fetch(`${URL_}/rest/v1/${query}`, { method, headers: { apikey: KEY, "Content-Type": "application/json", ...(prefer && { Prefer: prefer }) }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${query.split("?")[0]}: ${res.status} ${await res.text()}`);
  return { rows: method === "GET" ? await res.json() : null, total: Number(res.headers.get("content-range")?.split("/")[1]) };
}
async function all(query) { const rows = []; for (let n = 0; ; n += 1000) { const { rows: r } = await table(`${query}&limit=1000&offset=${n}`); rows.push(...r); if (r.length < 1000) return rows; } }
async function send(name, rows, keys) {
  for (let n = 0; n < rows.length; n += 2000) { await table(`${name}?on_conflict=${keys}`, "POST", rows.slice(n, n + 2000), "resolution=merge-duplicates,return=minimal"); process.stdout.write(`\r${name}: ${Math.min(n + 2000, rows.length)} of ${rows.length}`); }
  console.log();
}
/** A cell that starts like a formula gets a ' in front, so a spreadsheet never runs what a visitor typed. */
const cell = (v) => { const s = String(v ?? "").replace(/^(?=[=+\-@\t\r])/, "'"); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
async function csv(name, head, rows) {
  await mkdir(PRIVATE, { recursive: true });
  await writeFile(path.join(PRIVATE, name), "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"));
  console.log(`${rows.length} saved to .private/${name}. It holds personal details: don't share it or put it in git.`);
}

const [job, ...rest] = process.argv.slice(2);
async function judge(verdict) { await rpc("judge_review", { review: rest[0], verdict }); console.log("Done. The site shows it within a minute or two."); }
const JOBS = {
  async status() {
    const s = await rpc("rewind_status"), ist = (t) => new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    console.log(`Opens ${ist(s.opens_at)}, closes ${ist(s.closes_at)}. ${s.open ? "Voting is open." : "Voting is not open."} Results ${s.published ? "are" : "are not"} public.`);
    for (const t of ["films", "member_emails", "people", "ratings", "picks", "reviews"]) console.log(`${t}: ${(await table(`${t}?select=*&limit=1`, "GET", undefined, "count=exact")).total}`);
  },
  async films() { const { films, people } = readFilms(); await send("films", films, "slug"); await send("film_people", people, "film,job,name"); console.log(`${(await rpc("apply_film_fixes")).films} films keep the corrections made in the admin panel.`); },
  async superadmin() {
    const again = rest.at(-1) === "replace", name = rest.slice(1, again ? -1 : undefined).join(" "), code = randomBytes(32).toString("base64url"); if (!name) throw new Error("Give the Naqaab ID and the name: npm run admin superadmin NQ0001 Asha");
    const r = await rpc("make_superadmin", { member: rest[0], name, replace: again, invite: createHash("sha256").update(code).digest("hex") });
    console.log(`${r.name} is the superadmin. This link works once, for 48 hours. Open it on the site and choose a password. Don't show it to anyone:\n\n  https://rewinds.naqaab.live/admin#welcome=${code}\n`);
  },
  async members() {
    const r = await rpc("set_members", { members: readMembers(await readFile(rest[0], "utf8")) });
    console.log(`${r.members} members with ${r.emails} emails. ${r.joined} of them have joined.`);
    if (r.joined_twice) console.log(`${r.joined_twice} joined a second time with their other email before this list was sent. Only their first account counts as a member.`);
  },
  async prize() { await rpc("set_prize", { review: rest[0], prize: Number(rest[1]) }); console.log("Saved."); },
  async reports() {
    const list = await rpc("open_reports");
    // A visitor wrote these words, so no control characters reach the terminal.
    for (const r of list) console.log(`${r.id}  ${r.reports} × ${r.reasons}\n  ${r.film}, by ${r.name}: ${r.body}`.replace(/[^\P{Cc}\n]/gu, ""), "\n");
    console.log(list.length ? `${list.length} to look at.` : "Nothing is reported.");
  },
  async dates() {
    const [opens_at, closes_at] = rest.map((d) => { if (!/(?:Z|[+-]\d\d:\d\d)$/.test(d) || isNaN(new Date(d))) throw new Error(`Give the time zone too: ${d}`); return new Date(d).toISOString(); });
    if (!closes_at) throw new Error("Give both dates.");
    await table("settings?only_row=is.true", "PATCH", { opens_at, closes_at }); await JOBS.status();
  },
  async "first-years"() { const r = await all("people?year=eq.1st%20year&select=name,email,branch,joined_at,member&order=id"); await csv("first-years.csv", ["Name", "Email", "Branch", "Joined", "Already a member"], r.map((p) => [p.name, p.email, p.branch, p.joined_at, p.member ? "yes" : ""])); },
  async people() { const r = await all("people?select=name,email,college,mahe,year,branch,member,joined_at,ratings!ratings_person_fkey(count),reviews!reviews_person_fkey(count)&order=id"); await csv("people.csv", ["Name", "Email", "College", "MAHE", "Year", "Branch", "Naqaab member", "Joined", "Films rated", "Reviews"], r.map((p) => [p.name, p.email, p.college, p.mahe ? "yes" : "", p.year, p.branch, p.member ? "yes" : "", p.joined_at, p.ratings[0].count, p.reviews[0].count])); },
  async reviews() { const r = await all("reviews?select=id,film,body,hidden,prize,people!reviews_person_fkey(name,college,mahe,year,branch),review_likes(count)&order=film,id"); await csv("reviews.csv", ["ID", "Film", "Name", "College", "MAHE", "Year", "Branch", "Review", "Likes", "Hidden", "Prize"], r.map((x) => [x.id, x.film, x.people.name, x.people.college, x.people.mahe ? "yes" : "", x.people.year, x.people.branch, x.body, x.review_likes[0].count, x.hidden ? "yes" : "", x.prize])); },
  async "remove-face"() { await rpc("remove_face", { review: rest[0] }); console.log("Done. The picture is gone. Browsers that already showed it may keep it for a day."); },
  async "no-pin"() { console.log((await rpc("clear_pin", { email: rest[0] ?? "" })).cleared ? "Done. They can sign in without a PIN now." : "Nobody with that email has a PIN."); },
  hide: () => judge("hide"), show: () => judge("show"), keep: () => judge("keep"),
  async count() {
    const r = await rpc("count_votes");
    for (const [award, list] of Object.entries(r.ballot)) for (const p of list.filter((x) => x.place <= (award === "top" ? 3 : 1))) console.log(`${award} ${p.place}: ${p.name ? `${p.name}, ` : ""}${p.film} (${p.points} points, ${p.voters} voters)`);
    console.log(JSON.stringify({ languages: r.languages, hidden_gem: r.hidden_gem, most_divisive: r.most_divisive, totals: r.totals }, null, 1));
  },
  async publish() {
    const { rows: [s] } = await table("settings?select=results");
    if (!s.results) throw new Error("Count first: npm run admin count");
    await table("settings?only_row=is.true", "PATCH", { published: true }); console.log("The results are public.");
  },
};
if (!Object.hasOwn(JOBS, job ?? "")) { console.log("Jobs:", Object.keys(JOBS).join(", ")); process.exit(1); }
await JOBS[job]().catch((e) => { console.error(e.message); process.exitCode = 1; });
