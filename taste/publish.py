"""Puts what the taste model found (data/taste.json) into the database. build.py calls this, so a rebuild never needs the model itself.

    data/movies.db    everything: movie_taste (moods and place on the map), movie_themes, taste_groups, movie_groups, similar_movies (how alike, and why)
    site/sense/N.js   which films an everyday word is about, for the search box: words and films, nothing else
    site/alike/N.js   only the names of the films most like each film, 500 films to a file, for "Similar films"
    site/watch.js     for "You probably watched these" (guess.py): seven signs a film, its starting chance and the numbers of its three nearest kinds, and the people who link two films or more

Groups, their names, scores, reasons and the map stay in the database. The site never gets them."""
import hashlib, json, math, pathlib, sqlite3, sys
sys.path.append(str(pathlib.Path(__file__).parent))
from groups import GROUPS
from traits import LABEL, MOODS
ROOT = pathlib.Path(__file__).resolve().parent.parent; NAMES = [n for n, _ in GROUPS.values()]; NUMBER = {k: i for i, k in enumerate(GROUPS)}
SLICE, MOST = 500, 10   # Films to a file, and similar films to a film.
SIGNS = "".join(chr(c) for c in range(35, 127) if chr(c) not in "\\`")   # 90 signs that need no escaping, so two of them hold any number below 8,100.
two = lambda n: SIGNS[n // 90] + SIGNS[n % 90]

def read():
    p = ROOT / "data" / "taste.json"; return json.loads(p.read_text(encoding="utf8")) if p.exists() else {}
def senses():
    p = ROOT / "data" / "sense.json"; return json.loads(p.read_text(encoding="utf8")) if p.exists() else {}
def guesses():
    p = ROOT / "data" / "guess.json"; return json.loads(p.read_text(encoding="utf8")) if p.exists() else {}
def shelf(s):   # The same sum as in pipeline/people.py and web/app.js.
    h = 0
    for c in s: h = (h * 31 + ord(c)) % 2 ** 32
    return h % 256
def groups_of(taste, slug): return [NUMBER[g] for g in taste.get(slug, {}).get("groups", []) if g in NUMBER]

def database(db, taste, ids):
    db.executescript("""DROP VIEW IF EXISTS similar_titles; DROP TABLE IF EXISTS similar_movies; DROP TABLE IF EXISTS movie_groups; DROP TABLE IF EXISTS taste_groups; DROP TABLE IF EXISTS movie_themes; DROP TABLE IF EXISTS movie_taste;
    CREATE TABLE movie_taste(movie_id INTEGER PRIMARY KEY REFERENCES movies(id), dark REAL, intense REAL, fantastic REAL, warm REAL, epic REAL, map_x REAL, map_y REAL);
    CREATE TABLE movie_themes(movie_id INTEGER NOT NULL REFERENCES movies(id), theme TEXT NOT NULL, strength REAL NOT NULL, PRIMARY KEY(movie_id, theme)) WITHOUT ROWID;
    CREATE TABLE taste_groups(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    CREATE TABLE movie_groups(movie_id INTEGER NOT NULL REFERENCES movies(id), group_id INTEGER NOT NULL REFERENCES taste_groups(id), place INTEGER NOT NULL, PRIMARY KEY(movie_id, group_id)) WITHOUT ROWID;
    CREATE TABLE similar_movies(movie_id INTEGER NOT NULL REFERENCES movies(id), place INTEGER NOT NULL, similar_id INTEGER NOT NULL REFERENCES movies(id), likeness REAL NOT NULL, because TEXT, PRIMARY KEY(movie_id, place)) WITHOUT ROWID;""")
    db.executemany("INSERT INTO taste_groups VALUES(?,?)", list(enumerate(NAMES, 1)))
    for slug, t in taste.items():
        if slug not in ids: continue
        i = ids[slug]; db.execute("INSERT INTO movie_taste VALUES(?,?,?,?,?,?,?,?)", (i, *t["moods"], *(t["map"] or (None, None))))
        db.executemany("INSERT INTO movie_themes VALUES(?,?,?)", [(i, LABEL[k], s) for k, s in t["themes"].items() if k in LABEL])
        db.executemany("INSERT INTO movie_groups VALUES(?,?,?)", [(i, g + 1, n) for n, g in enumerate(groups_of(taste, slug), 1)])
        db.executemany("INSERT INTO similar_movies VALUES(?,?,?,?,?)", [(i, n, ids[s], like, ", ".join(why)) for n, (s, like, why) in enumerate((x for x in t["similar"] if x[0] in ids), 1)])
    db.executescript("""CREATE INDEX idx_theme ON movie_themes(theme, strength); CREATE INDEX idx_group ON movie_groups(group_id, movie_id); CREATE INDEX idx_similar ON similar_movies(similar_id);
    CREATE VIEW similar_titles AS SELECT a.title, s.place, b.title AS similar_title, s.likeness, s.because FROM similar_movies s JOIN movies a ON a.id=s.movie_id JOIN movies b ON b.id=s.similar_id;""")

def stamp(order, *more): return hashlib.sha1("\n".join([*order, *map(json.dumps, more)]).encode()).hexdigest()[:8]
def site(taste, order):
    """The page and these files name films by their row on the page, so both carry the same stamp: an old copy in a browser is never mixed with a new page."""
    row = {s: i for i, s in enumerate(order)}; out = ROOT / "site" / "alike"; out.mkdir(exist_ok=True); files = set()
    for n in range(0, len(order), SLICE):
        lines = ["".join(two(row[s]) for s, _, _ in [x for x in taste.get(slug, {}).get("similar", []) if x[0] in row][:MOST]) for slug in order[n:n + SLICE]]
        p = out / f"{n // SLICE}.js"; files.add(p); p.write_text(f"(window.ALIKE||={{}})[{n // SLICE}]={json.dumps(chr(10).join(lines))}", encoding="utf8", newline="\n")
    for p in out.glob("*.js"):
        if p not in files: p.unlink()
    out = ROOT / "site" / "sense"; out.mkdir(exist_ok=True); parts = {n: [] for n in range(256)}
    for w, films in sorted(senses().items()):
        if rows := "".join(two(row[s]) for s in films if s in row): parts[shelf(w[:3])].append(w + "|" + rows)
    for n, lines in parts.items(): (out / f"{n}.js").write_text(f"(window.SENSE||={{}})[{n}]={json.dumps(chr(10).join(lines))}", encoding="utf8", newline="\n")

def watch(order):
    E = guesses(); G, row, out = E.get("films", {}), {s: i for i, s in enumerate(order)}, []
    for s in order:
        chance, kinds = G.get(s, [.0001, []]); out.append(SIGNS[max(0, min(89, round(89 * (math.log10(max(chance, 1e-4)) / 4 + 1))))] + "".join(SIGNS[k] + SIGNS[round(w * 89)] for k, w in (kinds + [[0, 0]] * 3)[:3]))
    folk = [f"{n}|{a}|" + "".join(two(row[f]) + SIGNS[round(w * 89)] + job[0] for f, (w, job) in films.items() if f in row) for n, a, films in E.get("people", [])]
    (ROOT / "site" / "watch.js").write_text("window.WATCH=" + json.dumps("".join(out)) + ";window.FOLK=" + json.dumps("\n".join(folk), ensure_ascii=False), encoding="utf8", newline="\n")
