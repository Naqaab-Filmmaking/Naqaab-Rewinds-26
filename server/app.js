// Every address under /api. It checks what comes in; the rules of the vote themselves are in supabase/migrations.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { rpc, Stop } from "./db.js";
import { COLLEGES, findCollege, MIT, YEARS } from "./colleges.js";
import { fetchFeed, isStars } from "./letterboxd.js";

const COOKIE = "rewind", DAYS = 30, MAX_BODY = 200_000;
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// The two kinds of email people can use. A Gmail name has 6 to 30 letters and numbers, which also catches typing mistakes.
const GMAIL = /^([a-z0-9]+(?:\.[a-z0-9]+)*)(?:\+[a-z0-9._-]{1,40})?@(?:gmail|googlemail)\.com$/;
export const LEARNER = /^[a-z0-9]+(?:[._-][a-z0-9]+)*@learner\.manipal\.edu$/;
export const isGmail = (s) => { const n = GMAIL.exec(s)?.[1].replaceAll(".", "").length; return n >= 6 && n <= 30; };
// One Gmail account answers to many spellings: dots and "+anything" don't count. The same rule as email_key in supabase/migrations.
const mailbox = (s) => { const [box, host] = s.split("@"), own = box.split("+")[0]; return host === "learner.manipal.edu" ? `${own}@${host}` : `${own.replaceAll(".", "")}@gmail.com`; };
export const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const REASONS = ["rude", "spoiler", "spam", "other"];
// A profile picture: a JPEG that the browser has already cut to a small square. Its size is read from the file itself.
function readFace(s) {
  must(typeof s === "string" && s.length <= 80_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(s), "That picture could not be read.");
  const b = Buffer.from(s, "base64");
  must(b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9, "That picture could not be read.");
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    if ([0xc0, 0xc1, 0xc2].includes(b[i + 1])) { const h = b.readUInt16BE(i + 5), w = b.readUInt16BE(i + 7); must(w === h && w >= 64 && w <= 512, "That picture could not be read."); return b.toString("base64"); }
  }
  must(false, "That picture could not be read.");
}
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export const text = (v, max) => (typeof v === "string" ? v.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === "\n" || c === "\u200d" || c === "\u200c" ? c : "")).trim().slice(0, max) : "");
export const line = (v, max) => text(v, max * 2).replace(/\s+/g, " ").slice(0, max);
export const must = (ok, message) => { if (!ok) throw new Stop(400, message); };
const slugs = (list) => list.every((s) => typeof s === "string" && s.length <= 200 && SLUG.test(s));

// A PIN is four digits, and only its salted hash is kept.
const PIN = /^[0-9]{4}$/, EASY = (s) => /^(.)\1+$/.test(s) || "01234567890".includes(s) || "09876543210".includes(s), derive = promisify(scrypt);
const lockPin = async (pin, salt = randomBytes(16).toString("base64url")) => `${salt}.${(await derive(pin, salt, 32)).toString("base64url")}`;
const samePin = async (pin, kept) => { const a = Buffer.from(await lockPin(pin, kept.split(".")[0])), b = Buffer.from(kept); return a.length === b.length && timingSafeEqual(a, b); };

export async function limit(key, most, secs, words = "That was a lot at once. Wait a minute and try again.") {
  if (!(await rpc("under_limit", { key, most, secs }))) throw new Stop(429, words);
}
function sessionOf(request) {
  const token = /(?:^|;\s*)rewind=([\w-]{43})(?:;|$)/.exec(request.headers.get("cookie") ?? "")?.[1];
  return token ? hash(token) : null;
}
async function me(request) {
  const session = sessionOf(request), person = session && (await rpc("whoami", { session }));
  if (!person) throw new Stop(401, "Sign in first.");
  return person;
}
const cookie = (value, age, request) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;

const GET = {
  // The same for everybody, so Vercel may answer it from its cache.
  status: async () => ({ body: { ...(await rpc("rewind_status")), colleges: COLLEGES, years: YEARS, mit: MIT }, cache: "public, s-maxage=15, stale-while-revalidate=30" }),
  me: async (request) => {
    const session = sessionOf(request), person = session && (await rpc("whoami", { session }));
    if (!person) return { body: { person: null } };
    const { id, ...shown } = person;
    return { body: { person: shown, ...(await rpc("my_votes", { person: id })) } };
  },
  reviews: async (request) => {
    // Anyone may read them, signed in or not. ?film=…&sort=top or new&page=0, 20 at a time.
    const ask = new URL(request.url).searchParams, film = ask.get("film"), sort = ask.get("sort") ?? "top", page = ask.get("page") ?? "0";
    must(slugs([film]), "Which film?");
    must(["top", "new"].includes(sort) && /^\d{1,3}$/.test(page), "That page could not be read.");
    return { body: await rpc("film_reviews", { film, sort, page: Number(page) }), cache: "public, s-maxage=30, stale-while-revalidate=60" };
  },
  // Someone's picture. A new one gets a new address, so browsers may keep it.
  face: async (request) => {
    const id = new URL(request.url).searchParams.get("id") ?? "", picture = ID.test(id) && (await rpc("face_picture", { id }));
    if (!picture) throw new Stop(404, "There is no such picture.");
    return { raw: Buffer.from(picture, "base64"), headers: { "Content-Type": "image/jpeg", "Content-Security-Policy": "default-src 'none'" }, cache: "public, max-age=86400, s-maxage=600" };
  },
  // How many people here watched each film, in steps of 5. The page uses it to guess what else someone saw.
  seen: async () => ({ body: await rpc("seen_counts"), cache: "public, s-maxage=300, stale-while-revalidate=600" }),
  // Corrections the team made to films since the pages were built.
  fixes: async () => ({ body: await rpc("film_changes"), cache: "public, s-maxage=60, stale-while-revalidate=300" }),
  wrap: async (request) => { const { id } = await me(request); await limit(`wrap:${id}`, 30, 60); return { body: await rpc("my_wrap", { person: id }) }; },
  results: async () => {
    const results = await rpc("published_results");
    if (!results) throw new Stop(404, "The results are not out yet.");
    return { body: results, cache: "public, s-maxage=60, stale-while-revalidate=600" };
  },
};

