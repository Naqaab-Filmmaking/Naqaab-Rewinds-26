"""Wikidata. 'ids' asks the query service which films are dated 2026; 'facts' reads them through the ordinary API, and with --gaps reads films without an exact date again."""
import sys, json, pathlib, collections
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from net import get
C = pathlib.Path(__file__).parent.parent / "data" / "cache"; API = "https://www.wikidata.org/w/api.php"
LANGS = "en mul hi ta te ml kn pa mr bn fr es it de pt tr id ja ko zh ru pl".split()
load = lambda n: json.loads((C / n).read_text(encoding="utf8")) if (C / n).exists() else {}
save = lambda n, d: (C / n).write_text(json.dumps(d, ensure_ascii=False), encoding="utf8")
fresh = "--refresh" in sys.argv

def ids():
    if (C / "wd_ids.json").exists() and not fresh: return
    q = '''SELECT DISTINCT ?f WHERE { ?f wdt:P577 ?d . FILTER(?d >= "2026-01-01T00:00:00Z"^^xsd:dateTime && ?d < "2027-01-01T00:00:00Z"^^xsd:dateTime)
 ?f wdt:P31 ?t . VALUES ?t { wd:Q11424 wd:Q24869 wd:Q202866 wd:Q506240 wd:Q93204 wd:Q29168811 wd:Q20650540 } }'''
    d = get("https://query.wikidata.org/sparql", {"query": q, "format": "json"}, tries=8)
    save("wd_ids.json", [b["f"]["value"].rsplit("/", 1)[1] for b in d["results"]["bindings"]]); print("ids", len(load("wd_ids.json")), flush=True)

def entities(want, props):
    for i in range(0, len(want), 50):
        yield get(API, dict(action="wbgetentities", ids="|".join(want[i:i+50]), props=props, languages="|".join(LANGS), format="json", formatversion=2)).get("entities", {})
def label(e): return next((e["labels"][x]["value"] for x in LANGS if x in e.get("labels", {})), "")
def vals(e, p): return [s["mainsnak"]["datavalue"]["value"] for s in e.get("claims", {}).get(p, []) if s["rank"] != "deprecated" and s["mainsnak"].get("datavalue")]

def facts():
    known = {p["qid"] for p in load("category.json") if p.get("qid")} | {p["qid"] for p in (load("linked.json") or {}).values() if p.get("qid")}
    films = {} if fresh else load("wd_films.json")
    again = {f["qid"] for f in load("report.json") if f["qid"] in films and f["status"].startswith("No ")} if "--gaps" in sys.argv else set()
    want = sorted((known | set(load("wd_ids.json"))) - set(films) | again); print("films to read", len(want), flush=True)
    for n, batch in enumerate(entities(want, "labels|claims|sitelinks")):
        for q, e in batch.items():
            if "missing" in e and q in films: continue
            films[q] = dict(label=label(e), date=[[v["time"][1:11], v["precision"]] for v in vals(e, "P577")], imdb=vals(e, "P345")[:1], tmdb=vals(e, "P4947")[:1], type=[v["id"] for v in vals(e, "P31")],
                director=[v["id"] for v in vals(e, "P57")], country=[v["id"] for v in vals(e, "P495")], language=[v["id"] for v in vals(e, "P364")], genre=[v["id"] for v in vals(e, "P136")],
                site={k[:-4].replace("_", "-"): v["title"] for k, v in e.get("sitelinks", {}).items() if k.endswith("wiki") and k not in ("commonswiki", "specieswiki", "wikidatawiki", "metawiki")})
        save("wd_films.json", films)
        if n % 10 == 9: print("  read", min((n + 1) * 50, len(want)), flush=True)
    bare = [q for q, f in films.items() if not f["label"] and "any" not in f]; print("titles in other languages", len(bare), flush=True)
    for i in range(0, len(bare), 50):
        for q, e in get(API, dict(action="wbgetentities", ids="|".join(bare[i:i+50]), props="labels", format="json", formatversion=2)).get("entities", {}).items():
            films[q]["label"] = next((x["value"] for x in e.get("labels", {}).values()), ""); films[q]["any"] = True
        save("wd_films.json", films)
    # Films with an English article already have a director, so only the others need names looked up.
    names = {} if fresh else load("wd_names.json"); need = set()
    for q, f in films.items(): need |= set(f["country"] + f["language"] + f["genre"] + ([] if q in known else f["director"]))
    need = sorted(need - set(names)); print("names to read", len(need), flush=True)
    for batch in entities(need, "labels"):
        names.update({q: label(e) for q, e in batch.items()}); save("wd_names.json", names)
    print("films", len(films), "names", len(names), flush=True)
if "ids" in sys.argv: ids()
if "facts" in sys.argv: facts()
