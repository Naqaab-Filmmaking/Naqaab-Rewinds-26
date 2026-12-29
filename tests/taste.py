"""Checks the taste model. Everything it works out stays in the database; the site only gets the row "Similar films".
Runs the real page in a real browser too (Microsoft Edge must be installed).

    python tests/taste.py"""
import asyncio, collections, json, pathlib, re, sqlite3, sys
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding="utf8"); ROOT = pathlib.Path(__file__).resolve().parent.parent; SITE = ROOT / "site"; URL = (SITE / "index.html").as_uri()
db = sqlite3.connect(f"file:{ROOT / 'data' / 'movies.db'}?mode=ro", uri=True); q = lambda s, *a: db.execute(s, a).fetchall(); bad = []; count = 0
def check(name, ok, more=""):
    global count; count += 1
    if not ok: bad.append(name); print("FAILED", name, more)

page = (SITE / "index.html").read_text(encoding="utf8"); D = json.loads(re.search(r"window\.FILMS=(\{.*?\})</script>", page)[1]); T = D["t"].split("\n"); N = len(T); IMDB = D["m"].split("\n")
SIGNS = [chr(c) for c in range(35, 127) if chr(c) not in "\\`"]; num = lambda s: SIGNS.index(s[0]) * 90 + SIGNS.index(s[1]); flat = lambda s: re.sub(r"\s+", " ", s)

# ---------- the database ----------
films = {i: flat(t) for i, t in q("SELECT id, title FROM movies")}; near = collections.defaultdict(list)
for a, b, l, w in q("SELECT movie_id, similar_id, likeness, because FROM similar_movies ORDER BY movie_id, place"): near[a].append((b, l, w))
check("no film is similar to itself", all(b != a for a, x in near.items() for b, *_ in x)); check("no film twice in one list", all(len({b for b, *_ in x}) == len(x) for x in near.values()))
check("every link is between two real films", all(a in films and b in films for a, x in near.items() for b, *_ in x)); check("every link has a reason", all(w for x in near.values() for *_, w in x), sum(not w for x in near.values() for *_, w in x))
check("likeness lies between .3 and 1", all(.3 <= l <= 1.001 for x in near.values() for _, l, _ in x)); placed = q("SELECT count(*) FROM movie_taste WHERE map_x IS NOT NULL")[0][0]
check("films with a place are the films with a group", placed == q("SELECT count(DISTINCT movie_id) FROM movie_groups")[0][0]); check("most films have a group", placed > .8 * N, placed); check("most films have similar films", len(near) > .9 * N, len(near))
check("every group has films", all(n for n, in q("SELECT count(m.movie_id) FROM taste_groups g LEFT JOIN movie_groups m ON m.group_id=g.id GROUP BY g.id")))
def alike(a, b, few=10): return b in [films[x[0]] for x in near[next(i for i, t in films.items() if t == a)][:few]]
check("Scream 7 is close to another slasher", alike("Scream 7", "The Strangers - Chapter 3")); check("Prada is close to The Intern", alike("The Devil Wears Prada 2", "The Intern"))

# ---------- what reaches the site ----------
seen = wrong = 0; by_title = collections.defaultdict(list); odd = []
for i, t, m in q("SELECT id, title, coalesce(imdb_id, '') FROM movies"): by_title[flat(t), m[2:]].append(i)
rows = [by_title[flat(t), m] for t, m in zip(T, IMDB)]; check("every film on the page is in the database", all(rows)); files = sorted((SITE / "alike").glob("*.js"), key=lambda p: int(p.stem))
for p in files:
    text = p.read_text(encoding="utf8"); d = json.loads(re.fullmatch(r"\(window\.ALIKE\|\|=\{\}\)\[\d+\]=(\".*\");?\s*", text, re.S)[1]).split("\n")
    for k, r in enumerate(d):
        i = int(p.stem) * 500 + k; seen += 1; got = [num(r[c:c + 2]) for c in range(0, len(r), 2)]
        if len(r) % 2 or len(got) > 10 or i in got: odd.append(T[i])
        if not any([T[x] for x in got] == [flat(films[b]) for b, *_ in near[x]][:10] for x in rows[i]): wrong += 1
check("the similar films on the site are those in the database", seen == N and not wrong, (seen, wrong)); check("and nothing else is in those files", not odd, odd[:3])
check("no map and no page of groups", sorted(p.name for p in SITE.iterdir()) == ["404.html", "alike", "assets", "film", "index.html", "names", "sense", "watch.js", "who"], [p.name for p in SITE.iterdir()]); check("the page's data holds nothing from the model", not {"tastes", "taste", "map", "x", "y", "groups"} & set(D), list(D))
code = re.sub(r"window\.FILMS=\{.*?\}</script>", "", page); words = re.findall(r"(?i)\btaste|likeness|cluster|\bgroups?\b|\bmap\.js", re.sub(r'role="group"|view-transition-group|has the same taste as you', "", code)); check("the page's code says nothing about it", not words, words[:5])
shown = {g for g, in q("SELECT name FROM taste_groups")} & {x.strip() for x in re.findall(r">([^<>]{3,40})<", code)}; check("no group name in the page", not shown, shown)

