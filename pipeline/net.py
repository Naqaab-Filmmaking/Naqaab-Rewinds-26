"""HTTP helper that stays inside each service's published rate limit."""
import json, time, urllib.request, urllib.parse, urllib.error
UA = {"User-Agent": "film-list-script/1.0"}
# Minimum seconds between requests. Wikimedia allows clients without contact details 10 a minute.
GAP = {"query.wikidata.org": 62, "wikimedia": 6.3}
_last = {}

def get(url, params=None, tries=6):
    if params: url += "?" + urllib.parse.urlencode(params)
    host = urllib.parse.urlparse(url).netloc
    key = host if host in GAP else "wikimedia"
    for a in range(tries):
        time.sleep(max(0, _last.get(key, 0) + GAP[key] - time.time()))
        _last[key] = time.time()
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or a == tries - 1: raise
            ra = e.headers.get("Retry-After") or ""
            time.sleep(max(int(ra) if ra.isdigit() else 0, 5 * 2 ** a))
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if a == tries - 1: raise
            time.sleep(5 * 2 ** a)

def wiki(lang, **p):
    """Run a MediaWiki query and yield every batch until it is exhausted."""
    p = dict(action="query", format="json", formatversion=2, **p); cont = {}
    while True:
        d = get(f"https://{lang}.wikipedia.org/w/api.php", {**p, **cont})
        if "error" in d: raise RuntimeError(d["error"])
        yield d
        if "continue" not in d: return
        cont = d["continue"]
