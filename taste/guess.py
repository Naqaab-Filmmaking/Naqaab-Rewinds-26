"""Works out the starting numbers for "You probably watched these": how likely a film is to have been watched here, and which kinds of film it belongs to.

Reads data/taste.npz (the place of every film, see model.py), data/cache/report.json and data/cache/views.json (pipeline/views.py), writes data/guess.json. build.py puts that on the site as site/watch.js. Run it after new films or new view counts:  python taste/guess.py

    chance   From how often people in India read the film's Wikipedia article this year. This is a stated guess, not a count of tickets: the most read film is taken to be watched by 6 in 10, and others fall with the 0.6th power of their readers.
             A film that never came near the most read articles gets a small chance from how many Wikipedias know it and how much its language is spoken and watched in Manipal. As people vote, their real numbers replace all of this (web/guess.js)
    kinds    28 soft clusters of the films people here may know (a mixture of bell curves over the 40 strongest directions of the taste space). A film can lie between kinds, so it keeps its three nearest and how much it belongs to each. They have numbers, no names.
    people   Who links these films: directors, the first four actors and composers with two films or more. Most people here follow a star or a director from film to film."""
import json, pathlib, site, sqlite3, sys
sys.path.append(site.getusersitepackages()); sys.stdout.reconfigure(encoding="utf8")
ROOT = pathlib.Path(__file__).resolve().parent.parent; DATA = ROOT / "data"; KINDS, TOP, FALL = 28, .6, .6
HERE = {"Hindi": 1, "English": 1, "Telugu": .8, "Malayalam": .8, "Tamil": .8, "Kannada": .7, "Tulu": .5, "Konkani": .5, "Bengali": .4, "Marathi": .4, "Gujarati": .3, "Punjabi": .3, "Korean": .4, "Japanese": .4}   # How much is watched here; others .12.

OTHER = {"blue-film"}   # Read by people who were looking for something else, so its readers say nothing about the film.

def chances(films, views):
    views = {s: n for s, n in views.items() if s not in OTHER}
    most = max(views.values(), default=1); out = {}
    for f in films:
        v, own = views.get(f["slug"], 0), .0011 * (1 + f["known"]) ** .8 * max([HERE.get(l, .12) for l in f["langs"]] or [.12]); out[f["slug"]] = min(TOP, max(own, TOP * (v / most) ** FALL if v else 0))
    return out

WEIGHT = {"director": [.8, .8], "actor": [1, .8, .5, .35], "music": [.35]}   # How much a shared name says, by its place in the credits.
def links(P):
    """[name, address, {film: [weight, job]}] for everybody who has two or more of the films people here may know. Somebody with many films, such as a composer, says less with each."""
    roles = {}; db = sqlite3.connect(f"file:{DATA / 'movies.db'}?mode=ro", uri=True); known = set(sorted((s for s in P if P[s] > .0006), key=lambda s: -P[s])[:2600]); who = {}
    for film, role, place, name, at in db.execute("SELECT m.slug, c.role, c.place, p.name, p.slug FROM credits c JOIN movies m ON m.id=c.movie_id JOIN people p ON p.id=c.person_id WHERE c.role IN ('director', 'actor', 'music') ORDER BY c.movie_id, c.role, c.place"):
        w = who.setdefault(at, [name, at, {}]); n = [x for x in roles.setdefault((film, role), []) if x != at]; roles[film, role].append(at)
        if film in known and len(n) < len(WEIGHT[role]): w[2][film] = max(w[2].get(film, [0]), [WEIGHT[role][len(n)], role])
    return sorted(([n, a, {f: [round(v / max(1, len(films) / 3) ** .5, 2), job] for f, (v, job) in films.items()}] for n, a, films in who.values() if len(films) > 1), key=lambda x: x[1])

if __name__ == "__main__":
    import numpy as np
    from sklearn.decomposition import TruncatedSVD
    from sklearn.mixture import GaussianMixture
    films = json.loads((DATA / "cache" / "report.json").read_text(encoding="utf8")); P = chances(films, json.loads((DATA / "cache" / "views.json").read_text(encoding="utf8"))["films"])
    z = np.load(DATA / "taste.npz"); slugs = [str(s) for s in z["slugs"]]; X = z["vectors"].astype(np.float32); X = TruncatedSVD(40, random_state=26).fit_transform(X); X /= np.linalg.norm(X, axis=1, keepdims=True) + 1e-6
    p = np.array([P.get(s, 0) for s in slugs]); known = np.argsort(-p)[:1500]
    G = GaussianMixture(KINDS, covariance_type="diag", reg_covar=2e-3, n_init=4, random_state=26).fit(X[known])
    L = G._estimate_weighted_log_prob(X) / 12; W = np.exp(L - L.max(1, keepdims=True)); W /= W.sum(1, keepdims=True)   # Divided by 12, or every film would belong to one kind only.
    out = {}
    for s, w in zip(slugs, W):
        a = np.argsort(-w)[:3]; t = w[a].sum(); out[s] = [round(P.get(s, .0001), 5), [[int(k), round(float(w[k] / t), 2)] for k in a]]
    folk = links(P); (DATA / "guess.json").write_text(json.dumps({"films": out, "people": folk}, ensure_ascii=False), encoding="utf8", newline="\n"); print(len(out), "films,", len(folk), "people. Mean share of the first kind:", round(float(np.sort(W)[:, -1].mean()), 2))
    title = {f["slug"]: f["title"] for f in films}; order = np.argsort(-p)
    print("Most likely:", ", ".join(title[slugs[i]] for i in order[:40]))
    for k in range(KINDS): print(k, ", ".join(title[slugs[i]] for i in [i for i in order if W[i].argmax() == k][:9]))