# ---------- in the browser ----------
async def run(pw, name, w, h, touch):
    say = lambda t: f"{name}: {t}"; b = await pw.chromium.launch(channel="msedge"); c = await b.new_context(viewport=dict(width=w, height=h), has_touch=touch, is_mobile=touch); p = await c.new_page(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
    svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#456"/></svg>'
    async def answer(r):
        if r.request.url.startswith("file:"): await r.continue_()
        elif r.request.resource_type == "image": await r.fulfill(content_type="image/svg+xml", body=svg)
        else: await r.fulfill(content_type="application/json", body='{"meta":{"description":"A story."}}', headers={"access-control-allow-origin": "*"})
    await p.route("**/*", answer); js = p.evaluate; wait = p.wait_for_timeout; press = lambda l: l.tap() if touch else l.click()
    title = lambda: js("document.querySelector('#film[open] #ft')?.textContent || ''"); row = lambda k: p.locator(".alike li a").nth(k)
    # From film to film, back one at a time, and out in one go.
    await p.goto(URL); await press(p.locator("#list li:nth-child(2) a")); await p.wait_for_selector(".alike:not([hidden]) li"); first = await title(); names = await js("[...document.querySelectorAll('.alike .name')].map(x=>x.textContent)")
    check(say("a film shows its similar films"), names == [films[x[0]] for x in near[next(i for i, t in films.items() if t == first)][:10]], names[:3]); check(say("only posters and titles, no numbers or reasons"), await js("[...document.querySelectorAll('.alike li')].every(x=>x.textContent.trim()===x.querySelector('.name').textContent.trim()||x.querySelector('.poster').textContent)") and await js("document.querySelector('.alike h3').textContent") == "Similar films")
    check(say("similar posters are 2:3 and inside the window"), await js("(()=>{const f=document.getElementById('film').getBoundingClientRect();return [...document.querySelectorAll('.alike .poster')].every(x=>Math.abs(x.offsetHeight/x.offsetWidth-1.5)<.02&&x.offsetWidth>90)&&document.getElementById('film').scrollWidth<=f.width+1})()"))
    await row(1).scroll_into_view_if_needed(); await press(row(1)); await wait(700); second = await title(); check(say("a similar film opens"), second == names[1], second); check(say("and the window starts at its top"), await js("document.getElementById('film').scrollTop") == 0)
    await p.go_back(); await wait(500); check(say("Back returns to the film before"), await title() == first, await title()); await p.go_back(); await wait(700); check(say("Back again returns to the list"), await title() == "" and not await js("location.hash"), await js("[document.querySelector('#film').open,document.querySelector('#film').className,location.hash,history.length,JSON.stringify(history.state)]"))
    await press(p.locator("#list li:nth-child(1) a"))
    for _ in range(3): await p.wait_for_selector(".alike:not([hidden]) li a"); await row(0).scroll_into_view_if_needed(); await press(row(0)); await wait(600)
    # The X goes back to the film before, and closes the window when there is none. A tap beside the window leaves all of them at once.
    before = await js("location.hash"); await press(p.locator("#film .x")); await wait(700); check(say("the X goes back to the film before"), await title() != "" and await js("location.hash") not in ("", before) and await js("history.state?.n") == 3, await js("[location.hash, history.state?.n]"))
    await js("document.getElementById('film').click()"); await wait(800); check(say("a tap beside the window leaves all of them at once"), await title() == "" and not await js("location.hash"), await js("location.hash"))
    await press(p.locator("#list li:nth-child(2) a")); await p.wait_for_selector(".alike:not([hidden]) li a"); await press(p.locator("#film .x")); await wait(800); check(say("the X of the first film closes the window"), await title() == "" and not await js("location.hash"), await js("location.hash"))
    # Names are far enough apart for a finger.
    if touch:
        await js("location.hash='#film=the-odyssey'"); await press(p.locator("#film .more")); await wait(200); tall = await js("Math.min(...[...document.querySelectorAll('#film .cast li')].map(x=>x.offsetHeight))"); check(say("each name of the cast is 44px high"), tall >= 44, tall); await p.go_back(); await wait(500)
    # The same when the page was opened by a shared link to a film.
    await p.goto("about:blank"); await p.goto(URL + "#film=toy-story-5"); await p.wait_for_selector(".alike:not([hidden]) li a"); await row(0).scroll_into_view_if_needed(); await press(row(0)); await wait(700); await js("document.getElementById('film').click()"); await wait(800)
    check(say("a tap beside also leaves a film opened by a shared link"), await title() == "" and not await js("location.hash"), await js("location.hash"))
    # When the file cannot be loaded, the film opens all the same.
    await p.route("**/alike/*", lambda r: r.abort()); await p.goto("about:blank"); await p.goto(URL); await press(p.locator("#list li:nth-child(1) a")); await wait(700); check(say("a film opens without its similar films"), await title() != "" and await js("document.querySelector('.alike').hidden"))
    check(say("no errors on the page"), not errors, errors); await b.close()
async def main():
    async with async_playwright() as pw: await asyncio.gather(run(pw, "desktop", 1366, 860, False), run(pw, "phone", 390, 844, True), run(pw, "small phone", 360, 640, True))
asyncio.run(main()); print(f"{count - len(bad)} of {count} checks passed"); sys.exit(bool(bad))
