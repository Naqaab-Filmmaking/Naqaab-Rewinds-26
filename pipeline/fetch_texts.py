"""What each film is about: to find similar films (taste/), and to write a synopsis from where nobody offers one. The texts stay in data/cache and are never put on the site.

    catalogue  synopsis, cast and writers from Cinemeta, by IMDb number  -> data/cache/texts.json
    articles   opening, plot section and categories of the English Wikipedia article, 50 articles a request  -> data/cache/plots.json
    india      story, cast, director and music of the smaller Indian films, from sacnilk.com  -> data/cache/india.json
    sources    pages that Wikipedia's film lists cite, for films nobody else describes  -> data/cache/sources.json
    missing    prints the films that have no synopsis yet, to be written by hand in by-hand/synopses.json, with the pages that tell about them

Asks only for what it has not found before; --refresh asks for everything again."""
import concurrent.futures as cf, json, pathlib, re, socket, sys, time, urllib.error, urllib.parse, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
C = pathlib.Path(__file__).resolve().parent.parent / "data" / "cache"; fresh = "--refresh" in sys.argv; gaps = "--gaps" in sys.argv
load = lambda n: json.loads((C / n).read_text(encoding="utf8")) if (C / n).exists() else {}
save = lambda n, d: (C / n).write_text(json.dumps(d, ensure_ascii=False), encoding="utf8")
films = json.loads((C / "report.json").read_text(encoding="utf8")); films.sort(key=lambda f: -f["known"])
article = lambda f: urllib.parse.unquote(f["wiki"].split("/wiki/", 1)[1]).replace("_", " ") if "//en.wikipedia.org/wiki/" in f["wiki"] else ""
written = lambda: json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "synopses.json").read_text(encoding="utf8"))   # Our own texts, by the film's address.

COMMON = set("the a an of to in and is his her their who with for as on that by from he she it they when at be an after but into has are was have will this its not or him them while where what one two about must can up out only between life".split())
# A sentence that names who made the film or who is in it, but not what happens in it.
NAMES = re.compile(r"""(?ix)^\W*(?:.{0,90}?\b(?:is|was)\s+(?:an?|the)\s+[^.]{0,120}?\b(?:film|movie|drama|thriller|comedy|docudrama|short)\b[^.]{0,60}?\b(?:directed|starring|stars|written|helmed|produced|presented|features?|featuring|acted|by)\b
 |(?:the\s+)?(?:film|movie|cast|it)\s+(?:also\s+)?(?:stars?|features?|includes?|is\s+(?:written|directed|produced|helmed)|was\s+released|released)\b
 |(?:written|directed|produced|starring|helmed|music|cinematography)\b|.{0,60}\b(?:in\s+(?:the\s+)?(?:lead|prominent|pivotal|key|important)\s+roles?|upcoming|shooting\s+of|post-production)\b)""")
def story(t): return " ".join(s for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"\u201c'(])", re.sub(r"\b(Dr|Mr|Mrs|Ms|St|Jr|Sr|[A-Z])\.(?=\s*[A-Z])", r"\1", t)) if not NAMES.search(s))
def usable(t):
    """Does this text tell in English what the film is about? Some entries only say that the plot is unknown, name the cast, or are in another language."""
    w = re.findall(r"[a-z']+", t.lower()); return len(story(t)) >= 60 and sum(x in COMMON for x in w) / max(1, len(w)) >= .115 and not re.search(r"(?i)\b(?:plot|story|details?)\b[^.]{0,30}(?:\btba\b|unknown|under wraps|undisclosed)|directorial\b|add a plot", t)
def untold():
    """Films that neither we, nor the catalogue, nor an English article describe."""
    ours, texts, plots = written(), load("texts.json"), load("plots.json")   # Only texts.json counts: that is what the page itself can read.
    def told(f):
        p = plots.get(article(f), {}); return f["slug"] in ours or any(usable(t) for t in [texts.get(f["imdb"], {}).get("text", "")]) or p.get("plot") or p.get("lead") and not re.match(r"(?i)this is a list|the following is", p["lead"])
    return [f for f in films if not told(f)]

