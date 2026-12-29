// Every address under /api/admin. The database checks the session and the role again for each of them (supabase/migrations/…_admin.sql).
// Everything is asked for with POST, so no name or email ever ends up in an address, and with it in somebody's log.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { rpc, Stop } from "./db.js";
import { hash, ID, isGmail, LEARNER, limit, line, must, reply, SLUG, text } from "./app.js";
import { COLLEGES, findCollege, MIT, YEARS } from "./colleges.js";
import { isStars } from "./letterboxd.js";

const COOKIE = "rewind-admin", HOURS = 12, derive = promisify(scrypt), HARD = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const lockWord = async (word, salt = randomBytes(16).toString("base64url")) => `${salt}.${(await derive(word.normalize("NFKC"), salt, 32, HARD)).toString("base64url")}`;
const sameWord = async (word, kept) => { const a = Buffer.from(await lockWord(word, kept.split(".")[0])), b = Buffer.from(kept); return a.length === b.length && timingSafeEqual(a, b); };
const NOBODY = `${"x".repeat(22)}.${"x".repeat(43)}`;   // compared when there is no such admin, so both answers take equally long

const KEY = "rewind-key", KEY_DAYS = 180;   // the key says that this browser belongs to an admin. It opens the page, never the panel
const token = (request, name) => new RegExp(`(?:^|;\\s*)${name}=([\\w-]{43})(?:;|$)`).exec(request.headers.get("cookie") ?? "")?.[1], hashed = (t) => (t ? hash(t) : null), key = (request) => hashed(token(request, COOKIE));
const safe = (request) => (new URL(request.url).protocol === "https:" ? "; Secure" : "");
const cookie = (value, age, request) => `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${safe(request)}`;
const keyCookie = (value, request) => `${KEY}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${KEY_DAYS * 86400}${safe(request)}`;
/** Does this browser belong to an admin? If not, everything here answers as if it did not exist. */
async function known(request) {
  const k = hashed(token(request, KEY)), visitor = hashed(token(request, "rewind"));
  return !!(k || visitor) && (await rpc("adm_reach", { key: k, visitor })).in === true;
}
const nothing = () => new Stop(404, "There is nothing here.");
/** Signs in: the session, and the key for the next time. */
async function inside(request, session) {
  const k = randomBytes(32).toString("base64url"); await rpc("adm_keep", { session: hash(session), key: hash(k), was: hashed(token(request, KEY)) });   // always a new one, so nobody can plant theirs
  return { body: { in: true }, cookies: [cookie(session, HOURS * 3600, request), keyCookie(k, request)] };
}
const isWord = (s) => typeof s === "string" && s.length <= 200;
const COMMON = /^(.)\1+$|password|rewind|naqaab|manipal|qwerty|12345|letmein|welcome|admin/i;
function newWord(word) {
  must(isWord(word) && word.length >= 12, "Use at least 12 letters.");
  must(!COMMON.test(word) && new Set(word).size >= 6, "That one is easy to guess. Use a few words that don't belong together.");
  return lockWord(word);
}
const id = (v) => { must(typeof v === "string" && ID.test(v), "That could not be read."); return v; };
const film = (v) => { must(typeof v === "string" && v.length <= 200 && SLUG.test(v), "Which film?"); return v; };
const page = (v) => (Number.isInteger(v) && v >= 0 && v < 10000 ? v : 0);
const word = (v) => (typeof v === "string" && /^[a-z]{1,20}$/.test(v) ? v : undefined);
const email = (v) => { const e = line(v, 120).toLowerCase(); must(LEARNER.test(e) || isGmail(e), "Use a Gmail or a learner ID (@learner.manipal.edu)."); return e; };
const naqaabId = (v) => { const m = line(v, 12).toUpperCase(); must(/^NQ\d{1,6}$/.test(m), "A Naqaab ID looks like NQ0001."); return m; };
const words = (list, what) => { must(Array.isArray(list) && list.length <= 12, what); const l = [...new Set(list.map((x) => line(x, 40)).filter(Boolean))]; return l; };
const has = Object.hasOwn;

