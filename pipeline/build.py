"""Merge every cached source into data/movies.db (SQLite) and site/index.html (the files in web/ with the data put inside them)."""
import sys, json, re, base64, hashlib, html, shutil, difflib, sqlite3, datetime, pathlib, unicodedata, collections, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent)); sys.stdout.reconfigure(encoding="utf8")
import lists, credits, people as crew
ROOT = pathlib.Path(__file__).parent.parent; C = ROOT / "data" / "cache"; TODAY = datetime.date.today().isoformat(); YEAR = "2026"
load = lambda n: json.loads((C / n).read_text(encoding="utf8")) if (C / n).exists() else {}

# ---------- vocabulary ----------
LIST_LANG = {**{x: x for x in "Hindi Tamil Telugu Malayalam Kannada Marathi Gujarati Odia Tulu".split()}, "Indian_Bengali": "Bengali"}
LIST_COUNTRY = dict(American="United States", British="United Kingdom", Canadian="Canada", Australian="Australia", Pakistani="Pakistan", Bangladeshi="Bangladesh", Maldivian="Maldives", Chinese="China", Hong_Kong="Hong Kong", Japanese="Japan", South_Korean="South Korea", Philippine="Philippines", Singaporean="Singapore", French="France", Spanish="Spain", Romanian="Romania", Argentine="Argentina", Mexican="Mexico", **{k: "India" for k in LIST_LANG})
ADJ = {**{k.replace("_", " "): v for k, v in LIST_COUNTRY.items() if k not in LIST_LANG}, "Indian": "India", "Italian": "Italy", "German": "Germany", "Turkish": "Turkey", "Russian": "Russia", "Polish": "Poland", "Indonesian": "Indonesia", "Thai": "Thailand", "Malaysian": "Malaysia", "Vietnamese": "Vietnam", "Taiwanese": "Taiwan", "Nepalese": "Nepal", "Sri Lankan": "Sri Lanka", "Irish": "Ireland", "Brazilian": "Brazil", "Portuguese": "Portugal", "Belgian": "Belgium", "Dutch": "Netherlands", "Swedish": "Sweden", "Danish": "Denmark", "Norwegian": "Norway", "Finnish": "Finland", "Icelandic": "Iceland", "Austrian": "Austria", "Swiss": "Switzerland", "Greek": "Greece", "Hungarian": "Hungary", "Czech": "Czech Republic", "Ukrainian": "Ukraine", "Bulgarian": "Bulgaria", "Serbian": "Serbia", "Croatian": "Croatia", "Slovenian": "Slovenia", "Slovak": "Slovakia", "Estonian": "Estonia", "Latvian": "Latvia", "Lithuanian": "Lithuania", "Israeli": "Israel", "Iranian": "Iran", "Egyptian": "Egypt", "Nigerian": "Nigeria", "South African": "South Africa", "New Zealand": "New Zealand", "Chilean": "Chile", "Colombian": "Colombia", "Peruvian": "Peru", "Uruguayan": "Uruguay", "Saudi Arabian": "Saudi Arabia", "Georgian": "Georgia", "Kazakhstani": "Kazakhstan", "Lebanese": "Lebanon", "Moroccan": "Morocco", "Tunisian": "Tunisia", "Luxembourgian": "Luxembourg", "Cambodian": "Cambodia"}
COUNTRY_FIX = {"Mongolian": "Mongolia", "mainland China": "China", "Columbia": "Colombia", "Kurdistan Region of Iraq": "Iraq", "Iraqi Kurdistan": "Iraq", "Galicia": "Spain", "Basque Country": "Spain", "Quebec": "Canada", "United States of America": "United States", "People's Republic of China": "China", "Kingdom of the Netherlands": "Netherlands", "Türkiye": "Turkey", "Republic of Ireland": "Ireland", "Czechia": "Czech Republic", "Kingdom of Denmark": "Denmark"}
LANG_FIX = {"Putonghua": "Mandarin", "Mexican Spanish": "Spanish", "Dominican Spanish": "Spanish", "Quebec French": "French", "Canadian English": "English", "Hong Kong Cantonese": "Cantonese", "Modern Greek": "Greek", "Farsi": "Persian", "Oriya": "Odia", "Flemish": "Dutch", "Visayan": "Cebuano", "Ibo": "Igbo", "Slovenian": "Slovene", "Pashtu": "Pashto", "Gallego": "Galician", "Kreyol": "Haitian Creole", "creole": "Creole", "multiple languages": "", "Mandarin Chinese": "Mandarin", "Standard Mandarin": "Mandarin", "Standard Chinese": "Mandarin", "Standard Taiwanese Mandarin": "Mandarin", "Taiwanese Mandarin": "Mandarin", "Odia": "Odia", "Yue Chinese": "Cantonese", "Bangla": "Bengali", "Indian English": "English", "American English": "English", "British English": "English", "Brazilian Portuguese": "Portuguese", "Filipino": "Filipino", "Eastern Punjabi": "Punjabi", "Standard German": "German", "Modern Hebrew": "Hebrew", "Castilian": "Spanish"}
GENRES = [("Animation", r"animat|anime|computer-animated"), ("Action", r"\baction\b|martial arts|masala"), ("Adventure", r"adventure"), ("Biography", r"biograph|biopic"), ("Comedy", r"comed|parody|satir"), ("Crime", r"crime|gangster|heist|police|detective"), ("Documentary", r"documentar"), ("Drama", r"drama"), ("Family", r"family|children"), ("Fantasy", r"fantas"), ("History", r"histor|period"), ("Horror", r"horror|slasher|zombie|vampire|ghost"), ("Music", r"music|concert"), ("Mystery", r"myster"), ("Religion", r"christian|religio|mytholog|devotional|hindu"), ("Romance", r"roman(?:ce|tic)|love story"), ("Science fiction", r"science fiction|sci-fi|dystop"), ("Sport", r"\bsports?\b"), ("Superhero", r"superhero"), ("Thriller", r"thriller|\bspy\b|suspense"), ("War", r"\bwar\b|anti-war"), ("Western", r"\bwesterns?\b")]
def genres(texts):
    t = " | ".join(x for x in texts if not re.search(r"Romanian|History of", x)).lower()
    return [g for g, p in GENRES if re.search(p, t)]

# ---------- matching ----------
strip = lambda s: "".join(c for c in unicodedata.normalize("NFKD", s.casefold()) if not unicodedata.combining(c))
def nk(s):
    s = strip(re.sub(r"\s*\(.*\)\s*", "", s) or s).replace("&", "and"); return "".join(c for c in s if c.isalnum()) or s
