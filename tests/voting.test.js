// npm test: the vote from the first page to the results, on a real Postgres inside Node. Nothing leaves this computer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { handle } from "../server/app.js";
import { COLLEGES, shortName } from "../server/colleges.js";
import { readFilms } from "../server/films.js";
import { readMembers } from "../server/members.js";
import { readFeed } from "../server/letterboxd.js";
import { fillLocal, migrate, openLocal } from "../server/local.js";

let db, films, people;
const SQUARE = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDWooor5U9oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA/9k=", WIDE = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDWooor5U9oKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/2Q=="; // two tiny pictures
const HOST = "http://localhost";
async function call(path, { cookie, body, headers } = {}) {
  const res = await handle(new Request(`${HOST}/api/${path}`, body === undefined ? { headers: { ...(cookie && { cookie }) } } : { method: "POST", headers: { "Content-Type": "application/json", ...(cookie && { cookie }), ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, cookie: res.headers.get("set-cookie")?.split(";")[0], set: res.headers.get("set-cookie"), ...(await res.json()) };
}
let n = 0;
const form = (more) => ({ name: "Test Person", email: `person${++n}@gmail.com`, college: "msap-manipal", ...more });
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
  for (const bad of [{ name: "A" }, ...["someone@yahoo.com", "someone@manipal.edu", "some..one@gmail.com", ".someone@gmail.com", "someone.@gmail.com", "some_one@gmail.com", "short@gmail.com", `${"a".repeat(31)}@gmail.com`, "someone@gmail.con", "someone@gmail.com.evil.com", "someone@learner.manipal.com", "some one@gmail.com", "someone", "@gmail.com", "a@b@gmail.com", "", null, 5, ["someone@gmail.com"]].map((email) => ({ email })), { college: "nowhere" }, { college: "other", otherCollege: " " }, { college: "mit-manipal" }, { college: "mit-manipal", year: "1st year" }, { college: "mit-manipal", year: "9th year", branch: "CSE" }])
    assert.equal((await call("join", { body: form(bad) })).status, 400, JSON.stringify(bad));
  const cookie = await join({ college: "mit-manipal", year: "1st year", branch: "CSE" }), { person } = await call("me", { cookie });
  assert.equal(person.college, COLLEGES[0].name); assert.equal(person.mahe, true); assert.equal(person.id, undefined);
  const { rows: [p] } = await db.query("select year, branch from people where branch = 'CSE'"); assert.deepEqual(p, { year: "1st year", branch: "CSE" });
  const other = (await call("me", { cookie: await join({ college: "other", otherCollege: "Someplace College", year: "1st year" }) })).person;
  assert.equal(other.mahe, false); assert.equal(other.college, "Someplace College");
  // A MAHE college that is not on the list: the learner ID shows they belong.
  const mahe = (await call("me", { cookie: await join({ college: "other", otherCollege: "Manipal Centre for Humanities", email: "some.one2025@learner.manipal.edu" }) })).person;
  assert.equal(mahe.mahe, true); assert.equal(mahe.twin_ok, true, "sharing with a twin starts on");
  assert.equal((await call("me", { cookie: await join({ twinOk: false }) })).person.twin_ok, false);
  const list = (await call("status")).colleges, ids = new Set(list.map((c) => c.id)); assert.equal(list[0].id, "mit-manipal"); assert.equal(ids.size, list.length, "every college has its own id");
  for (const id of ["vit-chennai", "srm-kattankulathur", "bits-hyderabad", "iit-bombay", "nitk-surathkal", "kmc-manipal"]) assert.ok(ids.has(id), id);
  assert.ok(list.every((c) => c.name.length <= 100)); assert.equal(new Set(list.map((c) => shortName(c.name))).size, list.length, "every tag is different");
  // Typing a college that is on the list is the same as choosing it, and only MAHE colleges are marked as such.
  const vit = async (more) => (await call("me", { cookie: await join(more) })).person;
  for (const more of [{ college: "vit-chennai" }, { college: "other", otherCollege: "vit chennai" }]) { const p = await vit(more); assert.equal(p.college, "Vellore Institute of Technology (VIT), Chennai"); assert.equal(p.mahe, false); }
  assert.equal((await vit({ college: "kmc-manipal" })).mahe, true); assert.equal((await call("join", { body: form({ college: "nowhere" }) })).status, 400);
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

test("coming back: small differences are fine, and it never makes a second account", async () => {
  const cookie = await join({ email: "back.again@gmail.com", name: "Asha Raghavan Iyer", college: "mit-manipal", year: "1st year", branch: "CSE" }); await call("ratings", { cookie, body: { ratings: { [MARY]: 4 } } });
  const back = (more) => call("join", { body: { name: "Asha Raghavan Iyer", email: "backagain@gmail.com", college: "mit-manipal", year: "1st year", back: true, ...more } });
  for (const name of ["asha", "Asha R", "Iyer, Asha", "Asharaghavaniyer", "Asha Raghavan Iyer Menon"]) { const r = await back({ name }); assert.equal(r.status, 200, name); assert.equal(r.back, true); assert.deepEqual((await call("me", { cookie: r.cookie })).ratings, { [MARY]: 4 }); }
  for (const wrong of [{ name: "Asha Menon" }, { name: "A R" }, { college: "misha-manipal" }, { year: "2nd year" }]) { const r = await back(wrong); assert.equal(r.status, 409, JSON.stringify(wrong)); assert.equal(r.cookie, undefined); }
  await db.query("delete from hits");   // Enough tries for now, or the limit on guessing would answer.
  const people = async () => (await db.query("select count(*)::int n from people")).rows[0].n, before = await people(), other = await back({ email: "asha.mitmpl2025@learner.manipal.edu" });
  assert.equal(other.status, 404); assert.equal(other.cookie, undefined); assert.equal(await people(), before);
  assert.deepEqual((await db.query("select name, year, branch from people where email_key = 'backagain@gmail.com'")).rows, [{ name: "Asha Raghavan Iyer", year: "1st year", branch: "CSE" }], "what they said first stays");
  assert.equal((await back({ year: undefined })).status, 400); assert.equal((await call("join", { body: form({ email: "back.again@gmail.com", name: "Asha Raghavan Iyer", college: "mit-manipal", year: "4th year", branch: "CSE" }) })).status, 409, "the usual form checks the year too");
});

test("nobody can keep guessing the name behind an email", async () => {
  await join({ email: "guess.me@gmail.com" });
  const tries = []; for (let i = 0; i < 12; i++) tries.push((await call("join", { body: form({ email: "guess.me@gmail.com", name: `Guess ${i}` }) })).status);
  assert.equal(tries[0], 409); assert.equal(tries.at(-1), 429);
  // Dots and "+anything" lead to the same Gmail account, so they share its tries.
  await join({ email: "same.box@gmail.com" });
  const ways = ["samebox", "s.amebox", "sa.mebox", "sam.ebox", "same.box", "samebox+1", "samebox+2", "s.a.m.e.b.o.x+3"], more = [];
  for (let i = 0; i < 12; i++) more.push((await call("join", { body: form({ email: `${ways[i % 8]}@${i % 2 ? "gmail" : "googlemail"}.com`, name: `Guess ${i}` }) })).status);
  assert.equal(more[0], 409); assert.equal(more.at(-1), 429);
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

test("a sign-in ends after 30 days, on the server too", async () => {
  const cookie = await join({ email: "long.ago@gmail.com" }); assert.equal((await call("me", { cookie })).person.name, "Test Person");
  await db.query("update sessions set made_at = now() - interval '31 days' where person = (select id from people where email_key = 'longago@gmail.com')");
  assert.equal((await call("me", { cookie })).person, null); assert.equal((await call("review", { cookie, body: { film: MARY, body: "Twenty letters and a few more." } })).status, 401);
});

test("an optional PIN: asked only of those who set one, only after everything else was right", async () => {
  const who = { email: "with.pin@gmail.com", name: "Asha Pin" }, cookie = await join(who), enter = (more) => call("join", { body: form({ ...who, ...more }) }), kept = async () => (await db.query("select pin from people where email_key = 'withpin@gmail.com'")).rows[0].pin;
  assert.equal((await call("me", { cookie })).person.pin, false); assert.equal((await enter()).status, 200);
  for (const pin of ["123", "12345", "12a4", 4821, null, undefined, "1111", "1234", "9876", "\u0661\u0662\u0667\u0664"]) assert.equal((await call("pin", { cookie, body: { pin } })).status, 400, String(pin));
  assert.equal((await call("pin", { body: { pin: "4821" } })).status, 401); assert.equal(await kept(), null);
  await db.query("delete from hits");
  assert.equal((await call("pin", { cookie, body: { pin: "4821" } })).pin, true); assert.equal((await call("me", { cookie })).person.pin, true); assert.ok(!(await kept()).includes("4821"));
  const ask = await enter(); assert.equal(ask.pin, true); assert.equal(ask.joined, false); assert.equal(ask.cookie, undefined); assert.deepEqual(Object.keys(ask).filter((k) => ask[k] !== undefined && k !== "set"), ["status", "joined", "pin"]);
  const clash = await enter({ name: "Someone Else", pin: "4821" }); assert.equal(clash.status, 409); assert.equal(clash.pin, undefined, "wrong details never tell that there is a PIN");
  for (const pin of ["", "48210", 4821, null, ["4821"]]) { const r = await enter({ pin }); assert.equal(r.status, 400, JSON.stringify(pin)); assert.equal(r.cookie, undefined); }
  const forged = await enter({ proof: await kept() }); assert.equal(forged.joined, false); assert.equal(forged.cookie, undefined);
  const no = await enter({ pin: "4822" }); assert.equal(no.status, 403); assert.equal(no.cookie, undefined);
  await db.query("delete from hits where key like 'email:%'");
  const yes = await enter({ pin: "4821", back: true }); assert.equal(yes.status, 200); assert.equal((await call("me", { cookie: yes.cookie })).person.name, "Asha Pin");
  // Ten tries a day, however slowly somebody goes.
  const tries = []; for (let i = 0; i < 10; i++) { await db.query("delete from hits where key like 'email:%'"); tries.push((await enter({ pin: String(5000 + i) })).status); }
  assert.deepEqual([tries[0], tries.at(-1)], [403, 429]); await db.query("delete from hits where key like 'email:%'"); assert.equal((await enter({ pin: "4821" })).status, 429);
  await db.query("delete from hits"); assert.equal((await call("pin", { cookie, body: { pin: "" } })).pin, false); assert.equal((await enter()).status, 200); assert.equal((await enter()).joined, true);
  await call("pin", { cookie, body: { pin: "4821" } }); const clear = async (email) => (await db.query("select clear_pin($1) r", [{ email }])).rows[0].r.cleared;
  assert.equal(await clear("nobody.here@gmail.com"), 0); assert.equal(await clear("WithPin+x@gmail.com"), 1); assert.equal((await enter()).joined, true);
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

test("the member file gives everyone their position", async () => {
  const list = readMembers("Naqaab ID,Position,Email,Email\r\nNQ0007,Head of Screenwriting and Marketing,Seven.Up@gmail.com,seven.2024@learner.manipal.edu\r\nNQ0008,Workcom,eight.ate@gmail.com\r\nNQ0009,Mancom\r\n");
  assert.deepEqual(list.map((m) => [m.member, m.position, m.email]), [["NQ0007", "Head of Screenwriting and Marketing", "seven.up@gmail.com"], ["NQ0007", "Head of Screenwriting and Marketing", "seven.2024@learner.manipal.edu"], ["NQ0008", "Workcom", "eight.ate@gmail.com"]]);
  const before = (await db.query("select member, email_key as email from member_emails")).rows, send = (members) => db.query("select set_members($1::jsonb)", [JSON.stringify({ members })]);
  await send([...before, ...list]);
  assert.equal((await call("me", { cookie: await join({ email: "seven.2024@learner.manipal.edu" }) })).person.position, "Head of Screenwriting and Marketing");
  assert.equal((await call("me", { cookie: await join() })).person.position, null);
  const eight = await join({ email: "eight.ate@gmail.com" }), nobody = await join(); await call("review", { cookie: eight, body: { film: MICHAEL, body: "Every song made the whole hall sing along." } }); await call("review", { cookie: nobody, body: { film: MICHAEL, body: "A bit long, but the last part is worth it." } });
  const seen = (await call(`reviews?film=${MICHAEL}`)).reviews, by = (start) => seen.find((r) => r.body.startsWith(start));
  assert.equal(by("Every song").position, "Workcom", "a member's review carries the position"); assert.equal(by("A bit long").position, null); assert.ok(!("member_id" in by("Every song")));
  for (const cookie of [eight, nobody]) await call("forget", { cookie, body: {} });
  await send(before);
});

test("a profile picture: only a small square JPEG, shown beside reviews, gone with the account", async () => {
  const cookie = await join(), put = (picture) => call("face", { cookie, body: { picture } });
  for (const bad of [undefined, 5, "<svg/>", Buffer.from("not a picture ".repeat(20)).toString("base64"), WIDE, SQUARE.slice(0, 200), "A".repeat(90_000)]) assert.equal((await put(bad)).status, 400);
  assert.equal((await call("face", { body: { picture: SQUARE } })).status, 401);
  const { face } = await put(SQUARE); assert.equal((await call("me", { cookie })).person.face, face);
  const get = (id) => handle(new Request(`${HOST}/api/face?id=${id}`)), res = await get(face);
  assert.equal(res.headers.get("content-type"), "image/jpeg"); assert.equal(Buffer.from(await res.arrayBuffer()).toString("base64"), SQUARE);
  await call("review", { cookie, body: { film: MICHAEL, body: "The dancing alone is worth the ticket." } });
  const { id } = (await call(`reviews?film=${MICHAEL}`)).reviews.find((r) => r.face === face);
  const second = (await put(SQUARE)).face; assert.notEqual(second, face); assert.equal((await get(face)).status, 404, "the old address stops working");
  await db.query("select remove_face($1::jsonb)", [JSON.stringify({ review: id })]); assert.equal((await call("me", { cookie })).person.face, null);
  const third = (await put(SQUARE)).face; assert.equal((await put("")).face, null); assert.equal((await get(third)).status, 404);
  const last = (await put(SQUARE)).face; await call("forget", { cookie, body: {} }); assert.equal((await get(last)).status, 404);
  for (const id of ["", "x", "' or 1=1"]) assert.equal((await get(encodeURIComponent(id))).status, 404);
});

test("how many watched a film is told only in steps of 5, from 5 people up", async () => {
  const film = "supergirl", had = (await db.query("select count(*)::int n from ratings where film = $1", [film])).rows[0].n; assert.equal(had, 0);
  for (let i = 0; i < 4; i++) await call("ratings", { cookie: await join(), body: { ratings: { [film]: 3 } } });
  assert.equal((await call("seen")).films[film], undefined);
  for (let i = 0; i < 3; i++) await call("ratings", { cookie: await join(), body: { ratings: { [film]: 3 } } });
  const r = await call("seen"); assert.equal(r.films[film], 5); assert.equal(r.people % 5, 0);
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

test("reviews: from every college, plain text, and hidden ones disappear", async () => {
  const cookie = await join(), body = "A <b>lovely</b> film about friendship.", outsider = await join({ college: "other", otherCollege: "Elsewhere" });
  assert.equal((await call("review", { cookie: outsider, body: { film: MARY, body } })).saved, true); assert.equal((await call(`reviews?film=${MARY}`)).reviews[0].college, "Elsewhere");
  assert.equal((await call("review", { cookie: outsider, body: { film: MARY, body: "" } })).saved, false);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "Nice" } })).status, 400);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "x".repeat(1501) } })).status, 400);
  assert.equal((await call("review", { cookie, body: { film: MARY, body } })).saved, true);
  const [r] = (await call(`reviews?film=${MARY}`)).reviews; assert.equal(r.body, body); assert.equal(r.email, undefined);
  await db.query("update reviews set hidden = true where film = $1", [MARY]); assert.deepEqual((await call(`reviews?film=${MARY}`)).reviews, []);
  assert.equal((await call("review", { cookie, body: { film: MARY, body: "" } })).saved, false);
});