/** Asks for the password once more, before something that everybody will see. */
async function sure(session, form) {
  await limit(`admin-sure:${session.slice(0, 24)}`, 12, 600);
  const { password } = await rpc("adm_lock", { session });
  must(isWord(form.password) && form.password, "Enter your password to go on.");
  if (!(await sameWord(form.password, password))) throw new Stop(403, "That is not your password.");
}
const plain = (name, take = () => ({})) => async (session, form) => rpc(name, { ...take(form), session });
const list = (form) => ({ q: line(form.q, 100), kind: word(form.kind), sort: word(form.sort), page: page(form.page) });

// Before signing in.
const DOOR = {
  async signin(request, form) {
    const mail = line(form.email, 120).toLowerCase(), from = hash(request.headers.get("x-real-ip") ?? "local").slice(0, 24), who = hash(mail.split("@").map((x, i) => (i ? x : x.split("+")[0].replaceAll(".", ""))).join("@")).slice(0, 24);
    await limit(`admin-from:${from}`, 30, 900, "Too many tries. Wait 15 minutes.");
    await limit(`admin-in:${who}:${from}`, 6, 900, "Too many tries. Wait 15 minutes.");
    await limit(`admin-all:${who}`, 300, 3600, "Too many tries. Wait an hour.");
    must(isWord(form.password) && form.password && /@/.test(mail), "Enter your email and your password.");
    const door = await rpc("adm_door", { email: mail }), right = await sameWord(form.password, door?.password ?? NOBODY), session = randomBytes(32).toString("base64url");
    const { in: good } = door ? await rpc("adm_enter", { admin: door.id, proof: right ? door.password : "", session: hash(session) }) : {};
    if (!good) throw new Stop(403, "The email or the password is not right.");
    return inside(request, session);
  },
  // The first time: a good link gives this browser its key.
  async knock(request, form) {
    await limit(`admin-link:${hash(request.headers.get("x-real-ip") ?? "local").slice(0, 24)}`, 30, 900);
    const k = randomBytes(32).toString("base64url");
    if (typeof form.code !== "string" || !/^[\w-]{43}$/.test(form.code) || !(await rpc("adm_knock", { invite: hash(form.code), key: hash(k) })).in) throw nothing();
    return { body: { in: true }, cookies: [keyCookie(k, request)] };
  },
  async invited(request, form) {
    await limit(`admin-link:${hash(request.headers.get("x-real-ip") ?? "local").slice(0, 24)}`, 30, 900);
    must(typeof form.code === "string" && /^[\w-]{43}$/.test(form.code), "This link is not complete.");
    const who = await rpc("adm_invited", { invite: hash(form.code) });
    if (!who) throw new Stop(404, "This link was used already or is too old. Ask for a new one.");
    return { body: who };
  },
  async welcome(request, form) {
    await DOOR.invited(request, form);
    const session = randomBytes(32).toString("base64url");
    await rpc("adm_welcome", { invite: hash(form.code), password: await newWord(form.password), session: hash(session) });
    return inside(request, session);
  },
  async signout(request) {
    const session = key(request);
    if (session) await rpc("adm_leave", { session });
    return { body: { out: true }, headers: { "Set-Cookie": cookie("", 0, request) } };
  },
};

