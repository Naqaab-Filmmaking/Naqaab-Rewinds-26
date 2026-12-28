"""Checks everything about people and synopses: how names are read and matched, what is in the database, and whether the site's files say the same.

    python tests/people.py          about a minute
    python tests/people.py quick    leaves out the measuring of the matching"""
import collections, json, pathlib, random, re, sqlite3, sys
sys.stdout.reconfigure(encoding="utf8"); ROOT = pathlib.Path(__file__).resolve().parent.parent; sys.path[:0] = [str(ROOT / "pipeline"), str(ROOT / "taste")]
import credits as K, people as W, wikitext as X
bad = []; count = 0
def check(name, ok, more=""):
    global count; count += 1
    if not ok: bad.append(name); print("FAILED", name, "|", str(more)[:600])

# ---------- reading articles ----------
cast = lambda text, lang="en": [(n, c) for n, _, c in X.read(text, lang).get("cast", [])]
box = lambda v: "{{Infobox film\n| name = X\n| starring = " + v + "\n| released = 2026\n}}\nX is a film."
check("a list in a box", cast(box("{{Plainlist|\n* [[Tom Hanks]]\n* [[Tim Allen]]\n}}")) == [("Tom Hanks", ""), ("Tim Allen", "")], cast(box("{{Plainlist|\n* [[Tom Hanks]]\n* [[Tim Allen]]\n}}")))
check("names that hold words such as cast, song and dub", [n for n, _ in cast(box("{{ubl|[[Burt Lancaster]]|[[Raúl Castro]]|[[Ravie Dubey]]}}"))] == ["Burt Lancaster", "Raúl Castro", "Ravie Dubey"], cast(box("{{ubl|[[Burt Lancaster]]|[[Raúl Castro]]|[[Ravie Dubey]]}}")))
check("names that end in a short word", [n for n, _ in cast(box("[[Nandita Das]]<br>[[Celeste Ng]]"))] == ["Nandita Das", "Celeste Ng"], cast(box("[[Nandita Das]]<br>[[Celeste Ng]]")))
check("characters from the cast list", cast(box("[[Tom Hanks]]") + "\n== Cast ==\n* [[Tom Hanks]] as Woody\n* [[Joan Cusack]] as Jessie\n== Reception ==\n* Nothing as Something") == [("Tom Hanks", "Woody"), ("Joan Cusack", "Jessie")])
german = lambda head, *rows: box("").replace("| starring = \n", "") + '\n== Besetzung ==\n{| class="wikitable"\n! ' + "\n! ".join(head) + "".join("\n|-\n| " + "\n| ".join(r) for r in rows) + "\n|}\n"
got = cast(german(("Rolle", "Schauspieler", "Synchronsprecher"), ("Dame Snap", "([[Judi Dench]])", "[[Katja Brügger]]"), ("Silky", "[[Nicola Coughlan]]", "[[Someone Else]]")), "de")
check("a German table gives the actor and not the dubbing voice", got == [("Judi Dench", "Dame Snap"), ("Nicola Coughlan", "Silky")], got)
got = cast(box("[[Ranbir Kapoor]]<br>[[Sai Pallavi]]") + "\n== Besetzung ==\n{| class=\"wikitable\"\n!Rolle\n!Darsteller\n|-\n|[[Ranbir Kapoor]]\n|[[Rama]]\n|-\n|[[Sai Pallavi]]\n|[[Sita]]\n|-\n|[[Yash]]\n|[[Ravana]]\n|}\n", "de")
check("a table whose headings are mixed up", [n for n, _ in got] == ["Ranbir Kapoor", "Sai Pallavi", "Yash"], got)

# ---------- characters ----------
for c, spoken, want in [("Marlon Jackson da giovane", 0, "Young Marlon Jackson"), ("Hadara à 12 ans", 1, "Hadara, aged 12"), ("El cajero de la ferretería", 0, ""), ("El cajero de la ferretería", 1, "El cajero de la ferretería"), ("Lui-même", 0, "Self"), ("Kim Ki-ryong", 0, "Kim Ki-ryong"), ("Mario Rossi (voce)", 0, "Mario Rossi (voice)")]:
    check(f"character from another language: {c}", K.part_name(K.translated(c, spoken)) == want, K.part_name(K.translated(c, spoken)))