people = lambda s: {w for w in re.findall(r"\w{3,}", strip(s))}
FILM_WORD = r"film|filma|movie|pel[ií]cula|pel·lícula|фильм|фільм|серіал|סרט|ֆիլմ|فيلم|فیلم|映画|영화|단편영화|电影|電影|চলচ্চিত্র"
def tidy_title(t):
    """Drop notes such as "(film, 2026)" that Wikipedia adds only to tell articles apart."""
    t = re.sub(r"\s+", " ", re.sub(rf"\s*\([^()]{{0,24}}(?:{FILM_WORD})[^()]{{0,12}}\)$", "", re.sub(r"^\([a-z]+ 2026\)\s*", "", t)))
    return re.sub(r"\s*⌀|\s+(?=[:,!?.])", "", t.replace("\u02d0", ":")).strip()
def tidy_people(s):
    s = re.sub(r"\{\{(?:ill|interlanguage link)\s*[|,]\s*([^,|}]+)[^}]*(?:\}\})?", r"\1", s, flags=re.I); s = re.sub(r"\{\{langrlink\s*[|,][^,|}]*[|,]\s*([^,|}]+)[^}]*(?:\}\})?", r"\1", s); s = re.sub(r"\s*\((?:segment|co-)?[^)]*(?:\)|$)", "", s)
    return "" if re.fullmatch(r"(?i)\W*(tba|tbd|n/?a|unknown)?\W*", s) else re.sub(r"\s*,(?:\s*,)*\s*", ", ", re.sub(r"\s+", " ", s)).strip(" ,")
latin = lambda s: any("LATIN" in unicodedata.name(c, "") for c in s)
def best_title(w):
    """Wikidata's name, unless that is in a script that does not belong to the film and one of its articles has a better one."""
    t = w["label"]
    if not t or latin(t) or not re.search(r"[^\W\d]", t): return t
    if alt := next((v for v in w["site"].values() if latin(v)), ""): return tidy_title(alt)
    if "ko" in w["site"] and not {"ja", "zh"} & set(w["site"]): return tidy_title(w["site"]["ko"])
    return t
page_title = lambda t: re.sub(r" \((?:\d{4} )?(?:[\w-]+ ){0,3}(?:film|movie)\)$", "", t)

class Film(dict):
    __getattr__ = dict.get
def new(title, **k): return Film(dict(title=title, original="", dates=[], listed=[], director="", langs=[], countries=[], genre=[], poster="", ratio=0, width=0, wiki="", imdb="", qid="", known=0, src=[], tint="", lookup="", people=[], refs=[], keys={nk(title)}), **k)
def same(a, dirs, dates):
    """Do these two records with the same title describe one film?"""
    if a.director and dirs: return bool(people(a.director) & people(dirs))
    if a.dates and dates:
        x, y = min(a.dates), min(dates); return x[:7] == y[:7] or len(x) == 4 or len(y) == 4
    return True
films, by_page, by_qid, by_key, notes = [], {}, {}, collections.defaultdict(list), collections.Counter()
def add(f):
    films.append(f)
    for k in f.keys_: by_key[k].append(f)
    return f
def extend(f, field, vals):
    for v in vals:
        if v and v not in f[field]: f[field].append(v)
def is_poster(p):
    """Keep upright images; Commons pictures are usually photos of people, so they must be named as a poster."""
    named = re.search(r"poster|affiche|cartel|cartaz|plakat|locandina|key.?art|keyart|one.?sheet|theatrical", p.get("file", ""), re.I)
    if not p.get("poster") or p["poster"].lower().endswith(".svg") or re.search(r"light.?novel|volume|\bvol[._ ]|manga.*cover", p.get("file", ""), re.I): return False
    return bool(named) if "/commons/" in p["poster"] else bool(named) or p["w"] <= p["h"] * .92
FIX = json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "fixes.json").read_text(encoding="utf8"))
def set_poster(f, url, w, h):
    if url.rsplit("/", 1)[-1] in FIX["not_a_poster"] or f.no_picture: return
    f["poster"], f["ratio"], f["width"] = url, round(w / h, 3), w
def use_page(f, p, source):
    f["wiki"] = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(p["title"].replace(" ", "_"), safe="/:(),!'")
    f["known"] = max(f["known"], 1); f["qid"] = p.get("qid") or ""
    if is_poster(p): set_poster(f, p["poster"], p["w"], p["h"])
    elif p.get("poster"): notes["image on article was not a poster"] += 1
    d = p.get("desc", "")
    if m := re.search(r"\bfilms? (?:co-)?(?:directed )?by (.+)$", d): f["director"] = m[1]
    if m := re.match(r"(?:\d{4} )?((?:[A-Z][\w-]+[ -]?)+)", d): extend(f, "countries", [c for a, c in ADJ.items() if re.search(rf"\b{a}\b", m[1])])
    for c in p["cats"]:
        if m := re.fullmatch(r"(?:\d{4}s?) (.+)-language (?:.+ )?films", c): extend(f, "langs", [LANG_FIX.get(m[1], m[1])])
        elif m := re.fullmatch(r"\d{4}s (.+) films", c): extend(f, "countries", [ADJ[m[1]]] if m[1] in ADJ else [])
    extend(f, "genre", genres([c for c in p["cats"] if re.match(r"\d{4}s? ", c)] + [d]))
    if source: extend(f, "src", [source])
    by_page[p["title"]] = f
    if f.qid: by_qid[f.qid] = f

# 1. Articles in the 2026 category.
for p in load("category.json"):
    if p["title"].startswith(("List of", "Lists of")): continue
    f = new(page_title(p["title"])); f["keys_"] = f.pop("keys"); use_page(f, p, "Wikipedia 2026 film categories"); add(f)