def catalogue():
    # See fetch_posters.py: the IPv6 addresses of this service do not always answer.
    every = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(every(*a, **k), key=lambda x: x[0] != socket.AF_INET)
    got = load("texts.json"); ours = written(); todo = [f["imdb"] for f in films if f["imdb"] and (fresh or f["imdb"] not in got or not got[f["imdb"]]["text"] and f["slug"] not in ours)]; start = time.time(); bad = 0   # A text that was missing last time may be there now.
    def read(tt):
        for a in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(f"https://cinemeta-live.strem.io/meta/movie/{tt}.json", headers={"User-Agent": "movie-index/1.0"}), timeout=20) as r: m = json.load(r).get("meta") or {}
                return tt, dict(text=m.get("description") or "", cast=(m.get("cast") or [])[:8], writer=m.get("writer") or [], runtime=m.get("runtime") or "")
            except urllib.error.HTTPError as e:
                if e.code == 404: return tt, dict(text="", cast=[], writer=[], runtime="")
                time.sleep(3 * (a + 1))
            except (OSError, ValueError): time.sleep(2 * (a + 1))
        return tt, None
    with cf.ThreadPoolExecutor(5) as pool:
        for n, (tt, m) in enumerate(pool.map(read, todo), 1):
            if m is None: bad += 1
            else: got[tt] = m
            if n % 200 == 0 or n == len(todo): save("texts.json", got); print(f"catalogue: {n} of {len(todo)}, {time.time() - start:.0f} s, failed {bad}, with a synopsis {sum(bool(x['text']) for x in got.values())}", flush=True)

def clean(t):
    """Wikitext to plain sentences."""
    t = re.sub(r"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>|<gallery.*?</gallery>", "", t, flags=re.S)
    while (u := re.sub(r"\{\{[^{}]*\}\}", "", t)) != t: t = u
    t = re.sub(r"\{\|.*?\|\}", "", t, flags=re.S); t = re.sub(r"\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "", t); t = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", t); t = re.sub(r"\[https?:\S+ ?([^\]]*)\]", r"\1", t)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>|'{2,}|^[*#:;]+", "", t, flags=re.M)).strip()

def articles():
    from net import wiki
    got = load("plots.json"); want = [t for t in dict.fromkeys(map(article, films)) if t and (fresh or t not in got)]; print("articles to read", len(want), flush=True)
    for i in range(0, len(want), 50):
        for d in wiki("en", titles="|".join(want[i:i + 50]), prop="revisions", rvprop="content", rvslots="main", redirects=1):
            q = d.get("query", {}); back = {}
            for x in q.get("normalized", []) + q.get("redirects", []): back.setdefault(x["to"], []).append(x["from"])
            for p in q.get("pages", []):
                if not p.get("revisions"): continue
                t = p["revisions"][0]["slots"]["main"].get("content", ""); m = re.search(r"^==+\s*(?:Plot|Premise|Synopsis|Story|Storyline|Summary|Overview|Plot summary|Content|Subject|Background and plot)\b[^=\n]*==+\s*\n(.*?)(?=^==[^=]|\Z)", t, re.M | re.S | re.I)
                r = dict(lead=clean(t.split("\n==", 1)[0])[:1500], plot=clean(m[1])[:6000] if m else "", cats=[c.strip() for c in re.findall(r"\[\[\s*Category\s*:\s*([^\]|]+)", t, re.I)])
                names = [p["title"]]
                for n in names: names += [x for x in back.get(n, []) if x not in names]
                for n in names: got[n] = r
        save("plots.json", got); print(f"articles: {min(i + 50, len(want))} of {len(want)}, with a plot {sum(bool(x['plot']) for x in got.values())}", flush=True)

