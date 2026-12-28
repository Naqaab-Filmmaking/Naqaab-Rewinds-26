"""One entry per film with everybody who made it, and one entry per person however many sources name them. Reads what fetch_credits.py saved, asks nobody.

People are matched in this order:
    1. inside one film   the same name in two sources is the same person, so a link, a Wikidata entry and a catalogue number come together
    2. between films     by Wikidata entry or catalogue number
    3. by name alone     only for names nobody gave a number, and only if the films share a language or country and no second person fits. tests/people.py measures how often that goes wrong

Writes data/credits.json. Runs in about half a minute."""
import collections, datetime, difflib, functools, gzip, html, json, pathlib, re, sys, unicodedata, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import wikitext
ROOT = pathlib.Path(__file__).resolve().parent.parent; C = ROOT / "data" / "cache"; ROLES = ("cast", "director", "writer", "story", "music"); SOURCES = ("list", "cat", "wd", "imdb", "ind", "mb", "page")   # Any other source is the language of a Wikipedia.
SMALL = set("de da di del della la le van von der den du dos das al el bin ibn bint ten ter af zu av y e i o ka ng mc mac abu j-hope".split())   # A name may begin with one of these in small letters.
load = lambda n: json.loads((C / n).read_text(encoding="utf8")) if (C / n).exists() else {}
def shelf(lang): p = C / "articles" / f"{lang}.json.gz"; return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else {}
SPELT = json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "names.json").read_text(encoding="utf8")) if (pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "names.json").exists() else {}   # By hand, as written in a source: the name in Latin letters, a list if it is several people, "" if it is nobody. "film: name" holds for one film only.
SPELT = {unicodedata.normalize("NFC", k): v for k, v in SPELT.items()}
DETAILS = json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "details.json").read_text(encoding="utf8"))   # Facts read on festival pages and in articles, with the page they come from.
def spelling(film, name): name = unicodedata.normalize("NFC", name); return SPELT.get(f"{film}: {name}", SPELT.get(name, name))
FIX = json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "fixes.json").read_text(encoding="utf8")); OTHER = FIX["somebody_else"]
SAME = {b: a for a, *more in FIX["one_person"] if a[0] == "Q" for b in more}   # People whom Wikidata has twice.

@functools.lru_cache(None)
def plain(s): return "".join(c for c in unicodedata.normalize("NFKD", s.replace("ø", "o").replace("Ø", "O").replace("ł", "l").replace("Ł", "L").replace("đ", "d").replace("Đ", "D").replace("ı", "i").replace("ß", "ss").replace("æ", "ae")) if not unicodedata.combining(c)).lower()
@functools.lru_cache(None)
def words(s): return re.findall(r"[^\W_]+", plain(s).replace("'", "").replace("\u2019", ""))
@functools.lru_cache(None)
def flat(s): return "".join(words(s))
@functools.lru_cache(None)
def key(s): return " ".join(sorted(filter(None, map(flat, s.split()))))   # "Kim Hae-won" is not "Kim Won-hae", so the parts of a word stay in order.
def latin(s): return bool(re.search(r"[A-Za-z]", s)) and not re.search(r"[\u0370-\u1dff\u3040-\uffef]", s)
def tidy(s):
    s = html.unescape(s); s = re.sub(r"\s+", " ", re.sub(r"[\u2010-\u2015]", "-", s)).strip(" ,;:*\"'"); s = re.sub(r"\b([A-Z])\.(?=[A-Z][a-z])", r"\1. ", re.sub(r"\s\.(?=[A-Z])", " ", s))
    if s.count('"') % 2: s = s + '"' if re.search(r'\s"[^\s"]', s) else s.replace('"', "")   # The closing quote of a nickname at the end has just been cut off.
    if re.search(r"\s'[^\s'][^']*$", s): s += "'"
    if len(s) > 5 and s.isupper() and " " in s and latin(s): s = re.sub(r"[^\W\d_]+", lambda m: m[0].capitalize() if len(m[0]) > 2 else m[0], s)
    return s

YEAR = "2026"; SERIES = {"Q63952888", "Q5398426", "Q581714", "Q104213567", "Q21198342", "Q8274"}   # Anime, television and animated series, light novels, manga.
THEMSELVES = re.compile(r"(?i)^(?:himself|herself|themsel(?:f|ves)|itself|self|lui[ -]même|elle[ -]même|eux[ -]mêmes|elles[ -]mêmes|s[eé] stess[oaie]|él mism[oa]|ella misma|ell[oa]s mism[oa]s|(?:sich|er|sie) selbst)(?!\w)")
YOUNG = re.compile(r"(?i)^(.+?)(?:,? (?:da|als|de|en su) )?\b(?: ?(?:giovane|bambin[oa]|piccol[oa]|ragazz[oa]|kind|jugendlicher?|niñ[oa]|jov?en|juventud|enfant|petite?|jeune|ado(?:lescente?)?))$"); AGED = re.compile(r"(?i)^(.+?),? (?:à|a|mit|con) (\d+) (?:ans|anni|años|jahren?)$")
SMALL_WORDS = set("de da di del della dello dei degli delle van von der den ten ter la le el les los las lo il y e et und the of do dos das du des al ul bin ben ibn bint abu zu zum zur and or o ou i oder alias dit".split())
def translated(c, spoken):
    """A character from an article in another language. "Marlon Jackson da giovane" is the young Marlon Jackson. A description such as "El cajero de la ferretería" stays only beside a film that speaks that language, where it is what the credits say."""
    lower = lambda s: {w for w in (re.sub(r"^[dl]['\u2019]", "", x) for x in re.findall(r"[^\W\d_][\w'\u2019.-]*", s)[1:]) if w[:1].islower() and len(w) > 2 and w not in SMALL_WORDS}
    c = re.sub(r"(?i)\((?:voce|voix|voz|stimme|sprechrolle)\)", "(voice)", c); c = re.sub(r"(?i)^(?:nei panni d(?:i|el|ella|ell'|ello|ei)\s*|dans le rôle d(?:e|u)\s+)", "", c.strip())
    if THEMSELVES.match(c): return "Self"
    if m := AGED.match(c): c = f"{m[1]}, aged {m[2]}"
    elif (m := YOUNG.match(c)) and m[1][:1].isupper() and not lower(m[1]): c = "Young " + m[1].strip(" ,")
    return c if spoken or not lower(re.sub(r"\([^)]*\)|, aged \d+", "", c)) else ""
def part_name(c):
    """A character as it should stand beside the actor: without the "as" of a list, leftovers of a template, or brackets round the whole. One in another script says nothing here."""
    if re.search(r"[\u0370-\u1dff\u3040-\uffef]", c) or re.match(r"(?i)(?:playing|he's|she's|he is|she is)\b", c): return ""
    c = re.sub(r"\{\{.*|\}\}.*|\browspan\b.*|\bcolspan\b.*", "", tidy(c)).strip(); c = re.sub(r"^(?:as|como|in|in an?)(?:\s+|$)|\s+as$", "", c); c = re.sub(r"^[(\[](.*)[)\]]$", r"\1", c).strip()
    c = THEMSELVES.sub("Self", c)
    return "" if re.fullmatch(r"(?i)voices?|voix|voce|stimme|cameo|guest|uncredited|\W*", c) or c.count("(") != c.count(")") and len(c) < 4 else c[:1].upper() + c[1:]
def article(f):
    m = re.fullmatch(r"https://([\w-]+)\.wikipedia\.org/wiki/(.+)", f["wiki"]); return (m[1], urllib.parse.unquote(m[2]).replace("_", " ")) if m else None
