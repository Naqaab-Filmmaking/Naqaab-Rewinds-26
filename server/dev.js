// npm run dev: the whole site with working sign-in and voting at http://localhost:8027, all on this computer.
// Votes are kept in .private/dev-db. Voting is always open here; delete that folder to start afresh.
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { handle } from "./app.js";
import { handleAdmin, handlePage } from "./panel.js";
import { rpc } from "./db.js";
import { readFilms } from "./films.js";
import { fillLocal, openLocal } from "./local.js";
import { readMembers } from "./members.js";

const ROOT = path.resolve(import.meta.dirname, ".."), SITE = path.join(ROOT, "site"), PORT = 8027;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".js": "text/javascript; charset=utf-8", ".webp": "image/webp", ".woff": "font/woff" };
await mkdir(path.join(ROOT, ".private"), { recursive: true });
const db = await openLocal(path.join(ROOT, ".private", "dev-db"));
await fillLocal(db, readFilms());
await db.query("update settings set opens_at = now() - interval '1 day', closes_at = now() + interval '30 days'");

const members = await readFile(path.join(ROOT, ".private", "members.csv"), "utf8").then(readMembers, () => []);
if (members.length) await rpc("set_members", { members });
// The admin panel on this computer: .private/local-admin.json says who is the superadmin here, such as {"member": "NQ0001", "name": "Asha"}.
const boss = await readFile(path.join(ROOT, ".private", "local-admin.json"), "utf8").then(JSON.parse, () => null);
if (boss && !(await db.query("select 1 from admins where role = 'superadmin' and password is not null")).rows.length) {
  const code = randomBytes(32).toString("base64url"); await rpc("make_superadmin", { ...boss, replace: true, invite: createHash("sha256").update(code).digest("hex") });
  await writeFile(path.join(ROOT, ".private", "local-admin-link.txt"), `http://localhost:${PORT}/admin#welcome=${code}\n`);
  console.log("The link to choose the admin password on this computer is in .private/local-admin-link.txt");
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    const parts = []; for await (const p of req) parts.push(p);
    const answer = await (url.pathname.startsWith("/api/admin/") ? handleAdmin : handle)(new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(parts) }));
    res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), ...(answer.headers.has("set-cookie") && { "Set-Cookie": answer.headers.getSetCookie() }) });
    return res.end(Buffer.from(await answer.arrayBuffer()));
  }
  if (/^\/admin(\/|$)/.test(url.pathname)) { const page = await handlePage(new Request(url, { headers: req.headers })); res.writeHead(page.status, Object.fromEntries(page.headers)); return res.end(Buffer.from(await page.arrayBuffer())); }
  let name; try { name = decodeURIComponent({ "/": "/index.html" }[url.pathname] ?? url.pathname); } catch { name = "/nothing"; }   // A broken address must not stop the server.
  const file = path.join(SITE, path.normalize(name));
  const body = file.startsWith(SITE + path.sep) ? await readFile(file).catch(() => null) : null;
  res.writeHead(body ? 200 : 404, { "Content-Type": body ? (TYPES[path.extname(file)] ?? "application/octet-stream") : TYPES[".html"], "Cache-Control": "no-store" });
  res.end(body ?? (await readFile(path.join(SITE, "404.html"))));
}).listen(PORT, "127.0.0.1", () => console.log(`REWIND is at http://localhost:${PORT}`));
