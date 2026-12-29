// The admin panel, on a real Postgres inside Node: who gets in, what each role may do, and that no number or detail is ever wrong.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { before, test } from "node:test";
import { handle } from "../server/app.js";
import { COLLEGES } from "../server/colleges.js";
import { readFilms } from "../server/films.js";
import { fillLocal, openLocal } from "../server/local.js";
import { handleAdmin, handlePage } from "../server/panel.js";
import { rpc } from "../server/db.js";

let db, boss, helper, films, people;
const HOST = "http://localhost", hash = (s) => createHash("sha256").update(s).digest("hex"), WORD = "copper lantern sixty rivers", OTHER = "violet staircase nine kites";
const NOLAN = "the-odyssey", MARY = "project-hail-mary", MICHAEL = "michael";
const ask = async (fn, path, { cookie, body = {}, headers, method = "POST" } = {}) => {
  const res = await fn(new Request(`${HOST}/api/${path}`, { method, headers: { ...(method === "POST" && { "Content-Type": "application/json" }), ...(cookie && { cookie }), ...headers }, ...(method === "POST" && { body: JSON.stringify(body) }) }));
  return { status: res.status, cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), set: res.headers.get("set-cookie"), store: res.headers.get("cache-control"), data: await res.json() };
};
const adm = (name, body, cookie = boss, more) => ask(handleAdmin, `admin/${name}`, { cookie, body, ...more });
const ok = async (name, body, cookie) => { const r = await adm(name, body, cookie); assert.equal(r.status, 200, `${name}: ${r.data.error}`); return r.data; };
const no = async (status, name, body, cookie) => { const r = await adm(name, body, cookie); assert.equal(r.status, status, `${name} ${JSON.stringify(body)}: ${JSON.stringify(r.data).slice(0, 200)}`); return r.data.error; };
const site = (path, body, cookie) => ask(handle, path, { cookie, body, method: body ? "POST" : "GET" });
let n = 0;
const join = async (more) => { const r = await site("join", { name: "Test Person", email: `voter${++n}@gmail.com`, college: "msap-manipal", ...more }); assert.equal(r.status, 200, r.data.error); return r.cookie; };
const idOf = async (email) => (await db.query("select id from people where email = $1", [email])).rows[0].id;
const when = (a, b) => db.query(`update settings set opens_at = now() + interval '${a}', closes_at = now() + interval '${b}'`), open = () => when("-1 day", "1 day"), close = () => when("-2 days", "-1 second");
const page = async (path, cookie) => { const r = await handlePage(new Request(`${HOST}${path}`, { headers: cookie ? { cookie } : {} })); return { status: r.status, type: r.headers.get("content-type"), store: r.headers.get("cache-control"), text: await r.text() }; };
const only = (cookies, name) => cookies.split("; ").find((c) => c.startsWith(`${name}=`)), link = (member, name) => { const code = randomBytes(32).toString("base64url"); return rpc("make_superadmin", { member, name, invite: hash(code) }).then(() => code); };
const enter = async (code, password) => { const k = await adm("knock", { code }, null); assert.equal(k.status, 200); const r = await adm("welcome", { code, password }, k.cookie); assert.equal(r.status, 200, r.data.error); return r.cookie; };
const lastLog = async () => (await ok("log", {})).rows[0];

before(async () => {
  ({ films, people } = readFilms()); db = await openLocal(); await fillLocal(db, { films, people });
  await db.query("insert into member_emails values ('chiefone@gmail.com', 'NQ0001', 'President'), ('helperone@gmail.com', 'NQ0002', 'Head of Tests'), ('boardthree@gmail.com', 'NQ0003', 'Treasurer'), ('workerone@gmail.com', 'NQ0004', 'Workcom'), ('managerone@gmail.com', 'NQ0005', 'Mancom')");
  await open();
});

