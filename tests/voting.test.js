// npm test: the vote from the first page to the results, on a real Postgres inside Node. Nothing leaves this computer.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { handle } from "../server/app.js";
import { COLLEGES } from "../server/colleges.js";
import { readFilms } from "../server/films.js";
import { readFeed } from "../server/letterboxd.js";
import { fillLocal, migrate, openLocal } from "../server/local.js";

let db, films, people;
const HOST = "http://localhost";
async function call(path, { cookie, body, headers } = {}) {
  const res = await handle(new Request(`${HOST}/api/${path}`, body === undefined ? { headers: { ...(cookie && { cookie }) } } : { method: "POST", headers: { "Content-Type": "application/json", ...(cookie && { cookie }), ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, cookie: res.headers.get("set-cookie")?.split(";")[0], set: res.headers.get("set-cookie"), ...(await res.json()) };
}
let n = 0;
const form = (more) => ({ name: "Test Person", email: `person${++n}@gmail.com`, college: "kmc-manipal", ...more });
const join = async (more) => { const r = await call("join", { body: form(more) }); assert.equal(r.status, 200, r.error); return r.cookie; };
const when = (opens, closes) => db.query(`update settings set opens_at = now() + interval '${opens}', closes_at = now() + interval '${closes}'`);
const open = () => when("-1 day", "1 day"), close = () => when("-2 days", "-1 second");
const NOLAN = "the-odyssey", MARY = "project-hail-mary", MICHAEL = "michael", DRISHYAM = "drishyam-3";

before(async () => {
  ({ films, people } = readFilms());
  db = await openLocal();
  await fillLocal(db, { films, people });
  await db.query("insert into member_emails values ('naqaabmember@gmail.com', 'NQ0001'), ('naqaab.mitmpl2025@learner.manipal.edu', 'NQ0001')");
  await open();
});

test("the real film list loads, and every address belongs to one film", async () => {
  const { rows: [r] } = await db.query("select (select count(*) from films)::int films, (select count(*) from film_people)::int people");
  assert.deepEqual(r, { films: films.length, people: people.length });
  assert.ok(films.length > 5000);
  const director = people.filter((p) => p.film === NOLAN && p.job === "director").map((p) => p.name);
  assert.deepEqual(director, ["Christopher Nolan"]);
});

test("starting again keeps every vote", async () => {
  const cookie = await join(); await call("ratings", { cookie, body: { ratings: { [MARY]: 4 } } });
  await migrate(db);
  assert.deepEqual((await call("me", { cookie })).ratings, { [MARY]: 4 });
});

test("the first page asks for what it needs", async () => {
  for (const bad of [{ name: "A" }, ...["someone@yahoo.com", "someone@manipal.edu", "some..one@gmail.com", ".someone@gmail.com", "someone.@gmail.com", "some_one@gmail.com", "short@gmail.com", `${"a".repeat(31)}@gmail.com`, "someone@gmail.con", "someone@gmail.com.evil.com", "someone@learner.manipal.com", "some one@gmail.com", "someone", "@gmail.com", "a@b@gmail.com", "", null, 5, ["someone@gmail.com"]].map((email) => ({ email })), { email: "some.one2025@learner.manipal.edu", college: "other", otherCollege: "NITK Surathkal" }, { college: "nowhere" }, { college: "other", otherCollege: " " }, { college: "mit-manipal" }, { college: "mit-manipal", year: "1st year" }, { college: "mit-manipal", year: "9th year", branch: "CSE" }])
    assert.equal((await call("join", { body: form(bad) })).status, 400, JSON.stringify(bad));
  const cookie = await join({ college: "mit-manipal", year: "1st year", branch: "CSE" }), { person } = await call("me", { cookie });
  assert.equal(person.college, COLLEGES[0].name); assert.equal(person.mahe, true); assert.equal(person.id, undefined);
  const { rows: [p] } = await db.query("select year, branch from people where branch = 'CSE'"); assert.deepEqual(p, { year: "1st year", branch: "CSE" });
  const other = (await call("me", { cookie: await join({ college: "other", otherCollege: "NITK Surathkal", year: "1st year" }) })).person;
  assert.equal(other.mahe, false); assert.equal(other.college, "NITK Surathkal");
});

test("a Gmail or a learner ID gets you in", async () => {
  for (const email of ["Some.Body@gmail.com", "some.body.2025@learner.manipal.edu", "SOME.MITMPL2024@Learner.Manipal.edu ", "240905.cse@learner.manipal.edu"]) await join({ email });
});

test("one email is one person, however it is typed; the same details get you back in", async () => {
  const cookie = await join({ email: "Some.One@gmail.com", name: "Asha  Rao" }); await call("ratings", { cookie, body: { ratings: { [MARY]: 4 } } });
  for (const email of ["someone@gmail.com", "s.o.m.e.o.n.e+rewind@gmail.com", "SOMEONE@googlemail.com"]) {
    const r = await call("join", { body: form({ email, name: "asha rao " }) }); assert.equal(r.status, 200, r.error); assert.equal(r.back, true);
    assert.deepEqual((await call("me", { cookie: r.cookie })).ratings, { [MARY]: 4 });
  }
  for (const wrong of [{ name: "Someone Else" }, { name: "Asha Rao", college: "misha-manipal" }]) {
    const r = await call("join", { body: form({ email: "someone@gmail.com", ...wrong }) }); assert.equal(r.status, 409); assert.equal(r.cookie, undefined);
  }
  const taps = await Promise.all([1, 2, 3].map(() => call("join", { body: form({ email: "double.tap@gmail.com" }) }))); assert.deepEqual(taps.map((r) => r.status), [200, 200, 200]);
  assert.equal((await db.query("select 1 from people where email_key = 'doubletap@gmail.com'")).rows.length, 1);
});

test("nobody can keep guessing the name behind an email", async () => {
  await join({ email: "guess.me@gmail.com" });
  const tries = []; for (let i = 0; i < 12; i++) tries.push((await call("join", { body: form({ email: "guess.me@gmail.com", name: `Guess ${i}` }) })).status);
  assert.equal(tries[0], 409); assert.equal(tries.at(-1), 429);
});

test("signing out ends it on that phone only", async () => {
  const one = await join({ email: "two.phones@gmail.com" }), two = await join({ email: "two.phones@gmail.com" });
  assert.equal((await call("signout", { cookie: one, body: {} })).out, true);
  assert.equal((await call("me", { cookie: one })).person, null); assert.equal((await call("me", { cookie: two })).person.name, "Test Person");
});

test("the cookie can't be read by scripts and is stored only as a fingerprint", async () => {
  const r = await call("join", { body: form() }); assert.match(r.set, /HttpOnly; SameSite=Lax/);
  assert.equal((await db.query("select 1 from sessions where hash = $1", [r.cookie.split("=")[1]])).rows.length, 0);
  assert.equal((await call("me", { cookie: "rewind=" + "a".repeat(43) })).person, null);
  assert.equal((await call("ratings", { body: { ratings: { [MARY]: 5 } } })).status, 401);
});

test("members are recognised by either email, as one person; nobody can claim it themselves", async () => {
  const cookie = await join({ email: "naqaab.member@gmail.com" }); assert.equal((await call("me", { cookie })).person.member, true);
  await call("ratings", { cookie, body: { ratings: { [MARY]: 5 } } });
  const other = await call("join", { body: form({ email: "naqaab.mitmpl2025@learner.manipal.edu" }) });
  assert.equal(other.back, true); assert.deepEqual((await call("me", { cookie: other.cookie })).ratings, { [MARY]: 5 });
  assert.equal((await call("join", { body: form({ email: "naqaab.mitmpl2025@learner.manipal.edu", name: "Someone Else" }) })).status, 409);
  assert.equal((await call("me", { cookie: await join({ member: true, member_id: "NQ0001" }) })).person.member, false);
});

test("a member list sent late still counts, once for each member", async () => {
  const first = await join({ email: "late.member@gmail.com" }), second = await join({ email: "late.member2024@learner.manipal.edu" });
  const list = [["NQ0001", "naqaab.member@gmail.com"], ["NQ0001", "naqaab.mitmpl2025@learner.manipal.edu"], ["NQ0002", "late.member@gmail.com"], ["NQ0002", "late.member2024@learner.manipal.edu"]].map(([member, email]) => ({ member, email }));
  const send = async (members) => (await db.query("select set_members($1::jsonb) r", [JSON.stringify({ members })])).rows[0].r;
  assert.deepEqual(await send(list), { members: 2, emails: 4, joined: 2, joined_twice: 1 });
  assert.equal((await call("me", { cookie: first })).person.member, true); assert.equal((await call("me", { cookie: second })).person.member, false);
  await send(list.slice(0, 2)); assert.equal((await call("me", { cookie: first })).person.member, false, "taken off the list");
  await assert.rejects(send([]), /empty/);
});

test("ratings: saved, changed, taken back; bad ones refused whole", async () => {
  const cookie = await join(), rate = (ratings) => call("ratings", { cookie, body: { ratings } });
  assert.equal((await rate({ [MARY]: 4.5, [MICHAEL]: 0.5 })).rated, 2);
  assert.equal((await rate({ [MARY]: 5, [MICHAEL]: 0 })).rated, 1);
  for (const bad of [5.5, -1, 4.2, "5", null, NaN]) assert.equal((await rate({ [MARY]: bad })).status, 400);
  assert.equal((await rate({ [MICHAEL]: 3, "no-such-film": 3 })).status, 400);
  const undated = films.find((f) => !f.out_on).slug; assert.equal((await rate({ [undated]: 3 })).status, 400);
  await db.query("update films set out_on = (now() at time zone 'Asia/Kolkata')::date + 1 where slug = $1", [DRISHYAM]); assert.equal((await rate({ [DRISHYAM]: 3 })).status, 400);
  await db.query("update films set out_on = (now() at time zone 'Asia/Kolkata')::date where slug = $1", [DRISHYAM]); assert.equal((await rate({ [DRISHYAM]: 3 })).status, 200);
  assert.deepEqual((await call("me", { cookie })).ratings, { [MARY]: 5, [DRISHYAM]: 3 });
});

test("the ballot: people must have done that job in that film, and no film twice in a top 3", async () => {
  const cookie = await join(), vote = (picks) => call("ballot", { cookie, body: { picks } });
  const good = [{ award: "top", place: 1, film: NOLAN }, { award: "top", place: 2, film: MARY }, { award: "actor", film: NOLAN, name: "Matt Damon" }, { award: "director", film: NOLAN, name: "Christopher Nolan" }];
  assert.equal((await vote(good)).saved, 4);
  for (const bad of [[{ award: "actor", film: MARY, name: "Matt Damon" }], [{ award: "director", film: NOLAN, name: "Matt Damon" }], [{ award: "top", place: 4, film: MARY }], [{ award: "top", place: 1, film: MARY }, { award: "top", place: 2, film: MARY }], [{ award: "top", place: 1, film: MARY, name: "x" }], [{ award: "best-hair", film: MARY }], [{ award: "top", place: 1, film: "nope" }], "x"])
    assert.equal((await vote(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call("me", { cookie })).picks.length, 4, "a refused ballot must leave the old one");
  assert.equal((await vote([good[0]])).saved, 1); assert.equal((await vote([])).saved, 0);
});

test("reviews: MAHE only, plain text, and hidden ones disappear", async () => {
  const cookie = await join(), body = "A <b>lovely</b> film about friendship.", outsider = await join({ college: "other", otherCollege: "Elsewhere" });
  assert.equal((await call("review", { cookie: outsider, body: { film: MARY, body } })).status, 403);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "Nice" } })).status, 400);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "x".repeat(1501) } })).status, 400);
  assert.equal((await call("review", { cookie, body: { film: MARY, body } })).saved, true);
  const [r] = (await call(`reviews?film=${MARY}`)).reviews; assert.equal(r.body, body); assert.equal(r.email, undefined);
  await db.query("update reviews set hidden = true where film = $1", [MARY]); assert.deepEqual((await call(`reviews?film=${MARY}`)).reviews, []);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "" } })).saved, false);
});

