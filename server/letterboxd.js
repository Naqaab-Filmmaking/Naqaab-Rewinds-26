// Reads someone's public Letterboxd feed by username. It holds only their latest entries. We never ask for a password.
import { Stop } from "./db.js";

const USERNAME = /^[A-Za-z0-9_]{2,15}$/;
const TOO_BIG = 2_000_000;
const letter = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");
const plain = (s) => s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => letter(parseInt(n, x ? 16 : 10)))
  .replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[n]);

/** The rated films in a feed, newest first. */
export function readFeed(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const tag = (name) => { const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item); return m ? plain(m[1].trim()) : ""; };
    const film = { title: tag("letterboxd:filmTitle"), year: Number(tag("letterboxd:filmYear")), tmdb: Number(tag("tmdb:movieId")) || null, stars: Number(tag("letterboxd:memberRating")) };
    return film.title && isStars(film.stars) ? [film] : [];
  });
}
export const isStars = (n) => typeof n === "number" && n >= 0.5 && n <= 5 && Number.isInteger(n * 2);

export async function fetchFeed(username, get = fetch) {
  const name = String(username ?? "").trim().replace(/^@/, "");
  if (!USERNAME.test(name)) throw new Stop(400, "That doesn't look like a Letterboxd username.");
  let res;
  try { res = await get(`https://letterboxd.com/${name.toLowerCase()}/rss/`, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "naqaab-rewind/1.0" } }); }
  catch { throw new Stop(502, "Letterboxd didn't answer. Try again, or add your films by hand."); }
  if (res.status === 404) throw new Stop(404, "There is no Letterboxd account with that username.");
  if (!res.ok) throw new Stop(502, "Letterboxd didn't let us read that account. Add your films by hand, or upload your export.");
  if (Number(res.headers?.get?.("content-length")) > TOO_BIG) throw new Stop(502, "That feed is too big to read.");
  const xml = await res.text();
  if (xml.length > TOO_BIG) throw new Stop(502, "That feed is too big to read.");
  return readFeed(xml);
}