test("public reviews: anyone reads, signed-in people like and report, the team decides", async () => {
  const film = "obsession", write = async (name) => { const cookie = await join({ name }); assert.equal((await call("review", { cookie, body: { film, body: `This is what ${name} thought of it.` } })).status, 200); return cookie; };
  const list = (more = "") => call(`reviews?film=${film}${more}`), run = async (fn, p) => (await db.query(`select ${fn}($1::jsonb) r`, [JSON.stringify(p)])).rows[0].r;
  const writers = []; for (let i = 0; i < 23; i++) writers.push(await write(`Writer ${String(i).padStart(2, "0")}`));
  await db.query("alter table reviews disable trigger open_only"); await db.query("update reviews r set at = now() - interval '1 hour' + (substr(q.name, 8)::int * interval '1 minute') from people q where q.id = r.person and r.film = $1", [film]); await db.query("alter table reviews enable trigger open_only");

  const first = await list("&sort=new"), second = await list("&sort=new&page=1");   // no cookie: nobody is signed in
  assert.deepEqual([first.reviews.length, first.total, first.more, first.reviews[0].name], [20, 23, true, "Writer 22"]);
  assert.deepEqual([second.reviews.length, second.total, second.more, second.reviews.at(-1).name], [3, 23, false, "Writer 00"]);
  assert.equal(new Set([...first.reviews, ...second.reviews].map((r) => r.id)).size, 23);
  assert.deepEqual(Object.keys(first.reviews[0]).sort(), ["at", "body", "college", "face", "id", "likes", "member", "name", "position", "stars"], "nothing private is shown");
  assert.deepEqual([(await list("&page=9")).reviews, (await list("&page=9")).more, (await list("&page=9")).total], [[], false, 23]);
  for (const bad of ["&sort=worst", "&page=-1", "&page=x"]) assert.equal((await list(bad)).status, 400);

  const oldest = second.reviews.at(-1).id, reader = await join({ college: "other", otherCollege: "Elsewhere" }), like = (cookie, on = true, review = oldest) => call("like", { cookie, body: { review, on } });
  assert.equal((await like(undefined)).status, 401);
  assert.equal((await like(reader)).likes, 1); assert.equal((await like(reader)).likes, 1, "one like each"); assert.equal((await like(writers[1])).likes, 2);
  assert.equal((await like(writers[0])).status, 400, "not your own");
  assert.equal((await list()).reviews[0].id, oldest, "most liked first"); assert.equal((await list()).reviews[0].likes, 2); assert.equal((await list()).reviews[1].name, "Writer 22", "then the newest");
  assert.deepEqual((await call("me", { cookie: reader })).liked, [oldest]); assert.equal((await call("me", { cookie: writers[0] })).review_ids[film], oldest);
  assert.equal((await like(reader, false)).likes, 1); assert.equal((await like(reader, true, "00000000-0000-0000-0000-000000000000")).status, 400); assert.equal((await like(reader, true, "x")).status, 400);

  const report = (cookie, reason) => call("report", { cookie, body: { review: oldest, reason } });
  assert.equal((await report(undefined, "rude")).status, 401); assert.equal((await report(reader, "boring")).status, 400); assert.equal((await report(writers[0], "rude")).status, 400);
  await report(reader, "rude"); await report(reader, "spam"); await report(writers[2], "spoiler");
  assert.deepEqual((await run("open_reports", {})).map((r) => [r.id, r.reports, r.reasons]), [[oldest, 2, "rude, spoiler"]]);
  assert.equal((await list()).total, 23, "reports alone hide nothing");
  await run("judge_review", { review: oldest, verdict: "keep" }); assert.deepEqual(await run("open_reports", {}), []); assert.equal((await list()).total, 23);
  await run("judge_review", { review: oldest, verdict: "hide" }); assert.equal((await list()).total, 22); assert.equal((await like(reader)).status, 400);
  await call("review", { cookie: writers[0], body: { film, body: "Rewritten, but it stays hidden until the team shows it." } }); assert.equal((await list()).total, 22);
  await run("judge_review", { review: oldest, verdict: "show" }); assert.equal((await list()).total, 23);
  assert.equal((await call("review", { cookie: writers[0], body: { film, body: "" } })).saved, false); assert.equal((await db.query("select 1 from review_likes where review = $1", [oldest])).rows.length, 0);
});