# 2. Rows of the list pages.
linked = load("linked.json"); fits = {}
for r in lists.read(C / "lists"):
    if r["date"] and r["date"][:4] != YEAR: notes["list row dated outside 2026"] += 1; continue
    src = f"Wikipedia list: {r['src'].replace('_', ' ')} films"; t, orig = r["title"], r["native"]
    if (m := re.fullmatch(r"(.+?) \(\s*(.+?)\s*\)", t)) and not re.search(r"\bpart (?:\d|one|two|three|[ivx]+\b)|^part\b|\bvol|chapter|^\d|version|film", m[2], re.I): t, orig = m[1], m[2]
    if m := re.match(r"([\x20-\x7e\u00c0-\u024f\u2010-\u2026]*[A-Za-z][\x20-\x7e\u00c0-\u024f\u2010-\u2026]*?)\s+([\u0370-\u1fff\u3040-\u9fff\uac00-\ud7af].*)$", t): t, orig = m[1], orig or m[2]
    t = t.strip(" †‡*#+"); art = urllib.parse.unquote(r["link"][6:]).replace("_", " ") if r["link"] else ""
    f = by_page.get(art); p = None
    if not f and art and "#" not in art and (p := linked.get(art)):
        years = {int(y) for c in p["cats"] for y in re.findall(r"^(\d{4}) .*films$", c)}
        film = bool(years) or re.search(r"\bfilm\b", p.get("desc", "")) or "Upcoming films" in p["cats"]
        # A link to an older film, or to a book or person, is not this film's article.
        if p.get("missing") or not film or (years and max(years) < 2025) or (nk(page_title(p["title"])) != nk(t) and not years & {2025, 2026}): p = None
        else: f = by_page.get(p["title"])
    if not f:
        f = next((g for k in {nk(t), nk(orig) if orig else nk(t)} for g in by_key[k] if same(g, r["director"], [r["date"]] if r["date"] else [])), None)
        # Two different articles are two different films, whatever their titles say.
        if f and p and f.wiki: f = None
    if not f: f = new(t); f["keys_"] = f.pop("keys"); add(f)
    if p and not f.wiki: use_page(f, p, "")
    if r["director"] and not f.director: f["director"] = r["director"]
    if r["date"]: f["dates"].append(r["date"]); f["listed"].append((r["src"], r["date"]))
    if orig and not f.original: f["original"] = orig; by_key[nk(orig)].append(f)
    if not f.original and nk(t) != nk(f.title): f["original"] = t; by_key[nk(t)].append(f)
    extend(f, "src", [src]); extend(f, "langs", [LIST_LANG.get(r["src"])]); extend(f, "people", [list(p) for p in r["people"]]); extend(f, "refs", r["refs"])   # Cast and cited sources, for credits.py and fetch_texts.py.
    extend(f, "countries", [LIST_COUNTRY.get(r["src"])] + ([ADJ.get(x, x) for x in re.split(r"\s*[,/]\s*|(?<=[a-z]) (?=(?:United|Japan|China|France|Canada|South Korea|Germany|Spain|Belgium|India)\b)", r["country"]) if x] if not f.countries else []))
    if r["src"] == "horror": extend(f, "genre", ["Horror"])
    if r["src"] == "animated_feature": extend(f, "genre", ["Animation"])

# 3. Wikidata: fill gaps in known films, then add films nobody else had.
names = load("wd_names.json"); name = lambda ids: [names[i] for i in ids if names.get(i)]
foreign = load("foreign.json"); FILM = {"Q11424", "Q24869", "Q202866", "Q506240", "Q93204", "Q29168811", "Q20650540", "Q24862", "Q229390", "Q18011172", "Q1261214", "Q226730", "Q29982285"}
by_day = collections.defaultdict(list); rerelease = set(); category_ids = {id(by_page[p["title"]]) for p in load("category.json") if p["title"] in by_page}
for f in films:
    for d in f.dates: by_day[d].append(f)
for q, w in load("wd_films.json").items():
    label = best_title(w); dates = sorted(d[:10] if p == 11 else d[:7] if p == 10 else d[:4] for d, p in w["date"] if p >= 9)
    dirs = ", ".join(name(w["director"])); f = by_qid.get(q)
    if f and w["type"] and not FILM & set(w["type"]) and not id(f) in category_ids:
        # The linked article is about the book or series, so its picture is not this film's poster.
        # no_picture stops step 4 from putting the same cover back.
        f["no_picture"] = True
        if f.poster: f["poster"] = ""; notes["cover of a book or series, not a poster"] += 1
        f["known"] = 1; continue
    if f and dates and dates[0][:4] < "2015" and not id(f) in category_ids:
        rerelease.add(id(f)); notes["re-release of an old film"] += 1; continue
    years = [int(y) for v in w["site"].values() for y in re.findall(r"\([^)]*?((?:19|20)\d\d)", v)]
    if not id(f) in category_ids and years and max(years) < 2023: notes["article is about an older film"] += 1; continue
    if not f:
        if not label or not dates: notes["Wikidata entry without a title"] += 1; continue
        ok = [d for d in dates if d[:4] == YEAR]
        f = next((g for g in by_key[nk(label)] if not g.qid and dates[0][:4] >= "2023" and same(g, dirs, ok)), None)
        if not f:   # Same film under a title in another language: same day and same director's full name.
            f = next((g for d in ok if len(d) == 10 for g in by_day[d] if not g.qid and len(people(g.director) & people(dirs)) >= 2), None)
            if f and nk(label) != nk(f.title): f["original"] = f.original or label; notes["matched under another title"] += 1
        if not f:
            if dates[0][:4] < YEAR: notes["Wikidata film first released before 2026"] += 1; continue
            if "Q5398426" in w["type"]: notes["Wikidata series"] += 1; continue
            if not w["site"] and not w["imdb"] and not w["tmdb"]: notes["Wikidata entry with nothing to confirm it"] += 1; continue
            f = new(label); f["keys_"] = f.pop("keys"); add(f)
        by_qid[q] = f; f["qid"] = q
    extend(f, "src", ["Wikidata"])
    if {"Q24862", "Q17517379"} & set(w["type"]): f["short"] = 1
    good = [d for d in dates if d[:4] == YEAR]
    if not f.dates and good: f["dates"] = [max((d for d in good if len(d) == max(map(len, good))), key=lambda d: -int(d.replace("-", "")))]
    f["director"] = f.director or dirs; f["imdb"] = f.imdb or next((i for i in w["imdb"] if re.fullmatch(r"tt\d+", i)), "")
    if not f.countries: extend(f, "countries", [COUNTRY_FIX.get(v, v) for v in name(w["country"])])
    if not f.langs: extend(f, "langs", [LANG_FIX.get(v, v) for v in name(w["language"])])
    if not f.genre: extend(f, "genre", genres([v for v in name(w["genre"])]))
    if {"Q202866", "Q29168811"} & set(w["type"]): extend(f, "genre", ["Animation"])
    if "Q93204" in w["type"]: extend(f, "genre", ["Documentary"])
    f["known"] = max(f.known, len(w["site"]))
    if not f.wiki and w["site"]: lang = "en" if "en" in w["site"] else sorted(w["site"])[0]; f["wiki"] = f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(w["site"][lang].replace(" ", "_"), safe="/:(),!'")
    if not f.poster and q in foreign and is_poster(foreign[q]): set_poster(f, foreign[q]["poster"], foreign[q]["w"], foreign[q]["h"])

# 4. Info boxes, for whatever the first three left empty.
box = load("infobox.json")
for t, f in by_page.items():
    b = box.get(t)
    if not b: continue
    good = [d for d in b["dates"] if d[:4] == YEAR]
    if not f.dates and good: f["dates"] = [min((d for d in good if len(d) == 10), default=good[0])]
    if not f.director: f["director"] = b["director"]
    if not f.langs: extend(f, "langs", [LANG_FIX.get(x, x) for x in re.split(r"\s*,\s*|\s*/\s*", b["language"]) if re.fullmatch(r"[A-Z][a-z]+(?: [A-Z][a-z]+)?", x)])
    if not f.countries: extend(f, "countries", [COUNTRY_FIX.get(x, x) for x in re.split(r"\s*,\s*", b["country"]) if x in set(ADJ.values()) | set(COUNTRY_FIX)])
    if not f.poster and "url" in b and is_poster(dict(poster=b["url"], file=b["image"], w=b["w"], h=b["h"])): set_poster(f, b["url"], b["w"], b["h"])
