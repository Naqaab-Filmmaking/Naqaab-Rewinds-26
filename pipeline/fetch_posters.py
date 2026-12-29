"""Posters, genres and languages that Wikipedia and Wikidata do not have, from Cinemeta, the public film catalogue of Stremio, which is looked up by IMDb number.

    match   finds each film in the catalogue and checks title, year and director, so that no film gets another film's poster
    pages   for films still without one, the poster on the film's own page on moviebuff.com or sacnilk.com. credits.py decides which page is this film's
    images  opens each poster once to check that it is one, and notes its size and colours. The page links to posters, so no copy is saved

Needs `pillow`. Matches are kept in cache/posters.json and pictures in cache/poster_images.json and cache/page_posters.json; --refresh asks again for films that had no poster last time."""
import concurrent.futures as cf, difflib, gzip, io, json, pathlib, re, site, socket, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
sys.path.append(site.getusersitepackages())   # Packages installed for one user only are found too, even if Python was told to ignore them.
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / "data" / "cache"; OUT = C / "posters.json"; PICS = C / "poster_images.json"
META = "https://v3-cinemeta.strem.io/"; LIVE = "https://cinemeta-live.strem.io/"; IMG = "https://images.metahub.space/poster/small/{}/img"
# On some lines the poster server's IPv6 address never answers, and Python would wait 21 seconds before trying the next one. Browsers do not have this problem.
every = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(every(*a, **k), key=lambda x: x[0] != socket.AF_INET)
load = lambda p: json.loads(p.read_text(encoding="utf8")) if p.exists() else {}
found, pics = load(OUT), load(PICS); fresh = "--refresh" in sys.argv
def key(f): return f.get("lookup") or f["qid"] or f["imdb"] or fold(f["title"]) + "|" + fold(f["director"])
def fold(s): return re.sub(r"[^\w]+", "", "".join(c for c in unicodedata.normalize("NFKD", (s or "").lower().replace("&", "and")) if not unicodedata.combining(c)))
def bare(s): return fold(re.sub(r"^(?:the|an?) |\s*\((?:film|marathi|hindi|tamil|telugu|kannada|malayalam|\d{4})\)", "", s or "", flags=re.I))
def get(url, wait, tries=3):
    for a in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "movie-index/1.0"}), timeout=wait) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            time.sleep((5 if e.code == 429 else 2) * (a + 1))
        except OSError: time.sleep(2 * (a + 1))
    raise IOError(url)
def meta(tt):
    try: b = get(f"{LIVE}meta/movie/{tt}.json", 20, 2)   # The main address passes rarer films on to this one, and sometimes gives up waiting for it.
    except IOError: b = None
    m = json.loads(b or b"{}").get("meta") or {}
    return m if m.get("name") else json.loads(get(f"{META}meta/movie/{tt}.json", 20, 2) or b"{}").get("meta") or {}
def people(x): return [p for p in re.split(r"\s*(?:,|&|;|/| and )\s*", ", ".join(x) if isinstance(x, list) else x or "") if len(p) > 2]
def alike(a, b): return difflib.SequenceMatcher(None, a, b).ratio() if a and b else 0
def judge(f, m):
    """'' when the catalogue entry is this film, else why it is not."""
    year = [int(y) for y in re.findall(r"20\d\d", str(m.get("releaseInfo") or m.get("released") or ""))]; near = not year or any(2025 <= y <= 2027 for y in year)
    title = max(alike(bare(a), bare(m.get("name"))) for a in (f["title"], f["original"] or f["title"])); ours, theirs = people(f["director"]), people(m.get("director"))
    same = any(alike(fold(a), fold(b)) > .8 or sorted(fold(w) for w in a.split()) == sorted(fold(w) for w in b.split()) for a in ours for b in theirs)
    if f["imdb"]:   # The number already names one film, so this only has to catch a wrong number. Translated titles, other spellings of a name and earlier premieres are fine.
        if same or title > .9: return ""
        if not near: return f"year {year[0]}"
        part = any(len(x) > 3 and alike(fold(x), fold(y)) > .8 for a in ours for x in a.split() for b in theirs for y in b.split())
        return "director" if ours and theirs and title < .6 and not part else ""
    if not near: return f"year {year[0]}"
    if same: return "" if title > .72 else f"title {title:.2f}"
    if ours and theirs: return "director"
    if title > .97: return "" if not year or 2026 in year else "year unsure"
    return f"title {title:.2f}"

