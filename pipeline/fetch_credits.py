"""Who made each film and who plays in it, and who those people are. credits.py puts the answers together.

    catalogue  cast with characters, crew, writers and a second synopsis from Cinemeta, by IMDb number   -> data/cache/credits.json
    wikidata   directors, screenwriters, composers and cast from Wikidata, by film                       -> data/cache/wd_credits.json
    articles   the Wikipedia articles about the films, in every language that has one                    -> data/cache/articles/<language>.json.gz
    links      which person each link in those articles leads to                                         -> data/cache/links.json
    people     name, short description, photo and other names of everybody found                         -> data/cache/people.json
    moviebuff  writers, music and cast of films that still miss one of them, from moviebuff.com            -> data/cache/moviebuff.json
    photos     who took each photo and under which licence                                               -> data/cache/photos.json

Asks only for what it has not read before; --gaps asks again about films that still miss something, and --refresh about everything."""
import collections, concurrent.futures as cf, gzip, html, json, pathlib, re, socket, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import net
C = pathlib.Path(__file__).resolve().parent.parent / "data" / "cache"; A = C / "articles"; fresh = "--refresh" in sys.argv; gaps = "--gaps" in sys.argv
load = lambda n: json.loads((C / n).read_text(encoding="utf8")) if (C / n).exists() else {}
save = lambda n, d: (C / n).write_text(json.dumps(d, ensure_ascii=False), encoding="utf8")
def shelf(lang): return json.loads(gzip.decompress((A / f"{lang}.json.gz").read_bytes())) if (A / f"{lang}.json.gz").exists() else {}
def shelve(lang, d): A.mkdir(exist_ok=True); (A / f"{lang}.json.gz").write_bytes(gzip.compress(json.dumps(d, ensure_ascii=False).encode("utf8"), 6))
def adds(old, new):
    """Asking again may only add. What an earlier answer had stays, because these services sometimes send less than before."""
    if not old or not new or not isinstance(old, list): return old or new
    who = lambda x: x if isinstance(x, str) else (x[0], x[-1]) if len(x) == 3 and isinstance(x[2], str) and not isinstance(x[0], str) else x[0]
    return old + [x for x in new if who(x) not in [who(y) for y in old]]
def lacking(*roles):
    """With --gaps, the films that still miss one of these after the last matching. A story counts as a writer."""
    done = C.parent / "credits.json"; known = json.loads(done.read_text(encoding="utf8"))["films"] if gaps and done.exists() else {}
    return {f["slug"] for f in films if any(not (known.get(f["slug"], {}).get(r) or r == "writer" and known.get(f["slug"], {}).get("story")) for r in roles)} if gaps else set()
films = sorted(load("report.json"), key=lambda f: -f["known"]); say = lambda *a: print(*a, flush=True)
def article(f):
    m = re.fullmatch(r"https://([\w-]+)\.wikipedia\.org/wiki/(.+)", f["wiki"]); return (m[1], urllib.parse.unquote(m[2]).replace("_", " ")) if m else None

def catalogue():
    # See fetch_posters.py: the IPv6 addresses of this service do not always answer.
    every = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(every(*a, **k), key=lambda x: x[0] != socket.AF_INET)
    got = {} if fresh else load("credits.json"); again = lacking("cast", "director", "writer", "music"); todo = [f["imdb"] for f in films if f["imdb"] and (f["imdb"] not in got or f["slug"] in again)]; start = time.time(); bad = 0
    def one(host, tt):
        for a in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(f"https://{host}.strem.io/meta/movie/{tt}.json", headers={"User-Agent": "movie-index/1.0"}), timeout=20) as r: return json.load(r).get("meta") or {}
            except urllib.error.HTTPError as e:
                if e.code == 404: return {}
                time.sleep(3 * (a + 1))
            except (OSError, ValueError): time.sleep(2 * (a + 1))
    def read(tt):
        m, v = one("cinemeta-live", tt), one("v3-cinemeta", tt)
        if m is None or v is None: return tt, None
        pick = lambda k: m.get(k) or v.get(k) or []
        return tt, dict(cast=[[c.get("id"), c["name"], c.get("character") or ""] for c in pick("credits_cast") if c.get("name")], crew=[[c.get("id"), c["name"], c["job"]] for c in pick("credits_crew") if c.get("name")], stars=pick("cast"), director=pick("director"), writer=pick("writer"),
            tmdb=pick("moviedb_id") or 0, runtime=pick("runtime") or "", language=pick("language") or "", country=pick("country") or "", text=[t for t in dict.fromkeys([m.get("description"), v.get("description")]) if t])
    with cf.ThreadPoolExecutor(6) as pool:
        for n, (tt, m) in enumerate(pool.map(read, todo), 1):
            if m is None: bad += 1
            else: got[tt] = {k: adds(got.get(tt, {}).get(k), v) for k, v in m.items()}
            if n % 300 == 0 or n == len(todo): save("credits.json", got); say(f"catalogue: {n} of {len(todo)}, {time.time() - start:.0f} s, failed {bad}, with a cast {sum(bool(x['cast'] or x['stars']) for x in got.values())}")

