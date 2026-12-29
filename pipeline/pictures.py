"""More pictures of each film: stills from its trailers. They take turns behind a film at the top of the films page.

    python pipeline/pictures.py [how many films, best known first; 2500 if left out]

Cinemeta, the film catalogue that also gives the posters, names the trailers. YouTube keeps three stills of every video. Each one is opened once here: black ones and repeats are
left out, and black bars around the picture are measured, so that the page can cut them off. Then the words in them are read (words.ps1, only on Windows): a still with subtitles, a logo or
a quote is never shown. The three best of each film that are left are its "best". The page links to the pictures, so no copy is saved.

Needs `pillow`. Answers are kept in data/cache/pictures.json; films without a trailer are asked again after two weeks."""
import concurrent.futures as cf, http.client, io, json, pathlib, re, socket, subprocess, sys, tempfile, threading, time
from PIL import Image, ImageOps, ImageStat
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / "data" / "cache"; OUT = C / "pictures.json"
every = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(every(*a, **k), key=lambda x: x[0] != socket.AF_INET)   # see fetch_posters.py
LINES = threading.local()   # each worker keeps its connections open: a new one for every small picture takes longer than the picture
def get(url, tries=3):
    host, path = re.match(r"https://([^/]+)(.*)", url).groups(); mine = LINES.__dict__.setdefault("open", {})
    for a in range(tries):
        c = mine.get(host) or mine.setdefault(host, http.client.HTTPSConnection(host, timeout=20))
        try:
            c.request("GET", path, headers={"User-Agent": "movie-index/1.0"}); r = c.getresponse(); b = r.read()
            if r.status == 200: return b
            if r.status == 404: return None
            if r.status in (301, 302, 307, 308) and r.headers["Location"].startswith("https://"): return get(r.headers["Location"], tries - a - 1)
            time.sleep(3 * (a + 1))
        except (OSError, http.client.HTTPException): c.close(); mine.pop(host, None); time.sleep(a)
    raise IOError(url)

def bars(p):
    """How much of the picture is black at its edges, as the larger of the two directions, in hundredths of one side."""
    g = p.convert("L"); w, h = g.size; dark = lambda box: max(g.crop(box).resize((24, 24), Image.BOX).tobytes()) < 22; y = x = 0
    while y < h * .2 and dark((0, y, w, y + 2)) and dark((0, h - y - 2, w, h - y)): y += 2
    while x < w * .2 and dark((x, 0, x + 2, h)) and dark((w - x - 2, 0, w - x, h)): x += 2
    return round(max(y / h, x / w) * 100)
def look(p): d = p.convert("L").resize((9, 8)).tobytes(); return int("".join("01"[d[y * 9 + x] > d[y * 9 + x + 1]] for y in range(8) for x in range(8)), 2)

def film(tt, known):
    ids = []
    for host in ("v3-cinemeta", "cinemeta-live")[:1 + known]:   # the second address knows a few more, but takes seconds to answer
        try: m = json.loads(get(f"https://{host}.strem.io/meta/movie/{tt}.json", 1) or b"{}").get("meta") or {}
        except IOError: continue
        ids = list(dict.fromkeys(t["source"] for t in m.get("trailers") or [] if len(t.get("source") or "") == 11))[:3]
        if ids: break
    out, seen = [], []
    for v in ids:
        stills = []
        for k in "123":
            b = get(f"https://i.ytimg.com/vi/{v}/mq{k}.jpg")
            if not b: break   # the video is gone
            p = Image.open(io.BytesIO(b)); p.load(); s = ImageStat.Stat(p.convert("L")); mark = look(p); bar = bars(p)
            if s.mean[0] < 14 or s.stddev[0] < 16 or bar > 16 or any(bin(mark ^ o).count("1") < 14 for o in seen): continue
            seen.append(mark); stills.append(f"{k}{bar:02d}")
        if stills: out.append([v, int(bool(get(f"https://i.ytimg.com/vi/{v}/maxres1.jpg"))), stills])
    return tt, dict(at=time.strftime("%Y-%m-%d"), v=out)