def match(f):
    k = key(f); tt = f["imdb"] or found.get(k, {}).get("imdb")
    if tt:
        m = meta(tt); why = "not in the catalogue" if not m.get("name") else judge(f, m); hit = (tt, m)
    else:
        hits = {}
        for q in dict.fromkeys(filter(None, (f["title"], f["original"]))):
            for x in json.loads(get(f"{META}catalog/movie/top/search={urllib.parse.quote(q, safe='')}.json", 20) or b"{}").get("metas") or []:
                if re.match(r"202[567]", str(x.get("releaseInfo") or "")) and max(alike(bare(a), bare(x.get("name"))) for a in (f["title"], f["original"] or f["title"])) > .72: hits[x.get("imdb_id") or x["id"]] = x
        hit, why = None, "no such title"
        for x in sorted(hits, key=lambda x: -alike(bare(f["title"]), bare(hits[x].get("name"))))[:3]:
            m = meta(x); w = judge(f, m) if m.get("name") else "empty entry"
            if not w: hit, why = (x, m), ""; break
            why = w
    r = dict(title=f["title"], imdb=hit[0] if hit else "", no=why)
    if hit: r.update(name=hit[1].get("name"), year=hit[1].get("releaseInfo"), director=hit[1].get("director"), pic=bool(hit[1].get("poster")), genre=hit[1].get("genres") or hit[1].get("genre") or [], language=hit[1].get("language") or "", cast=(hit[1].get("cast") or [])[:5], story=len(hit[1].get("description") or ""))
    r["v"] = 2
    return k, r

def image(tt):
    """The poster from the "live" address if it is there: only that one lets the page compare two sizes of a poster. Otherwise from the other address."""
    for url in (IMG.replace("//images.", "//live."), IMG):
        try:
            with urllib.request.urlopen(urllib.request.Request(url.format(tt), headers={"User-Agent": "movie-index/1.0"}), timeout=30) as r: b = r.read(); at = "live" if "//live." in r.geturl() else "images"
        except urllib.error.HTTPError as e:
            if e.code == 404 and url != IMG: continue
            raise
        r = measure(b)
        if "none" not in r or url == IMG: return tt, r if "none" in r else dict(at=at, **r)

def measure(b):
    """Is this a poster? Its size, colours and a fingerprint of the picture."""
    from PIL import Image
    if len(b) < 1500: return dict(none="too small")
    p = Image.open(io.BytesIO(b)); p.load(); p = p.convert("RGB"); w, h = p.size
    if not .55 < w / h < .85: return dict(none="shape " + str(p.size))
    # The same three colours that colors.py reads: strong colours count for more, or every poster would average out to brown.
    t = p.resize((24, 36), Image.BOX); px = t.tobytes(); s = ""
    for n in range(3):
        sums, total = [0, 0, 0], 0
        for q in range(n * 288, (n + 1) * 288): c = px[q * 3:q * 3 + 3]; g = 12 + max(c) - min(c); total += g; sums = [a + v * g for a, v in zip(sums, c)]
        s += "".join(f"{round(v / total / 17):x}" for v in sums)
    dots = p.convert("L").resize((9, 8)).tobytes(); look = "".join("01"[dots[y * 9 + x] > dots[y * 9 + x + 1]] for y in range(8) for x in range(8))
    return dict(size=[w, h], bytes=len(b), colour=s, look=f"{int(look, 2):016x}")