_shelves = {}; _read = {}
def text(lang, title):
    if lang not in _shelves: _shelves[lang] = shelf(lang)
    t = _shelves[lang].get(title, ""); return _shelves[lang].get(t[1:], "") if t[:1] == ">" else t
def template(t, at):
    """The whole template that begins at this place, with everything inside it."""
    depth = 0
    for m in re.compile(r"\{\{|\}\}").finditer(t, at):
        depth += 1 if m[0] == "{{" else -1
        if not depth: return t[at:m.end()]
    return t[at:]
def own_part(lang, title, f):
    """What an article says about this film. The article of a series has a box for every part of it, and only this year's film counts. Some names lead to an older film, such as the first part, and then nothing on that page is about this one."""
    t = text(lang, title); top = re.sub(r"<!--.*?-->|<ref[^>/]*/>|<ref.*?</ref>", "", t[:60000], flags=re.S)
    if re.search(r"(?i)\{\{\s*infobox animanga/header", top):
        boxes = [template(top, m.start()) for m in re.finditer(r"(?i)\{\{\s*infobox animanga/(?:video|movie)", top)]
        mine = [b for b in boxes if re.search(r"(?i)animanga/movie|\|\s*type\s*=[^\n|]*(?:film|movie)", b) and re.search(rf"(?:first|released|封切日)\s*=[^\n]*{YEAR}", b)]
        return "\n" + max(mine, key=lambda b: len(set(words(b)) & set(words(f["title"])))) if mine else ""
    real = _shelves[lang].get(title, "")[1:] if _shelves[lang].get(title, "")[:1] == ">" else title
    if flat(re.sub(r"\s*\([^)]*\)$", "", real)) in (flat(f["title"]), flat(f["original"])): return t
    box = next((template(top, m.start()) for m in re.finditer(r"(?i)\{\{\s*infobox (?:film|television)\b", top)), ""); out = re.search(r"\|\s*(?:released|first_aired)\s*=(.*?)(?=\n\s*\|\s*[a-z_]+\s*=|\Z)", box, re.S)
    years = re.findall(r"\b(?:19|20)\d\d\b", out[1] if out else "") or re.findall(r"^[^\n]*?\bis an? (?:\w+ )?((?:19|20)\d\d)\b", top[len(box):], re.M)[:1]
    return "" if box and years and int(max(years)) < int(YEAR) - 1 else t
def astray(f):
    """Does the name of this film lead to an article about something else?"""
    a = article(f); return bool(a) and bool(text(*a)) and not own_part(*a, f)
def read(lang, title, f):
    k = (lang, title, f["slug"])
    if k not in _read: _read[k] = wikitext.read(t, lang) if (t := own_part(lang, title, f)) else {}
    return _read[k]
def pages(f, sites):
    """The film's articles, its own first, then those of the Wikipedias that write most about film."""
    a = article(f); w = sites.get(f["qid"], {}); s = dict(w.get("site", {}))
    if SERIES & set(w.get("type") or ()) and flat(w.get("label") or "") not in (flat(f["title"]), flat(f["original"])): s = {}   # An entry about the series leads to articles about the series.
    if a: s[a[0]] = a[1]
    order = ["en"] + ([a[0]] if a else []) + "de fr es it nl sv pt cs pl ca id ms ro da no fi hu tr gl eu".split(); return [(k, s[k]) for k in dict.fromkeys(order + sorted(s)) if k in s]
def open_links():
    """Links in the credits that nobody has followed yet, as "de:Name", and only those that would tell something new: following all of them takes hours."""
    for entries in gather(asking=True)[1].values():
        people = inside(entries, {}); plain_too = {r for p in people for r in p["roles"] if any(map(latin, p["names"]))}
        for p in people:
            # Somebody known by a Wikidata entry needs no link, and a name in another script adds nothing where the same job is known in Latin letters.
            if not any(i[0] == "Q" for i in p["ids"]) and (any(map(latin, p["names"])) or not set(p["roles"]) <= plain_too): yield from sorted(i[1:] for i in p["ids"] if i[0] == ">")[:1]

class Sets:
    """Union-find: which names, numbers and links are one person."""
    def __init__(self): self.up = {}
    def top(self, a):
        self.up.setdefault(a, a)
        while self.up[a] != a: self.up[a] = self.up[self.up[a]]; a = self.up[a]
        return a
    def join(self, a, b): self.up[self.top(b)] = self.top(a)

def near(a, b):
    """Two ways of writing one director, such as "Mani Bharathi" and "S. Manibharathi" or "Jeeva" and "Mr. Jeeva". Only good enough when title and language agree already."""
    return similar(a, b) or loose(a) == loose(b) or bool({w for w in words(a) if len(w) > 3} & set(words(b))) or min(len(flat(a)), len(flat(b))) > 6 and (flat(a) in flat(b) or flat(b) in flat(a))
def belongs(f, p):
    """Is this page of sacnilk.com about this film? Its address was guessed from the title, so another film of that name may live there."""
    theirs, mine = p["crew"].get("Director", []), [n for n in re.split(r"\s*(?:,(?!\s*[JS]r)|;| & |\band\b)\s*", f["director"]) if n]
    if f["langs"] and not set(re.split(r"\s*,\s*", p["facts"].get("Languages", ""))) & set(f["langs"]): return False
    if any(near(a, b) for a in theirs for b in mine): return True
    if any(similar(a, n) for a in p["cast"] for r, n, _ in f.get("people", []) if r == "cast"): return True
    if theirs and mine: return False
    try: day = datetime.datetime.strptime(p["facts"].get("Theatrical Release", ""), "%d %b %Y").date()
    except ValueError: return False
    days = [d for d in f["dates"] if len(d) == 10]; return any(abs((datetime.date.fromisoformat(d) - day).days) < 46 for d in days) if days else day.year == 2026
BUFF_JOBS = {"Director": "director", "Screenplay Writer": "writer", "Writer": "writer", "Story Writer": "story", "Music Director": "music", "Composer": "music", "Background Music": "music"}
def buff(f, mb, got):
    """The page of moviebuff.com about this film, among those that carry its title. The year has to be right, and then the director or the cast. If nobody knows a director, the day and the language decide."""
    mine = [e[1] for e in got if e[0] == "director"]; actors = [e[1] for e in got if e[0] == "cast"]; days = [datetime.date.fromisoformat(d) for d in f["dates"] if len(d) == 10]
    for a in mb.get("looked", {}).get(f["slug"], []):
        p = mb["pages"].get(a) or {}; info = p.get("info") or [""]; theirs = [n for n, _ in p.get("crew", {}).get("Director", [])]; speaks = any(x in f["langs"] for x in info[1:2])
        if not p or not re.search(r"202[567]|TBA|^$", info[0]): continue
        if any(similar(x, y) or speaks and (near(x, y) or spelt(x, y)) for x in theirs for y in mine): return p
        if sum(any(similar(x, y) for y in actors) for x, *_ in p["cast"]) > (1 if theirs and mine else 0): return p
        if speaks and not (theirs and mine) and re.fullmatch(r"\d\d \w{3} \d{4}", info[0]) and any(abs((datetime.datetime.strptime(info[0], "%d %b %Y").date() - d).days) < 46 for d in days): return p
    return {}
TITLE = collections.defaultdict(collections.Counter)   # What the English article about somebody is called: the name most people know them by.
THEIR_JOBS = {"Director": "director", "Music Director": "music", "Musician": "music", "Music": "music", "Composer": "music", "Writer": "writer", "Screenplay": "writer", "Story": "story"}

