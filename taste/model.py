"""Works out each film's characteristics, places all films in one space where near means alike, and groups them.

Reads data/cache (report.json, texts.json, plots.json), data/credits.json and by-hand/synopses.json, writes
    data/taste.json     per film: themes, moods, group, the films most like it and why. build.py puts it in the database and on the site
    data/taste.npz      the coordinates of every film. A person's taste will be a point in the same space: the average of the films they like

A film's coordinates are seven blocks side by side (see weights.py). Each block has length 1, or 0 when nothing is known, times the root of its weight, so the product of two films' coordinates is their likeness, from 0 to 1."""
import collections, json, pathlib, re, site, sys, urllib.parse
sys.path[:0] = [str(pathlib.Path(__file__).parent)]; sys.path.append(site.getusersitepackages()); sys.stdout.reconfigure(encoding="utf8")
import numpy as np
from groups import GROUPS
from sense import meanings
from traits import DULL, FEEL, FITS, IN_CATS, IN_TEXT, LABEL, MOODS, TELLING, THEMES
from weights import WEIGHTS
DATA = pathlib.Path(__file__).resolve().parent.parent / "data"; load = lambda n: json.loads((DATA / "cache" / n).read_text(encoding="utf8")) if (DATA / "cache" / n).exists() else {}
KEYS = list(THEMES); GENRE_THEME = {"Romance": "love", "Sport": "sport", "Music": "music", "War": "war", "Superhero": "heroes", "Biography": "true", "Religion": "faith"}
REGION = {"South Asia": "Hindi Tamil Telugu Malayalam Kannada Bengali Marathi Gujarati Punjabi Odia Assamese Urdu Tulu Nepali Sinhala Rajasthani Kokborok Konyak Dhivehi", "East Asia": "Japanese Korean Mandarin Cantonese Chinese Hokkien Teochew Tibetan Mongolian Sichuanese", "Southeast Asia": "Indonesian Malay Filipino Tagalog Thai Vietnamese Burmese Khmer Cebuano Balinese Isan Singlish",
    "Nordic": "Swedish Norwegian Danish Finnish Icelandic", "Iberia and Latin America": "Spanish Portuguese Catalan Basque Galician Quechua", "Middle East and North Africa": "Arabic Persian Turkish Hebrew Kurdish Armenian Azerbaijani Dari Pashto", "Eastern Europe": "Russian Ukrainian Polish Czech Slovak Hungarian Romanian Bulgarian Serbian Croatian Bosnian Slovene Lithuanian Latvian Estonian Georgian Belarusian Macedonian Albanian Greek", "Western Europe": "French German Italian Dutch Luxembourgish"}
REGION = {l: r for r, x in REGION.items() for l in x.split()}

def read():
    films = json.loads((DATA / "cache" / "report.json").read_text(encoding="utf8")); texts, plots = load("texts.json"), load("plots.json"); cats = {f["title"]: f["cats"] for f in load("category.json") or []} | {v["title"]: v["cats"] for v in (load("linked.json") or {}).values() if v}
    own = json.loads((DATA.parent / "by-hand" / "synopses.json").read_text(encoding="utf8")); made = json.loads((DATA / "credits.json").read_text(encoding="utf8"))
    for f in films:
        a = urllib.parse.unquote(f["wiki"].split("/wiki/", 1)[1]).replace("_", " ") if "//en.wikipedia.org/wiki/" in f["wiki"] else ""; t, p = texts.get(f["imdb"], {}), plots.get(a, {})
        # Our own text comes first, as on the site. A line that only gives facts says nothing about the story: left in, all films without one would look alike.
        x, c = own.get(f["slug"], {}), made["films"].get(f["slug"], {}); f["synopsis"] = x["text"] if x and not x.get("facts") else "" if x else t.get("text", "")
        f["lead"], f["plot"] = p.get("lead", ""), p.get("plot", ""); f["cast"], f["writer"], f["by"] = [a for a, _ in c.get("cast", [])], c.get("writer", []) or c.get("story", []), {a: made["people"][a]["name"] for a in c.get("director", [])}   # Addresses of people, so that two spellings are one person.
        f["short"], f["genre"] = "Short film" in f["genre"], [g for g in f["genre"] if g != "Short film"]   # Its length is a form, not a genre: a short horror film is close to other horror films first.
        f["cats"] = [c for c in dict.fromkeys(cats.get(a, []) + p.get("cats", [])) if not DULL.search(c)]
    return films

