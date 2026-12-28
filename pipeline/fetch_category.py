"""English Wikipedia: every article in the 2026 films categories, with poster."""
import sys, json, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from net import wiki
out = pathlib.Path(__file__).parent.parent / "data" / "cache" / "category.json"
pages = {}
for cat in ("2026 films", "2026 television films", "2026 direct-to-video films"):
    for d in wiki("en", generator="categorymembers", gcmtitle="Category:" + cat, gcmnamespace=0, gcmlimit=50,
                  prop="pageimages|pageprops|description|categories", piprop="thumbnail|name", pithumbsize=330,
                  pilicense="any", pilimit=50, ppprop="wikibase_item", cllimit="max", clshow="!hidden"):
        for p in d.get("query", {}).get("pages", []):
            r = pages.setdefault(p["title"], dict(title=p["title"], cats=[]))
            r["cats"] += [c["title"][9:] for c in p.get("categories", [])]
            if "thumbnail" in p: r["poster"] = p["thumbnail"]["source"].split("?")[0]; r["w"] = p["thumbnail"]["width"]; r["h"] = p["thumbnail"]["height"]; r["file"] = p.get("pageimage")
            if "pageprops" in p: r["qid"] = p["pageprops"].get("wikibase_item")
            if "description" in p: r["desc"] = p["description"]
out.write_text(json.dumps(list(pages.values()), ensure_ascii=False), encoding="utf8")
print("category pages", len(pages), "with image", sum("poster" in p for p in pages.values()), "with qid", sum(bool(p.get("qid")) for p in pages.values()))