# What Wikidata says about the article a name links to, when it is not about one person.
GROUP = re.compile(r"\b(duo|trio|quartet|band|group|brothers|sisters|siblings|twins|collective|orchestra|composers|directors|filmmakers|singers|ensemble|troupe|music(?:al)? (?:artist|act|project))\b", re.I)
PERSON = re.compile(r"\b(act(?:or|ress|ors)|directors?|screenwriters?|composers?|singers?|comedians?|dancers?|musicians?)\b", re.I)
THING = re.compile(r"\b(fictional|persona|unknown|characters?|protagonist|species|genus|breed|mammal|video game series|franchise)\b", re.I)
WORK = re.compile(r"\b(film|series|season|show|sitcom|drama|play|soap|channel|circus|unit|disambiguation|given name|family name|surname|list article)\b", re.I)
def gather(asking=False):
    """Every film's people as [role, name, set of ids, character, source], best source first. "asking" adds the links nobody has followed yet."""
    films, sites, wd, cat, links, who, tm, india, mb = (load(n) for n in ("report.json", "wd_films.json", "wd_credits.json", "credits.json", "links.json", "people.json", "tmdb_people.json", "india.json", "moviebuff.json"))
    for q, n in FIX["number"].items():
        if q in who: who[q]["tmdb"] = n
    claim = collections.defaultdict(set)   # Everybody in Wikidata who claims a number of the film catalogue. Now and then two people claim one.
    for q, p in who.items(): claim[p.get("tmdb")].add(q)
    here = ""   # The film at hand.
    def right(q, name): q = SAME.get(q, q); return "" if q in OTHER and (OTHER[q] == "*" or name in OTHER[q] or here in OTHER[q]) else q
    def known(i, name): return right(next((q for q in sorted(claim.get(str(i), ())) if similar(name, who[q].get("name", ""))), "" if tm.get(str(i)) in FIX["number"] else tm.get(str(i), "")), name)
    def linked(l, name, role, src, cartoon):
        """The number of the person a link leads to, "" if there is none, and None if the name belongs to a character, an animal or a company, and has to go."""
        if asking and l and f"{l[0]}:{l[1]}" not in links: return f">{l[0]}:{l[1]}"
        q = right(links.get(f"{l[0]}:{l[1]}", ""), name) if l else ""; p = who.get(q) or {}; what = p.get("desc", "")
        if not q or not p: return ""
        if p.get("human") or p.get("born") and not GROUP.search(what):
            if l[0] == "en": TITLE[q][re.sub(r"\s*\([^)]*\)$", "", l[1])] += 1
            return q
        if THING.search(what) or cartoon and "characters" in p["name"]: return None
        # Many people have no article of their own. Their name then leads to the film, the series or the duo they are known for, and that is somebody else's number.
        alike = latin(name) and similar(name, p["name"])
        if not what or GROUP.search(what) or PERSON.search(what): return q if alike else ""
        return "" if WORK.search(what) and (role != "story" or src in ("en", "list")) or src in ("en", "list") and not alike else None
    out = {}
    for f in films:
        got = []; w = wd.get(f["qid"], {}); m = cat.get(f["imdb"], {}); here = f["slug"]
        def add(role, name, ids, char, src):
            hand = spelling(here, name)
            if None in ids and hand == name: return
            if src == "de" and "German" not in f["langs"]: char = ""   # German tables tend to name the dubbing voice, or a translated character.
            if not hand or not isinstance(hand, str):   # Nobody at all, or several people whom a source runs together.
                for n in hand or (): add(role, n, [], char, src)
                return
            name, _, tag = hand.partition("|")   # "Name|Q123" says who it is, "Name|composer" keeps somebody apart from others of that name.
            if tag: ids = [tag if re.fullmatch(r"Q\d+", tag) else f"x{flat(name)}/{tag}"]
            name = tidy(re.sub(r"^(?:and|filmmaking duo|the duo|Person:|\)) |(?<=\S)\s*\([^)]*\)$", "", name))
            if name[:1].islower() and latin(name) and name.split()[0] not in SMALL:
                # "sowie in kleinen Rollen" is a remark, "pooja dabbiru" a name that somebody typed without capitals.
                if name != name.lower() and "-" not in name or src not in SOURCES and " " in name: return
                name = " ".join(w if w in SMALL else w[:1].upper() + w[1:] for w in name.split())
            elif src in ("cat", "imdb", "ind") and latin(name): name = " ".join(w[:1].upper() + w[1:] if re.fullmatch(r"[a-z]{3,}", w) and w not in SMALL and w not in wikitext.SMALL else w for w in name.split())
            if name and (src == "page" or not wikitext.JUNK.search(name) and not HEAD.fullmatch(name)): got.append([role, name, {i for i in ids if i}, "" if flat(char) == flat(name) else part_name(char), src])
        sheets = [(lang, read(lang, t, f)) for lang, t in pages(f, sites)]; cartoon = "Animation" in f["genre"]
        for lang, sheet in sheets:
            for role in ROLES:
                for n, l, c in sheet.get(role, []): add(role, n, [linked(l, n, role, lang, cartoon)], c if lang == "en" else translated(c, LANGUAGE[lang] in f["langs"]) if latin(c) and lang in ("de", "it", "fr", "es") else "", lang)
            if lang == "en":
                for role, n, l in f.get("people", []): add(role, n, [linked(l.split(":", 1) if l else None, n, role, "list", cartoon)], "", "list")
        if not any(lang == "en" for lang, _ in sheets):
            for role, n, l in f.get("people", []): add(role, n, [linked(l.split(":", 1) if l else None, n, role, "list", cartoon)], "", "list")
        for n in re.split(r"\s*(?:,(?!\s*[JS]r)|;| & |\band\b)\s*", f["director"]): add("director", n, [], "", "list")
        for role in ROLES:
            for q, c in w.get(role, []):
                p = who.get(q, {}); what = p.get("desc", "")
                if not p.get("name"): continue
                if not (p.get("human") or p.get("born") or GROUP.search(what) or PERSON.search(what)):   # A few entries lead to a character, a first name, or a list of namesakes.
                    if THING.search(what) or WORK.search(what) and "disambiguation" not in what: continue
                    if WORK.search(what): q = ""
                add(role, p["name"], [right(q, p["name"])], c, "wd")
        for i, n, c in m.get("cast", []): add("cast", n, [f"t{i}" if i else "", known(i, n)], c, "cat")
        for i, n, j in m.get("crew", []):
            if j in ("Director", "Screenplay", "Writer", "Original Music Composer", "Story"): add({"Director": "director", "Story": "story", "Original Music Composer": "music"}.get(j, "writer"), n, [f"t{i}" if i else "", known(i, n)], "", "cat")
        for n in m.get("stars", []): add("cast", n, [], "", "cat")
        for n in m.get("director", []): add("director", n, [], "", "cat")
        for n in m.get("writer", []): add("writer", n, [], "", "imdb")
        if (p := india.get(f["slug"])) and belongs(f, p):
            initials = lambda n: re.sub(r"(?<=[a-z])[A-Z]{2}$", "", n)   # The page puts them after a name that has no picture.
            for n in p["cast"]: add("cast", initials(n), [], "", "ind")
            for job, names in p["crew"].items():
                for n in names if job in THEIR_JOBS else []: add(THEIR_JOBS[job], initials(n), [], "", "ind")
        if p := buff(f, mb, got):
            for job, names in p["crew"].items():
                for n, at in names if job != "Background Music" or "Music Director" not in p["crew"] else []: add(BUFF_JOBS[job], n, [at and "m" + at], "", "mb")   # "m": the address of their page there.
            for n, c, at in p["cast"]: add("cast", n, [at and "m" + at], "" if re.search(r"(?i)\bact(?:or|ress)\b|^cast$|appearance", c) else c, "mb")
        for role in ROLES:
            for n in DETAILS.get(f["slug"], {}).get(role, []): add(role, n, [], "", "page")
        out[f["slug"]] = got
    known = {flat(e[1]) for got in out.values() for e in got if e[2]}; at = {f["slug"]: f for f in films}
    for s, got in out.items():
        for src in {e[4] for e in got if e[0] == "cast"}:   # Some articles list "character: actor". The names that are known from other lists show which side the actors are on.
            both = [e for e in got if e[0] == "cast" and e[4] == src and e[3]]; sure = lambda k: sum(flat(re.sub(r"\([^)]*\)", "", e[k])) in known and len(words(e[k])) > 1 for e in both)
            if sure(3) > 1 and sure(3) > 2 * sum(flat(e[1]) in known for e in both):
                for e in both: e[1], e[2], e[3] = re.sub(r"\s*\([^)]*\)", "", e[3]), set(), e[1]
                got = [e for e in got if e[1] and not wikitext.JUNK.search(e[1]) and not e[1][0].islower()]
        out[s] = no_dubbing(at[s], actors_only(got, who), who)
    return films, out, who