# "Miranda Priestly" has nothing to do with priests: a capital letter after a capitalised first name is a surname, except in a few set phrases.
SURNAME = re.compile(r"\b(?!(?:The|When|After|Before|While|His|Her|Their|This|With|From|Two|Three|Young|Old|New)\b)([A-Z][a-zà-ÿ]{2,}) (?!(?:Wars?|Christmas|Minister|President|Inspector|Detective|King|Queen|Prince|Princess|Intelligence|Church|Temple|Police|Army|Games|Cup|League|Festival)\b)[A-Z][a-zà-ÿ]+")
def themes(f, use_cats=True):
    """How strongly a film shows each theme, from 0 to 1. A category was chosen by a person, so it settles the matter; a word in a text is only a hint."""
    out = {}
    for k in KEYS:
        s = 0; hits = lambda t: {m.group().lower()[:6] for m in IN_TEXT[k].finditer(SURNAME.sub(r"\1", t))}
        if f["synopsis"] and (h := hits(f["synopsis"])): s = max(s, min(.9, .45 + .2 * len(h)))
        if f["plot"]: n = len(IN_TEXT[k].findall(SURNAME.sub(r"\1", f["plot"]))); s = max(s, 0 if n < 2 else min(.75, .15 + .12 * n * 900 / max(900, len(f["plot"]))))
        if not f["synopsis"] and hits(f["lead"]): s = max(s, .45)
        if hits(f["title"]): s = max(s, .4)
        if f["genre"] and k in FITS and not FITS[k] & set(f["genre"]): s *= .5
        if use_cats and any(IN_CATS[k].search(c) for c in f["cats"]): s = 1
        if s: out[k] = s
    for g in f["genre"]:
        if g in GENRE_THEME: out[GENRE_THEME[g]] = max(out.get(GENRE_THEME[g], 0), .8)
    return out

def moods(f, th):
    text = f["synopsis"] or f["lead"]; push = [np.array(FEEL[g]) for g in f["genre"] if g in FEEL] + [np.array(FEEL[k]) * s * .6 for k, s in th.items() if k in FEEL and s > .4] + [np.array(v) * .7 for p, v in TELLING if p.search(text)]
    return np.tanh(np.sum(push, 0) / max(1, len(push)) ** .5) if push else np.zeros(len(MOODS))

def form(f):
    c = " ".join(f["cats"]); g = set(f["genre"]); out = []
    if "Documentary" in g: out.append("concert" if re.search(r"concert|live in|on tour|the tour", f["title"] + " " + f["synopsis"][:300], re.I) else "documentary")
    if "Animation" in g: out.append("animation")
    if "Family" in g or re.search(r"children's", c): out.append("children")
    if f["short"]: out.append("short")
    return out or (["story"] if g or f["synopsis"] or f["plot"] else [])

def rows(items, idf=True):
    """A list of {name: strength} as a matrix with rows of length 1. Names that few films share count for more."""
    names = sorted({k for d in items for k in d}); at = {k: i for i, k in enumerate(names)}; M = np.zeros((len(items), len(names)), np.float32)
    for i, d in enumerate(items):
        for k, v in d.items(): M[i, at[k]] = v
    if idf: M *= np.log(1 + len(items) / (1 + (M > 0).sum(0)))
    return unit(M), names
def unit(M): n = np.linalg.norm(M, axis=1, keepdims=True); return np.divide(M, n, out=np.zeros_like(M), where=n > 0)

WORDS = {}
def wording(films, size=120):
    """The synopses squeezed into 120 numbers, so that films told in related words land near each other. Names of people and places are left out: two heroes called Arjun do not make two films alike."""
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
    raw = [" ".join((f["synopsis"], f["lead"] if not f["synopsis"] else "", f["plot"][:2500])) for f in films]; low = collections.Counter(w for t in raw for w in set(re.findall(r"\b[a-z]{3,}\b", t))); up = collections.Counter(w.lower() for t in raw for w in set(re.findall(r"\b[A-Z][a-z]{2,}\b", t)))
    names = {w for w, n in up.items() if n > 2 * low[w]}; stop = list(ENGLISH_STOP_WORDS | names | set("film films movie movies directed director starring stars written produced released release story feature upcoming based production language indian american produced".split()))
    tf = TfidfVectorizer(stop_words=stop, min_df=4, max_df=.12, sublinear_tf=True, token_pattern=r"\b[a-zA-Z]{3,}\b"); X = tf.fit_transform(raw); WORDS["vocab"] = tf.vocabulary_; axes = TruncatedSVD(size, random_state=1); V = axes.fit_transform(X)
    V[np.asarray(X.getnnz(1)) < 4] = 0   # Two or three words say nothing reliable.
    WORDS.update(X=X, axes=axes.components_.T * axes.singular_values_)   # sense.py works out from these what a typed word means.
    return unit(V.astype(np.float32))