for c, want in [("as Woody", "Woody"), ("himself", "Self"), ("(voice)", ""), ("岁岁", ""), ("{{Nowrap|x", ""), ("the waiter", "The waiter")]: check(f"character: {c}", K.part_name(c) == want, K.part_name(c))

# ---------- is it one person? ----------
check("one name in two spellings", K.sound("Yavor Vesselinov") == K.sound("Javor Veselinov") and K.similar("Prakash Belawadi", "Prakash Belavadi") and K.loose("Srinagar Kitty") == K.loose("Srinagara Kitti".replace("ara K", "ar K")))
check("two names that only look alike", not K.similar("Kim Seol-hee", "Kim Do-hoon") and not K.similar("Ali Fazal", "Ali Faraz") and K.double("Gautham S Kumar", "Suresh Kumar") < 1)
def together(*entries, who={}): return [sorted(dict.fromkeys(p["weight"])) for p in K.inside([[r, n, set(i), c, s] for r, n, i, c, s in entries], who)]
check("box and cast list disagree about a spelling", len(together(("cast", "Yavor Vesselinov", [], "Ivan", "en"), ("cast", "Javor Veselinov", [], "", "en"))) == 1)
check("two actors whom one source names side by side", len(together(("cast", "Ankit Balhara", [], "", "en"), ("cast", "Sanchit Balhara", [], "", "en"))) == 2)
check("one name twice in one cast is one person whom the catalogue has twice", len(together(("cast", "Tom Hughes", ["t1"], "", "cat"), ("cast", "Tom Hughes", ["t2"], "", "cat"))) == 1)
check("one character, a nickname more", len(together(("cast", "Ayla Nutti", [], "Mira", "en"), ("cast", "Ayla Garen Nutti", ["t5"], "Mira", "cat"))) == 1)
film = lambda s, **k: dict(dict(slug=s, wiki="", langs=["Hindi"], countries=["India"], title=s, original=""), **k)
def match(films, entries): P, C, info = K.match(films, {s: [[r, n, set(i), c, w] for r, n, i, c, w in e] for s, e in entries.items()}, {}); return [sorted(s for s, _ in x["films"]) for x in P.values()]
check("a bare name joins the one person who fits", match([film("a"), film("b")], dict(a=[("cast", "Anil Kapoor", ["t7"], "", "cat")], b=[("cast", "Anil Kapoor", [], "", "en")])) == [["a", "b"]])
check("but not somebody from another country and language", len(match([film("a"), film("b", langs=["Spanish"], countries=["Mexico"])], dict(a=[("cast", "Anil Kapoor", ["t7"], "", "cat")], b=[("cast", "Anil Kapoor", [], "", "en")]))) == 2)
check("nor one of two who fit equally well", len(match([film("a"), film("b"), film("c")], dict(a=[("cast", "Rajesh Sharma", ["t7"], "", "cat")], b=[("cast", "Rajesh Sharma", ["t8"], "", "cat")], c=[("cast", "Rajesh Sharma", [], "", "en")]))) == 3)
check("a single name needs more than a language in common", len(match([film("a"), film("b", langs=["Tamil"])], dict(a=[("cast", "Rekha", ["t7"], "", "cat")], b=[("cast", "Rekha", [], "", "en")]))) == 2)

check("Kim Hae-won is not Kim Won-hae, but Hae-won Kim is", K.key("Kim Hae-won") != K.key("Kim Won-hae") and K.key("Kim Hae-won") == K.key("Hae-won Kim"))
check("one page on moviebuff.com is one person, in any language", match([film("a"), film("b", langs=["Spanish"], countries=["Mexico"])], dict(a=[("cast", "Anil Kapoor", ["t7", "mak"], "", "cat")], b=[("cast", "Anil Kapoor", ["mak"], "", "mb")])) == [["a", "b"]])
check("a namesake set apart by hand stays apart", len(match([film("a"), film("b")], dict(a=[("cast", "Charan Raj", ["Q1"], "", "en")], b=[("music", "Charan Raj", ["xcharanraj/composer"], "", "en")]))) == 2)