HEAD = re.compile(r"(?i)(?:weiteres? )?(?:regissör|regie|produ(?:cent|zent|cer|ctor|ktion)|foto|kamera|klipp|schnitt|musik|ljud(?:design)?|ton|sprecher|puppenspiel|narration|manus|drehbuch|kostüme?|kostym|bemondó|főcím|rendező(?:asszisztens)?|lektor|hangmérnök|vágó|gyártásvezető|szinkron\w*|magyar (?:szöveg|hang)|narrátor|felolvasó|a definir)")   # Headings of a list that got among the names.

LANGUAGE = dict(de="German", fr="French", es="Spanish", it="Italian", nl="Dutch", sv="Swedish", pt="Portuguese", cs="Czech", sk="Slovak", pl="Polish", ca="Catalan", id="Indonesian", ms="Malay", ro="Romanian", da="Danish", no="Norwegian", fi="Finnish", hu="Hungarian", tr="Turkish", gl="Galician", eu="Basque")
NATION = dict(de="German|Austrian|Swiss", fr="French|Belgian|Canadian|Qu[eé]bec", es="Spanish|Mexican|Argentin|Colombian|Chilean|Venezuelan|Peruvian", pt="Portuguese|Brazilian", nl="Dutch|Belgian|Flemish", ca="Spanish|Catalan")
def no_dubbing(f, got, who):
    """Articles in other languages list who dubs a film there. Such a name stands alone: no other source has it. In a film with real actors only Hungarian, Polish and Finnish articles do so, and Catalan ones are often translated by machine, names and all: "Satisfan Domingo" for Colman Domingo."""
    home = (article(f) or ("",))[0]; named = collections.defaultdict(set)
    for role, n, _, _, src in got:
        if role == "cast": named[flat(n)].add(src)
    if sum(bool(s & {"en", home, *SOURCES}) for s in named.values()) < 3: return got
    def stays(role, n, ids, char, src):
        if role != "cast" or src in SOURCES or src in ("en", home) or LANGUAGE.get(src, "?") in f["langs"] or len(named[flat(n)]) > 1: return True
        w = who.get(next((i for i in ids if i[0] == "Q"), ""), {}); abroad = bool(w.get("desc")) and spelt(n, w["name"]) and not re.search(NATION.get(src, LANGUAGE.get(src, ".")), w["desc"])   # Tim Minchin in a French list is in the film. A French voice actor there is not.
        return abroad or "Animation" not in f["genre"] and src not in ("ca", "hu", "pl", "fi")
    return [e for e in got if stays(*e)]

def actors_only(got, who):
    """Some articles write "Sam Altman: Andrew Garfield" the other way round, and the character ends up among the actors. A better source knows who plays whom."""
    played = collections.defaultdict(set); credited = collections.defaultdict(set)
    for role, n, _, c, src in got:
        if role != "cast": continue
        credited[flat(n)].add(src)
        if src in ("en", "cat", "wd"):
            for part in re.split(r"\s*(?:/|,|&|\band\b)\s*", re.sub(r"\([^)]*\)", "", c)): played[flat(part)].add(flat(n))
    def character(n, ids, src): return any(k and played.get(k, set()) - {k} and not credited[k] & {"en", "cat", "list", "wd"} - {src} for k in {flat(n)} | {flat(who.get(i, {}).get("name", "")) for i in ids})
    return [e for e in got if e[0] != "cast" or not character(e[1], e[2], e[4])]

@functools.lru_cache(None)
def similar(a, b):
    x, y = flat(a), flat(b)
    if x == y or key(a) == key(b): return True
    if min(len(x), len(y)) < 8 or x[0] != y[0] or abs(len(x) - len(y)) > 3: return False
    return difflib.SequenceMatcher(None, x, y).ratio() > .88
def spelt(a, b):
    """Two ways of writing one name: "T. Saikrishna" and "Thallada Saikrishna", "Dan Rufolo" and "Daniel Rufolo". Only good enough for the same job in the same film."""
    if similar(a, b) or loose(a) == loose(b): return True
    x, y = sorted((words(a), words(b)), key=len); rest = list(y)
    for w in sorted(x, key=len, reverse=True):   # Every word of the shorter name is in the longer one, in full or as an initial.
        hit = next((v for v in rest if v == w), None) or next((v for v in rest if v[0] == w[0] and min(len(v), len(w)) == 1), None)
        if not hit: break
        rest.remove(hit)
    else: return len(flat(a)) > 3 and len(flat(b)) > 3
    return len(x) == len(y) and all(v[0] == w[0] for v, w in zip(words(a), words(b))) and difflib.SequenceMatcher(None, flat(a), flat(b)).ratio() > .68
def alike(a, b, much=False):
    """Do two sources mean the same character? "SI Rakesh Narayan" and "S.I Rakesh" are one."""
    x, y = ({w for w in loose(re.sub(r"\([^)]*\)", "", s)).split() if len(w) > 2} for s in (a, b))
    return bool(x and y) and (not much and bool(x & y) or difflib.SequenceMatcher(None, " ".join(sorted(x)), " ".join(sorted(y))).ratio() > .8)
@functools.lru_cache(None)
def double(a, b):
    """How surely do two names in one cast mean one actor? 3: two spellings, 2: one name with something left out or a word spelled differently, 1: a single name such as "Simran" that is part of the other, .5: only one word in common."""
    if similar(a, b) or loose(a) == loose(b): return 3
    x, y = sorted((loose(a).split(), loose(b).split()), key=len); rest = list(y); full = near = short = 0
    for w in sorted(x, key=len, reverse=True):
        hit = next((v for v in rest if v == w), None)
        if hit: full += len(w) > 2
        else:
            hit = next((v for v in rest if len(v) > 2 < len(w) and v[0] == w[0] and (v.startswith(w) or w.startswith(v) or difflib.SequenceMatcher(None, v, w).ratio() >= .72)), None)
            if hit: near += 1
            else: hit = next((v for v in rest if v[0] == w[0] and min(len(v), len(w)) == 1), None); short += bool(hit) and len(hit) != len(w)
        if not hit: return .5 if full or {w for w in x if len(w) > 3} & set(y) else 0
        rest.remove(hit)
    if short and any(len(v) > 1 for v in rest): return .5   # "Gautham S Kumar" is not Suresh Kumar.
    if not full: return 0 if not near else 1 if len(x) == 1 else 2 * (len(x) == len(y) and difflib.SequenceMatcher(None, loose(a), loose(b)).ratio() > .75)
    return 1 if len(x) == 1 else 2