def blocks(films, use_cats=True):
    th = [themes(f, use_cats) for f in films]; mo = np.array([moods(f, t) for f, t in zip(films, th)], np.float32); culture, folk = [], []
    for f in films:
        c = {("l", l): 1. for l in f["langs"]} | {("c", x): .5 for x in f["countries"]}
        for l in f["langs"]: c["r", REGION.get(l, "English" if l == "English" else l)] = .8
        culture.append(c); folk.append({p: .4 for p in f["cast"][:5]} | {p: .5 for p in f["writer"][:3]} | {p: 1. for p in f["by"]})
    seen = collections.Counter(p for d in folk for p in d); folk = [{p: v for p, v in d.items() if seen[p] > 1} for d in folk]   # A name found once links nothing.
    G, gn = rows([{g: 1. for g in f["genre"]} for f in films]); T, tn = rows(th); C, _ = rows(culture, idf=False); P, _ = rows(folk); F, _ = rows([{x: 1. for x in form(f)} for f in films], idf=False)
    return dict(genre=G, themes=T, mood=unit(mo), words=wording(films), form=F, culture=C, people=P), dict(themes=th, moods=mo, genre_names=gn, theme_names=tn)
def fold(s): return re.sub(r"\W+", "", s.lower())
def place(B, weights=WEIGHTS):
    total = sum(weights.values()); return np.hstack([B[k] * (weights[k] / total) ** .5 for k in weights if weights[k]])

def nearest(X, films, n=12):
    """The n films most like each film. At equal likeness a film with a poster comes first, and one series fills at most three places."""
    S = X @ X.T; np.fill_diagonal(S, -1); bonus = np.array([.012 * bool(f["poster"]) + .012 * min(1, f["known"] / 60) for f in films], np.float32); order = np.argsort(-(S + bonus), axis=1)[:, :n * 4]
    stem = [fold(re.split(r"[:(]| - |\d", f["title"], maxsplit=1)[0]) or fold(f["title"]) for f in films]; out = []
    for i, row in enumerate(order):
        used, pick = collections.Counter(), []
        for j in row:
            if S[i, j] < .3 or len(pick) == n: break
            if used[stem[j]] < 3 and stem[j]: used[stem[j]] += 1; pick.append((int(j), float(S[i, j])))
        out.append(pick)
    return out, S
def because(i, j, films, B, info):
    """The likeness of two films in words, strongest first."""
    a, b = films[i], films[j]; out = []; d = [n for p, n in a["by"].items() if p in b["by"]]
    if d: out.append((9, "Director " + d[0]))
    w = WEIGHTS["themes"] * B["themes"][i] * B["themes"][j]; out += [(float(w[k]), LABEL[info["theme_names"][k]]) for k in np.argsort(-w)[:4] if w[k] > .4]
    w = WEIGHTS["genre"] * B["genre"][i] * B["genre"][j]; out += [(float(w[k]), info["genre_names"][k]) for k in np.argsort(-w)[:3] if w[k] > .4]
    seen, r = set(), []
    for _, x in sorted(out, reverse=True):
        if x.lower() not in seen and not (x == "Love story" and "romance" in seen or x == "Romance" and "love story" in seen): seen.add(x.lower()); r.append(x)
    return r[:3] or ["Similar story"]   # Alike in the words that tell the story, not in any one theme.

