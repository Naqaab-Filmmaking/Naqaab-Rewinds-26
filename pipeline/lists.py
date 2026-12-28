"""Read the saved Wikipedia list pages into plain rows."""
import sys, site; sys.path.append(site.getusersitepackages())
import re,json,pathlib,collections,urllib.parse
from bs4 import BeautifulSoup, NavigableString
M="JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split()
def tidy(s): return re.sub(r"\s+"," ",re.sub(r"\[\s*(?:citation needed|[^\]]{1,6})\s*\]","",s)).strip()
def txt(c): return tidy(c.get_text(" ",strip=True))
def names(c):
    """Text of a cell that lists several people or countries, with a comma wherever the page starts a new line."""
    s=tidy(" ".join(str(e) if isinstance(e,NavigableString) else ", " if e.name in ("br","li") else "" for e in c.descendants))
    return re.sub(r"(?:\s*,)+\s*",", ",s).strip(" ,")
def grid(tb):
    rows=[r for r in tb.find_all("tr") if r.find_parent("table") is tb]; g=[{} for _ in rows]
    for i,r in enumerate(rows):
        x=0
        for c in r.find_all(["td","th"],recursive=False):
            while x in g[i]: x+=1
            def sp(k):
                m=re.match(r"\d+",c.get(k,"1")); return max(1,int(m[0])) if m else 1
            for dy in range(sp("rowspan")):
                if i+dy<len(rows):
                    for dx in range(sp("colspan")): g[i+dy][x+dx]=c
            x+=sp("colspan")
    return g
ROLE = {"director": "director", "directors": "director", "co-director": "director", "co-directors": "director", "screenplay": "writer", "screenwriter": "writer", "screenwriters": "writer", "writer": "writer", "writers": "writer", "written by": "writer", "script": "writer", "music": "music", "composer": "music", "cast": "cast", "starring": "cast", "stars": "cast", "voices": "cast", "voice cast": "cast", "narrator": "cast", "producer": "", "story": "story", "producers": ""}
LINK = re.compile("\ue000(\\d+)\ue001")
def credits(c, role):
    """Everybody named in a cell, as (role, name, link). Some pages keep one kind of people to a cell, others write "Jane Doe (director/screenplay); John Roe, Mary Major" or "Director: Jane Doe Cast: John Roe"."""
    links = []; out = []
    def walk(e):
        if isinstance(e, NavigableString): return str(e)
        if e.name in ("style", "script", "sup"): return ""
        inner = "".join(map(walk, e.children))
        if e.name in ("br", "li", "p", "div"): return "\n" + inner + ("\n" if e.name != "br" else "")
        if e.name == "a":
            h = e.get("href", ""); m = re.match(r"(?:https:)?//([\w-]+)\.wikipedia\.org/wiki/([^#?]+)", h); w = re.match(r"/wiki/([^#?:]+)$", h)
            # A red link followed by [es] leads to the person's article in another language.
            if m: links.append(f"{m[1]}:" + urllib.parse.unquote(m[2]).replace("_", " ")); return f"\ue000{len(links) - 1}\ue001"
            if w: links.append("en:" + urllib.parse.unquote(w[1]).replace("_", " ")); return inner + f"\ue000{len(links) - 1}\ue001"
        return inner
    t = re.sub(r"[ \t\xa0]+", " ", re.sub(r"\[\s*(\ue000\d+\ue001)\s*\]", r"\1", walk(c))); t = re.sub(r"\[[^\]]{0,24}\]", "", t)
    t = re.sub(r"(?i)\s*\b(co-directors?|directors?|screenwriters?|screenplay|writers?|script|music|composer|cast|starring|voice cast|producers?|story)\s*:", lambda m: "\n\ue002" + m[1].lower() + "\ue003", t); now = role
    for part in re.split(r"[;\n]", t):
        if m := re.match(r"\s*\ue002([^\ue003]+)\ue003", part): now = ROLE.get(m[1], ""); part = part[m.end():]
        group = []; 
        for x in re.split(r",(?![^()]*\))|\s&\s|\s/\s|\band\b(?=\s+[A-Z\ue000])", part):
            l = LINK.findall(x); x = LINK.sub("", x); note = re.search(r"\(([^)]*)\)?", x); n = re.sub(r"\s*\([^)]*\)?", "", x).strip(" \n\t.,:*\"'"); group.append([n, links[int(l[0])] if l else "", note[1].lower() if note else ""])
        # In "Ann Lee, Bo Diaz (directors); ..." the note speaks for everybody before it.
        for i, (n, l, note) in enumerate(group):
            later = next((g[2] for g in group[i:] if g[2]), ""); jobs = [ROLE[j] for j in re.split(r"\s*(?:/|,|&|\band\b)\s*", note or later) if j in ROLE]
            if 1 < len(n) < 60 and not re.fullmatch(r"(?i)tba|tbd|n/?a|various|newcomers?|et al|others|unknown|none|directors?|cast|\W+|\d+", n):
                for j in jobs or [now]:
                    if j and (j, n, l) not in out: out.append((j, n, l))
    return out