def sources():
    """What the sources cited on Wikipedia's film lists say about films nobody else describes. Only read, to write a synopsis in our own words from (by-hand/synopses.json): this text never goes on the site.
    Each page is asked for once, one at a time per site with a pause between, and only where the site's robots.txt allows it, for AI readers too. A site that refuses is left alone."""
    import threading, urllib.parse, urllib.robotparser; from bs4 import BeautifulSoup
    UA = "movie-index/1.0"; got = load("sources.json"); hosts = {}; lock = threading.Lock()
    for f in untold():
        for u in f["refs"][:3]:
            if u not in got or fresh: hosts.setdefault(urllib.parse.urlparse(u).netloc, []).append(u)
    def ask(u, wait=20): return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "text/html", "Accept-Language": "en"}), timeout=wait)
    def site(h):
        rules = urllib.robotparser.RobotFileParser(); no = 0
        try: rules.parse(ask(f"https://{h}/robots.txt", 12).read(400000).decode("utf8", "replace").splitlines())
        except urllib.error.HTTPError as e: rules.disallow_all = e.code in (401, 403); rules.allow_all = not rules.disallow_all
        except Exception: rules.allow_all = True
        for u in dict.fromkeys(hosts[h]):
            r = dict(status="")
            if no > 1: r["status"] = "left alone, the site refused"
            elif not all(rules.can_fetch(x, u) for x in (UA, "ClaudeBot", "GPTBot")): r["status"] = "not allowed by robots.txt"   # The pages are read to have a synopsis written from them, so a site that turns AI readers away is left alone too.
            else:
                time.sleep(2.5)
                try:
                    with ask(u) as a:
                        if "html" not in (a.headers.get("Content-Type") or "html"): r["status"] = "not a page"
                        else:
                            s = BeautifulSoup(a.read(3000000), "html.parser"); meta = lambda *n: next((m["content"].strip() for x in n for m in s.find_all("meta", attrs={"content": True}) if x in (m.get("property"), m.get("name"))), "")
                            for t in s(["script", "style", "nav", "footer", "aside", "form", "noscript", "header"]):
                                if t.name != "script" or "ld+json" not in (t.get("type") or ""): t.decompose()
                            ld = " ".join(re.findall(r'"(?:description|articleBody)"\s*:\s*"((?:[^"\\]|\\.)*)"', " ".join(t.get_text() for t in s.find_all("script")))); lines = [re.sub(r"\s+", " ", p.get_text(" ", strip=True)) for p in s.find_all(["p", "li", "h1", "h2", "h3", "td", "dd"])]
                            r.update(status="read", title=(s.title.get_text(strip=True) if s.title else "")[:200], about=meta("og:description", "description")[:900], data=ld[:3000], text=[x for x in dict.fromkeys(lines) if len(x) > 40][:160])
                except urllib.error.HTTPError as e: r["status"] = f"refused {e.code}" if e.code in (401, 403, 405, 406, 418, 429, 451, 503) else f"error {e.code}"; no += r["status"].startswith("refused")
                except Exception as e: r["status"] = "error " + type(e).__name__
            with lock: got[u] = r
        with lock: save("sources.json", got); print(f"{h}: {len(hosts[h])} pages, {dict(__import__('collections').Counter(got[u]['status'] for u in hosts[h]))}", flush=True)
    print("sites", len(hosts), "pages", sum(map(len, hosts.values())), flush=True)
    with cf.ThreadPoolExecutor(10) as pool: list(pool.map(site, sorted(hosts, key=lambda h: -len(hosts[h]))))

INDIA = set("Kannada Malayalam Tamil Telugu Hindi Marathi Gujarati Bengali Punjabi Odia Assamese Tulu Bhojpuri Konkani Sanskrit Rajasthani Haryanvi Manipuri Maithili Chhattisgarhi Kodava Garhwali Urdu".split())
def forms(t):
    """The ways sacnilk.com may write a title in an address: signs are dropped there, and sometimes the gap they leave stays."""
    t = re.sub(r"[\u2018\u2019'`\"!?,()]", "", t.replace("\u2013", "-")); sign = r"\s*[:&/]\s*|\s+-\s+"
    out = [re.sub(sign, g, x) for x in (t, re.sub(r"\s*&\s*", " and ", t), re.sub(r"(?<=\w)[-.](?=\w)|\.", "", t), re.sub(r"(?<=\w)[-.](?=\w)", " ", t)) for g in (" ", "  ")]
    return [re.sub(r"\s", "_", x.strip()) for x in dict.fromkeys(out)]
