"""Is the taste map any good?

    python taste/check.py "The Odyssey"    the films most like one film, with the reasons
    python taste/check.py                  two blind tests, scored against pure chance

Blind test 1 hides what Wikipedia's editors wrote about each story ("Films about grief") and asks whether the matches still share those subjects.
Blind test 2 hides the names of directors and asks how often a film's matches include another film by the same director."""
import sys, pathlib; sys.path[:0] = [str(pathlib.Path(__file__).parent)]
from model import *

def score(films, B, weights, n=8):
    X = place(B, weights); Y = np.array([[any(IN_CATS[k].search(c) for c in f["cats"]) for k in KEYS] for f in films], np.float32); tagged = Y.any(1); Y *= np.log(tagged.sum() / (1 + Y[tagged].sum(0)))
    ids = np.where(tagged)[0]; Z = X[ids]; S = Z @ Z.T; np.fill_diagonal(S, -1); top = np.argsort(-S, 1)[:, :n]; U = unit(Y[ids]); share = (U[:, None] * U[top]).sum(2).mean(); chance = (U @ U.T).mean()
    by = collections.defaultdict(list)
    for i, f in enumerate(films):
        for p in f["by"]: by[p].append(i)
    pairs = {(i, j) for v in by.values() if 1 < len(v) < 5 for i in v for j in v if i != j}; own = collections.defaultdict(set); [own[i].add(j) for i, j in pairs]
    W = place(B, {k: v for k, v in weights.items() if k != "people"}); ids = list(own); S = W[ids] @ W.T; S[range(len(ids)), ids] = -1; top = np.argsort(-S, 1)[:, :25]; hit = np.mean([bool(own[i] & set(t)) for i, t in zip(ids, top.tolist())])
    return share, chance, hit, 1 - np.mean([(1 - len(own[i]) / len(films)) ** 25 for i in ids]), len(tagged[tagged]), len(ids)

if __name__ == "__main__":
    films = read()
    if len(sys.argv) > 1:
        B, info = blocks(films); near, _ = nearest(place(B), films)
        for want in sys.argv[1:]:
            i = next((i for i, f in enumerate(films) if fold(f["title"]) == fold(want)), None) or next((i for i, f in enumerate(films) if fold(want) in fold(f["title"])), None)
            if i is None: print(want, "is not in the list"); continue
            f = films[i]; print(f"\n{f['title']}  ({', '.join(f['langs'])}; {', '.join(f['genre'])})\n  about: " + ", ".join(f"{LABEL[k]} {s:.1f}" for k, s in sorted(info["themes"][i].items(), key=lambda x: -x[1])[:7]) + "\n  feels: " + ", ".join(f"{m} {v:+.1f}" for m, v in zip(MOODS, info["moods"][i])))
            for j, s in near[i][:8]: print(f"  {s:.2f}  {films[j]['title']} ({', '.join(films[j]['langs'][:2])}): {', '.join(because(i, j, films, B, info))}")
    else:
        B, _ = blocks(films, use_cats=False)
        for name, w in [("everything", WEIGHTS), ("genre only", {"genre": 1}), *[(f"without {k}", {x: v for x, v in WEIGHTS.items() if x != k}) for k in WEIGHTS]]:
            a, c, h, r, n1, n2 = score(films, B, w); print(f"{name:16} subjects shared {a:.3f}, {a / c:.1f} times chance | same director among the 25 nearest {h:.0%} (chance {r:.1%})")
        print(f"tested on {n1} films with a known subject and {n2} films whose director made another")