def sparql(q):
    """The query service allows a minute of its own time per minute, so a slow answer is followed by a longer rest."""
    for a in range(6):
        time.sleep(max(0, net._last.get("wikimedia", 0) + net.GAP["wikimedia"] - time.time())); net._last["wikimedia"] = t = time.time()
        try:
            r = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": q}).encode(), headers={**net.UA, "Accept": "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded"})
            d = json.load(urllib.request.urlopen(r, timeout=90)); time.sleep(min(30, 1.5 * (time.time() - t))); return [{k: v["value"].removeprefix("http://www.wikidata.org/entity/") for k, v in b.items()} for b in d["results"]["bindings"]]
        except (urllib.error.HTTPError, urllib.error.URLError, OSError, ValueError) as e:
            say("   the query service says", str(e)[:90], "- waiting"); w = getattr(e, "headers", None) and e.headers.get("Retry-After"); time.sleep(int(w) if w and w.isdigit() else 20 * (a + 1))
    raise SystemExit("the query service does not answer")
def batches(x, n): x = list(x); return [x[i:i + n] for i in range(0, len(x), n)]

ROLES = {"P57": "director", "P58": "writer", "P86": "music", "P161": "cast"}
def wikidata():
    got = {} if fresh else load("wd_credits.json"); again = lacking("cast", "director", "writer", "music"); todo = [f["qid"] for f in films if f["qid"] and (f["qid"] not in got or f["slug"] in again)]; say("films to read", len(todo))
    for n, b in enumerate(batches(todo, 400), 1):
        rows, old = sparql("SELECT ?f ?r ?p ?as ?char WHERE { VALUES ?f { %s } VALUES (?c ?v ?r) { (p:P57 ps:P57 'P57') (p:P58 ps:P58 'P58') (p:P86 ps:P86 'P86') (p:P161 ps:P161 'P161') } ?f ?c ?s . ?s ?v ?p . MINUS { ?s wikibase:rank wikibase:DeprecatedRank } OPTIONAL { ?s pq:P4633 ?as } OPTIONAL { ?s pq:P453 ?x . ?x rdfs:label ?char . FILTER(LANG(?char) = 'en') } }" % " ".join("wd:" + q for q in b)), {q: got.get(q, {}) for q in b}
        for q in b: got[q] = {}
        for r in rows:
            if re.fullmatch(r"Q\d+", r["p"]) and r["p"] not in [x[0] for x in got[r["f"]].setdefault(ROLES[r["r"]], [])]: got[r["f"]][ROLES[r["r"]]].append([r["p"], r.get("as") or r.get("char") or ""])
        for q in b: got[q] = {k: adds(old[q].get(k), got[q].get(k)) for k in {**old[q], **got[q]}}
        save("wd_credits.json", got); say(f"wikidata: {min(n * 400, len(todo))} of {len(todo)};", {k: sum(k in x for x in got.values()) for k in ROLES.values()})