# ---------- is it the same film? (moviebuff.com) ----------
def page(day="10 Apr 2026", speaks="Hindi", director=("Anil Sharma",), cast=()): return dict(info=[day, speaks], crew={"Director": [[n, ""] for n in director]} if director else {}, cast=[[n, "Actor", ""] for n in cast])
def taken(p, *entries, **k): return bool(K.buff(film("a", dates=["2026-04-03"], **k), dict(looked={"a": ["a"]}, pages={"a": p}), [[r, n, set(), "", "en"] for r, n in entries]))
check("same title, year and director: the same film", taken(page(), ("director", "Anil Sharma")) and taken(page("TBA"), ("director", "Anil Sharma")) and taken(page(director=["Anil Sarma"]), ("director", "Anil Sharma")))
check("same title, another director: another film", not taken(page(), ("director", "Doug Liman")) and not taken(page(), ("director", "Doug Liman"), ("cast", "Asha Rao")) and not taken(page(cast=["Asha Rao"]), ("director", "Doug Liman"), ("cast", "Asha Rao")))
check("same title and director, but an older film", not taken(page("30 Aug 1989"), ("director", "Anil Sharma")))
check("no director known: two actors, or the day and the language, decide", taken(page(cast=["Asha Rao", "Vikram Nair"]), ("cast", "Asha Rao"), ("cast", "Vikram Nair")) and taken(page()) and not taken(page("10 Nov 2026")) and not taken(page(speaks="Tamil")) and not taken(page("TBA")))
check("a page that does not exist gives nothing", not taken({}, ("director", "Anil Sharma")))

