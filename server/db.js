// The one way to the database: every call is one function from supabase/migrations.
// On the live site it goes to Supabase. In tests and `npm run dev`, use() puts a database on this computer in its place.
let local;
export const use = (call) => (local = call);

/** A message the visitor may read, with the status that goes with it. */
export class Stop extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const STATUS = { signin: 401, closed: 403, taken: 409, unknown: 404, invalid: 400, forbidden: 403 };
/** The database says "invalid: Please check…". Anything else is a fault of ours, and its words stay in the log. */
export function explain(message) {
  const [, kind, words] = /^(\w+): ([\s\S]+)$/.exec(message ?? "") ?? [];
  return STATUS[kind] ? new Stop(STATUS[kind], words) : new Error(message);
}

export async function rpc(name, p = {}) {
  if (local) return local(name, p);
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are not set");
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ p }), signal: AbortSignal.timeout(8000),
  });
  if (res.ok) return res.json();
  throw explain((await res.json().catch(() => ({}))).message ?? `${name} failed (${res.status})`);
}