test("nobody gets in without an admin's session", async () => {
  const names = ["me", "overview", "people", "person", "person-save", "person-act", "rating", "pick", "films", "film", "film-save", "film-undo", "reviews", "review", "results", "count", "publish", "settings", "members", "member", "admins", "invite", "remove", "checks", "log", "export", "password"];
  const visitor = await join();
  for (const name of names) for (const cookie of [undefined, visitor, `rewind-admin=${"a".repeat(43)}`, visitor.replace("rewind=", "rewind-admin=")]) {
    const r = await adm(name, { person: "00000000-0000-0000-0000-000000000000", film: MARY, act: "delete", reason: "test", stars: 5, what: "people", review: "00000000-0000-0000-0000-000000000000", changes: { name: "Aa Bb", title: "x", member_weight: 2 }, member: "NQ0009", emails: [], name: "Someone", admin: "00000000-0000-0000-0000-000000000000", award: "top", password: WORD }, cookie ?? null);
    assert.equal(r.status, 404, `${name} answered ${r.status}`); assert.equal(r.data.error, "There is nothing here.");
  }
  for (const [name, body] of [["signin", { email: "chiefone@gmail.com", password: WORD }], ["invited", { code: "a".repeat(43) }], ["welcome", { code: "a".repeat(43), password: WORD }], ["knock", { code: "a".repeat(43) }], ["knock", {}]]) for (const cookie of [null, visitor]) assert.equal((await adm(name, body, cookie)).status, 404, `${name} is not there for strangers`);
  for (const path of ["/admin", "/admin/", "/admin/admin.js", "/admin/admin.css", "/api/door?file=admin.js", "/admin/../server/app.js", "/admin/index.html"]) for (const cookie of [undefined, visitor, `rewind-key=${"a".repeat(43)}`, `rewind-admin=${"a".repeat(43)}`]) { const r = await page(path, cookie); assert.equal(r.status, 404, path); assert.match(r.text, /This page does not exist/); assert.ok(!/signin|superadmin/.test(r.text)); }
  for (const name of ["constructor", "__proto__", "toString", "nothing", "me/"]) assert.equal((await adm(name, {})).status, 404);
  assert.equal((await ask(handleAdmin, "admin/me", { method: "GET" })).status, 404, "GET never works, so nothing lands in an address");
});

test("the superadmin is made on the team's computer, by a link that works once", async () => {
  await assert.rejects(rpc("make_superadmin", { member: "NQ0099", name: "Nobody", invite: "x" }), /Nobody in the member list/);
  const code = await link("NQ0001", "Chief One"), knock = await adm("knock", { code }, null), key = knock.cookie; assert.equal(knock.status, 200);
  for (const part of ["rewind-key=", "HttpOnly", "SameSite=Lax", "Path=/;"]) assert.ok(knock.set.includes(part), part);
  for (const [path, type] of [["/admin", "text/html"], ["/admin/admin.js", "text/javascript"], ["/admin/admin.css", "text/css"]]) { const r = await page(path, key); assert.equal(r.status, 200, path); assert.ok(r.type.startsWith(type)); assert.equal(r.store, "private, no-store"); }
  assert.equal((await page("/admin/nothing.js", key)).status, 404); await no(401, "overview", {}, key);   // the key opens the page and nothing behind it
  const abroad = await adm("signin", { email: "chiefone@gmail.com", password: WORD }, key, { headers: { Origin: "https://elsewhere.example" } }); assert.equal(abroad.status, 403, "other sites can't send forms here");
  assert.equal((await adm("signin", { email: "chiefone@gmail.com", password: WORD }, key)).status, 403, "not before a password is chosen");
  assert.deepEqual((await adm("invited", { code }, key)).data, { name: "Chief One", role: "superadmin" });
  for (const bad of ["short", "aaaaaaaaaaaaaaa", "password12345", "rewind26rewind26", ""]) assert.equal((await adm("welcome", { code, password: bad }, key)).status, 400, bad);
  const r = await adm("welcome", { code, password: WORD }, key); assert.equal(r.status, 200); boss = r.cookie;
  for (const part of ["HttpOnly", "SameSite=Strict", "Path=/api/admin"]) assert.ok(r.set.includes(part), part); assert.equal(r.store, "no-store");
  assert.equal((await adm("welcome", { code, password: OTHER }, key)).status, 404, "the link is used up"); assert.equal((await adm("knock", { code }, null)).status, 404);
  const me = await ok("me"); assert.equal(me.role, "superadmin"); assert.equal(me.awards.length, 7);
  const kept = (await db.query("select password, invite from admins")).rows[0]; assert.ok(!kept.password.includes(WORD)); assert.equal(kept.invite, null);
  await assert.rejects(rpc("make_superadmin", { member: "NQ0002", name: "Other", invite: "y" }), /already/);
  await assert.rejects(db.query("insert into admins (member, name, role) values ('NQ0077', 'Second Boss', 'superadmin')"), /unique/, "there is only ever one");
});