def page_poster(f):
    """Tries this film's page on Moviebuff, then on Sacnilk. The first upright picture wins."""
    why = "no page"
    for a, u in f["pages"]:
        try: h = get(u, 30, 2)
        except IOError: why = "no answer"; continue
        m = re.search(r'(?:og:image|twitter:image)"?[^>]*content="([^"]+)"', (gzip.decompress(h) if h and h[:2] == b"\x1f\x8b" else h or b"").decode("utf8", "replace"))
        if not m: why = "no picture"; continue
        pic = re.sub(r"^//", "https://", m[1]); pic = re.sub(r"\?w=\d+$", "?w=300", pic)
        if not re.match(r"https://(?:images\.moviebuff\.com/[\w-]+\?w=300|cdn\.sacnilk\.com/image/movie/\S+\.(?:jpe?g|png|webp))$", pic): why = "a stand-in picture"; continue
        try: b = get(pic, 30, 2)
        except IOError: why = "no answer"; continue
        time.sleep(.7); r = measure(b or b"")
        if "none" not in r: return f["slug"], dict(url=pic, page=u, **r)
        why = r["none"]
    return f["slug"], dict(none=why)

def run(name, work, todo, at_once, store, path):
    start = time.time(); n = bad = 0
    with cf.ThreadPoolExecutor(at_once) as pool:
        jobs = {pool.submit(work, x): x for x in todo}
        for j in cf.as_completed(jobs):
            n += 1
            try: k, r = j.result(); store[k] = r
            except urllib.error.HTTPError as e:
                if e.code == 404: store[jobs[j]] = dict(none=time.strftime("%Y-%m-%d"))
                else: bad += 1; print("  ", e.code, flush=True) if bad < 6 else None
            except Exception as e: bad += 1; print("  ", type(e).__name__, str(e)[:90], flush=True) if bad < 6 else None   # Asked again on the next run.
            if n % 50 == 0 or n == len(todo): path.write_text(json.dumps(store, ensure_ascii=False), encoding="utf8"); print(f"{name}: {n} of {len(todo)}, {time.time() - start:.0f} s, failed {bad}", flush=True)

films = json.loads((C / "report.json").read_text(encoding="utf8")); films.sort(key=lambda f: -f["known"]); bare_poster = [f for f in films if not f["poster"] or re.search("metahub\\.space|wikimedia\\.org", f["poster"])]   # Wikipedia's posters are only about 260 px wide.
def due(f):
    """Never asked, or an older answer that lacks something this film still needs."""
    r = found.get(key(f)); gaps = not f["genre"] or not f["langs"]
    return r is None or "v" not in r and (gaps or bool(r["no"])) or fresh and bool(r["no"])
if "match" in sys.argv: run("match", match, [f for f in films if due(f)], 5, found, OUT)
if "pages" in sys.argv:
    sys.path.insert(0, str(pathlib.Path(__file__).parent)); import credits as K
    store = load(C / "page_posters.json"); mb, india = load(C / "moviebuff.json"), load(C / "india.json"); made = json.loads((C.parent / "credits.json").read_text(encoding="utf8")); who = made["people"]; todo = []
    for f in films:
        if f["poster"] and not f["poster"].startswith(("https://images.moviebuff", "https://cdn.sacnilk")) or f["slug"] in store and not (fresh and "none" in store[f["slug"]]): continue
        x = made["films"].get(f["slug"], {}); got = [("director", who[a]["name"]) for a in x.get("director", [])] + [("cast", who[a]["name"]) for a, _ in x.get("cast", [])]
        page = K.buff(f, mb, got); f["pages"] = [("mb", "https://www.moviebuff.com/" + a) for a in mb.get("looked", {}).get(f["slug"], []) if page and mb["pages"].get(a) is page]
        if (p := india.get(f["slug"])) and K.belongs(f, p): f["pages"].append(("sac", p["url"]))
        if f["pages"]: todo.append(f)
    print("films with a page of their own", len(todo), flush=True); run("pages", page_poster, todo, 3, store, C / "page_posters.json")
if "images" in sys.argv:
    good = [found[k] for k in dict.fromkeys(map(key, bare_poster)) if k in found and not found[k]["no"]]
    run("images", image, list(dict.fromkeys(r["imdb"] for r in good if r.get("pic", True) and (r["imdb"] not in pics or fresh and "none" in pics[r["imdb"]]))), 4, pics, PICS)
