"""How often each film's Wikipedia article was read in India this year: the best public sign of what people here watched.
Wikipedia publishes the 1,000 articles that were read most in each country on each day. This looks at every third day, one polite request at a time.
Saved in data/cache/views.json, for taste/guess.py. Days already asked for are kept, so running it again only adds new ones:  python pipeline/views.py"""
import collections, datetime, json, pathlib, sys, time, urllib.error, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / "data" / "cache" / "views.json"; EVERY = 3


def day(d):
    url = f"https://wikimedia.org/api/rest_v1/metrics/pageviews/top-per-country/IN/all-access/{d:%Y/%m/%d}"
    for _ in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "film-list-builder/1.0"}), timeout=30) as r: return {a["article"]: a["views_ceil"] for a in json.load(r)["items"][0]["articles"] if a["project"] == "en.wikipedia"}
        except urllib.error.HTTPError as e:
            if e.code == 404: return {}   # Not published for that day.
            time.sleep(int(e.headers.get("retry-after") or 20) + 1)   # It says how long to wait.
        except OSError: time.sleep(5)
    return None


if __name__ == "__main__":
    films = {f["slug"]: urllib.parse.unquote(f["wiki"].split("/wiki/", 1)[1]) for f in json.loads((ROOT / "data" / "cache" / "report.json").read_text(encoding="utf8")) if "//en.wikipedia.org/wiki/" in f["wiki"]}
    names = set(films.values()); have = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {"days": {}}; d = datetime.date(2026, 1, 2)
    while d < datetime.date.today() - datetime.timedelta(1):
        if str(d) not in have["days"]:
            got = day(d)
            if got is not None: have["days"][str(d)] = {a: n for a, n in got.items() if a in names}
            time.sleep(1.2)
            if d.day < 4: print(d, len(have["days"]), "days", flush=True)
        d += datetime.timedelta(EVERY)
    total = collections.Counter()
    for x in have["days"].values(): total.update(x)
    have["films"] = {s: total[a] for s, a in sorted(films.items(), key=lambda x: -total[x[1]]) if total[a]}
    OUT.write_text(json.dumps(have, ensure_ascii=False), encoding="utf8"); print(len(have["days"]), "days,", len(have["films"]), "films:", list(have["films"].items())[:70])