test("signing in, and what a wrong try says", async () => {
  const wrong = [["chiefone@gmail.com", "not the right words"], ["stranger@gmail.com", WORD], ["workerone@gmail.com", WORD]], said = new Set;
  for (const [email, password] of wrong) said.add(JSON.stringify((await adm("signin", { email, password }, only(boss, "rewind-key"))).data)); assert.equal(said.size, 1, "the answer never says which one is wrong");
  const r = await adm("signin", { email: "Chief.One@gmail.com", password: WORD }, only(boss, "rewind-key")); assert.equal(r.status, 200); boss = `${only(boss, "rewind-admin")}; ${only(r.cookie, "rewind-key")}`;   // the old key ended
  await ok("signout", {}, r.cookie); await no(401, "me", {}, r.cookie);
  assert.ok((await ok("log", { kind: "all" })).rows.some((l) => l.action === "Wrong password"));
  await db.query("delete from hits");
  let stopped; for (let k = 0; k < 9; k++) stopped = (await adm("signin", { email: "chiefone@gmail.com", password: `guess number ${k}` }, only(boss, "rewind-key"))).status; assert.equal(stopped, 429); await db.query("delete from hits");
});

test("only the superadmin makes admins, and only of board members", async () => {
  for (const member of ["NQ0004", "NQ0005", "NQ0099"]) assert.match(await no(400, "invite", { member, name: "Some One" }), /board/);
  await no(400, "invite", { member: "NQ0001", name: "Chief One" });
  const { code } = await ok("invite", { member: "NQ0002", name: "Helper One" }); assert.equal((await adm("welcome", { code, password: OTHER }, null)).status, 404, "first the link has to open the page"); helper = await enter(code, OTHER); assert.equal((await ok("me", {}, helper)).role, "admin");
  for (const [name, body] of [["admins", {}], ["invite", { member: "NQ0003", name: "Third One" }], ["remove", { admin: "00000000-0000-0000-0000-000000000000" }], ["publish", { on: true, password: OTHER }], ["settings", { changes: { member_weight: 3 }, reason: "because", password: OTHER }]]) await no(403, name, body, helper);
  await no(403, "member", { member: "NQ0001", position: "President", emails: ["evilperson@gmail.com"] }, helper); await no(403, "member", { member: "NQ0002", position: "President", emails: [] }, helper);
  await no(403, "member", { member: "NQ0006", position: "Treasurer", emails: ["chiefone@gmail.com"] }, helper);
  const list = await ok("admins"); assert.deepEqual(list.admins.map((a) => a.role), ["superadmin", "admin"]); assert.deepEqual(list.board.map((b) => b.member), ["NQ0003"]); assert.ok(!JSON.stringify(list).includes("scrypt") && !("password" in list.admins[0]));
});

test("an admin who leaves the board is out, and so is a removed one", async () => {
  await ok("member", { member: "NQ0002", position: "Workcom", emails: ["helperone@gmail.com"] }); await no(404, "me", {}, helper); assert.equal((await page("/admin", helper)).status, 404, "the page is gone for them too"); assert.equal((await adm("signin", { email: "helperone@gmail.com", password: OTHER }, helper)).status, 404); assert.equal((await adm("signin", { email: "helperone@gmail.com", password: OTHER }, only(boss, "rewind-key"))).status, 403);
  await ok("member", { member: "NQ0002", position: "Head of Tests", emails: ["helperone@gmail.com"] }); await ok("me", {}, helper);
  const { code } = await ok("invite", { member: "NQ0003", name: "Third One" }), third = await enter(code, OTHER); await ok("overview", {}, third);
  const { admins } = await ok("admins"); await no(400, "remove", { admin: admins[0].id }); await ok("remove", { admin: admins.find((a) => a.member === "NQ0003").id }); await no(404, "overview", {}, third); assert.equal((await page("/admin", third)).status, 404);
});

