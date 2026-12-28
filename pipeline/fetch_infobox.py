"""For films still missing a date or poster, read the info box of their English article. --gaps reads those again that gave no date or picture last time."""
import sys, json, pathlib, re
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from net import wiki
C = pathlib.Path(__file__).parent.parent / "data" / "cache"
MON = "january february march april may june july august september october november december".split()

def field(text, *names):
    """Value of an info box field, up to the next field at the same nesting level."""
    m = re.search(r"\n\s*\|\s*(?:%s)\s*=" % "|".join(names), text, re.I)
    if not m: return ""
    depth = 0; i = m.end(); s = i
    while i < len(text):
        two = text[i:i+2]
        if two in ("{{", "[["): depth += 1; i += 2; continue
        if two in ("}}", "]]"):
            if depth == 0: break
            depth -= 1; i += 2; continue
        if depth == 0 and text[i] == "\n" and re.match(r"\n\s*\|", text[i:]): break
        i += 1
    return re.sub(r"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>", "", text[s:i], flags=re.S).strip()
def dates(v):
    out = {f"{y}-{int(m):02d}-{int(d):02d}" for y, m, d in re.findall(r"\|\s*(20\d\d)\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})(?=\s*[|}])", v) if 0 < int(m) < 13 and 0 < int(d) < 32}
    for a, mo, b, y in re.findall(r"\b(\d{1,2})?\s*(%s)\s*(\d{1,2})?,?\s*(20\d\d)" % "|".join(MON), v, re.I):
        d = a or b; out.add(f"{y}-{MON.index(mo.lower())+1:02d}" + (f"-{int(d):02d}" if d else ""))
    out |= {f"{y}-{int(m):02d}" for y, m in re.findall(r"\|\s*(20\d\d)\s*\|\s*(\d{1,2})\s*(?=\}\})", v) if 0 < int(m) < 13}
    return sorted(out)
def plain(v):
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v); v = re.sub(r"\{\{\s*(?:plain ?list|ubl|unbulleted list|hlist|flatlist|nowrap)\s*\|?", "", v, flags=re.I)
    return ", ".join(x.strip(" *'") for x in re.split(r"\n|\||<br\s*/?>", v.replace("}}", "")) if x.strip(" *'") and "=" not in x)[:200]

if __name__ == "__main__":
    out = C / "infobox.json"; box = json.loads(out.read_text(encoding="utf8")) if out.exists() and "--refresh" not in sys.argv else {}
    want = [t for t in json.loads((C / "need_infobox.json").read_text(encoding="utf8")) if t not in box or "--gaps" in sys.argv and not (box[t]["dates"] and box[t]["image"])]
    print("articles to read", len(want), flush=True)
    for i in range(0, len(want), 50):
        for d in wiki("en", titles="|".join(want[i:i+50]), prop="revisions", rvprop="content", rvslots="main", rvsection=0):
            for p in d.get("query", {}).get("pages", []):
                if not p.get("revisions"): continue
                t = p["revisions"][0]["slots"]["main"].get("content", ""); im = re.sub(r"\[\[(?:File|Image):|\|.*|\]\]", "", field(t, "image", "poster")).strip()
                box[p["title"]] = dict(dates=dates(field(t, "released", "release_date", "first_aired")), image=im, director=plain(field(t, "director", "directors")), language=plain(field(t, "language", "languages")), country=plain(field(t, "country", "countries")))
        out.write_text(json.dumps(box, ensure_ascii=False), encoding="utf8")
    files = sorted({b["image"].replace("_", " ") for b in box.values() if b["image"] and "url" not in b}); print("images to resolve", len(files), flush=True); got = {}
    for i in range(0, len(files), 50):
        for d in wiki("en", titles="|".join("File:" + f for f in files[i:i+50]), prop="imageinfo", iiprop="url|size", iiurlwidth=330):
            q = d["query"]; back = {x["to"]: x["from"] for x in q.get("normalized", [])}
            for p in q["pages"]:
                if p.get("imageinfo"):
                    n = p["imageinfo"][0]; got[p["title"][5:]] = dict(url=n.get("thumburl", n["url"]).split("?")[0], w=n["width"], h=n["height"])
    for b in box.values():
        k = b["image"].replace("_", " "); k = k[:1].upper() + k[1:]
        if k in got: b.update(got[k])
    out.write_text(json.dumps(box, ensure_ascii=False), encoding="utf8")
    print("read", len(box), "with date", sum(bool(b["dates"]) for b in box.values()), "with image", sum("url" in b for b in box.values()))