// After it. Each gets the session and the form, and answers with what the database says.
const ROOMS = {
  me: async (session) => ({ ...(await rpc("adm_me", { session })), colleges: COLLEGES, years: YEARS, mit: MIT }),
  // Every other browser is signed out and loses its key.
  async password(session, form, request) {
    await sure(session, { password: form.old });
    const { password: proof } = await rpc("adm_lock", { session });
    const done = await rpc("adm_password", { session, proof, password: await newWord(form.password) });
    await rpc("adm_keep", { session, key: hashed(token(request, KEY)), only: true }); return done;
  },
  overview: plain("adm_overview"), checks: plain("adm_checks"), members: plain("adm_members"), results: plain("adm_results"), admins: plain("adm_admins"),
  log: plain("adm_log", list),
  people: plain("adm_people", (f) => ({ ...list(f), college: line(f.college, 100) || undefined, year: YEARS.includes(f.year) ? f.year : undefined })),
  person: plain("adm_person", (f) => ({ person: id(f.person) })),
  "person-save": plain("adm_person_save", (f) => {
    const c = f.changes, out = {}; must(c && typeof c === "object" && Object.keys(c).length, "Nothing was changed.");
    if (has(c, "name")) { out.name = line(c.name, 60); must(out.name.length >= 2, "Enter a name."); }
    if (has(c, "email")) out.email = email(c.email);
    if (has(c, "college")) { const typed = line(c.college, 100), known = findCollege(typed); must(typed.length >= 2, "Enter a college."); out.college = known?.name ?? typed; out.mahe = !!known?.mahe; if (known?.id !== MIT) { out.year = null; out.branch = null; } else must(has(c, "year") && has(c, "branch"), "Students of MIT Manipal need both a year and a branch."); }
    if (has(c, "year") && out.year !== null) { must(YEARS.includes(c.year), "Choose the year of study."); out.year = c.year; }
    if (has(c, "branch") && out.branch !== null) { out.branch = line(c.branch, 60); must(out.branch.length >= 2, "Enter the branch."); }
    if (has(c, "member_id")) out.member_id = c.member_id ? naqaabId(c.member_id) : "";
    if (has(c, "twin_ok")) out.twin_ok = c.twin_ok === true;
    must(Object.keys(out).length, "Nothing was changed.");
    return { person: id(f.person), changes: out, reason: line(f.reason, 300) };
  }),
  "person-act": plain("adm_person_act", (f) => ({ person: id(f.person), act: word(f.act), reason: line(f.reason, 300) })),
  rating: plain("adm_rating", (f) => { must(f.stars === 0 || isStars(f.stars), "Half a star to five."); return { person: id(f.person), film: film(f.film), stars: f.stars, reason: line(f.reason, 300) }; }),
  pick: plain("adm_pick", (f) => ({ person: id(f.person), award: word(f.award), place: page(f.place) || 1, film: f.film ? film(f.film) : "", name: line(f.name, 200), reason: line(f.reason, 300) })),
  films: plain("adm_films", (f) => ({ ...list(f), language: line(f.language, 40) || undefined })),
  film: plain("adm_film", (f) => ({ film: film(f.film) })),
  "film-save": plain("adm_film_save", (f) => {
    const c = f.changes ?? {}, out = {}, people = f.people ?? [];
    if (has(c, "title")) { out.title = line(c.title, 200); must(out.title, "Enter a title."); }
    if (has(c, "out_on")) { must(c.out_on === null || (typeof c.out_on === "string" && /^20\d\d-\d\d-\d\d$/.test(c.out_on) && !isNaN(new Date(c.out_on)) && new Date(c.out_on).toISOString().startsWith(c.out_on)), "Check the date."); out.out_on = c.out_on; }
    if (has(c, "languages")) out.languages = words(c.languages, "Check the languages.");
    if (has(c, "genres")) out.genres = words(c.genres, "Check the genres.");
    if (has(c, "poster")) { const u = URL.parse(line(c.poster, 500)); must(!c.poster || (u?.protocol === "https:" && !u.username && !/["'()<>\\\s]/.test(u.href)), "A poster needs an address that starts with https://."); out.poster = c.poster ? u.href : null; }
    must(Array.isArray(people) && people.length <= 100, "That is too much at once.");
    const crew = people.map((d) => { must(d && ["actor", "director", "writer", "music"].includes(d.job), "Which job?"); const r = { job: d.job, was: line(d.was, 200) || null, name: line(d.name, 200) || null }; must(r.was || r.name, "Enter a name."); return r; });
    must(Object.keys(out).length || crew.length, "Nothing was changed.");
    return { film: film(f.film), changes: out, people: crew, reason: line(f.reason, 300) };
  }),
  "film-undo": plain("adm_film_undo", (f) => ({ film: film(f.film) })),
  reviews: plain("adm_reviews", list),
  review: plain("adm_review", (f) => {
    const body = text(f.body, 1501); if (f.act === "edit") must(body.length >= 20 && body.length <= 1500, "A review has 20 to 1,500 letters.");
    if (f.act === "prize") must([0, 1, 2, 3].includes(f.prize), "First, second or third?");
    return { review: id(f.review), act: word(f.act), prize: f.prize, body, reason: line(f.reason, 300) };
  }),
  member: plain("adm_member_save", (f) => { must(Array.isArray(f.emails) && f.emails.length <= 6, "Up to 6 emails."); return { member: naqaabId(f.member), position: line(f.position, 80), emails: [...new Set(f.emails.filter(Boolean).map(email))], new: f.new === true, reason: line(f.reason, 300) }; }),
  count: plain("adm_count"),
  async publish(session, form) { await sure(session, form); return rpc("adm_publish", { session, on: form.on === true, reason: line(form.reason, 300) }); },
  async settings(session, form) {
    const c = form.changes ?? {}, out = {};
    for (const k of ["opens_at", "closes_at"]) if (has(c, k)) { must(typeof c[k] === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(c[k]) && !isNaN(new Date(c[k])), "Check the dates."); out[k] = new Date(c[k]).toISOString(); }
    if (has(c, "member_weight")) { must(typeof c.member_weight === "number" && c.member_weight >= 1 && c.member_weight <= 3, "The weight is between 1 and 3."); out.member_weight = c.member_weight; }
    if (has(c, "least_ratings")) { must(Number.isInteger(c.least_ratings) && c.least_ratings >= 1 && c.least_ratings <= 1000, "Between 1 and 1,000 ratings."); out.least_ratings = c.least_ratings; }
    must(Object.keys(out).length, "Nothing was changed."); await sure(session, form);
    return rpc("adm_settings", { session, changes: out, reason: line(form.reason, 300) });
  },
  // The answer holds the link's code, once. Only its fingerprint is kept.
  async invite(session, form) {
    const code = randomBytes(32).toString("base64url"), name = line(form.name, 60); must(name.length >= 2, "Enter their name.");
    return { ...(await rpc("adm_invite", { session, member: naqaabId(form.member), name, invite: hash(code) })), code };
  },
  remove: plain("adm_remove", (f) => ({ admin: id(f.admin) })),
  export: async (session, form) => { must(["people", "ratings", "ballots", "reviews", "films", "log"].includes(form.what), "Which list?"); return { rows: await rpc("adm_export", { session, what: form.what, page: page(form.page) }) }; },
};

export const handleAdmin = (request) => reply(request, async (form) => {
  const name = new URL(request.url).pathname.replace(/^\/api\/admin\//, "");
  if (request.method !== "POST" || !(has(DOOR, name) || has(ROOMS, name))) throw nothing();
  const session = key(request);
  if (has(DOOR, name) ? name !== "knock" && !(await known(request)) : !session && !(await known(request))) throw nothing();
  const body = await form();
  if (has(DOOR, name)) return DOOR[name](request, body);
  if (!session) throw new Stop(401, "Sign in first.");
  try { await limit(`admin:${session.slice(0, 24)}`, 400, 60); return { body: await ROOMS[name](session, body, request) }; }
  catch (e) { throw e.status === 401 && !(await known(request)) ? nothing() : e; }
});

/** /admin itself. It is not one of the site's files, because those are there for everybody. */
const WEB = path.join(import.meta.dirname, "..", "web"), PAGE = { admin: ["index.html", "text/html"], "admin.css": ["admin.css", "text/css"], "admin.js": ["admin.js", "text/javascript"] };
export async function handlePage(request) {
  const url = new URL(request.url), name = url.searchParams.get("file") ?? (url.pathname.replace(/\/$/, "").split("/").pop() || "admin"), file = has(PAGE, name) ? PAGE[name] : name === "door" ? PAGE.admin : null;
  let open = false; try { open = !!file && (await known(request)); } catch (e) { console.error(e); }   // When in doubt it stays shut.
  const [from, type] = open ? [path.join(WEB, "admin", file[0]), file[1]] : [path.join(WEB, "404.html"), "text/html"];
  return new Response(await readFile(from), { status: open ? 200 : 404, headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" } });
}
