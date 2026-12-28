"""Searches in whole sentences, on the finished page, checked against the database: python tests/search.py"""
import asyncio, collections, json, pathlib, re, sqlite3, sys
from playwright.async_api import async_playwright
sys.stdout.reconfigure(encoding="utf8"); ROOT = pathlib.Path(__file__).resolve().parent.parent; db = sqlite3.connect(f"file:{(ROOT / 'data' / 'movies.db').as_posix()}?mode=ro", uri=True); bad = []; count = 0
def check(name, ok, seen=""):
    global count; count += 1
    if not ok: bad.append(name); print("FAILED", name, seen)
def films(*rules):
    """Titles of the films that fit every rule: ("music", name), ("lang", name) or ("genre", name)."""
    out = None
    for kind, v in rules:
        if kind in ("lang", "genre"): t = {"lang": "SELECT movie_id FROM movie_languages WHERE language=?", "genre": "SELECT movie_id FROM movie_genres WHERE genre=?"}[kind]; got = {i for i, in db.execute(t, (v,))}
        else: roles = {"any": "actor director screenplay writer story music", "writer": "screenplay writer story"}.get(kind, kind).split(); got = {i for i, in db.execute(f"SELECT movie_id FROM credits c JOIN people p ON p.id=c.person_id WHERE p.name=? AND c.role IN ({','.join('?' * len(roles))})", (v, *roles))}
        out = got if out is None else out & got
    return sorted(t for t, in db.execute(f"SELECT title FROM movies WHERE id IN ({','.join(map(str, out)) or 0})"))
A, R, Z = "Anirudh Ravichander", "A. R. Rahman", "Zendaya"
EXACT = {   # The films must be these and no others.
    "music by anirudh ravichander": [("music", A)], "anirudh ravichander songs": [("music", A)], "Tamil films with music by Anirudh Ravichander": [("music", A), ("lang", "Tamil")], "a r rahman hindi": [("any", R), ("lang", "Hindi")], "tom holland and zendaya": [("any", "Tom Holland"), ("any", Z)],
    "directed by christopher nolan starring matt damon": [("director", "Christopher Nolan"), ("actor", "Matt Damon")], "mammootty mohanlal": [("any", "Mammootty"), ("any", "Mohanlal")], "akshay kumar comedy": [("any", "Akshay Kumar"), ("genre", "Comedy")], "scored by hans zimmer": [("music", "Hans Zimmer")], "english hans zimmer": [("any", "Hans Zimmer"), ("lang", "English")], "srk": [("any", "Shah Rukh Khan")]}
FIRST = {"the odyssey": "The Odyssey", "peddi": "Peddi", "spider man": "Spider-Man: Brand New Day", "toxic": "Toxic", "king": "King", "hail mary": "Hail Mary", "project hail": "Project Hail Mary", "the avengers doomsday": "Avengers: Doomsday", "christoper nolan": "The Odyssey", "films like christopher nolan": "The Odyssey", "vijay": None}
WHO = {"composer of peddi": (R,), "who directed the odyssey": ("Christopher Nolan",), "peddi cast": ("Ram Charan", "Janhvi Kapoor"), "tamil composers": (A,), "drishyam director": ("Jeethu Joseph",), "zendaya": (Z,)}
JOBS = {"malayalam actresses": ("actor", "Malayalam"), "horror directors": ("director", None), "tulu actors": ("actor", "Tulu"), "korean directors": ("director", "Korean")}
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel="msedge"); p = await b.new_page(viewport=dict(width=390, height=844)); errors = []; p.on("pageerror", lambda e: errors.append(str(e))); await p.route(re.compile("^https:"), lambda r: r.abort())
        async def ask(q):
            await p.goto("about:blank"); await p.goto((ROOT / "site" / "index.html").as_uri() + "#q=" + q.replace(" ", "+")); await p.wait_for_timeout(650)
            return await p.evaluate("""()=>({n:+document.getElementById('count').querySelector('strong').textContent.replace(/,/g,''),near:/closest/.test(document.getElementById('count').textContent),top:[...document.querySelectorAll('#list .name')].map(x=>x.textContent),who:document.getElementById('crowd').hidden?[]:[...document.querySelectorAll('#crowd a')].map(a=>a.querySelector(':scope>span:last-child b').textContent)})""")
        await p.goto((ROOT / "site" / "index.html").as_uri())
        for q, rules in EXACT.items(): r = await ask(q); want = films(*rules); check(f"{q}: exactly the right films", want and sorted(r["top"]) == want and r["n"] == len(want) and not r["near"], (r["top"], want))
        for q, t in FIRST.items():
            r = await ask(q)
            if t: check(f"{q}: {t} comes first", r["top"][:1] == [t], r["top"][:3])
        for q, names in WHO.items(): r = await ask(q); check(f"{q}: the right people", all(n in r["who"] for n in names), r["who"][:5])
        for q, (role, lang) in JOBS.items():
            r = await ask(q); fit = {n for n, in db.execute("SELECT DISTINCT p.name FROM people p JOIN credits c ON c.person_id=p.id JOIN movies m ON m.id=c.movie_id WHERE c.role=? AND (? IS NULL OR m.id IN (SELECT movie_id FROM movie_languages WHERE language=?))", (role, lang, lang))}; check(f"{q}: people who do that", len(r["who"]) >= 3 and set(r["who"]) <= fit, [x for x in r["who"] if x not in fit] or r["who"])
        r = await ask("vijay"); check("a single name finds the films of its best-known people", "Jana Nayagan" in r["top"], r["top"][:6])
        r = await ask("lawyer malayalam"); check("a subject and a language", 0 < r["n"] < 60 and set(r["top"]) <= set(films(("lang", "Malayalam"))), r)
        r = await ask("heist"); check("a subject finds more than titles", r["n"] > 40, r["n"]); r = await ask("xqzv blorp"); check("nonsense finds nothing", r["n"] == 0, r)
        check("no errors on the page", not errors, errors[:3]); await b.close()
# No scores or anything else of the model in the word files.
for f in (ROOT / "site" / "sense").glob("*.js"):
    for l in filter(None, json.loads(re.fullmatch(r"\(window\.SENSE\|\|=\{\}\)\[\d+\]=(\".*\")", f.read_text(encoding="utf8"), re.S)[1]).split("\n")):
        w, rows = l.split("|", 1)
        if not re.fullmatch(r"[^\W\d_]+", w) or len(rows) % 2: bad.append(l[:40]); print("FAILED word file", l[:40])
asyncio.run(main()); print(f"{count - len(bad)} of {count} checks passed"); sys.exit(bool(bad))