for f in films: f["director"] = tidy_people(f.director)
for x in FIX["more_films"]:   # Films that no list has as an entry of their own, such as the second part of a film with one article for both.
    f = new(x["title"], **{k: v for k, v in x.items() if k != "title"}); f["keys_"] = f.pop("keys"); add(f)
# 5. Spelling variants: same director, nearly the same title, same numbers in it, dates that agree.
def variant(a, b):
    if a is b or (a.wiki and b.wiki) or not people(a.director) & people(b.director): return False
    if sorted(re.findall(r"\d+", a.title)) != sorted(re.findall(r"\d+", b.title)): return False
    if a.dates and b.dates and min(a.dates)[:7] != min(b.dates)[:7]: return False
    return difflib.SequenceMatcher(None, nk(a.title), nk(b.title)).ratio() >= .85
gone = set()
def merge(keep, drop, why):
    for k in ("langs", "countries", "genre", "src", "dates", "listed", "people", "refs"): extend(keep, k, drop[k])
    if not keep.poster: keep["ratio"], keep["width"] = drop.ratio, drop.width
    for k in ("director", "poster", "wiki", "imdb", "qid", "original"): keep[k] = keep[k] or drop[k]
    if nk(drop.title) != nk(keep.title): keep["original"] = keep.original or drop.title
    keep["known"] = max(keep.known, drop.known); gone.add(id(drop)); notes[why] += 1
    if "--report" in sys.argv: print("  merged:", drop.title, "->", keep.title)
by_imdb = {}
for f in sorted(films, key=lambda f: (-f.known, not f.poster)):
    if not f.imdb or by_imdb.setdefault(f.imdb, f) is f: continue
    g = by_imdb[f.imdb]
    if f.director and g.director and not people(f.director) & people(g.director):
        # Two directors means two films, one of them with a wrong number. Neither number can be trusted.
        f["imdb"] = g["imdb"] = ""; notes["IMDb number shared by two different films, dropped"] += 1
    else: merge(g, f, "same IMDb number merged")
best = lambda f: ("//en." in f.wiki, f.known, bool(f.poster))
for titles in FIX["one_film"]:   # Checked by hand.
    group = sorted({id(f): f for t in titles for f in by_key[nk(t)] if id(f) not in gone}.values(), key=best, reverse=True)
    for f in group[1:]: merge(group[0], f, "same film, checked by hand")
    if group and group[0].title != titles[0]: group[0]["original"], group[0]["title"] = group[0].title, titles[0]   # The first name listed is the one shown.
for wrong, right in FIX["right_title"].items():   # A misspelling is replaced. A title in another script stays on as the original one.
    for f in by_key[nk(wrong)]:
        if f.title == wrong: f["original"], f["title"] = f.original if latin(wrong) else wrong, right
day = collections.defaultdict(list)   # Same day and country, nearly the same title, and one of the two has no director.
for f in films:
    if id(f) not in gone:
        for d in {d for d in f.dates if len(d) == 10}: day[d].append(f)
for group in day.values():
    for i, a in enumerate(group):
        for b in group[i+1:]:
            if {id(a), id(b)} & gone or (a.director and b.director and not people(a.director) & people(b.director)) or not set(a.countries) & set(b.countries) or ("//en." in a.wiki and "//en." in b.wiki): continue
            if sorted(re.findall(r"\d+", a.title)) != sorted(re.findall(r"\d+", b.title)) or difflib.SequenceMatcher(None, nk(a.title), nk(b.title)).ratio() < .84: continue
            keep, drop = sorted((a, b), key=best, reverse=True); merge(keep, drop, "same day, country and nearly the same title")
for group in [g for g in by_key.values() if len(g) > 1]:   # Same title, same day, and nothing says the directors differ.
    for i, a in enumerate(group):
        for b in group[i+1:]:
            if a is b or {id(a), id(b)} & gone or (a.director and b.director and not people(a.director) & people(b.director)) or ("//en." in a.wiki and "//en." in b.wiki) or not set(a.dates) & set(b.dates) or len(min(set(a.dates) & set(b.dates))) < 10: continue
            keep, drop = (a, b) if a.known >= b.known else (b, a); merge(keep, drop, "same title and day merged")
by_dir = collections.defaultdict(list)
for f in films:
    for w in people(f.director): by_dir[w].append(f)
for group in by_dir.values():
    for i, a in enumerate(group):
        for b in group[i+1:]:
            if id(a) in gone or id(b) in gone or not variant(a, b): continue
            keep, drop = (b, a) if b.wiki and not a.wiki or (b.dates and not a.dates and not a.wiki) else (a, b)
            merge(keep, drop, "spelling variant merged")
for f in films:
    if {f.title, f.qid} & set(FIX["not_a_film"]) and id(f) not in gone: gone.add(id(f)); notes["not a film of 2026, checked by hand"] += 1
films = [f for f in films if id(f) not in gone | rerelease]
(C / "need_infobox.json").write_text(json.dumps([t for t, f in by_page.items() if not f.poster or not f.dates or not f.langs], ensure_ascii=False), encoding="utf8")

# ---------- finish ----------
COUNTRIES = set(ADJ.values()) | set(COUNTRY_FIX) | {x for f in films for x in f.countries if sum(x in g.countries for g in films) > 1}
COUNTRY_WORDS = "|".join(re.escape(x) for x in sorted(COUNTRIES, key=len, reverse=True))
# Last resort, and marked as such: films made only in these countries, with no language recorded, are taken to be in English.
for f in films:
    if not f.langs and f.countries and set(f.countries) <= {"United States", "United Kingdom", "Australia", "Ireland", "New Zealand"}: f["langs"] = ["English"]; f["assumed"] = 1; notes["language assumed to be English"] += 1
for f in films:
    # "Spain Colombia" in one cell is two countries.
    f["countries"] = list(dict.fromkeys(COUNTRY_FIX.get(y, y) for x in f.countries for y in ([x] if x in COUNTRIES else re.findall(COUNTRY_WORDS, x) or [x])))
    first = min((d for d in f.dates if len(d) == 10), default=min(f.dates, default=""))
    # Country lists give the cinema release; genre lists and other countries often give a festival premiere. The home country's list wins.
    national = [(LIST_COUNTRY[s], d) for s, d in f.listed if s in LIST_COUNTRY and len(d) == 10]
    f["date"] = next((min(d for x, d in national if x == c) for c in f.countries if any(x == c for x, _ in national)), min((d for _, d in national), default=first))
    f["first"] = first if len(first) == 10 and first < f.date else ""
    d = f.date; f["status"] = "No date listed" if not d else ("Released" if d <= TODAY else "Upcoming") if len(d) == 10 else "Released" if len(d) == 7 and d < TODAY[:7] else "No exact date"
    f["langs"] = list(dict.fromkeys(y for x in f.langs if (y := LANG_FIX.get(z := re.sub(r" language$", "", x), z))))
    f["title"] = tidy_title(f.title); f["original"] = tidy_title(f.original)
    if f.original and (nk(f.original) == nk(f.title) or strip(f.original) in strip(f.title)): f["original"] = ""