def articles():
    sites = load("wd_films.json"); want = collections.defaultdict(list); english = {article(f)[1] for f in films if article(f) and article(f)[0] == "en"}
    # The film's own article first, then the other languages: first for films without an English article, then for everything else.
    for turn in range(2):
        for f in films:
            a = article(f); lone = not (a and a[0] == "en"); s = {k: v for k, v in sites.get(f["qid"], {}).get("site", {}).items()}
            if a: s[a[0]] = a[1]
            for k, t in s.items():
                if (lone or k == "en") if turn == 0 else (k in GOOD): want[k, turn].append(t) if t not in want[k, 0] and t not in want[k, turn] else None
    for (lang, turn), titles in sorted(want.items(), key=lambda x: (x[0][1], x[0][0] != "en", -len(x[1]))):
        got = {} if fresh and turn == 0 else shelf(lang); todo = [t for t in titles if t not in got]; done = 0
        if not todo: continue
        for b in batches(todo, 50):
            try:
                for d in net.wiki(lang, titles="|".join(b), prop="revisions", rvprop="content", rvslots="main", redirects=1):
                    q = d.get("query", {}); back = collections.defaultdict(list)
                    for x in q.get("normalized", []) + q.get("redirects", []): back[x["to"]].append(x["from"])
                    for p in q.get("pages", []):
                        if not p.get("revisions"): continue
                        names = [p["title"]]
                        for n in names: names += [x for x in back.get(n, []) if x not in names]
                        for n in names: got[n] = p["revisions"][0]["slots"]["main"].get("content", "") if n == names[0] else ">" + names[0]
            except Exception as e: say("  ", lang, "skipped a batch:", str(e)[:100]); continue
            for t in b: got.setdefault(t, "")
            done += len(b); shelve(lang, got); say(f"articles {lang} ({turn}): {done} of {len(todo)}")
GOOD = set("de fr it es sv cs nl uk bn or id ru zh ko he ca ja ar fi pt hu pl tr ta te ml hi mr kn da no el".split())

def links():
    """Links in the credits lead to articles about people. Wikipedia knows which Wikidata entry each of them has."""
    import credits as K
    got = {} if fresh else load("links.json"); todo = collections.defaultdict(list)
    for l, n in collections.Counter(K.open_links()).most_common():
        if l not in got: todo[l.split(":", 1)[0]].append(l.split(":", 1)[1])
    say("links to follow", sum(map(len, todo.values())))
    for lang, titles in sorted(todo.items(), key=lambda x: -len(x[1])):
        for n, b in enumerate(batches(titles, 50), 1):
            try:
                for d in net.wiki(lang, titles="|".join(b), prop="pageprops", ppprop="wikibase_item", redirects=1):
                    q = d.get("query", {}); back = collections.defaultdict(list)
                    for x in q.get("normalized", []) + q.get("redirects", []): back[x["to"]].append(x["from"])
                    for p in q.get("pages", []):
                        names = [p["title"]]
                        for m in names: names += [x for x in back.get(m, []) if x not in names]
                        for m in names: got[f"{lang}:{m}"] = p.get("pageprops", {}).get("wikibase_item", "")
            except Exception as e: say("  ", lang, "skipped a batch:", str(e)[:100]); continue
            for t in b: got.setdefault(f"{lang}:{t}", "")
            if n % 5 == 0 or n * 50 >= len(titles): save("links.json", got); say(f"links {lang}: {min(n * 50, len(titles))} of {len(titles)}")

