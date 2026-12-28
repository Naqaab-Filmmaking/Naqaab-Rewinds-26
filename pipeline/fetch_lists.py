"""English Wikipedia: save every 'List of ... films of 2026' page."""
import sys, pathlib, re
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from net import get, wiki
C = pathlib.Path(__file__).parent.parent / "data" / "cache" / "lists"; C.mkdir(parents=True, exist_ok=True)
SKIP = {"Meitei-language", "LGBTQ-related", "Indian"}   # Not single-year film tables.
names = [m[1] for d in wiki("en", list="search", srsearch='intitle:"films of 2026"', srlimit=100, srprop="")
         for s in d["query"]["search"] if (m := re.fullmatch(r"List of (.+) films of 2026", s["title"])) and m[1] not in SKIP]
for n in names:
    f = C / (n.replace(" ", "_") + ".html")
    if f.exists() and "--refresh" not in sys.argv: continue
    d = get("https://en.wikipedia.org/w/api.php", dict(action="parse", page=f"List of {n} films of 2026", prop="text", redirects=1, format="json", formatversion=2))
    f.write_text(d["parse"]["text"], encoding="utf8"); print("saved", n, flush=True)
print("lists", len(names))