SKIP = set(json.loads((ROOT / "by-hand" / "stills-left-out.json").read_text(encoding="utf8")))   # seen to be a title, a logo or a photo of an event, though no word was found in them
def best(have, folder):
    """Chooses up to three stills for each film: without words, bright enough, with the most contrast and colour, and from different trailers where there are some."""
    folder = pathlib.Path(folder); todo = {tt: x["v"] for tt, x in have.items() if x["v"] and "best" not in x}; need = [(v, s) for a in todo.values() for v, big, stills in a if big for s in stills]
    def fetch(x):
        v, s = x; f = folder / f"{v}_{s[0]}.jpg"
        if not f.exists():
            b = get(f"https://i.ytimg.com/vi/{v}/sd{s[0]}.jpg")
            if b: f.write_bytes(b)
    with cf.ThreadPoolExecutor(24) as pool: list(pool.map(fetch, need))
    def larger(f):   # Small subtitles are only found when they are larger, or when nothing but the near-white parts is left.
        p = Image.open(f).convert("RGB"); w, h = p.size; p = p.crop((0, h // 8, w, h - h // 8)).resize((w * 5 // 2, h * 15 // 8), Image.LANCZOS); p.save(folder / f"{f.stem}+a.jpg", quality=88)
        ImageOps.invert(p.convert("L").point(lambda x: 255 if x > 214 else 0)).save(folder / f"{f.stem}+b.jpg", quality=88)
    with cf.ThreadPoolExecutor(6) as pool: list(pool.map(larger, [f for f in folder.glob("*.jpg") if "+" not in f.stem]))
    ask = lambda k: subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(pathlib.Path(__file__).with_name("words.ps1")), "-Folder", str(folder), "-Part", str(k), "-Of", "4"], capture_output=True, text=True, encoding="utf8", errors="replace", check=True).stdout
    with cf.ThreadPoolExecutor(4) as pool: words = dict(l.split("\t", 1) for part in pool.map(ask, range(4)) for l in part.splitlines() if "\t" in l)
    def score(v, s):
        name = f"{v}_{s[0]}"; f = folder / f"{name}.jpg"
        if name in SKIP or not f.exists() or any(re.search(r"[^\W\d_]{3}", words.get(name + x, "none")) or len(re.sub(r"\W", "", words[name + x])) > 3 for x in ("", "+a", "+b")): return 0   # A letter or two is a lamp or a window, not a word.
        p = Image.open(f).convert("RGB"); w, h = p.size; cut = int(h * .125) + int(h * .75 * int(s[1:]) / 100); p = p.crop((0, cut, w, h - cut)).resize((160, 90)); g = ImageStat.Stat(p.convert("L")); c = ImageStat.Stat(p.convert("HSV"))
        return 0 if g.mean[0] < 38 or g.stddev[0] < 26 else g.stddev[0] + c.mean[1] * .25 + min(g.mean[0], 110) * .2
    for tt, a in todo.items():
        rows = sorted(((score(v, s), n, v, s) for n, (v, big, stills) in enumerate(a) if big for s in stills), reverse=True); rows = [r for r in rows if r[0]]; first = [r for k, r in enumerate(rows) if r[1] not in {x[1] for x in rows[:k]}]
        have[tt]["best"] = [f"{v},{s}" for _, _, v, s in (first + [r for r in rows if r not in first])[:3]]

if __name__ == "__main__":
    many = int(sys.argv[1]) if len(sys.argv) > 1 else 2500; have = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
    films = sorted(json.loads((C / "report.json").read_text(encoding="utf8")), key=lambda f: -f["known"])[:many]; old = time.strftime("%Y-%m-%d", time.localtime(time.time() - 14 * 86400))
    todo = [f["imdb"] for f in films if f["imdb"] and (f["imdb"] not in have or not have[f["imdb"]]["v"] and have[f["imdb"]]["at"] < old)]; top = {f["imdb"] for f in films[:700]}; start = time.time(); bad = 0; print(len(todo), "films to ask", flush=True)
    with cf.ThreadPoolExecutor(16) as pool:
        for n, j in enumerate(cf.as_completed([pool.submit(film, tt, tt in top) for tt in todo]), 1):
            try: tt, r = j.result(); have[tt] = r
            except Exception as e: bad += 1; print("  ", type(e).__name__, str(e)[:80], flush=True) if bad < 6 else None   # asked again next time
            if n % 50 == 0 or n == len(todo): OUT.write_text(json.dumps(have, separators=(",", ":"), sort_keys=True), encoding="utf8"); print(f"{n} of {len(todo)}, {time.time() - start:.0f} s, with pictures {sum(bool(x['v']) for x in have.values())}, failed {bad}", flush=True)
    if sys.platform == "win32":
        with tempfile.TemporaryDirectory() as t: best(have, t)
        OUT.write_text(json.dumps(have, separators=(",", ":"), sort_keys=True), encoding="utf8"); n = [len(x["best"]) for x in have.values() if x.get("best")]; print(len(n), "films with", sum(n), "stills without words")