test("Letterboxd: half stars, 2026 only, and same-name films left to the person", async () => {
  const id = films.find((f) => f.slug === NOLAN).tmdb_id;
  const item = (title, year, tmdb, stars) => `<item><letterboxd:filmTitle>${title}</letterboxd:filmTitle><letterboxd:filmYear>${year}</letterboxd:filmYear>${stars ? `<letterboxd:memberRating>${stars}</letterboxd:memberRating>` : ""}<tmdb:movieId>${tmdb}</tmdb:movieId></item>`;
  const feed = readFeed(`<rss>${item("The Odyssey", 2026, id, "4.5")}${item("Tom &amp; Jerry", 1992, 5, "3.0")}${item("Unrated", 2026, 6)}</rss>`);
  assert.deepEqual(feed.map((f) => [f.title, f.stars]), [["The Odyssey", 4.5], ["Tom & Jerry", 3]]);
  const cookie = await join(), find = async (list) => (await call("letterboxd", { cookie, body: { films: list } })).films;
  assert.deepEqual(await find([{ title: "project hail mary", year: 2026, stars: 5 }, { title: "Project Hail Mary", year: 2021, stars: 1 }, { title: "The Odyssey", year: 2026, stars: 4 }, { title: "Michael", year: 2026, stars: 99 }]), { [MARY]: 5 });
  assert.deepEqual((await db.query("select match_films($1::jsonb) r", [JSON.stringify({ films: feed })])).rows[0].r, { [NOLAN]: 4.5 });
  assert.deepEqual((await call("me", { cookie })).ratings, {}, "importing alone saves nothing");
  assert.equal((await call("letterboxd", { cookie, body: { username: "../../etc" } })).status, 400);
});