const POST = {
  async join(request, form) {
    // A whole hostel can share one address, so this only stops a flood.
    await limit(`join:${hash(request.headers.get("x-real-ip") ?? "local").slice(0, 24)}`, 600, 3600);
    const name = line(form.name, 60), email = line(form.email, 120).toLowerCase(), learner = LEARNER.test(email), typed = form.college === "other" ? line(form.otherCollege, 100) : "", college = typed ? findCollege(typed) : COLLEGES.find((c) => c.id === form.college);
    must(name.length >= 2, "Enter your name.");
    must(learner || isGmail(email), "Enter your Gmail (…@gmail.com) or your learner ID (…@learner.manipal.edu).");
    must(college || typed.length >= 2, "Choose your college.");
    const back = form.back === true, mit = college?.id === MIT, year = mit ? form.year : null, branch = mit && !back ? line(form.branch, 60) : null;   // only the first time
    must(!mit || YEARS.includes(year), "Choose your year of study.");
    must(!mit || back || branch.length >= 2, "Enter your branch.");
    await limit(`email:${hash(mailbox(email)).slice(0, 24)}`, 10, 600);   // so nobody can keep guessing the name behind an email
    const teamKey = /(?:^|;\s*)rewind-key=([\w-]{43})(?:;|$)/.exec(request.headers.get("cookie") ?? "")?.[1];   // only admins have one: their account can't be taken by somebody who knows their details
    const token = randomBytes(32).toString("base64url"), enter = (proof) => rpc("join_rewind", { proof, back, name, email, college: college?.name ?? typed, mahe: !!college?.mahe || learner, year, branch, twin_ok: form.twinOk !== false, session: hash(token), key: teamKey ? hash(teamKey) : null });
    let joined = await enter();
    if (joined.pin) {   // Everything else was right, and this person set a PIN.
      if (form.pin === undefined) return { body: { joined: false, pin: true } };
      must(typeof form.pin === "string" && PIN.test(form.pin), "Enter your 4-digit PIN.");
      await limit(`pin:${joined.id}`, 10, 86400, "Too many tries with the PIN. Try again tomorrow, or change the PIN on a device where you are signed in.");
      if (!(await samePin(form.pin, joined.pin))) throw new Stop(403, "That is not the right PIN.");
      joined = await enter(joined.pin);
      if (joined.pin) throw new Stop(403, "That is not the right PIN.");   // It was changed at this very moment.
    }
    return { body: { joined: true, back: joined.back }, headers: { "Set-Cookie": cookie(token, DAYS * 86400, request) } };
  },
  async ratings(request, form) {
    const { id } = await me(request), list = form.ratings && typeof form.ratings === "object" && !Array.isArray(form.ratings) ? Object.entries(form.ratings) : [];
    must(list.length && list.length <= 300 && slugs(list.map(([s]) => s)) && list.every(([, n]) => n === 0 || isStars(n)), "Those ratings could not be read.");
    await limit(`rate:${id}`, 120, 60);
    return { body: await rpc("save_ratings", { person: id, ratings: Object.fromEntries(list) }) };
  },
  async ballot(request, form) {
    const { id } = await me(request), picks = form.picks;
    must(Array.isArray(picks) && picks.length <= 20 && picks.every((p) => p && typeof p.award === "string" && p.award.length < 30 && Number.isInteger(p.place ?? 1) && slugs([p.film]) && (p.name === undefined || (typeof p.name === "string" && p.name.length < 200))), "That ballot could not be read.");
    await limit(`ballot:${id}`, 30, 60);
    return { body: await rpc("save_ballot", { person: id, picks: picks.map((p) => ({ award: p.award, place: p.place ?? 1, film: p.film, name: p.name ?? "" })) }) };
  },
  async review(request, form) {
    const { id } = await me(request), body = text(form.body, 1501);
    must(slugs([form.film]), "Which film?");
    must(!body || body.length >= 20, "Write at least 20 letters.");
    must(body.length <= 1500, "Keep it under 1,500 letters.");
    await limit(`review:${id}`, 20, 60);
    return { body: await rpc("save_review", { person: id, film: form.film, body }) };
  },
  async like(request, form) {
    const { id } = await me(request);
    must(typeof form.review === "string" && ID.test(form.review) && typeof form.on === "boolean", "Which review?");
    await limit(`like:${id}`, 60, 60);
    return { body: await rpc("like_review", { person: id, review: form.review, on: form.on }) };
  },
  async report(request, form) {
    const { id } = await me(request);
    must(typeof form.review === "string" && ID.test(form.review), "Which review?");
    must(REASONS.includes(form.reason), "Say what is wrong with it.");
    await limit(`report:${id}`, 20, 600);
    return { body: await rpc("report_review", { person: id, review: form.review, reason: form.reason }) };
  },
  // Finds someone's 2026 films. Nothing is saved: they look through the list first, then it goes to /api/ratings.
  async letterboxd(request, form) {
    const { id } = await me(request);
    await limit(`letterboxd:${id}`, 15, 600);
    let films;
    if (form.films !== undefined) {   // from their own export file, read in the browser: checked like anything a visitor sends
      must(Array.isArray(form.films) && form.films.length <= 1000, "That file could not be read.");
      films = form.films.flatMap((f) => (f && f.year === 2026 && (f.stars === 0 || isStars(f.stars)) &&   // 0: watched, but no stars given
         line(f.title, 200) ? [{ title: line(f.title, 200), year: 2026, tmdb: null, stars: f.stars }] : []));
    } else films = await fetchFeed(form.username);
    const own = form.films ? {} : { sent: films.filter((f) => f.year === 2026).map(({ title, stars }) => ({ title, stars })) };   // so the page can look for other spellings
    return { body: { films: films.length ? await rpc("match_films", { films }) : {}, ...own } };
  },
  // Whether their Theatre Twin may see their name.
  async twin(request, form) {
    const { id } = await me(request);
    must(typeof form.ok === "boolean", "Yes or no?");
    await limit(`twin:${id}`, 30, 60);
    return { body: await rpc("save_twin_choice", { person: id, twin_ok: form.ok }) };
  },
  // An optional PIN for signing in on other devices, or an empty one to take it away.
  async pin(request, form) {
    const { id } = await me(request);
    must(form.pin === "" || (typeof form.pin === "string" && PIN.test(form.pin)), "Enter 4 digits.");
    must(!form.pin || !EASY(form.pin), "That one is easy to guess. Pick another.");
    await limit(`pinset:${id}`, 10, 600);
    return { body: await rpc("save_pin", { person: id, pin: form.pin ? await lockPin(form.pin) : null }) };
  },
  // Their picture, or an empty one to take it away.
  async face(request, form) {
    const { id } = await me(request), picture = form.picture === "" ? "" : readFace(form.picture);
    await limit(`face:${id}`, 10, 600);
    return { body: await rpc("save_face", { person: id, picture }) };
  },
  async signout(request) {
    const session = sessionOf(request);
    if (session) await rpc("sign_out", { session });
    return { body: { out: true }, headers: { "Set-Cookie": cookie("", 0, request) } };
  },
  async forget(request) {
    const { id } = await me(request);
    return { body: await rpc("forget_me", { person: id }), headers: { "Set-Cookie": cookie("", 0, request) } };
  },
};

