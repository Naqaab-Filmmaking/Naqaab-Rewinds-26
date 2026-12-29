"""Makes the sheet of small posters for the spiral on the wrap page: web/assets/wall.webp, wall-s.webp for phones, and wall.json with the film in every place.
Also a still and a sharp poster of the first 120 of them, one by one (web/assets/own/): what stands at the top of the films page and behind the sign-in must not wait for another site.
And only the still of the next ones, 420 films in all: the wide cards between the posters are made of them.
The 196 best-known films that have a poster, best-known first. Run it after `python update.py taste`, or when better posters were found:  python pipeline/wall.py"""
import io, json, pathlib, shutil, socket, sqlite3, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
ROOT = pathlib.Path(__file__).parent.parent; OUT = ROOT / "web" / "assets"; KEPT = ROOT / "data" / "cache" / "stills"
OWN, WIDE, COLS, ROWS, SIZES = 120, 420, 14, 14, {"wall.webp": (144, 52), "wall-s.webp": (104, 50)}   # width of one poster, quality

find = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(find(*a, **k), key=lambda x: x[0] != socket.AF_INET)   # IPv4 first: where IPv6 is broken, every request waits 20 seconds


def poster(slug, imdb, size="small", box=(288, 432)):
    file = KEPT / f"{slug}-poster{'' if size == 'small' else '-' + size}.jpg"
    if not file.exists():
        try:
            with urllib.request.urlopen(f"https://live.metahub.space/poster/{size}/{imdb}/img", timeout=40) as r: data = r.read()
            Image.open(io.BytesIO(data)).load(); KEPT.mkdir(parents=True, exist_ok=True); file.write_bytes(data)
        except Exception: return None
    return ImageOps.fit(Image.open(file).convert("RGB"), box, Image.LANCZOS, centering=(.5, .3))


def still(slug, imdb, keep=True):
    file = KEPT / f"{slug}.jpg"   # The same copies as in opening.py.
    if not file.exists():
        try:
            with urllib.request.urlopen(f"https://images.metahub.space/background/medium/{imdb}/img", timeout=40) as r: data = r.read()
            Image.open(io.BytesIO(data)).load()
            if not keep: file = io.BytesIO(data)
            else: file.write_bytes(data)
        except Exception: return None   # No still: the page asks for its poster, as before.
    return ImageOps.fit(Image.open(file).convert("RGB"), (720, 405), Image.LANCZOS, centering=(.5, .3))


if __name__ == "__main__":
    known = json.loads((ROOT / "data" / "guess.json").read_text(encoding="utf8"))["films"]; db = sqlite3.connect(f"file:{ROOT}/data/movies.db?mode=ro", uri=True)
    ids = dict(db.execute("SELECT slug, imdb_id FROM movies WHERE imdb_id LIKE 'tt%'")); want = [s for s in sorted(known, key=lambda s: -known[s][0]) if s in ids][:COLS * ROWS + 60]
    with ThreadPoolExecutor(6) as pool: found = [(s, im) for s, im in zip(want, pool.map(lambda s: poster(s, ids[s]), want)) if im][:COLS * ROWS]
    for name, (w, q) in SIZES.items():
        h = w * 3 // 2; sheet = Image.new("RGB", (w * COLS, h * ROWS))
        for n, (_, im) in enumerate(found): sheet.paste(im.resize((w, h), Image.LANCZOS), (n % COLS * w, n // COLS * h))
        sheet.save(OUT / name, quality=q, method=6); print(name, sheet.size, (OUT / name).stat().st_size // 1024, "KB")
    own = OUT / "own"; shutil.rmtree(own, ignore_errors=True); own.mkdir()
    def pair(x):
        slug, small = x; sharp, wide = poster(slug, ids[slug], "medium", (340, 510)), still(slug, ids[slug])
        if wide: (sharp or small.resize((340, 510), Image.LANCZOS)).save(own / f"{slug}-p.webp", quality=78, method=6); wide.save(own / f"{slug}.webp", quality=70, method=6)
        return bool(wide)
    with ThreadPoolExecutor(6) as pool: print("own", sum(pool.map(pair, found[:OWN])), "films", sum(f.stat().st_size for f in own.glob("*.webp")) // 1024, "KB")
    def wide(slug):   # Their originals are large, so only the small result is kept for the next time.
        file = KEPT / f"{slug}-wide.webp"
        if not file.exists():
            im = still(slug, ids[slug], False)
            if not im: return False
            im.save(file, quality=66, method=6)
        shutil.copyfile(file, own / f"{slug}.webp"); return True
    more = [s for s in sorted(known, key=lambda s: -known[s][0]) if s in ids][:WIDE]
    with ThreadPoolExecutor(8) as pool: print("wide", sum(pool.map(wide, [s for s in more if not (own / f"{s}.webp").exists()])), "more films", sum(f.stat().st_size for f in own.glob("*.webp")) // 1024, "KB in all")
    (OUT / "wall.json").write_text(json.dumps([s for s, _ in found], separators=(",", ":")), encoding="utf8"); print(len(found), "films")