# ---------- the database ----------
db = sqlite3.connect(f"file:{ROOT / 'data' / 'movies.db'}?mode=ro", uri=True); q = lambda s, *a: db.execute(s, a).fetchall(); one = lambda s, *a: q(s, *a)[0][0]; total = one("SELECT count(*) FROM movies")
check("the database is whole", one("PRAGMA integrity_check") == "ok" and not q("PRAGMA foreign_key_check"))
check("a person's number of films is right", not q("SELECT p.name FROM people p JOIN (SELECT person_id, count(DISTINCT movie_id) n FROM credits GROUP BY 1) c ON c.person_id=p.id WHERE c.n<>p.films") and one("SELECT count(*) FROM people") == one("SELECT count(DISTINCT person_id) FROM credits"))
check("nobody has the same job twice in a film", not q("SELECT 1 FROM credits GROUP BY movie_id, role, person_id HAVING count(*)>1"))
check("no Wikidata entry and no catalogue number belongs to two people", not q("SELECT wikidata_id FROM people WHERE wikidata_id<>'' GROUP BY 1 HAVING count(*)>1") and not q("SELECT tmdb_id FROM people WHERE tmdb_id>0 GROUP BY 1 HAVING count(*)>1"), q("SELECT tmdb_id, group_concat(name) FROM people WHERE tmdb_id>0 GROUP BY 1 HAVING count(*)>1")[:5])
twice = q("SELECT m.title, p.name, count(*) FROM credits c JOIN people p ON p.id=c.person_id JOIN movies m ON m.id=c.movie_id WHERE c.role='actor' GROUP BY c.movie_id, lower(p.name) HAVING count(*)>1"); check("hardly any cast names one name twice", len(twice) < 6, twice)
check("no long dash and no leftover of a page's code", not [r for t, c in (("people", "name"), ("people", "about"), ("credits", "character"), ("synopses", "synopsis"), ("movies", "title")) for r in q(f"SELECT {c} FROM {t} WHERE {c} GLOB '*[‐-―]*' OR {c} LIKE '%{{{{%' OR {c} LIKE '%[[%' OR {c} LIKE '%<%>%' LIMIT 3")])
check("every film has a synopsis or a line of facts", one("SELECT count(*) FROM synopses") == total, (one("SELECT count(*) FROM synopses"), total))
own = q("SELECT synopsis, source, written_from FROM synopses WHERE synopsis IS NOT NULL"); check("each of our own texts names the page its facts come from", all(f for _, k, f in own if k == "own words"), [s[:80] for s, k, f in own if k == "own words" and not f][:4]); check("and none is empty or endless", all(30 < len(s) < 900 for s, *_ in own), [s for s, *_ in own if not 30 < len(s) < 900][:3])
share = {r: one(f"SELECT count(DISTINCT movie_id) FROM credits WHERE role IN ({r})") / total for r in ("'actor'", "'director'", "'screenplay','writer','story'", "'music'")}; check("no credits were lost", share["'actor'"] > .9 and share["'director'"] > .97 and share["'screenplay','writer','story'"] > .66 and share["'music'"] > .56, share)
untidy = q("SELECT name, photo_by FROM people WHERE photo_by GLOB '*[<>{}|]*' OR photo_by LIKE '%(talk)%' OR photo_by LIKE '%http%' OR photo_by LIKE '%www.%' OR photo_by LIKE '%.jpg%' OR photo_by LIKE '%derivative%' OR photo_by LIKE '%uploader%' OR photo_by LIKE '%–%' OR photo_by LIKE '%—%' OR length(photo_by) > 130"); check("the makers of the photos are readable names", not untidy, untidy[:5])
check("a photo always comes with its maker and licence", not q("SELECT name FROM people WHERE photo_url IS NOT NULL AND (photo_licence IS NULL OR photo_by IS NULL AND lower(photo_licence) NOT LIKE '%public domain%' AND lower(photo_licence) NOT LIKE '%cc0%')")); check("and thousands of people have one", one("SELECT count(*) FROM people WHERE photo_url IS NOT NULL") > 12000, one("SELECT count(*) FROM people WHERE photo_url IS NOT NULL"))
# Cases that once went wrong. Each is a film, a job and somebody who must or must not be there.
def names(title, role, director=""): return [n for n, in q("SELECT p.name FROM credits c JOIN people p ON p.id=c.person_id JOIN movies m ON m.id=c.movie_id WHERE m.title=? AND c.role=? AND coalesce(m.director,'') LIKE ? ORDER BY c.place", title, role, f"%{director}%")]
for title, role, director, there, gone in [("The Odyssey", "director", "Nolan", ["Christopher Nolan"], []), ("Toy Story 5", "actor", "", ["Tom Hanks", "Tim Allen", "Joan Cusack"], []), ("Ramayana", "actor", "", ["Ranbir Kapoor", "Sai Pallavi", "Yash"], ["Rama", "Sita", "Ravana"]), ("Street Smart", "actor", "Hardwicke", ["Michael Cimino"], []), ("De Gaulle: Liberté", "actor", "", ["Simon Abkarian"], []), ("Batman: Knightfall Part 2: Knightquest", "actor", "", ["Anson Mount"], [])]:
    n = names(title, role, director); check(f"{title}: {role}", all(x in n for x in there) and not set(gone) & set(n), n[:12])
for name, least in [("Yogi Babu", 12), ("G. V. Prakash Kumar", 12), ("Pedro Pascal", 2)]: check(f"{name} has all of their films", any(n >= least for n, in q("SELECT films FROM people WHERE name=?", name)), q("SELECT films FROM people WHERE name=?", name))