# Films without a poster on Wikipedia get the one fetch_posters.py found and checked. Its answers are filed under the film's Wikidata or IMDb number, or title and director.
MATCH, PICS = load("posters.json"), load("poster_images.json"); bare = lambda s: re.sub(r"[^\w]+", "", "".join(c for c in unicodedata.normalize("NFKD", (s or "").lower().replace("&", "and")) if not unicodedata.combining(c)))
for f in films:
    if f.wiki and credits.astray(f): f["wiki"] = ""; notes["name that leads to the article of another film or a series"] += 1
known_langs = {v for f in films for v in f.langs}; spoken = lambda m: list(dict.fromkeys(y for x in re.split(r"\s*,\s*", m.get("language") or "") if (y := LANG_FIX.get(x, x)) in known_langs))
def doubtful(f, m):
    """A film found by its title alone: a sequel is another film, and with no director to compare, the languages must not contradict each other."""
    digits = lambda s: sorted(re.findall(r"\d+", re.sub(r"\(\d{4}\)", "", s or "")))
    if digits(m["name"]) not in (digits(f.title), digits(f.original)): return True
    return not (f.director and m["director"]) and bool(f.langs) and not f.assumed and bool(spoken(m)) and not set(f.langs) & set(spoken(m))
for f in films:
    m = MATCH.get(f.qid or f.imdb or bare(f.title) + "|" + bare(f.director), {}); f["lookup"] = f.qid or f.imdb or bare(f.title) + "|" + bare(f.director)
    if f.imdb and m.get("no", "").startswith(("year", "director")): f["imdb"] = ""; notes["IMDb number of another film, dropped"] += 1
    if m and not m["no"] and not f.imdb and doubtful(f, m): m["no"] = "doubtful"; notes["match by title too doubtful"] += 1
    if not m or m["no"]: continue
    if re.search(r"[^\W\d_]", f.title) and not latin(f.title) and latin(m["name"]):   # A title in another script gets the catalogue's English one, and stays on as the original title.
        f["original"], f["title"] = f.title, tidy_title(m["name"].title() if m["name"].isupper() else m["name"]); notes["English title from the film catalogue"] += 1
    if not f.genre and (g := genres(m.get("genre") or [])): f["genre"] = g; notes["genre from the film catalogue"] += 1
    if spoken(m) and (f.assumed or not f.langs): f["langs"] = spoken(m); f["assumed"] = 0; notes["language from the film catalogue"] += 1
looks = collections.Counter((p["look"], p["colour"]) for p in PICS.values() if "look" in p);   # The colours too, or two nearly black posters would count as one picture.
claims = collections.defaultdict(list)
for f in films:
    if (m := MATCH.get(f.lookup)) and not m["no"] or f.imdb: claims[f.imdb or m["imdb"]].append(f)
for tt, group in claims.items():
    # Two entries with one IMDb number are one film listed twice, if the director says so too. Otherwise the number is not trusted for the entry that was matched by title.
    group.sort(key=lambda f: (bool(f.imdb), best(f)), reverse=True); keep = group[0]
    for f in group[1:]:
        if f.director and (MATCH.get(f.lookup) or {}).get("director") or people(f.director) & people(keep.director): merge(keep, f, "same film under two titles, found by its IMDb number")
        else: notes["number left out, two films claim it"] += 1
    keep["imdb"] = tt; p = PICS.get(tt, {})
    small = keep.poster.startswith(("https://upload.wikimedia.org/", "https://thumb.wikimedia.org/"))   # Those are about 260 px wide, so a sharper one takes their place.
    if keep.poster and not small or "at" not in p or tt in FIX["not_a_poster"]: continue
    if looks[p["look"], p["colour"]] > 1: notes["poster left out, same picture on several films"] += 1; continue
    keep["poster"], keep["ratio"], keep["width"], keep["tint"] = f"https://{p['at']}.metahub.space/poster/medium/{tt}/img", p["size"][0] / p["size"][1], p["size"][0], p["colour"]; notes["sharper poster than Wikipedia's" if small else "posters from the film catalogue"] += 1
films = [f for f in films if id(f) not in gone]
MORE = load("credits.json") if (C / "credits.json").exists() else {}   # The catalogue's full entry for each film, from fetch_credits.py.
for f in films:
    m = MORE.get(f.imdb, {}); f["runtime"] = sum(int(n) * (60 if u == "h" else 1) for n, u in re.findall(r"(\d+)\s*(h|m)", m.get("runtime") or "")) or 0
    if not f.countries and (c := [y for x in re.split(r"\s*,\s*", m.get("country") or "") if (y := COUNTRY_FIX.get(x, x)) in COUNTRIES]): f["countries"] = c; notes["country from the film catalogue"] += 1
    if spoken(m) and (f.assumed or not f.langs): f["langs"] = spoken(m); f["assumed"] = 0; notes["language from the film catalogue"] += 1
# A country speaks for the language where practically all of its films share one: at least 95 of 100 whose language is known, and at least 7 films. Marked as assumed.
spoken_in = collections.defaultdict(list)
for f in films:
    if len(f.countries) == 1 and f.langs and not f.assumed: spoken_in[f.countries[0]].append(f.langs)
MAIN = {"Maldives": "Dhivehi", "China": "Mandarin"}   # One film alone tells for the Maldives, and Chinese films are filed under "Chinese" as often as not.
for c, x in spoken_in.items():
    top, n = collections.Counter(l for ls in x for l in ls).most_common(1)[0]
    if len(x) >= 7 and n >= .95 * len(x): MAIN.setdefault(c, top)
for f in films:
    if not f.langs and len(f.countries) == 1 and f.countries[0] in MAIN: f["langs"] = [MAIN[f.countries[0]]]; f["assumed"] = 1; notes["language assumed from the country"] += 1
films.sort(key=lambda f: (f.date or "9", strip(f.title), f.director))
# No long dashes on the page. This comes before the page's addresses are made, because some are rebuilt from the title.
for f in films:
    for k in ("title", "original", "director"): f[k] = re.sub(r"\s*[\u2014\u2015]\s*|\s+\u2013\s+", " - ", f[k]).replace("\u2013", "-")
# A film keeps the address it had, even if its title is corrected or another film of the same name turns up, because synopses, details and corrections are filed under it.
# data/addresses.json keeps every address ever given, for good: votes are saved under it. A film that leaves the list keeps its address too, so that no other film can inherit its votes.
def address(t):
    """The address a title gives, the same as address() in web/app.js."""
    s = re.sub(r"['’ʻ`]", "", strip(t)).replace("&", " and ")
    for x, y in (("ß", "ss"), ("ø", "o"), ("đ", "d"), ("ð", "d"), ("ł", "l"), ("ı", "i"), ("æ", "ae")): s = s.replace(x, y)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")