def people():
    """Everybody with an entry in Wikidata, found by entry number or by the number the film catalogue uses."""
    got = {} if fresh else load("people.json"); by = {} if fresh else load("tmdb_people.json"); cred = load("credits.json")
    ids = [str(c[0]) for f in films for c in (lambda x: x.get("cast", []) + [c for c in x.get("crew", []) if c[2] != "Producer"])(cred.get(f["imdb"], {})) if c[0]]; todo = [i for i in dict.fromkeys(ids) if i not in by]; say("catalogue numbers to look up", len(todo))
    for n, b in enumerate(batches(todo, 1500), 1):
        for i in b: by[i] = ""
        for r in sparql('SELECT ?n ?p WHERE { VALUES ?n { %s } ?p wdt:P4985 ?n }' % " ".join(f'"{i}"' for i in b)): by[r["n"]] = r["p"]
        save("tmdb_people.json", by); say(f"numbers: {min(n * 1500, len(todo))} of {len(todo)}, known to Wikidata {sum(map(bool, by.values()))}")
    want = [q for q in by.values() if q] + [p[0] for x in load("wd_credits.json").values() for l in x.values() for p in l] + [q for q in load("links.json").values() if q] + re.findall(r"\|(Q\d+)\"", "".join((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / n).read_text(encoding="utf8") for n in ("details.json", "names.json"))); todo = [q for q in dict.fromkeys(want) if q not in got]; say("people to read", len(todo))
    for n, b in enumerate(batches(todo, 400), 1):
        for q in b: got[q] = {}
        for r in sparql("""SELECT ?p (SAMPLE(?h) AS ?human) (SAMPLE(?en) AS ?name) (SAMPLE(?mul) AS ?any) (SAMPLE(?d) AS ?desc) (SAMPLE(?i) AS ?photo) (SAMPLE(?t) AS ?tmdb) (SAMPLE(?b) AS ?born) (GROUP_CONCAT(DISTINCT ?o; separator=' ') AS ?jobs) WHERE { VALUES ?p { %s }
 OPTIONAL { ?p wdt:P31 ?h . FILTER(?h = wd:Q5) } OPTIONAL { ?p rdfs:label ?en . FILTER(LANG(?en) = 'en') } OPTIONAL { ?p rdfs:label ?mul . FILTER(LANG(?mul) = 'mul') } OPTIONAL { ?p schema:description ?d . FILTER(LANG(?d) = 'en') } OPTIONAL { ?p wdt:P18 ?i } OPTIONAL { ?p wdt:P4985 ?t } OPTIONAL { ?p wdt:P569 ?b } OPTIONAL { ?p wdt:P106 ?o } } GROUP BY ?p""" % " ".join("wd:" + q for q in b)):
            got[r["p"]] = dict(human="human" in r, name=r.get("name") or r.get("any") or "", desc=r.get("desc", ""), photo=urllib.parse.unquote(r.get("photo", "").rsplit("/", 1)[-1]), tmdb=r.get("tmdb", ""), born=r.get("born", "")[:4], jobs=re.findall(r"Q\d+", r.get("jobs", "")))
        save("people.json", got); say(f"people: {min(n * 400, len(todo))} of {len(todo)}, with a photo {sum(bool(x.get('photo')) for x in got.values())}")