test("sessions end, and a changed password signs the other devices out", async () => {
  const other = `rewind-key=${"k".repeat(43)}`; await db.query("insert into admin_keys select $1, id from admins where member = 'NQ0001'", [hash("k".repeat(43))]); assert.equal((await page("/admin", other)).status, 200);
  const first = only(boss, "rewind-key"), more = (await adm("signin", { email: "chiefone@gmail.com", password: WORD }, first)).cookie; assert.notEqual(only(more, "rewind-key"), first, "a new key each time"); assert.equal((await page("/admin", first)).status, 404); assert.equal((await page("/admin", other)).status, 200);
  await no(403, "password", { old: "wrong one here", password: OTHER }, more); await ok("password", { old: WORD, password: "seven marble otters sing" }, more); await no(404, "me"); assert.equal((await page("/admin", other)).status, 404, "the other browsers can't even see the page");
  boss = more; await ok("password", { old: "seven marble otters sing", password: WORD });
  const key = hash(only(boss, "rewind-admin").split("=")[1]);
  await db.query("update admin_sessions set seen_at = now() - interval '4 hours' where hash = $1", [key]); await no(401, "me"); await db.query("update admin_sessions set seen_at = now(), made_at = now() - interval '13 hours' where hash = $1", [key]); await no(401, "me");
  await db.query("update admin_sessions set made_at = now() where hash = $1", [key]); await ok("me");
  const mine = hash(only(boss, "rewind-key").split("=")[1]); await db.query("update admin_keys set made_at = now() - interval '181 days' where hash = $1", [mine]); assert.equal((await page("/admin", only(boss, "rewind-key"))).status, 404, "a key ends after half a year"); await db.query("update admin_keys set made_at = now() where hash = $1", [mine]);
});

test("an admin's own account on the voting site opens the page, and nobody can take that account", async () => {
  const them = { name: "Chief One", email: "chiefone@gmail.com", college: "msap-manipal" };
  assert.equal((await site("join", them)).status, 403, "knowing the email is not enough");
  const mine = await site("join", them, only(boss, "rewind-key")); assert.equal(mine.status, 200); assert.equal((await page("/admin", mine.cookie)).status, 200); await no(401, "overview", {}, mine.cookie);   // the password is still asked for
  assert.equal((await site("join", { ...them, back: true })).status, 403, "nor is knowing every detail");
  await site("pin", { pin: "4826" }, mine.cookie); const ask4 = await site("join", { ...them, back: true }); assert.equal(ask4.data.pin, true); assert.equal((await site("join", { ...them, back: true, pin: "9137" })).status, 403);
  const phone = await site("join", { ...them, back: true, pin: "4826" }); assert.equal(phone.status, 200); assert.equal((await page("/admin", phone.cookie)).status, 200, "their phone, with the PIN");
  assert.equal((await page("/admin", await join())).status, 404, "everyone else"); assert.equal((await page("/admin", await join({ email: "workerone@gmail.com", name: "Worker One" }))).status, 404, "a member who is no admin");
  await db.query("delete from people where email_key = email_key('chiefone@gmail.com') or member_id = 'NQ0004'"); await db.query("delete from hits");
});