BOOK = ROOT / "data" / "addresses.json"; GIVEN = json.loads(BOOK.read_text(encoding="utf8")) if BOOK.exists() else {}
had, taken = {}, set()
for o in [dict(o, slug=a) for a, o in GIVEN.items()] + (load("report.json") or []):
    for k in (o["qid"], o["imdb"], (nk(o["title"]), o["director"])):
        if k: had.setdefault(k, o["slug"])
for f in films:
    s = next((had[k] for k in (f.qid, f.imdb, (nk(f.title), f.director)) if k and had.get(k) and had[k] not in taken), ""); f["slug"] = s
    if s: taken.add(s)
for f in films:
    if f.slug: continue
    s = address(f.title) or "film"; n = 1
    while (a := s if n == 1 else f"{s}-{n}") in taken or a in GIVEN: n += 1
    f["slug"] = a; taken.add(a)
for f in films: GIVEN[f.slug] = {k: f[k] or GIVEN.get(f.slug, {}).get(k, "") for k in ("title", "director", "qid", "imdb")}
BOOK.write_text(json.dumps(dict(sorted(GIVEN.items())), ensure_ascii=False, indent=0), encoding="utf8")
if lost := sorted(set(GIVEN) - taken): print("addresses kept for films no longer in the list:", len(lost), lost[:10])
PAGE = load("page_posters.json"); shown = collections.Counter(p.get("look") for p in PAGE.values())   # From the film's page on Moviebuff or Sacnilk. The same picture on several films is a stand-in, not a poster.
for f in films:
    p = PAGE.get(f.slug, {})
    if f.poster or f.no_picture or "url" not in p or shown[p["look"]] > 1 or f.slug in FIX["not_a_poster"]: continue
    f["poster"], f["ratio"], f["width"], f["tint"] = p["url"].replace("?w=300", "?w=500"), p["size"][0] / p["size"][1], p["size"][0], p["colour"]; notes["posters from Moviebuff and Sacnilk"] += 1
INDIA = load("india.json"); PEOPLE = crew.read()
for f in films:
    if f.slug in FIX["right_director"]: f["director"] = FIX["right_director"][f.slug]; f["people"] = [x for x in f.people if x[0] != "director"]   # The list names somebody else.
    if not f.genre and (p := INDIA.get(f.slug)) and credits.belongs(f, p) and (g := genres([p["facts"].get("Genre", "")])): f["genre"] = g; notes["genre from its page on sacnilk.com"] += 1
    x = credits.DETAILS.get(f.slug, {})   # Read on festival pages and in articles.
    if x.get("langs") and (f.assumed or not f.langs): f["langs"] = x["langs"]; f["assumed"] = 0; notes["language from a festival page or an article"] += 1
    if x.get("genre") and not f.genre: f["genre"] = [g for g, _ in GENRES if g in x["genre"]]; notes["genre from a festival page or an article"] += 1
    if x.get("countries") and not f.countries: f["countries"] = [COUNTRY_FIX.get(c, c) for c in x["countries"]]; notes["country from a festival page or an article"] += 1
    f["runtime"] = f["runtime"] or x.get("runtime", 0)
    if 0 < f["runtime"] <= 40 or f.short or f["slug"] in FIX["short_films"]: f["genre"] = ["Short film"] + f["genre"]; notes["short films"] += 1   # Up to 40 minutes, the limit of the Academy.
    f["credited"] = crew.directors(PEOPLE, f.slug) or f.director   # The matched names, as on the people's own pages. "director" stays what the sources say, because credits.py starts from it.

# The film's number on TMDB, which Letterboxd uses too. A wrong number would give one film the ratings of another, so it stays empty where the sources disagree or two films claim the same one.
WIKIDATA = load("wd_films.json"); numbers = collections.Counter()
for f in films:
    told = {str(n) for n in [MORE.get(f.imdb, {}).get("tmdb"), *WIKIDATA.get(f.qid, {}).get("tmdb", [])] if str(n or "").isdigit()}
    f["tmdb"] = int(told.pop()) if len(told) == 1 else 0; numbers[f.tmdb] += 1
    if len(told) > 1: notes["TMDB numbers that disagree, left out"] += 1
for f in films:
    if f.tmdb and numbers[f.tmdb] > 1: f["tmdb"] = 0; notes["TMDB number shared by two films, left out"] += 1