test("Letterboxd: half stars, 2026 only, and same-name films left to the person", async () => {
  const id = films.find((f) => f.slug === NOLAN).tmdb_id;
  const item = (title, year, tmdb, stars) => `<item><letterboxd:filmTitle>${title}</letterboxd:filmTitle><letterboxd:filmYear>${year}</letterboxd:filmYear>${stars ? `<letterboxd:memberRating>${stars}</letterboxd:memberRating>` : ""}<tmdb:movieId>${tmdb}</tmdb:movieId></item>`;
  const feed = readFeed(`<rss>${item("The Odyssey", 2026, id, "4.5")}${item("Tom &amp; Jerry", 1992, 5, "3.0")}${item("Unrated", 2026, 6)}</rss>`);
  assert.deepEqual(feed.map((f) => [f.title, f.stars]), [["The Odyssey", 4.5], ["Tom & Jerry", 3]]);
  const cookie = await join(), find = async (list) => (await call("letterboxd", { cookie, body: { films: list } })).films;
  assert.deepEqual(await find([{ title: "project hail mary", year: 2026, stars: 5 }, { title: "Project Hail Mary", year: 2021, stars: 1 }, { title: "The Odyssey", year: 2026, stars: 4 }, { title: "Michael", year: 2026, stars: 99 }]), { [MARY]: 5 });
  assert.deepEqual(await find([{ title: "Michael", year: 2026, stars: 0 }]), { [MICHAEL]: 0 }, "watched, without stars");
  assert.deepEqual((await db.query("select match_films($1::jsonb) r", [JSON.stringify({ films: feed })])).rows[0].r, { [NOLAN]: 4.5 });
  assert.deepEqual((await call("me", { cookie })).ratings, {}, "importing alone saves nothing");
  assert.equal((await call("letterboxd", { cookie, body: { username: "../../etc" } })).status, 400);
});

