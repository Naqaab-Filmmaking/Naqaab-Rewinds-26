"""Makes the sheet of small posters for the spiral on the wrap page: web/assets/wall.webp, wall-s.webp for phones, and wall.json with the film in every place.
The 196 best-known films that have a poster, best-known first. Run it after `python update.py taste`, or when better posters were found:  python pipeline/wall.py"""
import io, json, pathlib, socket, sqlite3, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps
ROOT = pathlib.Path(__file__).parent.parent; OUT = ROOT / "web" / "assets"; KEPT = ROOT / "data" / "cache" / "stills"
COLS, ROWS, SIZES = 14, 14, {"wall.webp": (144, 52), "wall-s.webp": (104, 50)}   # width of one poster, quality

find = socket.getaddrinfo; socket.getaddrinfo = lambda *a, **k: sorted(find(*a, **k), key=lambda x: x[0] != socket.AF_INET)   # IPv4 first: where IPv6 is broken, every request waits 20 seconds


def poster(slug, imdb):
    file = KEPT / f"{slug}-poster.jpg"
    if not file.exists():
        try:
            with urllib.request.urlopen(f"https://live.metahub.space/poster/small/{imdb}/img", timeout=40) as r: data = r.read()
            Image.open(io.BytesIO(data)).load(); KEPT.mkdir(parents=True, exist_ok=True); file.write_bytes(data)
        except Exception: return None
    return ImageOps.fit(Image.open(file).convert("RGB"), (288, 432), Image.LANCZOS, centering=(.5, .3))


if __name__ == "__main__":
    known = json.loads((ROOT / "data" / "guess.json").read_text(encoding="utf8"))["films"]; db = sqlite3.connect(f"file:{ROOT}/data/movies.db?mode=ro", uri=True)
    ids = dict(db.execute("SELECT slug, imdb_id FROM movies WHERE imdb_id LIKE 'tt%'")); want = [s for s in sorted(known, key=lambda s: -known[s][0]) if s in ids][:COLS * ROWS + 60]
    with ThreadPoolExecutor(6) as pool: found = [(s, im) for s, im in zip(want, pool.map(lambda s: poster(s, ids[s]), want)) if im][:COLS * ROWS]
    for name, (w, q) in SIZES.items():
        h = w * 3 // 2; sheet = Image.new("RGB", (w * COLS, h * ROWS))
        for n, (_, im) in enumerate(found): sheet.paste(im.resize((w, h), Image.LANCZOS), (n % COLS * w, n // COLS * h))
        sheet.save(OUT / name, quality=q, method=6); print(name, sheet.size, (OUT / name).stat().st_size // 1024, "KB")
    (OUT / "wall.json").write_text(json.dumps([s for s, _ in found], separators=(",", ":")), encoding="utf8"); print(len(found), "films")