test("other websites, huge and broken requests are refused", async () => {
  const cookie = await join(), body = { ratings: { [MARY]: 5 } };
  for (const origin of ["https://evil.example", "null"]) assert.equal((await call("ratings", { cookie, body, headers: { origin } })).status, 403);
  assert.equal((await call("ratings", { cookie, body, headers: { origin: HOST } })).status, 200);
  assert.equal((await call("ratings", { cookie, body, headers: { "Content-Type": "text/plain" } })).status, 400);
  assert.equal((await call("ratings", { cookie, body: "{" })).status, 400);
  assert.equal((await call("ratings", { cookie, body: `"${"x".repeat(200_001)}"` })).status, 413);
  assert.equal((await call("toString")).status, 404); assert.equal((await call("count_votes", { body: {} })).status, 404);
  const many = await Promise.all(Array.from({ length: 125 }, () => call("ratings", { cookie, body }))); assert.ok(many.some((r) => r.status === 429));
});

test("visitors' keys can't touch the tables or the functions", async () => {
  for (const role of ["anon", "authenticated"]) for (const sql of ["select * from people", "insert into member_emails values ('x', 'y')", "select count_votes('{}')", "select whoami('{}')", "select voting_open()", "select set_members('{}')", "select set_prize('{}')", "select sign_out('{}')"]) {
    await db.exec(`set role ${role}`); await assert.rejects(db.query(sql), /permission denied/, `${role}: ${sql}`); await db.exec("reset role");
  }
});