def photos():
    import credits as K
    got = {} if fresh else load("photos.json"); todo = [p for p in dict.fromkeys(K.wanted_photos()) if p not in got]; say("photos to look up", len(todo)); plain = lambda s: re.sub(r"\s+", " ", re.sub(r"(?s)<style.*?</style>|<[^>]+>", "", s or "")).strip(); bare = lambda u: u.split("?")[0]   # The addresses come with a tail that only counts visits.
    for n, b in enumerate(batches(todo, 50), 1):
        for d in [net.get("https://commons.wikimedia.org/w/api.php", dict(action="query", format="json", formatversion=2, titles="|".join("File:" + p for p in b), prop="imageinfo", iiprop="url|size|extmetadata", iiurlwidth=250, iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl|Credit|AttributionRequired"))]:
            q = d.get("query", {}); back = {x["to"]: x["from"] for x in q.get("normalized", [])}
            for p in q.get("pages", []):
                i = (p.get("imageinfo") or [None])[0]; name = back.get(p["title"], p["title"]).removeprefix("File:")
                if i: x = i.get("extmetadata", {}); got[name] = dict(url=bare(i["url"]), thumb=bare(i.get("thumburl", "")), w=i["width"], h=i["height"], by=plain(x.get("Artist", {}).get("value"))[:600], licence=plain(x.get("LicenseShortName", {}).get("value")), licence_url=x.get("LicenseUrl", {}).get("value", ""), page=i.get("descriptionurl", ""))
        for p in b: got.setdefault(p, {})
        if n % 5 == 0 or n * 50 >= len(todo): save("photos.json", got); say(f"photos: {min(n * 50, len(todo))} of {len(todo)}")

MB = "https://www.moviebuff.com/"; YEARS = re.compile(r"(.+?)-(202[5-7])(?:-([a-z-]+))?")   # "retta-thala" is a page there, "killer-2026-tamil" one of several films called Killer.
def moviebuff():
    """Most Indian releases and many others are on moviebuff.com. The site's own index says which pages there are, so no address is guessed, and its robots.txt leaves film pages open.
    Which page belongs to which film is decided by credits.py, from the director and the cast."""
    import credits as K
    got = {} if fresh else load("moviebuff.json"); looked, pages = got.setdefault("looked", {}), got.setdefault("pages", {}); known = json.loads((C.parent / "credits.json").read_text(encoding="utf8"))["films"]
    def lacks(f): b = known.get(f["slug"], {}); return not (b.get("cast") and b.get("music") and b.get("director") and (b.get("writer") or b.get("story")))
    todo = [f for f in films if lacks(f) and (f["slug"] not in looked or gaps and not looked[f["slug"]])]; say("films to look for on Moviebuff", len(todo))
    if not todo: return
    def ask(u):
        with urllib.request.urlopen(urllib.request.Request(MB + u, headers={"User-Agent": "movie-index/1.0"}), timeout=60) as r: b = r.read()
        return (gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b).decode("utf8", "replace")
    want = collections.defaultdict(list)
    for f in todo:
        for t in {K.flat(f["title"]), K.flat(f["original"])}: want[t].append(f) if len(t) > 1 else None
        looked[f["slug"]] = []
    for part in re.findall(r"<loc>\s*https?://www\.moviebuff\.com/([^<\s]+)", ask("sitemap/sitemap.xml.gz")):
        for a in re.findall(r"<loc>\s*https?://www\.moviebuff\.com/([^</\s]+)\s*</loc>", ask(part)):
            m = YEARS.fullmatch(a)
            for f in want.get(a.replace("-", ""), []) + (want.get(m[1].replace("-", ""), []) if m else []):
                if not (m and m[3]) or m[3] in [l.lower().replace(" ", "-") for l in f["langs"]]: looked[f["slug"]].append(a)   # Dubbed versions name the same people.
        time.sleep(.5)
    for f in todo: looked[f["slug"]] = sorted(set(looked[f["slug"]]), key=lambda a: ("-2026" not in a, len(a)))[:3]
    clean = lambda x: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x))).strip()
    def read(a):
        time.sleep(.8)
        try: h = ask(a)
        except urllib.error.HTTPError as e: return a, {} if e.code == 404 else None
        except OSError: return a, None
        if '"video.movie"' not in h: return a, {}   # People have pages of the same kind.
        crew, _, rest = h.partition('id="crew">')[2].partition('<div class="panel panel-default"'); roles = collections.defaultdict(list)
        for job, names in re.findall(r'(?s)<div class="col-xs-4 role">(.*?)</div>\s*<div class="col-xs-8 name">(.*?)</div>\s*</div>', crew): roles[clean(job)] += [[clean(n), a] for a, n in re.findall(r'(?s)<a [^>]*href="/?([^"]*)"[^>]*>(.*?)</a>', names)]
        cast = re.findall(r'(?s)<div class="name">(.*?)</div>\s*(?:<div class="role">(.*?)</div>)?', h.partition('id="cast">')[2].partition('id="crew">')[0]); info = [clean(x) for x in (re.findall(r'(?s)<p class="info">(.*?)</p>', h) or [""])[0].split("&nbsp;\u25cf&nbsp;")]
        return a, dict(info=info, crew={j: n for j, n in roles.items() if j in K.BUFF_JOBS}, cast=[[clean(n), clean(r), (re.findall(r'href="/?([^"]*)"', n) or [""])[0]] for n, r in cast])
    new = [a for a in dict.fromkeys(a for f in todo for a in looked[f["slug"]]) if a not in pages]; say("pages to read", len(new))
    with cf.ThreadPoolExecutor(3) as pool:
        for n, (a, x) in enumerate(pool.map(read, new), 1):
            if x is not None: pages[a] = x
            if n % 100 == 0 or n == len(new): save("moviebuff.json", got); say(f"moviebuff: {n} of {len(new)}")
    save("moviebuff.json", got)

if __name__ == "__main__":
    for job in (catalogue, wikidata, articles, links, moviebuff, people, photos):
        if job.__name__ in sys.argv: job()
