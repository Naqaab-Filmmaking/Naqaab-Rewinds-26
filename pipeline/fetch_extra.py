"""'links': articles the lists link to outside the 2026 category. 'foreign': posters on other-language Wikipedias."""
import sys, json, pathlib, collections, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from net import wiki
import lists
C = pathlib.Path(__file__).parent.parent / "data" / "cache"
load = lambda n: json.loads((C / n).read_text(encoding="utf8"))
save = lambda n, d: (C / n).write_text(json.dumps(d, ensure_ascii=False), encoding="utf8")
fresh = "--refresh" in sys.argv
cat = load("category.json"); have = {p["title"] for p in cat}
def image(p):
    t = p.get("thumbnail"); return dict(poster=t["source"].split("?")[0], w=t["width"], h=t["height"], file=p.get("pageimage", "")) if t else {}

# 1. Articles the list pages link to that are not in the 2026 category.
old = {} if fresh or not (C / "linked.json").exists() else load("linked.json")
if "links" in sys.argv:
    want = sorted({urllib.parse.unquote(r["link"][6:]).split("#")[0].replace("_", " ") for r in lists.read(C / "lists") if r["link"] and "#" not in r["link"]} - have - set(old))
    print("linked titles to check", len(want), flush=True)
    for i in range(0, len(want), 50):
        alias = {}; got = {}
        for d in wiki("en", titles="|".join(want[i:i+50]), redirects=1, prop="pageimages|pageprops|description|categories", piprop="thumbnail|name", pithumbsize=330, pilicense="any", pilimit=50, ppprop="wikibase_item", cllimit="max", clshow="!hidden"):
            q = d.get("query", {})
            for x in q.get("normalized", []) + q.get("redirects", []): alias[x["from"]] = x["to"]
            for p in q.get("pages", []):
                r = got.setdefault(p["title"], dict(title=p["title"], cats=[], missing=p.get("missing", False)))
                r["cats"] += [c["title"][9:] for c in p.get("categories", [])]; r.update(image(p))
                if "pageprops" in p: r["qid"] = p["pageprops"].get("wikibase_item")
                if "description" in p: r["desc"] = p["description"]
        for t in want[i:i+50]:
            x = t
            for _ in range(3): x = alias.get(x, x)
            old[t] = got.get(x, dict(title=x, cats=[], missing=True))
        save("linked.json", old)

# 2. Films without an English article: try the Wikipedias that keep their own copy of a poster.
LANGS = "hi ta te ml kn mr bn pa gu or ur ja ko zh zh-yue id ms th vi tr ru uk it pt ro el fi fa ar he az ka hy et lt sl sr hr bg".split()
enq = {p.get("qid") for p in cat} | {p.get("qid") for p in old.values()}
todo = collections.defaultdict(dict)
for f, w in (load("wd_films.json") if "foreign" in sys.argv else {}).items():
    for lang, t in w["site"].items():
        if f not in enq and lang in LANGS + ["en"]: todo[lang][t] = f
found = {} if fresh or not (C / "foreign.json").exists() else load("foreign.json")
done = set() if fresh or not (C / "foreign_checked.json").exists() else set(load("foreign_checked.json"))
for lang in sorted(todo, key=lambda l: -len(todo[l])):
    ts = [t for t, f in todo[lang].items() if f not in found and f"{lang}:{f}" not in done]; hit = 0
    if not ts: continue
    for i in range(0, len(ts), 50):
        for d in wiki(lang, titles="|".join(ts[i:i+50]), prop="pageimages", piprop="thumbnail|name", pithumbsize=330, pilicense="any", pilimit=50):
            for p in d.get("query", {}).get("pages", []):
                if (im := image(p)) and "/commons/" not in im["poster"] and p["title"] in todo[lang]: found[todo[lang][p["title"]]] = dict(im, lang=lang); hit += 1
        done |= {f"{lang}:{todo[lang][t]}" for t in ts[i:i+50]}
        save("foreign.json", found); save("foreign_checked.json", sorted(done))
    print(lang, "checked", len(ts), "posters", hit, flush=True)
if "foreign" in sys.argv: save("foreign.json", found)