SOUND = [(a, b) for x in "sch=s tch=c shch=s ch=c sh=s zh=z kh=h ts=z tz=z ph=f ck=k dh=d th=t bh=b gh=g ou=u oo=u ee=i ea=i ij=i iy=i yi=i j=i y=i w=v x=ks q=k c=k".split() for a, b in [x.split("=")]]
@functools.lru_cache(None)
def sound(s):
    """The same for "Yavor Vesselinov" and "Javor Veselinov", which are one name written down in two countries."""
    out = []
    for w in words(s):
        for a, b in SOUND: w = w.replace(a, b)
        out.append(re.sub(r"(.)\1+", r"\1", re.sub(r"(?<=.)h", "", w)))
    return " ".join(sorted(out))
def doubles(people, who):
    """The sources spell many actors differently: "Ayla Nutti" here, "Ayla Garen Nutti" there. Nobody whom one source names next to each other is put together, unless the names sound the same: then the box of an article and its cast list disagree about the spelling."""
    names = {id(p): [n for n in dict.fromkeys(p["names"]) if latin(n)] for p in people}; numbers = lambda p: {i[1:] for i in p["ids"] if i[0] == "t"}
    def score(a, b):
        if a["q"] and b["q"] and a["q"] != b["q"] or any(set(two) <= set(a["names"]) | set(b["names"]) for two in FIX["two_people"]): return 0
        if any(sound(x) == sound(y) and len(flat(x)) > 7 for x in names[id(a)] for y in names[id(b)]) and not (numbers(a) and numbers(b) and numbers(a) != numbers(b)): return 4
        if a["src"] & b["src"]: return 0
        cast = "cast" in a["roles"] and "cast" in b["roles"]; g = max((double(*sorted((x, y))) for x in names[id(a)] for y in names[id(b)]), default=0)
        if not cast: return g if g == 3 or g == 2 and any(set(words(x)) <= set(words(y)) or set(words(y)) <= set(words(x)) for x in names[id(a)] for y in names[id(b)] if min(len(words(x)), len(words(y))) > 1) else 0
        if g < 3 and g:
            for p, q in ((a, b), (b, a)):
                if p["q"] and (n := who.get(p["q"], {}).get("tmdb")) and numbers(q) and n not in numbers(q): return 0
        x, y = a["roles"]["cast"], b["roles"]["cast"]; same = bool(x["char"] and y["char"]) and alike(x["char"], y["char"]); differ = bool(x["char"] and y["char"]) and not same and max(x["by"], y["by"]) < 3
        if g == .5: return .5 * alike(x["char"], y["char"], True) if x["char"] and y["char"] else 0
        return 0 if g == 1 and differ else g and g + .25 * same
    while True:
        index = collections.defaultdict(list)   # Only people with a word or the initials in common are worth a look.
        for n, p in enumerate(people):
            for k in {w for m in names[id(p)] for w in (*loose(m).split(), *sound(m).split()) if len(w) > 2} | {"".join(w[0] for w in loose(m).split()) for m in names[id(p)] if " " in m}: index[k].append(n)
        pairs = {(a, b) for l in index.values() for i, a in enumerate(l) for b in l[i + 1:]}; s = {k: v for k in pairs if (v := score(people[k[0]], people[k[1]]))}
        def clear(a, b, v): return v == 4 or not any(w >= v and k != (a, b) and (a in k or b in k) and people[(set(k) - {a, b}).pop()]["src"] & people[b if a in k else a]["src"] for k, w in s.items())
        best = next(((a, b) for (a, b), v in sorted(s.items(), key=lambda x: (-x[1], x[0])) if clear(a, b, v)), None)
        if not best: return people
        a, b = sorted((people[n] for n in best), key=lambda p: min(r["at"] for r in p["roles"].values())); DOUBLE.append((names[id(a)][0], names[id(b)][0], s[best])); blend(b, a); names[id(a)] += names[id(b)]; people = [p for p in people if p is not b]
DOUBLE = []   # For a look at what was put together.
TRUST = ("page", "list", "cat", "imdb", "ind", "wd", "mb")   # Whose word on a job counts, after the English article and the one in the film's own language.
def settle(people, own):
    """One film's directors, writers and composers. The best source has the say. What a weaker one adds counts if a second one agrees, or if it also names somebody the best source names."""
    for role in ("director", "writer", "story", "music"):
        ps = [p for p in people if role in p["roles"]]; src = lambda p: set(p["roles"][role]["src"])
        ours = [p for p in ps if any(map(latin, p["names"]))]; other = [p for p in ps if p not in ours and any(not src(p) & src(q) for q in ours)]   # Two names side by side in one source are two people.
        if ours and other:   # One director in Latin letters and one in Korean are one person. Of several, nobody knows who is who, so the Latin names stand.
            if len(ours) == len(other) == 1 and not (ours[0]["q"] and other[0]["q"]): blend(other[0], ours[0]); people.remove(other[0])
            else:
                for p in other: del p["roles"][role]
            ps = [p for p in ps if role in p["roles"] and p in people]
        if len(ps) < 2: continue
        every = {s for p in ps for s in src(p)}
        top = next(s for s in ("en", own, *TRUST, *sorted(every)) if s in every); firm = [p for p in ps if top in src(p)]
        for p in ps:
            if top in src(p): continue
            same = [q for q in firm if not src(p) & src(q) and not (p["q"] and q["q"]) and any(spelt(a, b) for a in p["names"] for b in q["names"])]
            if len(same) == 1: blend(p, same[0]); people.remove(p); continue
            if own and own in src(p): continue   # The article in the film's own language knows its own people best.
            if len(src(p)) < 2 and (role in ("writer", "story") and "imdb" in src(p) or not src(p) <= set(TRUST) or not any(src(p) & src(q) for q in firm)): del p["roles"][role]
    return [p for p in people if p["roles"]]
def blend(p, q):
    """Put everything known about p into q."""
    q["names"] += p["names"]; q["ids"] |= p["ids"]; q["q"] = q["q"] or p["q"]; q["src"] |= p["src"]; q["weight"].update(p["weight"]); q["said"].update(p["said"])
    for role, r in p["roles"].items():
        o = q["roles"].setdefault(role, dict(char="", by=9, src=[], at=(9, 0))); o["src"] += r["src"]; o["at"] = min(o["at"], r["at"])
        if r["by"] < o["by"]: o["char"], o["by"] = r["char"], r["by"]

