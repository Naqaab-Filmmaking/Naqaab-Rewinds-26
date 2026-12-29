"""Puts credits, people and synopses into the database, and writes the small files the site loads when a film, a person or a name is asked for. build.py calls it; the matching itself is done by credits.py.

    data/movies.db     people, credits (who did what in which film), synopses, and the views film_credits (one line per film) and filmographies (one line per person and film)
    site/film/N.js     25 films to a file: cast with characters, director, screenplay, story, music, the synopsis where it is our own, and stills from the trailers (pictures.py)
    site/who/N.js      every person with their films of 2026, spread over 256 files by their address
    site/names/N.js    the names for the search box, spread over 256 files by the first three letters of each word in them"""
import collections, json, pathlib, re, sys, unicodedata
ROOT = pathlib.Path(__file__).resolve().parent.parent; sys.path.append(str(ROOT / "taste"))
from publish import two
from makers import maker
ROLES = dict(cast="c", director="d", writer="w", story="s", music="m"); PER_FILE, SHELVES = 25, 256

def read():
    load = lambda *p: json.loads(ROOT.joinpath(*p).read_text(encoding="utf8")) if ROOT.joinpath(*p).exists() else {}
    c = load("data", "credits.json"); return dict(films=c.get("films", {}), people=c.get("people", {}), photos=load("data", "cache", "photos.json"), pictures=load("data", "cache", "pictures.json"), texts=load("by-hand", "synopses.json"))
def directors(P, slug): return ", ".join(tidy(P["people"][a]["name"]) for a in P["films"].get(slug, {}).get("director", []))

# ---------- the same rules as in web/app.js ----------
def tidy(s): return re.sub(r"\s+", " ", re.sub("[\u2010-\u2015]", "-", s).replace("|", "/")).strip()   # No long dashes on the site, and | separates fields.
def fold(s):
    s = re.sub("[\u0300-\u036f'\u2019\u02bb`]", "", unicodedata.normalize("NFKD", s)).lower().replace("&", " and ")
    for x, y in (("ß", "ss"), ("ø", "o"), ("đ", "d"), ("ð", "d"), ("ł", "l"), ("ı", "i"), ("æ", "ae")): s = s.replace(x, y)
    return s
def address(name): return re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-")
def words(s): return "".join(c if unicodedata.category(c)[0] in "LNM" else " " for c in fold(s)).split()
def shelf(s):
    h = 0
    for c in s: h = (h * 31 + ord(c)) % 4294967296
    return h % SHELVES

def photo(P, w):
    """Only photos whose maker and licence are known, because both have to be named beside the picture."""
    p = P["photos"].get(w["photo"]) or {}; m = re.fullmatch(r"https://upload\.wikimedia\.org/wikipedia/commons/\w/(\w\w)/(.+\.(?:jpe?g|png|webp))", p.get("url", ""), re.I)
    by = tidy(maker(p.get("by") or ""))
    if not m or not p.get("licence") or (not by and not re.search(r"public domain|cc0", p["licence"], re.I)): return None
    return dict(p, by=by, file=f"{m[1]}/{m[2]}", small=p["w"] <= 250)

