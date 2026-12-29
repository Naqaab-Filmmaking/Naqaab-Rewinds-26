"""Makes what the opening needs: the film pictures (web/assets/films*.webp) and the outlines of the title (web/opening.json).
Also the five big pictures of the sign-in and guide screens (web/assets/scene*.webp), and the three faces on the podium of the guide.
Run it after changing FILMS:  python pipeline/opening.py [path of the club's font, ArabDances.ttf]
Without that path the outlines stay as they are, and only the pictures are made again."""
import io, json, math, pathlib, sqlite3, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageEnhance, ImageStat
ROOT = pathlib.Path(__file__).parent.parent; OUT = ROOT / "web" / "assets"; STILLS = ROOT / "data" / "cache" / "stills"
# The films that fly by, by address, and what matters in each picture: how far from the left it is, 0 to 1, and for a few the part to cut out (left, top, width).
FILMS = [("the-odyssey", .42), ("dune-part-three", .30), ("project-hail-mary", .44), ("avengers-doomsday", .56), ("spider-man-brand-new-day", .55, (0, 0, .46)), ("ramayana", .32), ("moana", .60), ("king", .44), ("the-super-mario-galaxy-movie", .5), ("jana-nayagan", .42), ("supergirl", .57), ("dhurandhar-the-revenge", .45), ("toy-story-5", .62), ("border-2", .48),
    ("the-drama", .36), ("love-insurance-kompany", .62), ("michael", .5), ("eetha", .52), ("hoppers", .68), ("ikkis", .55), ("wuthering-heights", .72), ("jailer-2", .62, (0, 0, .62)), ("the-devil-wears-prada-2", .5), ("karuppu", .52), ("scream-7", .35), ("bethlehem-kudumba-unit", .42), ("the-mandalorian-and-grogu", .62), ("the-rajasaab", .60),
    ("minions-and-monsters", .17), ("alpha", .74), ("the-cat-in-the-hat", .58), ("blast", .5), ("mortal-kombat-ii", .5), ("dont-be-shy", .45), ("hexed", .55), ("mirzapur", .30), ("street-fighter", .62), ("with-love", .35), ("masters-of-the-universe", .5), ("vaa-vaathiyaar", .60), ("drishyam-3", .55, (.02, 0, .70)), ("toaster", .62)]
COLS, SIZES = 6, {"films.webp": (640, 72), "films-s.webp": (336, 66)}   # width of one picture, quality


# One for each thing people do here, in this order: rate, pick winners, write reviews, get the wrap, find the twin. The number is where the middle of the cut lies, 0 to 1 from the left.
SCENES = [("project-hail-mary", .42), ("eetha", .53), ("the-devil-wears-prada-2", .52), ("dhurandhar-the-revenge", .45), ("dune-part-three", .5)]

# The faces on the podium of the guide: first, second and third. The numbers are the middle, the top and the width of the cut.
FACES = [("the-drama", .385, .06, .25), ("karuppu", .5, .10, .15), ("supergirl", .555, .10, .15)]


def still(slug, size="medium"):
    file = STILLS / f"{slug}{'' if size == 'medium' else '-' + size}.jpg"
    if not file.exists():
        db = sqlite3.connect(f"file:{ROOT}/data/movies.db?mode=ro", uri=True); (tt,), = db.execute("SELECT imdb_id FROM movies WHERE slug=?", (slug,)); STILLS.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(f"https://images.metahub.space/background/{size}/{tt}/img", timeout=60) as r: file.write_bytes(r.read())
    return Image.open(file).convert("RGB")