RANK = dict(en=0, own=1, list=2, cat=3, imdb=4, ind=4, mb=4, page=4, wd=6)   # Whose order the cast follows; other languages come at 5, Wikidata has no order.
WEIGHT = dict(wd=4, cat=3, en=2)                        # Whose spelling of a name counts most.
PART = dict(en=0, cat=1, wd=2)                          # Whose name for a character is taken: Buzz Lightyear, not Buzz l'Éclair.
def inside(entries, who, own=""):
    """People of one film: entries with a shared id or the same name are put together, unless their Wikidata entries differ."""
    people = []; count = collections.Counter()
    for role, name, ids, char, src in entries:
        q = next((i for i in ids if i[0] == "Q"), ""); count[role, src] += 1; also = [name] + [n for n in (tidy(who.get(q, {}).get("name", "")),) if n]   # Wikidata's name for them counts too: Kenna Harris is McKenna Harris.
        may = [p for p in people if not q or not p["q"] or p["q"] == q]
        # Somebody who spells two names differently in one list means two people, so near misses count only between sources.
        hit = next((p for p in people if ids & p["ids"]), None) or next((p for p in may if any(flat(a) == flat(n) or key(a) == key(n) for a in also for n in p["names"])), None) or next((p for p in may if src not in p["src"] and any(similar(name, n) for n in p["names"])), None)
        if not hit: hit = dict(names=[], ids=set(), q="", roles={}, src=set(), weight=collections.Counter(), said=collections.Counter(), sure=set()); people.append(hit)
        if q: hit["sure"].add("en" if src == "list" else src)
        if src in ("en", "list", "cat", "page"): hit["said"][name] += WEIGHT.get(src, 1)
        hit["names"] += also; hit["weight"][name] += WEIGHT.get(src, 1); hit["ids"] |= ids; hit["q"] = hit["q"] or q; hit["src"].add(src)
        r = hit["roles"].setdefault(role, dict(char="", by=9, src=[], at=(9, 0)))
        if char and PART.get(src, 3) < r["by"]: r["char"], r["by"] = char, PART.get(src, 3)
        r["src"].append(src); r["at"] = min(r["at"], (RANK.get("own" if src == own != "en" else src, 5), count[role, src]))
    for p in people:   # A link to somebody with another name and another number in the film catalogue leads to a relative or a namesake.
        w = who.get(p["q"], {}); n = {i[1:] for i in p["ids"] if i[0] == "t"}
        if w.get("tmdb") and n and w["tmdb"] not in n and len(p["sure"]) < 2 and latin(w["name"]) and not any(spelt(m, w["name"]) for m in p["weight"]): p["ids"].discard(p["q"]); p["q"] = ""; p["names"] = [m for m in p["names"] if m in p["weight"]]
    people = doubles(settle(twins(people, who, own), own), who)
    # A name in another script that nobody could be found for says nothing new when the same job is known in Latin letters.
    return [p for p in people if p["ids"] or any(map(latin, p["names"])) or not any(r in o["roles"] and any(map(latin, o["names"])) and (r == "cast" or not set(p["roles"][r]["src"]) & set(o["roles"][r]["src"])) for o in people for r in p["roles"])]

DOES = dict(cast="Q33999 Q10800557 Q10798782 Q2405480 Q2259451 Q245068 Q947873 Q4610556 Q10774753 Q970153 Q622807", director="Q2526255 Q3455803 Q1414443 Q7042855 Q11814411 Q28389 Q3282637", writer="Q28389 Q36180 Q69423232 Q6625963 Q214917 Q2526255 Q1414443", music="Q36834 Q1415090 Q639669 Q177220 Q753110 Q183945 Q488205 Q158852"); DOES = {r: set(v.split()) for r, v in DOES.items()}; DOES["story"] = DOES["writer"]   # The jobs in Wikidata that fit a role.
def twins(people, who, own=""):
    """One film hardly ever has two people of one name. If it seems to, a link went to a namesake, Wikidata has somebody twice, or one source gave no number. The entry whose job fits stays."""
    numbers = lambda p: {i for i in p["ids"] if i[0] == "t"}; called = {id(p): {flat(n) for n in p["weight"]} for p in people}; entry = lambda p: flat(who.get(p["q"], {}).get("name", ""))
    def fit(p):
        w = who.get(p["q"], {}); jobs = set(w.get("jobs", ())); other = w.get("name") and latin(w["name"]) and not any(similar(w["name"], n) for n in p["weight"])
        return 4 * any(jobs & DOES[r] for r in p["roles"]) + 2 * ("t" + (w.get("tmdb") or "?") in p["ids"]) + bool(p["sure"] & {"en", own}) + sum(bool(w.get(k)) for k in ("desc", "born", "photo")) / 2 - 3 * bool(other) - 5 * bool(re.fullmatch(r"1[0-8]\d\d|19[0-3]\d", w.get("born", "")))
    def pair(): return next(((a, b) for i, a in enumerate(people) for b in people[i + 1:] if (called[id(a)] & called[id(b)] or entry(a) and entry(a) == entry(b) and any(spelt(m, n) for m in a["weight"] for n in b["weight"])) and not (numbers(a) and numbers(b) and numbers(a) != numbers(b))), None)
    while two := pair():   # Two different numbers in the film catalogue do mean two people.
        b, a = sorted(two, key=lambda p: (bool(p["ids"]), fit(p), -min(r["at"] for r in p["roles"].values())[0]))
        if a["q"] and b["q"] and a["q"] != b["q"]:
            TWIN.append((a["q"], b["q"], next(iter(a["weight"])), fit(a), fit(b))); b["ids"] -= {b["q"], "t" + (who.get(b["q"], {}).get("tmdb") or "")}; b["names"] = [n for n in b["names"] if n in b["weight"]]
        blend(b, a); called[id(a)] |= called[id(b)]; people = [p for p in people if p is not b]
    return people
TWIN = []

LOOSE = [(r"[aeiou]*y[aeiou]*(?=\b)", "i"), (r"w", "v"), (r"([bcdgjkpst])h", r"\1"), (r"aa|a", "a"), (r"ee|ea|i|y|e", "i"), (r"oo|ou|u|o", "u"), (r"ck|q|c", "k"), (r"z|j", "j"), (r"ph", "f"), (r"([a-z])\1+", r"\1")]
@functools.lru_cache(None)
def loose(s):
    """The same for "Prakash Belawadi" and "Prakash Belavadi": many Indian names are written several ways in Latin letters."""
    out = []
    for w in words(s):
        for a, b in LOOSE: w = re.sub(a, b, w)
        out.append(w)
    return " ".join(sorted(out))

INDIAN = set("Hindi Tamil Telugu Kannada Malayalam Marathi Gujarati Bengali Odia Punjabi Tulu Bhojpuri Assamese Urdu Nepali Konkani Haryanvi Rajasthani Sinhala Dhivehi Maithili Kodava Beary Sanskrit Chhattisgarhi Garhwali Manipuri Meitei Santali Awadhi Magahi Nagpuri Banjara Lambadi".split())
def turned(x):
    """Family name first or last? That varies for Indian and East Asian names. "Travis Scott" and "Scott Travis" are two people."""
    return bool(x["langs"]) and "English" not in x["langs"]
def overlap(a, b):
    """How well two sets of films fit one person: languages count more than countries, sharing colleagues counts most."""
    return 2 * bool(a["langs"] & b["langs"]) + bool(a["lands"] & b["lands"]) + 4 * bool(a["mates"] & b["mates"])
def fits(name, a, b):
    """May these two, who share a name and nothing else that identifies them, be one person?"""
    score = overlap(a, b)
    short = len(words(name)) < 2 or len(flat(name)) < 7; side = (a["screen"] and b["screen"]) or (a["crew"] and b["crew"])
    # A single name such as "Rekha" belongs to many people, so it needs the same language and the same kind of work.
    return score >= 2 and side if short else score >= 1 and (score >= 2 or side)