test("every detail of a person can be seen and corrected", async () => {
  const mail = "correctme@gmail.com", cookie = await join({ email: mail, name: "Wrogn Name", college: "mit-manipal", year: "1st year", branch: "CSE" }), id = await idOf(mail);
  await site("ratings", { ratings: { [MARY]: 4.5, [NOLAN]: 3 } }, cookie); await site("review", { film: MARY, body: "A lovely long film with a friend in it." }, cookie); await site("pin", { pin: "4826" }, cookie);
  const p = await ok("person", { person: id }, helper); assert.equal(p.ratings.length, 2); assert.equal(p.reviews.length, 1); assert.equal(p.pin, true); assert.equal(p.devices, 1); assert.ok(!JSON.stringify(p).includes("$") && p.email_key === undefined);
  await ok("person-save", { person: id, changes: { name: "Right Name", year: "2nd year", branch: "ECE", twin_ok: false }, reason: "typed wrong" }, helper);
  let q = await ok("person", { person: id }); assert.deepEqual([q.name, q.year, q.branch, q.twin_ok, q.log[0].who, q.log[0].before.name], ["Right Name", "2nd year", "ECE", false, "Helper One", "Wrogn Name"]);
  await ok("person-save", { person: id, changes: { college: "Someplace College" } }); q = await ok("person", { person: id }); assert.deepEqual([q.college, q.mahe, q.year, q.branch], ["Someplace College", false, null, null]);
  await no(400, "person-save", { person: id, changes: { college: COLLEGES[0].name } }); await ok("person-save", { person: id, changes: { college: COLLEGES[0].name, year: "3rd year", branch: "CSE" } });
  for (const changes of [{ email: "someone@yahoo.com" }, { email: "voter1@gmail.com" }, { name: "A" }, { member_id: "NQ0099" }, { member_id: "abc" }, { year: "9th year" }, {}, { pin: "1", id: "x" }]) await no(400, "person-save", { person: id, changes });
  await ok("person-save", { person: id, changes: { email: "workerone@gmail.com" } }); q = await ok("person", { person: id }); assert.equal(q.member_id, "NQ0004", "a member's email makes them a member"); assert.equal(q.position, "Workcom");
  assert.equal((await site("me", null, cookie)).data.person.name, "Right Name", "the person sees it at once");
  await ok("person-act", { person: id, act: "pin" }); await ok("person-act", { person: id, act: "signout" }); assert.equal((await site("me", null, cookie)).data.person, null); assert.equal((await ok("person", { person: id })).pin, false);
  const found = async (body) => (await ok("people", body)).rows.map((r) => r.id); assert.deepEqual(await found({ q: "Work.erOne@gmail.com" }), [id]); assert.deepEqual(await found({ q: "right na" }), [id]); assert.deepEqual(await found({ kind: "members" }), [id]); assert.deepEqual(await found({ year: "3rd year" }), [id]);
  assert.equal((await ok("people", { q: "%" })).total, 0, "a % is only a %");
});

test("votes can be corrected, only with a reason, and always in the log", async () => {
  const cookie = await join({ email: "votefixer@gmail.com" }), id = await idOf("votefixer@gmail.com"); await site("ratings", { ratings: { [MARY]: 2 } }, cookie); await site("ballot", { picks: [{ award: "top", place: 1, film: MARY, name: "" }] }, cookie);
  await no(400, "rating", { person: id, film: MARY, stars: 5 }); for (const stars of [6, 0.3, "5", null]) await no(400, "rating", { person: id, film: MARY, stars, reason: "they asked" });
  await ok("rating", { person: id, film: MARY, stars: 5, reason: "they asked" }, helper); const l = await lastLog(); assert.deepEqual([l.who, l.before.stars, l.after.stars, l.reason], ["Helper One", 2, 5, "they asked"]);
  const awards = (await ok("me")).awards, actor = awards.find((a) => a.needs === "actor"), star = people.find((p) => p.film === NOLAN && p.job === "actor").name;
  await no(400, "pick", { person: id, award: actor.id, place: 1, film: NOLAN, name: "Nobody Known", reason: "they asked" }); await no(400, "pick", { person: id, award: "top", place: 4, film: NOLAN, reason: "they asked" }); await no(400, "pick", { person: id, award: "top", place: 2, film: MARY, reason: "they asked" });
  await ok("pick", { person: id, award: actor.id, place: 1, film: NOLAN, name: star, reason: "they asked" }); await ok("pick", { person: id, award: "top", place: 1, film: "", reason: "they asked" });
  const p = await ok("person", { person: id }); assert.deepEqual(p.picks.map((x) => [x.award, x.name]), [[actor.id, star]]); assert.equal(p.ratings[0].stars, 5);
  await ok("rating", { person: id, film: MARY, stars: 0, reason: "not watched" }); assert.equal((await ok("person", { person: id })).ratings.length, 0);
});