def sheet(h):
    """One film page as facts: title, story, languages, date, cast and crew."""
    from bs4 import BeautifulSoup
    s = BeautifulSoup(h, "html.parser")
    for t in s(["script", "style", "noscript"]): t.decompose()
    x = [l.strip() for l in s.get_text("\n", strip=True).split("\n") if l.strip()]; at = next((n for n, l in enumerate(x) if l.endswith("Rate this film")), None)
    if at is None or at + 2 >= len(x): return None
    x = x[at + 1:next((n for n, l in enumerate(x) if n > at and "Quick Stats" in l), len(x))]; r = dict(title=x[0], story=[], facts={}, cast=[], crew={}); part = "story"; label = ""
    for l in x[1:]:
        bare = re.sub(r"^[^\w(\"']+", "", l).strip()
        if not bare: part = "" if part == "story" else part; continue
        if bare in ("Key Details", "Release Information", "OTT Release", "Cast & Crew"): part = "facts"; label = ""; continue
        if bare in ("Cast", "Crew"): part = bare.lower(); label = ""; continue
        if part in ("facts", "crew") and bare.endswith(":"): label = bare[:-1]; continue
        if part == "story": r["story"].append(l)
        elif part == "cast": r["cast"].append(bare)
        elif part == "crew" and label: r["crew"].setdefault(label, []).append(bare)
        elif part == "facts" and label: r["facts"].setdefault(label, bare)
    r["story"] = " ".join(r["story"]); return r

def india():
    """Story, cast, director and music of the smaller Indian films, from their pages on sacnilk.com. Its robots.txt opens those pages to readers like this one; they are asked for one at a time, with a pause, and only for films that miss something.
    As with sources(), the story is only read, to write a synopsis in our own words from. credits.py checks whether page and film really belong together."""
    got = load("india.json"); names = C.parent / "credits.json"; made = json.loads(names.read_text(encoding="utf8"))["films"] if names.exists() else {}; texts = load("texts.json"); plots = load("plots.json"); ours = written()
    def misses(f):
        c = made.get(f["slug"], {}); story = f["slug"] in ours or len(texts.get(f["imdb"], {}).get("text", "")) > 60 or plots.get(article(f), {}).get("plot")
        return 5 * (not story) + sum(not (c.get(r) or r == "writer" and c.get("story")) for r in ("cast", "director", "writer", "music"))
    todo = sorted((f for f in films if (set(f["langs"]) & INDIA or "India" in f["countries"]) and misses(f) and (fresh or f["slug"] not in got or gaps and not got[f["slug"]])), key=lambda f: -misses(f)); flat = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
    def ask(u):
        for a in range(3):
            time.sleep(2 + 8 * a)
            try:
                with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "movie-index/1.0", "Accept": "text/html"}), timeout=30) as r: return r.geturl(), r.read(3000000).decode("utf8", "replace")
            except urllib.error.HTTPError as e:
                if e.code == 404: return u, ""
                if e.code in (401, 403, 429, 451): raise SystemExit(f"the site says {e.code}, so it is left alone")
            except (OSError, ValueError): pass
        return u, None
    listed = {flat(urllib.parse.unquote(u)): u for u in re.findall(r"/movie/([^<\s]+)_2026\s*</loc>", ask("https://www.sacnilk.com/sitemap-movies.xml")[1] or "")}; print("Indian films that miss something:", len(todo), "- on the site's own list:", sum(flat(f["title"]) in listed for f in todo), flush=True); start = time.time()
    if gaps: todo = [f for f in todo if flat(f["title"]) in listed]   # Guessing addresses failed before, so only films that are on the site's list by now.
    for n, f in enumerate(todo, 1):
        tries = [listed[flat(f["title"])]] if flat(f["title"]) in listed else forms(f["title"])[:4]; got[f["slug"]] = {}
        for t in tries:
            u, h = ask(f"https://www.sacnilk.com/movie/{t if '%' in t else urllib.parse.quote(t)}_2026")
            if h is None: del got[f["slug"]]; break
            r = sheet(h) if h else None
            if r: got[f["slug"]] = dict(r, url=u); break
        if n % 25 == 0 or n == len(todo): save("india.json", got); print(f"india: {n} of {len(todo)}, {time.time() - start:.0f} s, found {sum(bool(x) for x in got.values())}, with a story {sum(len(x.get('story', '')) > 60 for x in got.values())}", flush=True)

def missing():
    left = untold(); read = load("sources.json"); story = load("india.json")
    for f in left: print(f["slug"], "|", f["title"], "|", ", ".join(f["countries"]), "|", " ".join([f["wiki"], story.get(f["slug"], {}).get("url", ""), *(u for u in f["refs"][:3] if read.get(u, {}).get("status") == "read")]).strip())
    print(len(left), "films without a synopsis")

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    for job in (catalogue, articles, india, sources, missing):
        if job.__name__ in sys.argv: job()