TWICE = []   # For a look at who was joined that way.
def match(films, entries, who, hide=None):
    """Put the people of all films together. Returns the persons, and for each film its people as (person, roles)."""
    S = Sets(); local = {}; about = {f["slug"]: f for f in films}
    for slug, e in entries.items():
        local[slug] = inside(e, who, (article(about[slug]) or ("",))[0])
        for p in local[slug]:
            p["mb"] = {i for i in p["ids"] if i[0] == "m"}; p["ids"] -= p["mb"]; ids = sorted(p["ids"])
            for i in ids[1:]: S.join(ids[0], i)
    for a, *more in FIX["one_person"]:
        for b in more: S.join(a, b)
    claim = collections.defaultdict(list); called = collections.defaultdict(collections.Counter)   # Wikidata knows some catalogue numbers itself. If two people claim one, the better name wins.
    for q, p in who.items():
        if p.get("tmdb") and SAME.get(q, q) not in claim[p["tmdb"]]: claim[p["tmdb"]].append(SAME.get(q, q))
    for people in local.values():
        for p in people:
            for i in p["ids"]:
                if i[0] == "t": called[i[1:]].update(p["weight"])
    for t, qs in claim.items(): S.join(next((q for q in qs if len(qs) > 1 and any(similar(who[q]["name"], n) for n in called[t])), qs[0]), "t" + t)
    # A catalogue number that ended up with two Wikidata entries is a mix-up somewhere: such groups are taken apart, entry by entry.
    entry = collections.defaultdict(set)
    for i in list(S.up):
        if i[0] == "Q" and i not in SAME and who.get(i, {}).get("name"): entry[S.top(i)].add(i)
    mixed = {t for t, q in entry.items() if len(q) > 1}
    home = lambda ids: next((i for i in sorted(ids) if i[0] == "Q"), sorted(ids)[0]) if S.top(next(iter(ids))) in mixed else S.top(next(iter(ids)))
    persons = {}; cast = {}; bare = []
    def person(k): return persons.setdefault(k, dict(names=collections.Counter(), said=collections.Counter(), ids=set(), langs=set(), lands=set(), mates=set(), mb=set(), screen=0, crew=0, films=[]))
    for slug, people in local.items():
        f = about[slug]; crew = {flat(n) for p in people for n in p["names"][:1] if {"director", "writer", "music"} & set(p["roles"])}; cast[slug] = []
        for p in people:
            hidden = hide and (slug, p["names"][0]) in hide; k = home(p["ids"]) if p["ids"] and not hidden else f"{slug}|{p['names'][0]}"; x = person(k); x["ids"] |= set() if hidden else p["ids"]; x["mb"] |= p["mb"]
            for t in ("names", "said"): x[t].update(p["weight" if t == "names" else t])
            x["langs"] |= set(f["langs"]); x["lands"] |= set(f["countries"]); x["mates"] |= crew - {flat(n) for n in p["names"]}; x["screen"] += "cast" in p["roles"]; x["crew"] += bool(set(p["roles"]) - {"cast"}); x["films"].append((slug, p)); cast[slug].append((k, p["roles"]))
            if not p["ids"] or hidden: bare.append(k)
    # Names without any number: first to a person who has one, then to each other. Two that both fit means nobody can tell, so neither is taken.
    def used(x):
        """The names to look for. Somebody mostly called "Rajesh Bala" is not found under "Rajesh", which is anybody."""
        top = x["names"].most_common(1)[0][0]; return [n for n in x["names"] if n == top or len(words(n)) > 1 or len(words(top)) < 2]
    by = collections.defaultdict(list)
    for k, x in persons.items():
        for t in ({key(n) for n in used(x)} if turned(x) else set()) | {flat(n) for n in used(x)}: by[t].append(k)
    move = {}; dup = 0
    def end(k):
        while k in move: k = move[k]
        return k
    def absorb(k, into):
        a, b = persons[k], persons[into]; move[k] = into
        for t in ("names", "said"): b[t].update(a[t])
        for t in ("ids", "langs", "lands", "mates", "mb"): b[t] |= a[t]
        b["screen"] += a["screen"]; b["crew"] += a["crew"]; b["films"] += a["films"]
    known = lambda k: bool(persons[k]["ids"])
    page = collections.defaultdict(list)   # One page on moviebuff.com is one person: wherever other sources number people as well, they agree.
    for k, x in persons.items():
        for m in x["mb"]: page[m].append(k)
    for stage in ("page", "numbered", "bare", "spelling"):
        if stage == "spelling":
            by = collections.defaultdict(list)
            for k, x in persons.items():
                if k not in move and x["langs"] & INDIAN:
                    for t in {loose(n) for n in x["names"] if latin(n) and len(words(n)) > 1 and len(flat(n)) > 8}: by[t].append(k)
        for k in bare:
            if k in move: continue
            x = persons[k]; name = x["names"].most_common(1)[0][0]; mine = {s for s, _ in x["films"]}
            keys = {loose(n) for n in x["names"]} if stage == "spelling" else ({key(n) for n in used(x)} if turned(x) else set()) | {flat(n) for n in used(x)}
            near = {end(o) for t in (x["mb"] if stage == "page" else keys) for o in (page if stage == "page" else by).get(t, [])} - {k}
            near = [o for o in near if (known(o) if stage == "numbered" else True) and not mine & {s for s, _ in persons[o]["films"]}]; near = stage == "page" and [o for o in near if known(o)] or near
            near = [o for o in near if stage == "page" or fits(name, x, persons[o]) and (stage != "spelling" or overlap(x, persons[o]) >= 2)]
            if len(near) > 1:
                best = sorted(near, key=lambda o: -overlap(x, persons[o])); near = best[:1] if overlap(x, persons[best[0]]) > overlap(x, persons[best[1]]) or not any(map(known, near)) else []; dup += not near
            if near: absorb(k, near[0])
    # Wikidata numbers somebody but does not know their catalogue number, and the catalogue has exactly one person of that full name, language and kind of work: one person.
    full = collections.defaultdict(list); kinds = lambda x: {i[0] for i in x["ids"]}; fam = lambda x: {s for s in ("screen", "crew") if x[s]}
    for k, x in persons.items():
        if k not in move and x["ids"]: full[flat(x["names"].most_common(1)[0][0])].append(k)
    for n, ks in full.items():
        if len(ks) != 2 or len(n) < 9: continue
        a, b = sorted(ks, key=lambda k: "Q" not in kinds(persons[k])); x, y = persons[a], persons[b]
        if kinds(x) == {"Q"} and kinds(y) == {"t"} and len(words(y["names"].most_common(1)[0][0])) > 1 and x["langs"] & y["langs"] and fam(x) & fam(y) and not {s for s, _ in x["films"]} & {s for s, _ in y["films"]} and not any(who.get(q, {}).get("tmdb") or who.get(q, {}).get("jobs") and not set(who[q]["jobs"]) & set().union(*DOES.values()) for q in x["ids"]): absorb(b, a); TWICE.append((x["names"].most_common(1)[0][0], sorted(x["ids"]), sorted({s for s, _ in x["films"]})))
    for slug in cast: cast[slug] = [(end(k), r) for k, r in cast[slug]]
    return {k: x for k, x in persons.items() if k not in move}, cast, dict(mixed=len(mixed), unclear=dup, joined=len(move))

def label(x, who):
    """One name per person: the title of their English article, else the name the credits use most. Wikidata's own is often the long legal one: it has "Indukuri Sunil Varma" where every film says "Sunil"."""
    said = [n for n, _ in x["said"].most_common() if latin(n)]; much = collections.Counter()
    for n in said: much[flat(n)] += x["said"][n]
    top = next((m for m in said if flat(m) == much.most_common(1)[0][0]), "")
    def sound(s): return re.sub(r"ou|oo|oh(?![aeiou])", "o", flat(s).replace("uu", "u")) if "Japan" in x["lands"] else flat(s)   # Miō and Miou are one name.
    for q in sorted(i for i in x["ids"] if i[0] == "Q"):
        n = re.sub(r"\s*\([^)]*\)$", "", tidy(who.get(q, {}).get("name", "")))
        n = SPELT.get(n) or n; n = " ".join(w[:1].upper() + w[1:] for w in n.split()) if " " in n and n == n.lower() else n
        if not isinstance(n, str) or not latin(n): continue
        if not said or sound(n) == sound(top): return n
        if TITLE[q]:
            own = tidy(TITLE[q].most_common(1)[0][0]); own = SPELT.get(own) or own
            if isinstance(own, str) and latin(own) and any(spelt(own, m) for m in said): return n if flat(own) == flat(n) else own
        if any(spelt(n, m) for m in said) and (much[flat(top)] < 4 + much[flat(n)] or 3 * much[flat(n)] > much[flat(top)] or re.fullmatch(re.escape(n) + r" [A-Z]\w+-\w+", top)): return n   # 4: two sources or two films. The catalogue calls Sammo Hung "Sammo Hung Kam-bo".
        return top
    n = [n for n, _ in sorted(x["names"].items(), key=lambda a: (-a[1], -len(plain(a[0]).split()), a[0]))]; n = [m for m in n if latin(m)] or n
    return n[0]