test("films can be corrected, their votes stay with them, and the site is told", async () => {
  const cookie = await join({ email: "filmfixer@gmail.com" }), star = people.find((p) => p.film === NOLAN && p.job === "actor").name, awards = (await ok("me")).awards, actor = awards.find((a) => a.needs === "actor").id;
  await site("ballot", { picks: [{ award: actor, place: 1, film: NOLAN, name: star }] }, cookie); const before = await ok("film", { film: NOLAN });
  await ok("film-save", { film: NOLAN, changes: { title: "The Odyssey!", languages: ["English", "Greek"], poster: "https://example.com/a.jpg" }, people: [{ job: "actor", was: star, name: "Corrected Star" }, { job: "music", was: null, name: "New Composer" }], reason: "spelling" }, helper);
  let f = await ok("film", { film: NOLAN }); assert.equal(f.title, "The Odyssey!"); assert.equal(f.people.find((p) => p.name === "Corrected Star").votes, before.people.find((p) => p.name === star && p.job === "actor").votes); assert.ok(!f.people.some((p) => p.name === star && p.job === "actor"));
  assert.match(await no(400, "film-save", { film: NOLAN, people: [{ job: "actor", was: "Corrected Star", name: null }] }), /vote/); await no(400, "film-save", { film: NOLAN, changes: { out_on: null } });
  for (const changes of [{ poster: "javascript:alert(1)" }, { poster: "http://example.com/a.jpg" }, { poster: "https://example.com/a');x" }, { title: "" }, { out_on: "2026-02-31" }, { out_on: "soon" }, {}]) await no(400, "film-save", { film: NOLAN, changes });
  await no(404, "film-save", { film: "no-such-film", changes: { title: "x" } });
  const pub = (await site("fixes")).data; assert.equal(pub[NOLAN].title, "The Odyssey!"); assert.equal(pub[NOLAN].people.length, 2); assert.ok(!JSON.stringify(pub).includes("Helper"), "the site never says who corrected it");
  await fillLocal(db, { films, people }); await rpc("apply_film_fixes"); f = await ok("film", { film: NOLAN }); assert.equal(f.title, "The Odyssey!", "a new film list keeps the correction"); assert.ok(f.people.some((p) => p.name === "Corrected Star") && !f.people.some((p) => p.name === star && p.job === "actor"));
  await ok("film-undo", { film: NOLAN }); f = await ok("film", { film: NOLAN }); assert.deepEqual([f.title, f.languages, f.poster, f.people], [before.title, before.languages, before.poster, before.people]); assert.deepEqual((await site("fixes")).data, {});
});

test("reviews: hide, show, keep, prize, correct, delete", async () => {
  const cookie = await join({ email: "reviewer1@gmail.com" }), other = await join({ email: "reporter1@gmail.com" }); await site("review", { film: MICHAEL, body: "This one has rather a lot of music in it." }, cookie);
  const id = (await db.query("select r.id from reviews r join people p on p.id = r.person where p.email = 'reviewer1@gmail.com'")).rows[0].id, shown = async () => (await site(`reviews?film=${MICHAEL}`)).data.reviews.length;
  const rep = await site("report", { review: id, reason: "spam" }, other); assert.equal(rep.status, 200, JSON.stringify(rep.data)); assert.equal((await ok("me")).reports, 1); assert.equal((await ok("reviews", { kind: "reported" })).total, 1);
  await ok("review", { review: id, act: "keep" }, helper); assert.equal((await ok("reviews", { kind: "reported" })).total, 0);
  await ok("review", { review: id, act: "prize", prize: 1 }); await ok("review", { review: id, act: "hide" }); assert.equal(await shown(), 0); assert.equal((await ok("reviews", { kind: "hidden" })).rows[0].prize, null, "a hidden review keeps no prize"); await ok("review", { review: id, act: "show" }); assert.equal(await shown(), 1);
  await no(400, "review", { review: id, act: "edit", body: "Too short", reason: "rude word" }); await no(400, "review", { review: id, act: "edit", body: "A rather long and corrected review." }); await ok("review", { review: id, act: "edit", body: "A rather long and corrected review.", reason: "rude word" });
  await no(400, "review", { review: id, act: "delete" }); await ok("review", { review: id, act: "delete", reason: "asked for it" }); assert.equal(await shown(), 0); await no(404, "review", { review: id, act: "hide" });
});