test("the Letterboxd zip is opened by the page itself", async () => {
  const page = readFileSync(new URL("../web/vote.js", import.meta.url), "utf8"), cut = page.slice(page.indexOf("async function unzip("), page.indexOf("const DO = {"));
  const { unzip, logged } = new Function(`${cut}; return { unzip, logged };`)();
  // A small zip writer: [path, text] of every file, packed or stored.
  const zip = (files, how = 8) => {
    const parts = [], list = []; let at = 0;
    for (const [name, text] of files) {
      const n = Buffer.from(name), raw = Buffer.from(text), data = how ? deflateRawSync(raw) : raw, head = Buffer.alloc(30), row = Buffer.alloc(46);
      head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(how, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
      row.writeUInt32LE(0x02014b50, 0); row.writeUInt16LE(how, 10); row.writeUInt32LE(data.length, 20); row.writeUInt32LE(raw.length, 24); row.writeUInt16LE(n.length, 28); row.writeUInt32LE(at, 42);
      parts.push(head, n, data); list.push(row, n); at += 30 + n.length + data.length;
    }
    const dir = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
    return new File([Buffer.concat([...parts, dir, end])], "letterboxd.zip");
  };
  const top = "Date,Name,Year,Letterboxd URI", ratings = `${top},Rating\n2026-02-01,The Odyssey,2026,x,4.5\n2026-02-02,"One, ""Two""",2026,x,3\n2026-01-01,Heat,1995,x,5\n`, watched = `${top}\n2026-02-01,The Odyssey,2026,x\n2026-02-05,Obsession,2026,x\n`;
  const want = [["The Odyssey", 4.5], ['One, "Two"', 3], ["Obsession", 0]], got = async (f) => logged(await unzip(f)).films.map((x) => [x.title, x.stars]);
  const files = (dir) => [[`${dir}deleted/ratings.csv`, ratings.replace("4.5", "1")], [`${dir}profile.csv`, "Username\nx"], [`${dir}ratings.csv`, ratings], [`${dir}watched.csv`, watched]];
  assert.deepEqual(await got(zip(files(""))), want); assert.deepEqual(await got(zip(files("letterboxd-x/"), 0)), want, "packed again with a folder, and not compressed");
  const old = logged({ "ratings.csv": `${top},Rating\r\n2026-02-01,Heat,1995,x,5\r\n2026-02-01,Dune,2021,x,4\r\n` }); assert.deepEqual([old.films.length, old.read, old.last], [0, 2, 2021], "the page can say what was in a file without films of this year");
  assert.deepEqual(await got(new File(["\ufeff" + ratings], "ratings.csv")), want.slice(0, 2));
  await assert.rejects(got(zip([["notes.txt", "hi"]])), /not from Letterboxd/); await assert.rejects(got(new File([(await zip(files("")).arrayBuffer()).slice(0, 200)], "half.zip")), /broken/);
  await assert.rejects(got(new File(["hello"], "a.csv")), /Add the zip file/);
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
  for (const role of ["anon", "authenticated"]) for (const sql of ["select * from people", "insert into member_emails values ('x', 'y')", "select count_votes('{}')", "select whoami('{}')", "select voting_open()", "select set_members('{}')", "select set_prize('{}')", "select like_review('{}')", "select judge_review('{}')", "select open_reports('{}')", "select * from review_likes", "select * from review_reports", "select * from faces", "select save_face('{}')", "select face_picture('{}')", "select seen_counts('{}')", "select sign_out('{}')", "select save_pin('{}')", "select clear_pin('{}')", "select join_rewind('{}')"]) {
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
  const { rows: [asha] } = await db.query("select r.id from reviews r join people q on q.id = r.person where q.name = 'Asha'"); await db.query("select set_prize($1::jsonb)", [JSON.stringify({ review: asha.id, prize: 1 })]);
  const results = await call("results"); assert.equal(results.ballot.top[0].film, MARY);
  assert.deepEqual(results.reviews, [{ place: 1, name: "Asha", college: "Manipal School of Architecture and Planning (MSAP), Manipal", member: true, film: NOLAN, body: "The best three hours of my year." }]);
  assert.equal(results.films[MARY].title, "Project Hail Mary"); assert.match(results.films[NOLAN].poster, /^https:/); assert.equal(JSON.stringify(results).includes("@"), false, "no emails in public");
  const back = await call("join", { body: form({ email: "naqaabmember@gmail.com", name: "Asha" }) }); assert.equal(back.back, true, "people can still come back for their wrap");
  await assert.rejects(db.query("select count_votes('{}')"), /final/);
});

test("films from Letterboxd are found under other spellings, and never mixed up with their sequels", () => {
  const read = (f) => readFileSync(new URL(`../web/${f}`, import.meta.url), "utf8"), page = read("vote.js"), cut = page.slice(page.indexOf("const plain1 ="), page.indexOf("const DO = {"));
  const near = new Function(`${read("app.js").match(/^const fold = .*$/m)[0]}\n${cut}; return near;`)();
  const titles = ["Ankam Attahasam", "Jana Nayagan", "Karuppu", "Scream 7", "Vaazha II: Biopic of a Billion Bros", "The Paradise", "Toxic", "King", "Peddi", "Spider-Man: Brand New Day"];
  const look = (t) => { const r = near(t, titles.map((x, i) => [i, x])); return r && [titles[r[0]], r[1]]; };
  assert.deepEqual(look("Angam Attahasam"), ["Ankam Attahasam", true]); assert.deepEqual(look("Jananayagan"), ["Jana Nayagan", true]); assert.deepEqual(look("Spiderman Brand New Day"), ["Spider-Man: Brand New Day", true]);
  assert.deepEqual(look("Vaazha 2"), ["Vaazha II: Biopic of a Billion Bros", false], "a part of the title is only a suggestion"); assert.deepEqual(look("Paradise"), ["The Paradise", false]); assert.deepEqual(look("Toxic: A Fairy Tale for Grown-ups"), ["Toxic", false]);
  for (const t of ["Scream 6", "Peddi 2", "Some Other Film", "Kin", ""]) assert.equal(look(t), null, t);
});