def about(q, w):
    """Wikidata's line about a person, such as "Indian actor", without dates. Nothing about crimes, and nobody described only as somebody's relative: that is no way to introduce a person."""
    if q in FIX["about"]: return FIX["about"][q]
    s = re.sub(r"[\u2010-\u2015]", "-", w.get("desc", ""))
    if re.search(r"convict|murder|perpetrat|impostor|killer|criminal|victim|falsely|\b(?:wife|husband|spouse|son|daughter|brother|sister|child|widow)\b (?:and \w+ )?of\b|peerage|graduate of", s, re.I): return ""
    for a, b in PLAINER: s = re.sub(a, b, s, flags=re.I)
    s = re.sub(r"(?<=\s)(?:%s)\b" % "|".join(JOB), lambda m: m[0].lower(), re.sub(r"\s+", " ", s)).strip(" .,;*"); s = PROPER.sub(lambda m: m[0].capitalize(), s); return "" if s[:1] == "(" or not re.search(r"[A-Za-z]{3}", s) else s[:1].upper() + s[1:]
def born(w):
    """The year. 1900 and 1901 are left out unless Wikidata's line about the person has them too: they mostly stand for "some time in the 20th century"."""
    y = w.get("born", ""); return y if re.fullmatch(r"1[789]\d\d|20[012]\d", y) and (y not in ("1900", "1901") or y in w.get("desc", "")) else ""
PLAINER = [(r"\s*\((?:[^()]*\d[^()]*|entertainment)\)|,? ORC[Ii]D.*$|,?\s*(?<!-)\b[Bb]orn\b[^,]*\d.*$|,\s*\*?\d{4}$|\s(?:January|February|March|April|May|June|July|August|September|October|November|December) \d+\w*$", ""), (r"\s*\([^)]*$", ""), (r"actrees", "actress"), (r"\bMalaisian\b", "Malaysian"), (r"\bFilipinian\b", "Filipino"), (r"\b[Ss]eiy[uū]{1,2}\b", "voice actor"), (r"\b[Oo]warai (?:tarento|talent|geinin)\b", "comedian"), (r"\b[Tt]arento\b", "TV personality"), (r"\bTonmeister\b", "sound engineer"), (r"\bFlimmaker\b", "filmmaker"), (r"\bA person related to the movie industry\b", "")]
PROPER = re.compile(r"\b(?:(?:north|south)(?= (?:indian|korean|african|american))|indian|american|african|british|english|scottish|irish|welsh|french|german|spanish|catalan|italian|korean|japanese|chinese|canadian|australian|mexican|brazilian|dutch|swedish|norwegian|danish|finnish|polish|czech|russian|ukrainian|turkish|egyptian|filipino|indonesian|vietnamese|thai|tamil|telugu|malayalam|kannada|hindi|bengali|bangladeshi|marathi|punjabi|gujarati|odia|bhojpuri|assamese|tulu|pakistani|nepali|nepalese|sri lankan|bollywood|tollywood|mollywood|sandalwood|hollywood)\b")
JOB = "Film Television TV Actor Actress Actors Director Directors Producer Screenwriter Writer Composer Singer Musician Music Model Dancer Comedian Filmmaker Playback Politician Journalist Editor Theatre Stage Voice Child Personality Host Presenter Artist Choreographer".split()
def slug(s): return re.sub(r"[^a-z0-9]+", "-", plain(s).replace("'", "")).strip("-")
JOBS = dict(cast="Actor", director="Director", writer="Screenplay", story="Story", music="Music")

def finish(films, persons, cast, who):
    """What the site and the database need: for each film its people in order, for each person a name, an address and their films."""
    at = {f["slug"]: n for n, f in enumerate(films)}; name = {k: label(x, who) for k, x in persons.items()}; taken = collections.Counter(); addr = {}
    for k in sorted(persons, key=lambda k: (-len(persons[k]["films"]), not any(i[0] == "Q" for i in persons[k]["ids"]), min(at[s] for s, _ in persons[k]["films"]), k)):
        b = slug(name[k]) or "person"; taken[b] += 1; addr[k] = b if taken[b] == 1 else f"{b}-{taken[b]}"
    out = {}
    for s, people in cast.items():
        d = {}
        for role in ROLES:
            seen = set(); d[role] = []
            for k, r in sorted((x for x in people if role in x[1]), key=lambda x: x[1][role]["at"]):
                if k not in seen: seen.add(k); d[role].append([addr[k], r[role]["char"], sorted(set(r[role]["src"]))])
        # The film catalogue's plain writer list may hold the author of the book, so it counts only when nobody names the screenwriter.
        firm = [w for w in d["writer"] if w[2] != ["imdb"]]; d["as"] = "Screenplay" if firm else "Writer" if d["writer"] else "Story" if d["story"] else ""; d["writer"] = firm or d["writer"]
        out[s] = {k: [w[:2] if k == "cast" else w[0] for w in v] if k in ROLES else v for k, v in d.items() if v}
    who_is = {}
    for k, x in persons.items():
        q = min((i for i in x["ids"] if i[0] == "Q"), key=lambda i: int(i[1:]), default=""); w = who.get(q, {})
        who_is[addr[k]] = dict(name=name[k], also=sorted({n for n in x["names"] if n != name[k] and flat(n) != flat(name[k])})[:8], wikidata=q, tmdb=min((int(i[1:]) for i in x["ids"] if i[0] == "t"), default=0), about=about(q, w), photo=w.get("photo", ""), born=born(w), jobs=w.get("jobs", []), films=[])
    for s in sorted(out, key=at.get):
        for role in ROLES:
            for w in out[s].get(role, []): who_is[w[0] if role == "cast" else w]["films"].append([s, role, w[1] if role == "cast" else ""])
    return out, {k: v for k, v in who_is.items() if v["films"]}

def wanted_photos():
    d = json.loads((ROOT / "data" / "credits.json").read_text(encoding="utf8")); return [p["photo"] for p in sorted(d["people"].values(), key=lambda p: -len(p["films"])) if p["photo"]]

if __name__ == "__main__":
    films, entries, who = gather(); persons, cast, info = match(films, entries, who); credits, people = finish(films, persons, cast, who)
    (ROOT / "data" / "credits.json").write_text(json.dumps(dict(films=credits, people=people), ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    n = len(films); have = lambda *r: sum(any(x.get(k) for k in r) for x in credits.values())
    print(f"{n} films: cast {have('cast')}, director {have('director')}, screenplay or story {have('writer', 'story')}, music {have('music')}, all four {sum(bool(x.get('cast') and x.get('director') and (x.get('writer') or x.get('story')) and x.get('music')) for x in credits.values())}")
    print(f"{len(people)} people, {sum(len({f[0] for f in p['films']}) > 1 for p in people.values())} with several films, {sum(bool(p['wikidata']) for p in people.values())} in Wikidata, {sum(bool(p['photo']) for p in people.values())} with a photo;", info)