# ---------- the files the site loads ----------
page = (ROOT / "site" / "index.html").read_text(encoding="utf8"); D = json.loads(re.search(r"window\.FILMS=(\{.*?\})</script>", page)[1]); T = D["t"].split("\n"); N = len(T); check("every film of the database is on the page", N == total, (N, total))
SIGNS = [chr(c) for c in range(35, 127) if chr(c) not in "\\`"]; num = lambda s: SIGNS.index(s[0]) * 90 + SIGNS.index(s[1]); read = lambda p: json.loads(p.read_text(encoding="utf8").split("]=", 1)[1])
crew = {int(p.stem): read(p) for p in (ROOT / "site" / "film").glob("*.js")}; who = {a: (int(p.stem), x) for p in (ROOT / "site" / "who").glob("*.js") for a, x in read(p).items()}; on_film = set(); lost = []
for i in range(N):
    c = crew[i // W.PER_FILE][i % W.PER_FILE] or []
    for k, sign in enumerate("cdwsm"):
        for s in (c[k] if len(c) > k else 0) or []: name, at, *_ = [*s.split("|"), "", ""]; on_film.add((i, sign, at or W.address(name), name))
on_page = {(num(f), s, a, x[0]) for a, (_, x) in who.items() for f in x[1] for s in f[2:].split(":")[0]}
check("films and people name each other, without exception", on_film == on_page, (len(on_film), len(on_page), sorted(on_film ^ on_page)[:4]))
check("the site has the same credits as the database", len(on_page) == one("SELECT count(*) FROM credits") and len(who) == one("SELECT count(*) FROM people"), (len(on_page), one("SELECT count(*) FROM credits"), len(who)))
check("everybody lies in the file their address leads to", all(W.shelf(a) == n for a, (n, _) in who.items())); listed = collections.defaultdict(set)
for p in (ROOT / "site" / "names").glob("*.js"):
    for l in read(p).split("\n"): name, at, *_ = [*l.split("|"), ""]; listed[at or W.address(name)].add(int(p.stem))
check("the search box finds everybody, by each word of their name", all({W.shelf(w[:3]) for w in W.words(x[0])} <= listed[a] for a, (_, x) in who.items()), [a for a, (_, x) in who.items() if not {W.shelf(w[:3]) for w in W.words(x[0])} <= listed[a]][:5])
every = "".join(p.read_text(encoding="utf8") for d in ("film", "who", "names") for p in (ROOT / "site" / d).glob("*.js")); check("no long dashes in the site's files", not re.search("[\u2010-\u2015]", every)); check("the files stay small", max(p.stat().st_size for d in ("film", "who", "names", "alike") for p in (ROOT / "site" / d).glob("*.js")) < 130000, max((p.stat().st_size, str(p)[-20:]) for d in ("film", "who", "names", "alike") for p in (ROOT / "site" / d).glob("*.js")))

# ---------- how often does matching by name go wrong? ----------
if "quick" not in sys.argv:
    films, E, known = K.gather(); P, *_ = K.match(films, E, known); random.seed(3); many = {k: len({s for s, _ in x["films"]}) for k, x in P.items()}
    for label, several in (("in several films", True), ("in one film", False)):
        # The number of 1,500 people is hidden in one film. Does their name alone lead back to them there, or to somebody else?
        pool = [(s, p["names"][0], k) for k, x in P.items() if x["ids"] and (many[k] > 1) == several for s, p in x["films"] if p["ids"]]; hidden = random.sample(pool, 1500); P2, *_ = K.match(films, E, known, {(s, n) for s, n, _ in hidden}); where = {(s, p["names"][0]): x for x in P2.values() for s, p in x["films"]}
        found = [(s, n, where[s, n]["ids"], P[k]["ids"]) for s, n, k in hidden]; right = sum(bool(a & b) for *_, a, b in found); wrong = [(s, n) for s, n, a, b in found if a and not a & b]
        print(f"by name alone, people {label}: {right} right, {len(wrong)} wrong, {1500 - right - len(wrong)} left on their own"); check(f"fewer than 1 in 100 people {label} are taken for somebody else", len(wrong) < 15, wrong[:12]); check(f"and those {label} are mostly found", right > 1000 or not several, right)
print(f"{count - len(bad)} of {count} checks passed"); sys.exit(bool(bad))