test("someone can take everything back while voting is open", async () => {
  const cookie = await join({ email: "goodbye@gmail.com" }); await call("ratings", { cookie, body: { ratings: { [MARY]: 2 } } });
  assert.equal((await call("forget", { cookie, body: {} })).gone, true); assert.equal((await call("me", { cookie })).person, null);
  assert.equal((await db.query("select 1 from people where email_key = 'goodbye@gmail.com'")).rows.length, 0);
});

test("the whole vote: wrap, twin, closing time, counting by hand-checked numbers, results", async () => {
  await db.exec("delete from people");
  const six = [NOLAN, MARY, MICHAEL, DRISHYAM, "toy-story-5", "obsession"], stars = (list) => Object.fromEntries(six.map((f, i) => [f, list[i]]));
  const voter = async (more, list, picks) => { const cookie = await join(more); await call("ratings", { cookie, body: { ratings: stars(list) } }); const r = await call("ballot", { cookie, body: { picks } }); assert.equal(r.status, 200, r.error); return cookie; };
  const top = (...f) => f.map((film, i) => ({ award: "top", place: i + 1, film }));
  const a = await voter({ name: "Asha", twinOk: true, email: "naqaabmember@gmail.com" }, [5, 4, 3, 2, 1, 4.5], top(NOLAN, MARY));   // a member: 4.5 and 3
  const b = await voter({ name: "Bala", twinOk: true }, [5, 4, 3, 2, 1, 4], top(MARY, NOLAN));                                    // 3 and 2
  await voter({ name: "Chitra" }, [1, 4, 5, 5, 5, 1], top(MARY, MICHAEL));                                                          // 3 and 2
  await voter({ name: "Dev" }, [1, 4, 5, 5, 5, 1], top(MICHAEL)); await voter({ name: "Esha" }, [1, 4, 5, 5, 5, 1], []);
  const wrap = await call("wrap", { cookie: a });
  assert.equal(wrap.films, 6); assert.equal(wrap.average, 3.3); assert.equal(wrap.top[0], NOLAN); assert.equal(wrap.hot_take, undefined, "others' ratings stay secret while voting is open");
  assert.deepEqual([wrap.twin.name, wrap.twin.shared, wrap.twin.likeness], ["Bala", 6, 98]);
  assert.equal((await call("twin", { cookie: b, body: { ok: false } })).twin_ok, false); assert.equal((await call("twin", { cookie: b, body: { ok: "no" } })).status, 400); assert.equal((await call("wrap", { cookie: a })).twin.name, undefined);
  assert.equal((await call("review", { cookie: a, body: { film: NOLAN, body: "The best three hours of my year." } })).saved, true);
  const early = await db.query("select count_votes('{}')").catch((e) => e.message); assert.match(early, /Counting starts/);
  assert.equal((await call("results")).status, 404);

  await close();
  for (const [path, body] of [["ratings", { ratings: { [MARY]: 1 } }], ["ballot", { picks: [] }], ["review", { film: MARY, body: "Too late for this one, sadly." }], ["join", form()]]) assert.equal((await call(path, { cookie: b, body })).status, 403, path);
  for (const sql of ["delete from ratings", "update ratings set stars = 5", "update picks set place = 1", "insert into picks select person, 'rewind', 1, film, '' from picks limit 1", "delete from people"]) await assert.rejects(db.query(sql), /Voting is not open/, sql);
  await db.query("update settings set least_ratings = 4");
  assert.deepEqual((await call("wrap", { cookie: a })).hot_take, { film: NOLAN, mine: 5, others: 2 });

  const { rows: [{ r }] } = await db.query("select count_votes('{}') r"), { rows: [{ r: again }] } = await db.query("select count_votes('{}') r");
  assert.deepEqual(r, again, "the same votes give the same result");
  assert.deepEqual(r.ballot.top.map((x) => [x.place, x.film, Number(x.points), x.voters]), [[1, MARY, 9, 3], [2, NOLAN, 6.5, 2], [3, MICHAEL, 5, 2]]);
  assert.deepEqual(r.totals, { people: 5, ballots: 4, ratings: 30, reviews: 1 });
  assert.equal((await call("results")).status, 404, "counted is not yet public");
  await db.query("update settings set published = true"); 
  const { rows: [asha] } = await db.query("select id from people where name = 'Asha'"); await db.query("select set_prize($1::jsonb)", [JSON.stringify({ person: asha.id, film: NOLAN, prize: 1 })]);
  const results = await call("results"); assert.equal(results.ballot.top[0].film, MARY);
  assert.deepEqual(results.reviews, [{ place: 1, name: "Asha", college: "Kasturba Medical College (KMC), Manipal", member: true, film: NOLAN, body: "The best three hours of my year." }]);
  assert.equal(results.films[MARY].title, "Project Hail Mary"); assert.match(results.films[NOLAN].poster, /^https:/); assert.equal(JSON.stringify(results).includes("@"), false, "no emails in public");
  const back = await call("join", { body: form({ email: "naqaabmember@gmail.com", name: "Asha" }) }); assert.equal(back.back, true, "people can still come back for their wrap");
  await assert.rejects(db.query("select count_votes('{}')"), /final/);
});