db = sqlite3.connect(ROOT / "data" / "movies.db")
try: added = dict(db.execute("SELECT slug, added_on FROM movies"))
except sqlite3.OperationalError: added = {}
with db:
    db.executescript("""PRAGMA foreign_keys=OFF; DROP VIEW IF EXISTS all_movies; DROP TABLE IF EXISTS movie_search; DROP TABLE IF EXISTS movie_languages; DROP TABLE IF EXISTS movie_countries; DROP TABLE IF EXISTS movie_genres; DROP TABLE IF EXISTS movie_sources; DROP TABLE IF EXISTS movies;
    CREATE TABLE movies(id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, original_title TEXT, release_date TEXT, first_shown TEXT, status TEXT NOT NULL CHECK(status IN ('Released','Upcoming','No exact date','No date listed')), director TEXT, poster_url TEXT, wikipedia_url TEXT, imdb_id TEXT, wikidata_id TEXT, wikipedia_editions INTEGER NOT NULL DEFAULT 0, language_assumed INTEGER NOT NULL DEFAULT 0, added_on TEXT NOT NULL, updated_on TEXT NOT NULL, runtime_minutes INTEGER, tmdb_id INTEGER UNIQUE);
    CREATE TABLE movie_languages(movie_id INTEGER NOT NULL REFERENCES movies(id), language TEXT NOT NULL, PRIMARY KEY(movie_id, language)) WITHOUT ROWID;
    CREATE TABLE movie_countries(movie_id INTEGER NOT NULL REFERENCES movies(id), country TEXT NOT NULL, PRIMARY KEY(movie_id, country)) WITHOUT ROWID;
    CREATE TABLE movie_genres(movie_id INTEGER NOT NULL REFERENCES movies(id), genre TEXT NOT NULL, PRIMARY KEY(movie_id, genre)) WITHOUT ROWID;
    CREATE TABLE movie_sources(movie_id INTEGER NOT NULL REFERENCES movies(id), source TEXT NOT NULL, PRIMARY KEY(movie_id, source)) WITHOUT ROWID;""")
    for i, f in enumerate(films, 1):
        f["id"] = i
        db.execute("INSERT INTO movies VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (i, f.slug, f.title, f.original or None, f.date or None, f.first or None, f.status, f.credited or None, f.poster or None, f.wiki or None, f.imdb or None, f.qid or None, f.known, f.assumed or 0, added.get(f.slug, TODAY), TODAY, f.runtime or None, f.tmdb or None))
        for t, k in (("languages", "langs"), ("countries", "countries"), ("genres", "genre"), ("sources", "src")): db.executemany(f"INSERT OR IGNORE INTO movie_{t} VALUES(?,?)", [(i, v) for v in f[k]])
    db.executescript("""CREATE INDEX idx_movies_title ON movies(title COLLATE NOCASE); CREATE INDEX idx_movies_date ON movies(release_date); CREATE INDEX idx_movies_status ON movies(status, release_date); CREATE INDEX idx_movies_director ON movies(director COLLATE NOCASE);
    CREATE INDEX idx_language ON movie_languages(language, movie_id); CREATE INDEX idx_country ON movie_countries(country, movie_id); CREATE INDEX idx_genre ON movie_genres(genre, movie_id); CREATE INDEX idx_source ON movie_sources(source, movie_id);
    CREATE VIRTUAL TABLE movie_search USING fts5(title, original_title, director, content='movies', content_rowid='id', tokenize='unicode61 remove_diacritics 2'); INSERT INTO movie_search(movie_search) VALUES('rebuild');
    CREATE VIEW all_movies AS SELECT m.id, m.title, m.original_title, m.release_date, m.status, (SELECT group_concat(language, ', ') FROM movie_languages WHERE movie_id=m.id) AS languages, (SELECT group_concat(country, ', ') FROM movie_countries WHERE movie_id=m.id) AS countries, (SELECT group_concat(genre, ', ') FROM movie_genres WHERE movie_id=m.id) AS genres, m.director, m.poster_url, m.wikipedia_url, m.imdb_id, m.tmdb_id FROM movies m;""")
sys.path.append(str(ROOT / "taste")); import publish; TASTE = publish.read()   # What the taste model found the last time it ran.
TOLD = load("texts.json"); LIVE = {f.slug: "film catalogue" if f.imdb and TOLD.get(f.imdb, {}).get("text") else "Wikipedia" for f in films if f.imdb and TOLD.get(f.imdb, {}).get("text") or "//en." in f.wiki}   # As in web/app.js: the catalogue first, then the English article.
PEOPLE["imdb"] = {f.slug: f.imdb for f in films}
with db: publish.database(db, TASTE, {f.slug: f["id"] for f in films}); crew.database(db, PEOPLE, {f.slug: f["id"] for f in films}, LIVE)
db.execute("ANALYZE"); db.execute("VACUUM"); db.close()

# ---------- the page ----------
# Best known first, so row order is itself the default order. Each field is one long string, which compresses far better than one record per film.
ix = {k: sorted({v for f in films for v in f[k]}) for k in ("langs", "countries", "genre", "src")}; at = {k: {v: str(i) for i, v in enumerate(x)} for k, x in ix.items()}
now = datetime.date.today(); BASE = "https://upload.wikimedia.org/wikipedia/"; COLORS = load("colors.json"); quote = urllib.parse.quote
page_rows = sorted(films, key=lambda f: (not f.poster, -f.known, nk(re.sub(r"^(?:the|an?) ", "", f.title, flags=re.I))))
def shorten(url, name): return url if "~" in url or not name else url.replace(name, "~", 1)
def has_copy(f):
    """Wikipedia makes a 250px copy that is about a third of the size. Copies of PNG files are often larger than the file itself, so those are left alone."""
    return f.width > 250 and f.poster.startswith(BASE) and bool(re.search(r"\.(?:jpe?g|webp)$", f.poster, re.I)) and "~" not in f.poster
def light(f): return re.sub(r"^https://upload(\.wikimedia\.org/wikipedia/[\w-]+)/(\w/\w\w)/(.+)$", r"https://thumb\1/thumb/\2/\3/250px-\3", f.poster) if has_copy(f) else f.poster.replace("/poster/medium/", "/poster/small/").replace("?w=500", "?w=300")
def poster_code(f):
    """en/90/~_poster.jpg stands for .../wikipedia/en/9/90/<title>_poster.jpg. A leading = means a 250px copy exists, ! that only a 330px copy is known. web/app.js turns it back."""
    if not f.poster: return ""
    if ".metahub.space/" in f.poster: return "+" if "//live." in f.poster else "@"   # The rest of the address is the film's IMDb number.
    own = quote(f.title.replace(" ", "_"), safe="")
    m = re.fullmatch(re.escape(BASE) + r"([\w-]+)/\w/(\w\w)/([^/]+)", f.poster); t = re.fullmatch(r"https://thumb\.wikimedia\.org/wikipedia/([\w-]+)/thumb/\w/(\w\w)/([^/]+)/330px-\3", f.poster)
    m, mark = (m, "=" if has_copy(f) else "") if m else (t, "!")
    return f.poster if not m or "~" in m[3] else f"{mark}{m[1]}/{m[2]}/{shorten(m[3], own)}"
def wiki_code(f):   # Only English articles: the page takes a synopsis from them when the film catalogue has none.
    m = re.fullmatch(r"https://([\w-]+)\.wikipedia\.org/wiki/(.+)", f.wiki)
    return "" if not m or m[1] != "en" else shorten(m[2].replace("~", "%7E"), quote(f.title.replace(" ", "_"), safe="/:(),!'"))
for f in page_rows: f["link"] = "" if f.slug == address(f.title) else f.slug   # The page works out the usual address from the title, so only the others are written down.
fits = lambda f: bool(f.poster) and 2 / 3 * .8 <= f.ratio <= 2 / 3 / .8   # Fills its frame, with at most a fifth trimmed off. The few others would lose their title that way.
def tint(f):
    """The poster's top and bottom colour, each channel from 0 to 7. That is enough for a placeholder and half the weight of the full values. web/app.js turns them back into colours."""
    c = f.tint or (COLORS.get(f.poster) or [""])[0]; return "".join(str(int(x, 16) // 2) for x in c[:3] + c[6:])
hexes = lambda c: "".join(f"{int(x) * 2 + 1:x}" for x in c)
short = lambda d: "" if not d else "0" if len(d) == 4 else d[5:].replace("-", "")
web = lambda n: (ROOT / "web" / n).read_text(encoding="utf8")
FIELDS = dict(t=lambda f: f.title, o=lambda f: f.original, d=lambda f: short(f.date), p=lambda f: f.credited, l=lambda f: ",".join(at["langs"][v] for v in f.langs), c=lambda f: ",".join(at["countries"][v] for v in f.countries), g=lambda f: ",".join(at["genre"][v] for v in f.genre),
    i=poster_code, h=lambda f: tint(f) + ("!" if f.poster and not fits(f) else ""), w=wiki_code, m=lambda f: f.imdb.removeprefix("tt"), s=lambda f: f.link)
WRITERS = [(ROOT / p).read_text(encoding="utf8") for p in ("pipeline/people.py", "taste/publish.py", "taste/guess.py")]   # Browsers keep the small files for a year, so a change in how they are written needs a new stamp too.
data = dict(langs=ix["langs"], countries=ix["countries"], genres=ix["genre"], stamp=publish.stamp([f.slug for f in page_rows], TASTE, PEOPLE, publish.senses(), publish.guesses(), WRITERS), **{k: "\n".join(re.sub(r"\s+", " ", v(f)) for f in page_rows) for k, v in FIELDS.items()})
OURS = {p.stem for p in (ROOT / "web" / "assets" / "own").glob("*.webp")}; data["own"] = [i for i, f in enumerate(page_rows) if {f.slug, f.slug + "-p"} <= OURS]   # Films whose still and poster are here as well (pipeline/wall.py).
data["wide"] = [i for i, f in enumerate(page_rows) if f.slug in OURS and f.slug + "-p" not in OURS]   # And those with only a still.
esc = lambda s: html.escape(s, quote=True)
def sharp(f):
    """Lets the browser take the 500px copy where the screen can show it, as card() in web/app.js does."""
    return f' srcset="{esc(light(f))} 300w, {esc(f.poster)} 500w" sizes="(min-width:560px) 180px, 46vw"' if re.search(r"/poster/medium/|\?w=500$", f.poster) else ""
def first_card(i, f):
    """The same markup as inside() in web/app.js, so the first posters show before any script has run."""
    c = hexes(tint(f)); kind = " · ".join(filter(None, (", ".join(f.langs), ", ".join(f.genre[:2])))); own = f.slug + "-p" in OURS and fits(f)
    return f'''<li data-i="{i}"><a class="card" href="#film={esc(f.slug)}"><span class="poster{"" if fits(f) else " fit"}" style="{f"--a:#{c[:3]};--b:color-mix(in srgb,#{c[:3]},#{c[3:]});--c:#{c[3:]}" if c else ""}"><img class="in" alt="" src="{f"assets/own/{f.slug}-p.webp" if own else esc(light(f))}"{"" if own else sharp(f)} fetchpriority="{"high" if i < 4 else "auto"}"></span><span class="text"><span class="name">{esc(f.title)}</span><span class="when">{esc(kind)}</span></span></a></li>'''
DRAWN = json.loads(web("opening.json"))
def mark(name, *parts):
    """The club's name and the title as shapes, for the header and wherever the opening can't play. A second part, the year, may have its own colour."""
    all_ = [c for p in parts for l in p for c in l]; xs, ys = [v for c in all_ for v in c[::2]], [v for c in all_ for v in c[1::2]]; top = max(ys)
    draw = lambda p: "".join("M" + " ".join(f"{x - min(xs)} {top - y}" for x, y in zip(c[::2], c[1::2])) + "z" for l in p for c in l)
    SHAPE[name] = f"{max(xs) - min(xs)}/{top - min(ys)}"
    return f'<symbol id="m-{name}" viewBox="0 0 {max(xs) - min(xs)} {top - min(ys)}">' + "".join(f'<path{" style=\"fill:var(--late,currentColor)\"" if k else ""} d="{draw(p)}"/>' for k, p in enumerate(parts)) + '</symbol>'
def guard(html):
    """Tells the browser which scripts belong to this page, by their fingerprints. Anything that somebody might manage to slip in, in a review or a name, is never run."""
    own = " ".join(f"'sha256-{base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()}'" for s in re.findall(r"<script>(.*?)</script>", html, re.S))
    rule = f"default-src 'none'; script-src 'self' {own} https://va.vercel-scripts.com; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self'; connect-src 'self' https://v3-cinemeta.strem.io https://cinemeta-live.strem.io https://en.wikipedia.org https://va.vercel-scripts.com; form-action 'self'; base-uri 'none'"
    assert html.count("<!--GUARD-->") == 1; return html.replace("<!--GUARD-->", f'<meta http-equiv="Content-Security-Policy" content="{rule}">')
SHAPE = {}; MARKS = mark("club", DRAWN["club"]) + mark("title", DRAWN["title"][:7], DRAWN["title"][7:])
page = web("page.html").replace("/*STYLES*/", web("styles.css")).replace("/*OPENING*/", web("opening.js").replace("/*LETTERS*/", json.dumps(DRAWN, separators=(",", ":")))).replace("/*SCRIPT*/", web("app.js").replace("/*SWIRL*/", web("swirl.js")).replace("/*GUESS*/", web("guess.js")).replace("/*VOTE*/", web("vote.js"))).replace("<!--MARKS-->", MARKS).replace("/*STAMP*/", data["stamp"]).replace("--nav:0px", f"--nav:0px;--club:{SHAPE['club']};--title:{SHAPE['title']}")
# Comments and indentation are for whoever edits these files, not for visitors.
bare = lambda t: "\n".join(x for x in (y.strip() for y in t.splitlines()) if x and not x.startswith("//") and not (x.startswith("/*") and x.endswith("*/") and x != "/*MOVIE DATA*/"))
page = bare(page)
parts = {"/*MOVIE DATA*/": "window.FILMS=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("\u2028", " "), "<!--FIRST-->": "".join(first_card(i, f) for i, f in enumerate(page_rows[:8])),
}
for k in parts: assert page.count(k) == 1, k
# The data goes inside the page, so index.html works on its own, wherever it is opened or hosted.
(ROOT / "site" / "index.html").write_text(guard(re.sub("|".join(map(re.escape, parts)), lambda m: parts[m[0]], page)), encoding="utf8", newline="\n")
shutil.rmtree(ROOT / "site" / "assets", ignore_errors=True); shutil.copytree(ROOT / "web" / "assets", ROOT / "site" / "assets")   # Pictures and the title font.
shutil.copyfile(ROOT / "web" / "404.html", ROOT / "site" / "404.html"); publish.site(TASTE, [f.slug for f in page_rows]); publish.watch([f.slug for f in page_rows]); crew.site(PEOPLE, [f.slug for f in page_rows], {f.slug: f.langs for f in page_rows})

print("movies", len(films), "| posters", sum(bool(f.poster) for f in films), "|", dict(collections.Counter(f.status for f in films)))
by_hand = {"synopses.json": PEOPLE["texts"], "details.json": credits.DETAILS, "fixes.json, short_films": FIX["short_films"], "names.json": {m[1] for k in credits.SPELT if (m := re.match(r"([a-z0-9-]+): ", k))}}
if lost := {n: x for n, keys in by_hand.items() if (x := sorted(k for k in keys if k not in taken))}: print("written by hand for films that are no longer in the list:", lost)
print("new since last build", sum(f.slug not in added for f in films) if added else "first build"); print("left out:", dict(notes))
if "--report" in sys.argv: json.dump([{k: v for k, v in f.items() if k != "keys_"} for f in films], open(C / "report.json", "w", encoding="utf8"), ensure_ascii=False)