def month(s):
    s=re.sub(r"[^A-Z]","",s.upper())
    for i,m in enumerate(M):
        if s.startswith(m): return i+1
    for i,m in enumerate(M):
        if len(s)>=3 and s[:3]==m[:3]: return i+1
def read(folder):
    out=[]; odd=collections.defaultdict(list); cnt={}
    for f in sorted(pathlib.Path(folder).glob("*.html")):
        s=BeautifulSoup(f.read_text(encoding="utf8"),"html.parser")
        cited={li.get("id"):[a["href"] for a in li.select("a.external[href]")] for li in s.select("ol.references li[id]")}
        for t in s.select("sup.reference"):   # Which sources a row cites, kept on the row before the footnote marks go.
            tr=t.find_parent("tr"); a=t.find("a",href=True)
            if tr is not None and a: tr["data-refs"]=(tr.get("data-refs","")+" "+" ".join(cited.get(a["href"].split("#")[-1],[]))).strip()
        for t in s.select("style,script,sup.reference"): t.decompose()
        n0=len(out); nd=0
        for tb in s.select("table.wikitable"):
            g=grid(tb)
            if not g or not g[0]: continue
            H={x:txt(c).lower() for x,c in g[0].items()}; v=list(H.values())
            if any(h.startswith(("rank","no.","adaptation")) for h in v): continue
            head=tb.find_previous(["h2","h3"])   # The Maldivian page lists series and short films too, each under its own heading.
            if head and re.search(r"television|series|short films?\b",txt(head),re.I): continue
            tc=[x for x,h in H.items() if h.startswith(("title","english title","name")) or h=="film"]
            if not tc: continue
            dc=[x for x,h in H.items() if h.startswith(("opening","release"))]
            dr=[x for x,h in H.items() if h.startswith("director")]
            cr=[x for x,h in H.items() if h.startswith("cast") and "crew" in h]; ca=[x for x,h in H.items() if h.startswith("cast")]
            co=[x for x,h in H.items() if h=="country"]
            nc=[x for x,h in H.items() if h.startswith("native")]
            for r in g[1:]:
                if tc[0] not in r: continue
                c=r[tc[0]]; t=txt(c); native=txt(r[nc[0]]) if nc and nc[0] in r else ""
                if (br:=c.find("br")) and not native:   # The animation list puts the original title on a second line.
                    parts=[[],[]]; now=0
                    for e in c.descendants:
                        if e is br: now=1
                        elif isinstance(e,NavigableString): parts[now].append(str(e))
                    one,two=(tidy(" ".join(p)) for p in parts)
                    if one and two: t,native=one,two
                if not t or t.lower() in v or all(r.get(x) is c for x in H): continue
                date=""
                if dc:
                    p=[txt(r[x]) for x in dict.fromkeys(dc) if x in r]
                    j=" ".join(dict.fromkeys(p)); mo=next((month(q) for q in p if month(q)),None)
                    if not mo:
                        m=re.search("|".join(M),j.upper()); mo=M.index(m[0])+1 if m else None
                    y=re.search(r"20\d\d",j); d=re.search(r"\b(\d{1,2})\b",re.sub(r"20\d\d","",j))
                    if mo: date=f"{y[0] if y else 2026}-{mo:02d}"+(f"-{int(d[1]):02d}" if d else "")
                    else: nd+=1; odd[f.stem].append((t[:40],j[:40]))
                dn=names(r[dr[0]]) if dr and dr[0] in r else ""
                if not dn and cr and cr[0] in r:
                    q=re.match(r"\s*(?:Directors?\s*:\s*([^;:]+?)(?=\s*(?:Cast|Screenplay|Writer)|;|$)|([^;()]+?)\s*\((?:co-)?director)",txt(r[cr[0]]),re.I)
                    if q: dn=(q[1] or q[2]).strip()
                a=c.find("a",href=re.compile("^/wiki/")); tr=c.find_parent("tr")
                who=(credits(r[dr[0]],"director") if dr and dr[0] in r else [])+(credits(r[ca[0]],"cast") if ca and ca[0] in r and r[ca[0]] is not c else [])
                out.append(dict(native=native,title=t,date=date,director=dn,country=names(r[co[0]]) if co and co[0] in r else "",src=f.stem,link=a["href"] if a else "",people=who,refs=tr.get("data-refs","").split()))
    return out