GROUPING = {"genre": 30, "themes": 34, "mood": 12, "words": 10, "form": 14}   # Language and people say little about what kind of film it is, so they play no part here.
def gather(films, B, info, rounds=8):
    """Every film's place among the groups. The anchors hold the groups where their names say; the films pull them into shape."""
    total = sum(GROUPING.values()); idf = {k: np.log(1 + len(films) / (1 + (B[k] > 0).sum(0))) for k in ("genre", "themes")}; A = []
    form_names = sorted({x for f in films for x in form(f)})
    for _, a in GROUPS.values():
        g = np.array([a.get(n, 0) for n in info["genre_names"]]) * idf["genre"]; t = np.array([a.get(n, 0) for n in info["theme_names"]]) * idf["themes"]; m = np.tanh(sum(np.array(FEEL.get(k, [0] * 5)) * v for k, v in a.items()) / 2); f = np.array([a.get(n, 0) for n in form_names])
        # Unlike a film, an anchor is mostly about genre or mostly about theme, so both share one length.
        n = np.hypot(np.linalg.norm(g), np.linalg.norm(t)) / 2 ** .5; A.append(np.hstack([g / n * (GROUPING["genre"] / total) ** .5, t / n * (GROUPING["themes"] / total) ** .5, unit(m[None])[0] * (GROUPING["mood"] / total) ** .5, np.zeros(B["words"].shape[1]), f / max(1, np.linalg.norm(f)) * (GROUPING["form"] / total) ** .5]))
    A = unit(np.array(A, np.float32)); X = place(B, GROUPING); size = np.linalg.norm(X, axis=1); told = np.array([bool(set(t) or set(f["genre"]) - {"Drama"}) for f, t in zip(films, info["themes"])]); known = (size > .5) & told; Z = unit(X); C = A
    for _ in range(rounds):
        fit = Z @ C.T; best = fit.argmax(1); C = unit(A + unit(np.array([Z[known & (best == g)].mean(0) if (known & (best == g)).any() else A[g] for g in range(len(A))])))
    fit = Z @ C.T; fit[~known] = 0; return fit, known, Z

def spread(Z, known, fit):
    """The space flattened to a sheet of paper, for the map: films that are alike stay close together."""
    from scipy.spatial import cKDTree
    from sklearn.manifold import TSNE
    own = fit[known].argmax(1); P = TSNE(2, perplexity=45, init="pca", metric="cosine", random_state=1, n_jobs=-1).fit_transform(np.hstack([Z[known], np.eye(fit.shape[1], dtype=np.float32)[own] * .42]))
    # A few films land far from their group and would stretch the map, so they are drawn in to its edge.
    for g in set(own.tolist()):
        I = np.where(own == g)[0]; c = np.median(P[I], 0); d = np.linalg.norm(P[I] - c, axis=1); r = np.percentile(d, 93) + 1e-6; P[I] = c + (P[I] - c) * np.where(d > r, r / np.maximum(d, 1e-6) * (1 + .12 * np.log(np.maximum(d, r) / r)), 1)[:, None]
    fit_in = lambda P: (P - P.min(0)) / (P.max(0) - P.min(0)); P = fit_in(P); room = .62 / len(P) ** .5
    # Films that would lie on top of each other push each other aside until every dot has a little room.
    for step in range(140):
        a, b = cKDTree(P).query_pairs(room, output_type="ndarray").T; d = P[a] - P[b]; n = np.linalg.norm(d, axis=1, keepdims=True); d = np.where(n > 1e-7, d / np.maximum(n, 1e-7), np.stack([np.cos(a * 2.4), np.sin(a * 2.4)], 1)) * (room - n) * .3
        np.add.at(P, a, d); np.add.at(P, b, -d)
    return fit_in(P)

if __name__ == "__main__":
    films = read(); B, info = blocks(films); X = place(B); near, _ = nearest(X, films); fit, known, Z = gather(films, B, info); names = list(GROUPS); out = {}; at = np.full((len(films), 2), -1.); at[known] = spread(Z, known, fit)
    for i, f in enumerate(films):
        g = np.argsort(-fit[i])[:2] if known[i] else []; g = [names[k] for n, k in enumerate(g) if not n or fit[i, k] > .9 * fit[i, g[0]]]
        out[f["slug"]] = dict(title=f["title"], themes={k: round(float(s), 2) for k, s in sorted(info["themes"][i].items(), key=lambda x: -x[1]) if s >= .4}, moods=[round(float(v), 2) for v in info["moods"][i]], groups=g, fit=round(float(fit[i].max()), 3), map=[round(float(v), 4) for v in at[i]] if known[i] else [],
            similar=[[films[j]["slug"], round(s, 3), because(i, j, films, B, info)] for j, s in near[i]])
    (DATA / "taste.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf8"); np.savez_compressed(DATA / "taste.npz", slugs=np.array([f["slug"] for f in films]), vectors=X.astype(np.float16))
    sense = meanings(films, B["words"], WORDS["X"], WORDS["vocab"], WORDS["axes"], info); (DATA / "sense.json").write_text(json.dumps(sense, ensure_ascii=False), encoding="utf8"); print("words with a meaning", len(sense), "| films per word", round(sum(map(len, sense.values())) / len(sense)))
    n = collections.Counter(v["groups"][0] for v in out.values() if v["groups"]); print("films", len(films), "| in a group", known.sum(), "| with matches", sum(bool(x) for x in near), "| groups", {GROUPS[k][0]: v for k, v in n.most_common()})
