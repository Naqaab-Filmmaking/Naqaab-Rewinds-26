"""Refresh the 2026 movie database and webpage.

    python update.py            fetch only what is missing, then rebuild
    python update.py --refresh  fetch everything again, then rebuild
    python update.py people     fetch nothing: match the people again after a change in by-hand/, then rebuild
    python update.py taste      fetch nothing: work out the similar films again after a change in taste/, then rebuild

It keeps to Wikipedia's limit of 10 requests a minute, so a full refresh takes several hours."""
import subprocess, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent; T = ROOT / "pipeline"; again = ["--refresh"] if "--refresh" in sys.argv else []
def run(name, *a, must=True, folder=T):
    print("==", name, *a, flush=True)
    r = subprocess.run([sys.executable, "-E", "-P", "-u", str(folder / name), *a])
    if r.returncode and must: sys.exit(f"{name} failed. Earlier results are kept; run this again to carry on.")
    if r.returncode: print("   skipped for now, carrying on without it", flush=True)
def finish(people=True):
    if people: run("credits.py")   # One profile per person, with every film they are in.
    run("model.py", must=False, folder=ROOT / "taste")   # Without it the last results stay; new films then have no similar films yet.
    run("build.py")
if "people" in sys.argv or "taste" in sys.argv: run("build.py", "--report"); finish("people" in sys.argv); sys.exit()
run("fetch_lists.py", *again)
if again or not (ROOT / "data" / "cache" / "category.json").exists(): run("fetch_category.py")
run("fetch_extra.py", "links", *again)
run("build.py")
run("fetch_infobox.py", *again)
run("fetch_wikidata.py", "ids", *again, must=False)   # This service has outages.
run("fetch_wikidata.py", "facts", *again)
run("fetch_extra.py", "foreign", *again)
run("build.py", "--report")
run("fetch_posters.py", "match", *again, must=False)    # Posters, genres and languages from the film catalogue.
run("fetch_posters.py", "images", *again, must=False)
run("build.py", "--report")
run("colors.py", must=False)   # Reads only posters it has not seen before.
run("fetch_texts.py", "catalogue", "articles", *again, must=False)   # What each film is about.
for job in ("catalogue", "wikidata", "articles", "links", "people", "photos"): run("fetch_credits.py", job, *again, must=False)   # Who made it and who plays in it.
run("credits.py")
run("fetch_texts.py", "india", *again, must=False)   # These two ask only about films that still miss something, so they come after the first matching.
run("fetch_credits.py", "moviebuff", *again, must=False)
run("fetch_texts.py", "sources", *again, must=False)
finish()
run("fetch_texts.py", "missing")   # The films to write a synopsis for by hand, if there are any.