def pictures():
    with ThreadPoolExecutor(5) as pool: found = list(pool.map(lambda f: still(f[0]), FILMS))
    cut = []
    for f, im in zip(FILMS, found):
        a, b = im.size
        if len(f) > 2: x, y, k = f[2]; im = im.crop((round(x * a), round(y * b), round((x + k) * a), round(y * b + k * a * 9 / 16)))
        a, b = im.size; t = min(a, b * 16 / 9); cut.append(im.crop((round((a - t) / 2), 0, round((a + t) / 2), round(t * 9 / 16))))
    for name, (w, q) in SIZES.items():
        h = w * 9 // 16; sheet = Image.new("RGB", (w * COLS, h * math.ceil(len(cut) / COLS)))
        for n, im in enumerate(cut): sheet.paste(ImageEnhance.Color(im.resize((w, h), Image.LANCZOS)).enhance(1.06), (n % COLS * w, n // COLS * h))
        sheet.save(OUT / name, quality=q, method=6); print(name, sheet.size, (OUT / name).stat().st_size // 1024, "KB")
    return [[f[1], round(ImageStat.Stat(im.resize((64, 36)).convert("L")).mean[0] / 255, 2)] for f, im in zip(FILMS, cut)]   # focus, brightness


def scenes():
    for n, (slug, mid) in enumerate(SCENES):
        im = still(slug, "large"); a, b = im.size; w = b * 1.25; x = max(0, min(a - w, mid * a - w / 2)); im = im.crop((round(x), 0, round(x + w), b))
        for name, h, q in (f"scene{n}.webp", 1080, 72), (f"scene{n}-s.webp", 600, 70):
            im.resize((round(h * 1.25), h), Image.LANCZOS).save(OUT / name, quality=q, method=6); print(name, (OUT / name).stat().st_size // 1024, "KB")
    for n, (slug, x, y, w) in enumerate(FACES):
        im = still(slug, "large"); a, b = im.size; im.crop((round((x - w / 2) * a), round(y * b), round((x + w / 2) * a), round(y * b + w * a / 1.15))).resize((414, 360), Image.LANCZOS).save(OUT / f"face{n}.webp", quality=76, method=6)


def outlines(path, text, cap, track=0):
    """Every letter as closed lines of points, 1000 to the height of a capital, y upwards."""
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    font = TTFont(path); shapes, names = font.getGlyphSet(), font.getBestCmap(); cap = cap or font["OS/2"].sCapHeight; k = 1000 / cap; x0, letters = 0, []
    for ch in text:
        name = names[ord(ch)]; pen = DecomposingRecordingPen(shapes); shapes[name].draw(pen); lines, c = [], []
        for op, a in pen.value:
            if op == "moveTo": c = [a[0]]
            elif op == "lineTo": c.append(a[0])
            elif op == "qCurveTo":
                p = [c[-1], *a]; q0 = p[0]
                for i in range(1, len(p) - 1):
                    q1, q2 = p[i], p[i + 1] if i == len(p) - 2 else ((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)
                    n = max(3, min(12, round(math.dist(q0, q2) * k / 22)))
                    c += [tuple((1 - t) ** 2 * q0[j] + 2 * t * (1 - t) * q1[j] + t * t * q2[j] for j in (0, 1)) for t in (s / n for s in range(1, n + 1))]; q0 = q2
            elif op == "curveTo":
                p = [c[-1], *a]; n = max(3, min(14, round(math.dist(p[0], p[3]) * k / 22)))
                c += [tuple(sum(b * p[m][j] for m, b in enumerate(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3))) for j in (0, 1)) for t in (s / n for s in range(1, n + 1))]
            else:
                pts = [(round((x + x0) * k), round(y * k)) for x, y in c]; lines.append([v for i, q in enumerate(pts) if q != pts[i - 1] for v in q])
        letters.append(lines); x0 += font["hmtx"][name][0] + track
    return letters


if __name__ == "__main__":
    file = ROOT / "web" / "opening.json"; made = json.loads(file.read_text(encoding="utf8")) if file.exists() else {}
    if len(sys.argv) > 1: made["title"] = outlines(OUT / "anton.woff", "REWINDS\u201926", 1760); made["club"] = outlines(sys.argv[1], "naqaab's", 700, -68)
    scenes(); made["films"] = pictures(); file.write_text(json.dumps(made, separators=(",", ":")), encoding="utf8"); print("opening.json", file.stat().st_size // 1024, "KB")