def database(db, P, ids, live):
    """ids: address of a film -> its number in the database. live: address -> where the site reads the synopsis when it is not our own. "facts only" marks a line about a film whose story nobody has published."""
    db.executescript("""DROP VIEW IF EXISTS film_credits; DROP VIEW IF EXISTS filmographies; DROP TABLE IF EXISTS people_search; DROP TABLE IF EXISTS credits; DROP TABLE IF EXISTS people; DROP TABLE IF EXISTS synopses; DROP TABLE IF EXISTS movie_pictures;
    CREATE TABLE people(id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, other_names TEXT, about TEXT, born INTEGER, films INTEGER NOT NULL, photo_url TEXT, photo_by TEXT, photo_licence TEXT, photo_page TEXT, wikidata_id TEXT, tmdb_id INTEGER);
    CREATE TABLE credits(movie_id INTEGER NOT NULL REFERENCES movies(id), role TEXT NOT NULL CHECK(role IN ('actor','director','screenplay','writer','story','music')), place INTEGER NOT NULL, person_id INTEGER NOT NULL REFERENCES people(id), character TEXT, PRIMARY KEY(movie_id, role, place)) WITHOUT ROWID;
    CREATE TABLE synopses(movie_id INTEGER PRIMARY KEY REFERENCES movies(id), synopsis TEXT, source TEXT NOT NULL CHECK(source IN ('own words','facts only','film catalogue','Wikipedia')), written_from TEXT);
    CREATE TABLE movie_pictures(movie_id INTEGER NOT NULL REFERENCES movies(id), place INTEGER NOT NULL, url TEXT NOT NULL, PRIMARY KEY(movie_id, place)) WITHOUT ROWID;""")
    for s, i in ids.items():
        stills = [f"https://i.ytimg.com/vi/{v}/{'maxres' if big else 'sd'}{x[0]}.jpg" for v, big, a in P["pictures"].get(P["imdb"].get(s), {}).get("v", []) for x in a]
        db.executemany("INSERT INTO movie_pictures VALUES(?,?,?)", [(i, n, u) for n, u in enumerate(stills, 1)])
    number = {}
    for i, (a, w) in enumerate(P["people"].items(), 1):
        n = len({f[0] for f in w["films"] if f[0] in ids})
        if not n: continue
        number[a] = i; p = photo(P, w) or {}
        db.execute("INSERT INTO people VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", (i, a, tidy(w["name"]), "; ".join(map(tidy, w["also"])) or None, w["about"] or None, int(w["born"]) if re.fullmatch(r"\d{4}", w["born"] or "") else None, n, p.get("url"), p.get("by") or None, p.get("licence"), p.get("page"), w["wikidata"] or None, w["tmdb"] or None))
    for s, c in P["films"].items():
        if s not in ids: continue
        for role in ROLES:
            job = "actor" if role == "cast" else c.get("as", "").lower().replace("story", "writer") if role == "writer" else role
            db.executemany("INSERT INTO credits VALUES(?,?,?,?,?)", [(ids[s], job, n, number[a], tidy(x) or None) for n, (a, x) in enumerate((x if role == "cast" else (x, "") for x in c.get(role, [])), 1)])
    db.executemany("INSERT INTO synopses VALUES(?,?,?,?)", [(i, P["texts"][s]["text"], "facts only" if P["texts"][s].get("facts") else "own words", P["texts"][s].get("from") or None) if s in P["texts"] else (i, None, live[s], None) for s, i in ids.items() if s in P["texts"] or s in live])
    names = lambda role: f"(SELECT group_concat(name, ', ') FROM (SELECT p.name FROM credits c JOIN people p ON p.id=c.person_id WHERE c.movie_id=m.id AND c.role IN ({role}) ORDER BY c.place))"
    db.executescript(f"""CREATE INDEX idx_credits_person ON credits(person_id, role); CREATE INDEX idx_people_name ON people(name COLLATE NOCASE); CREATE INDEX idx_people_films ON people(films DESC);
    CREATE VIRTUAL TABLE people_search USING fts5(name, other_names, content='people', content_rowid='id', tokenize='unicode61 remove_diacritics 2'); INSERT INTO people_search(people_search) VALUES('rebuild');
    CREATE VIEW film_credits AS SELECT m.id, m.title, {names("'actor'")} AS starring, {names("'director'")} AS director, {names("'screenplay','writer'")} AS screenplay, {names("'story'")} AS story, {names("'music'")} AS music, y.synopsis, y.source AS synopsis_source FROM movies m LEFT JOIN synopses y ON y.movie_id=m.id;
    CREATE VIEW filmographies AS SELECT p.name, c.role, c.character, m.title, m.release_date, p.id AS person_id, m.id AS movie_id FROM people p JOIN credits c ON c.person_id=p.id JOIN movies m ON m.id=c.movie_id;""")