async function readForm(request) {
  // Other websites can't send JSON here, nor pretend to be ours.
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== (request.headers.get("host") ?? new URL(request.url).host)) throw new Stop(403, "That request came from another website.");
  must((request.headers.get("content-type") ?? "").startsWith("application/json"), "Send JSON.");
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw new Stop(413, "That is too much at once.");
  const body = await request.text();
  if (body.length > MAX_BODY) throw new Stop(413, "That is too much at once.");
  let form;
  try { form = JSON.parse(body); } catch { /* answered below */ }
  must(form && typeof form === "object" && !Array.isArray(form), "That could not be read.");
  return form;
}

/** Runs one address and turns whatever comes of it into an answer. Also used by panel.js. */
export async function reply(request, work) {
  const answer = (status, body, headers = {}, cookies = []) => { const r = Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } }); for (const c of cookies) r.headers.append("Set-Cookie", c); return r; };
  try {
    const { body, raw, cache, headers, cookies } = await work(() => readForm(request));
    if (raw) return new Response(raw, { headers: { "Cache-Control": cache, "X-Content-Type-Options": "nosniff", ...headers } });
    return answer(200, body, { ...(cache && { "Cache-Control": cache }), ...headers }, cookies);
  } catch (e) {
    if (e instanceof Stop) return answer(e.status, { error: e.message });
    console.error(e);
    return answer(500, { error: "Something went wrong on our side. Nothing was saved. Please try again." });
  }
}
export const handle = (request) => reply(request, async (form) => {
  const name = new URL(request.url).pathname.replace(/^\/api\//, ""), routes = { GET, POST }[request.method], route = routes && Object.hasOwn(routes, name) ? routes[name] : null;
  if (!route) throw new Stop(404, "There is nothing here.");
  return route(request, request.method === "POST" ? await form() : undefined);
});