test("members can be added, corrected and taken off the list", async () => {
  await no(400, "member", { member: "NQ0010", position: "Workcom", emails: ["workerone@gmail.com"], new: true }); await no(400, "member", { member: "NQ0004", position: "Workcom", emails: ["another1@gmail.com"], new: true }); await no(400, "member", { member: "NQ0010", position: "Workcom", emails: ["x@yahoo.com"] });
  const c = await join({ email: "latecomer@gmail.com" }); assert.equal((await site("me", null, c)).data.person.member, false);
  await ok("member", { member: "NQ0010", position: "Mancom", emails: ["late.comer@gmail.com"], new: true }, helper); assert.equal((await site("me", null, c)).data.person.member, true, "someone who had joined already is linked");
  await ok("member", { member: "NQ0010", position: "", emails: [] }); assert.equal((await site("me", null, c)).data.person.member, false); await no(400, "member", { member: "NQ0001", position: "President", emails: [] });
});

test("the overview's numbers are the database's numbers", async () => {
  const d = await ok("overview", {}, helper), one = async (sql) => Number(Object.values((await db.query(sql)).rows[0])[0]), t = d.totals;
  for (const [k, sql] of Object.entries({ people: "select count(*) from people", ratings: "select count(*) from ratings", reviews: "select count(*) from reviews", ballots: "select count(distinct person) from picks", members: "select count(*) from people where member", films: "select count(distinct film) from ratings", all_films: "select count(*) from films", colleges: "select count(distinct lower(college)) from people" })) assert.equal(Number(t[k]), await one(sql), k);
  const sum = (l) => l.reduce((a, x) => a + Number(x[1]), 0); assert.equal(sum(Object.entries(d.stars)), Number(t.ratings)); assert.equal(sum(d.joins), Number(t.people)); assert.equal(sum(d.votes), Number(t.ratings)); assert.equal(sum(d.clock), Number(t.ratings)); assert.equal(sum(d.watched), Number(t.people)); assert.equal(d.steps[0][1], Number(t.people));
});

test("results: they come from the votes, and only the superadmin makes them public", async () => {
  await db.query("delete from hits"); await no(403, "count", {}); await close(); assert.equal((await site("results")).data.awards, undefined);
  await no(400, "publish", { on: true, password: WORD }); await ok("count", {}, helper); let r = await ok("results"); assert.equal(r.counted, true); assert.equal(r.stale, false);
  const { rows: [{ results }] } = await db.query("select results from settings"); for (const [a, l] of Object.entries(results.ballot)) assert.deepEqual(r.now.ballot[a].slice(0, l.length), l, "what is shown is what was counted");
  const id = await idOf("votefixer@gmail.com"); await ok("rating", { person: id, film: MARY, stars: 1, reason: "late mistake" }); assert.equal((await ok("results")).stale, true); assert.match(await no(400, "publish", { on: true, password: WORD }), /Count again/); await ok("count");
  await no(403, "publish", { on: true, password: "not my password" }); await no(403, "publish", { on: true, password: OTHER }, helper); await ok("publish", { on: true, password: WORD }); assert.equal((await site("results")).status, 200);
  await no(403, "rating", { person: id, film: MARY, stars: 5, reason: "too late now" }); await no(403, "count"); await no(403, "film-save", { film: MARY, changes: { title: "x" } }); await no(403, "settings", { changes: { member_weight: 3 }, reason: "too late", password: WORD });
  await ok("publish", { on: false, password: WORD, reason: "a mistake was found" }); await ok("rating", { person: id, film: MARY, stars: 0, reason: "taking it out" }); assert.equal((await ok("results")).published, false); await open();
  const cookie = await join({ email: "stillclosed@gmail.com" }); await close(); assert.equal((await site("ratings", { ratings: { [MARY]: 5 } }, cookie)).status, 403, "visitors still can't vote after the end"); await open();
});

