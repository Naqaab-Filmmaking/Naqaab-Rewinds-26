"""Reads each new poster once and stores three of its own colours, so the page can paint a card before the picture arrives.
Needs `playwright` and Microsoft Edge. Without them the page still works: new posters start from a plain colour."""
import asyncio, base64, json, pathlib, site, sys, time
sys.path.append(site.getusersitepackages())   # Packages installed for one user only are found too, even if Python was told to ignore them.
C = pathlib.Path(__file__).resolve().parent.parent / "data" / "cache"; OUT = C / "colors.json"
JS = """async ([type, data]) => { const b = await (await fetch(`data:${type};base64,${data}`)).blob(), p = await createImageBitmap(b);
  const W = 24, H = 36, c = new OffscreenCanvas(W, H).getContext('2d'); c.drawImage(p, 0, 0, W, H); const d = c.getImageData(0, 0, W, H).data, s = [];
  // Average each third of the poster. Strong colours count for more, or every poster would average out to brown.
  for (let t = 0; t < 3; t++) { let r = 0, g = 0, l = 0, n = 0; for (let k = t * W * H / 3 * 4; k < (t + 1) * W * H / 3 * 4; k += 4) { const w = 12 + Math.max(d[k], d[k+1], d[k+2]) - Math.min(d[k], d[k+1], d[k+2]); r += d[k] * w; g += d[k+1] * w; l += d[k+2] * w; n += w; }
    s.push([r, g, l].map(v => Math.round(v / n / 17).toString(16)).join('')); }
  return [s.join(''), p.width, p.height, b.size]; }"""

async def main():
    have = json.load(open(OUT, encoding="utf8")) if OUT.exists() else {}
    want = [f["poster"] for f in sorted(json.load(open(C / "report.json", encoding="utf8")), key=lambda f: -f["known"]) if f["poster"] and not f.get("tint")]; todo = [u for u in want if u not in have]
    if not todo: return print("colours: nothing new")
    try: from playwright.async_api import async_playwright
    except ImportError: return print("colours: skipped, playwright is not installed")
    save = lambda: json.dump({u: have[u] for u in want if u in have}, open(OUT, "w", encoding="utf8"), separators=(",", ":"))
    async with async_playwright() as p:
        b = await p.chromium.launch(channel="msedge"); page = await (await b.new_context(user_agent="movie-index/1.0")).new_page(); free = done = later = 0; start = time.time()
        async def one(u):
            nonlocal free, later; bad = wait = 0
            while bad < 3 and wait < 20:
                if time.time() < free: await asyncio.sleep(free - time.time())
                try:
                    r = await page.request.get(u, timeout=25000)
                    if r.status == 429: free = time.time() + int(r.headers.get("retry-after", 1)) + .2; wait += 1; later += 1; continue   # Too fast: pause as long as Wikipedia asks, then try the same poster again.
                    if not r.ok: raise IOError(r.status)
                    have[u] = await page.evaluate(JS, [r.headers.get("content-type", "image/jpeg").split(";")[0], base64.b64encode(await r.body()).decode()]); return
                except Exception: bad += 1; await asyncio.sleep(2 * bad)
        queue = iter(todo)
        async def work():
            nonlocal done
            for u in queue:
                await one(u); done += 1
                if done % 20 == 0: save(); print(f"colours: {done} of {len(todo)}, {time.time() - start:.0f} s, asked to wait {later} times", flush=True)
        await asyncio.gather(work(), work()); save(); await b.close()   # Two at once is what Wikipedia allows.
    print("colours: could not read", [u for u in todo if u not in have])
asyncio.run(main())