def site(P, order, langs):
    """order: addresses of the films as they stand on the page. The files name films by that row, so they carry the page's stamp and an old copy is never mixed with a new page."""
    row = {s: i for i, s in enumerate(order)}; people = {a: w for a, w in P["people"].items() if any(f[0] in row for f in w["films"])}; dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    def write(folder, name, parts):
        out = ROOT / "site" / folder; out.mkdir(parents=True, exist_ok=True)
        for n, x in parts.items(): (out / f"{n}.js").write_text(f"(window.{name}||={{}})[{n}]={dump(x)}", encoding="utf8", newline="\n")
        for p in out.glob("*.js"):
            if p.stem not in map(str, parts): p.unlink()
    def cut(x):   # Empty fields at the end are left out.
        while x and not x[-1]: x.pop()
        return x
    def named(a, char=""):
        n = tidy(people[a]["name"]); return "|".join(cut([n, "" if address(n) == a else a, tidy(char)]))
    films = {}
    for i, s in enumerate(order):
        c = P["films"].get(s, {}); films.setdefault(i // PER_FILE, []).append(cut([[named(*x) if role == "cast" else named(x) for x in c.get(role, [])] or 0 for role in ROLES] + [c["as"][0] if c.get("writer") else 0, P["texts"].get(s, {}).get("text", 0), ";".join(",".join([v, str(big), *stills]) for v, big, stills in P["pictures"].get(P.get("imdb", {}).get(s), {}).get("v", []))]) or 0)
    write("film", "CREW", films)
    who = {n: {} for n in range(SHELVES)}; names = {n: [] for n in range(SHELVES)}; top, taken = [], collections.Counter(); fame = lambda a: -sum(1 / (1 + row[s] / 300) for s in {f[0] for f in people[a]["films"] if f[0] in row})
    for a in sorted(people, key=fame):
        w = people[a]; did = {}
        for s, role, char in w["films"]:
            if s in row: r = did.setdefault(row[s], [[], ""]); r[0].append(ROLES[role]); r[1] = r[1] or tidy(char)
        did = dict(sorted(did.items())); p = photo(P, w); n = tidy(w["name"]); jobs = "".join(k for k in ROLES.values() if any(k in r[0] for r in did.values()))
        who[shelf(a)][a] = cut([n, [two(i) + "".join(r[0]) + (":" + r[1] if r[1] else "") for i, r in did.items()], tidy(w["about"]), (("-" if p["small"] else "") + p["file"]) if p else "", p["by"] if p else "", p["licence"] if p else ""])
        also = [x for x in dict.fromkeys(map(tidy, w["also"])) if words(x) and words(x) != words(n)][:4]
        fields = [n, "" if address(n) == a else a, jobs, "".join(map(two, did)), "/".join(x.replace("/", " ") for x in also), ",".join("".join(r[0]) for r in did.values()) if len(jobs) > 1 else ""]; line = "|".join(cut([*fields]))
        # The best known overall, and the first of every language in every job, so that small languages have theirs too.
        woman = "f" if re.search(r"\bactress\b", w["about"], re.I) else ""; spots = {(k, l) for i, r in did.items() for k in [*r[0], *woman] for l in langs[order[i]]}   # Only where the description says "actress": a name tells nothing.
        if len(top) < 450 or any(taken[x] < 12 for x in spots): top.append("|".join(cut(fields + [woman]))); taken.update(spots)
        for k in {shelf(x[:3]) for y in (n, *also) for x in words(y)}: names[k].append(line)
    write("who", "WHO", who); write("names", "NAMES", {n: "\n".join(x) for n, x in names.items()} | {999: "\n".join(top)})