test("settings: checked, with the password, and written down", async () => {
  await db.query("delete from hits");
  await no(403, "settings", { changes: { member_weight: 2 }, reason: "test it", password: "wrong" }); for (const changes of [{ member_weight: 5 }, { least_ratings: 0 }, { opens_at: "tomorrow" }, { closes_at: "2020-01-01T00:00:00Z" }, {}]) await no(400, "settings", { changes, reason: "test it", password: WORD });
  await no(400, "settings", { changes: { member_weight: 2 }, password: WORD }); await ok("settings", { changes: { member_weight: 2 }, reason: "test it", password: WORD }); assert.deepEqual([(await lastLog()).before, (await lastLog()).after], [{ member_weight: 1.5 }, { member_weight: 2 }]); await ok("settings", { changes: { member_weight: 1.5 }, reason: "back again", password: WORD });
});

test("the log can't be changed, and forgets who deleted their account", async () => {
  for (const sql of ["update admin_log set who = 'x'", "delete from admin_log", "truncate admin_log"]) await assert.rejects(db.query(sql), /log/, sql);
  const cookie = await join({ email: "goingaway@gmail.com", name: "Going Away" }), id = await idOf("goingaway@gmail.com"); await ok("person-save", { person: id, changes: { name: "Gone Away" } }); await site("forget", {}, cookie);
  const text = JSON.stringify((await db.query("select * from admin_log")).rows); assert.ok(!text.includes("Going Away") && !text.includes("Gone Away")); assert.equal((await db.query("select count(*)::int n from admin_log where what = 'Deleted person'")).rows[0].n, 1);
  await join({ email: "deleteme1@gmail.com", name: "Delete Me" }); const d = await idOf("deleteme1@gmail.com"); await no(400, "person-act", { person: d, act: "delete" }); await ok("person-act", { person: d, act: "delete", reason: "a double account" }); await no(404, "person", { person: d }); assert.ok(!JSON.stringify((await db.query("select * from admin_log")).rows).includes("Delete Me"));
  await assert.rejects(db.query("update admin_log set who = 'x'"), /log/, "still closed afterwards");
});

test("checks find what is wrong, and lists can be saved", async () => {
  assert.deepEqual((await ok("checks")).filter((c) => c.kind === "bad" && c.count), []);
  await db.query("update films set out_on = null where slug = $1", [MARY]); const c = await join({ email: "checker01@gmail.com" }), id = await idOf("checker01@gmail.com"); await db.query("insert into ratings values ($1, $2, 4)", [id, MARY]); assert.ok((await ok("checks")).find((x) => x.title.includes("not out")).count >= 1); await fillLocal(db, { films, people });
  for (const [what, sql] of [["people", "people"], ["ratings", "ratings"], ["ballots", "picks"], ["reviews", "reviews"]]) assert.equal((await ok("export", { what })).rows.length, Number((await db.query(`select count(*) n from ${sql}`)).rows[0].n), what);
  const a = (await ok("export", { what: "films" })).rows, b = (await ok("export", { what: "films", page: 1 })).rows; assert.equal(a.length + b.length, films.length); await no(400, "export", { what: "admins" });
  assert.ok(!JSON.stringify((await ok("export", { what: "log" })).rows).includes(WORD)); assert.ok((await ok("log", { kind: "all" })).rows.some((l) => l.action === "Exported a list"));
});

test("the browser roles of Supabase reach nothing of it", async () => {
  const { rows } = await db.query("select p.proname, r.rolname from pg_proc p cross join pg_roles r where p.pronamespace = 'public'::regnamespace and r.rolname in ('anon', 'authenticated') and has_function_privilege(r.oid, p.oid, 'execute')"); assert.deepEqual(rows, []);
  const t = await db.query("select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))"); assert.deepEqual(t.rows, []);
  assert.equal((await db.query("select has_table_privilege('service_role', 'admin_log', 'update') u, has_table_privilege('service_role', 'admin_log', 'delete') d")).rows[0].u, false);
});
