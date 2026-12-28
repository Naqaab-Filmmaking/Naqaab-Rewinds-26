"""What the words people type mean: which films "heist", "haunted" or "feel-good" is about, even when the word is not in the title.

Called by model.py, writes data/sense.json: {word: [films, the best first]}. publish.py puts it on the site as sense/N.js, the films alone, without scores.

A film counts for a word when its synopsis or plot uses the word, when it uses words that go with it (the 120 numbers of the taste model), or when it shows the theme that the word names."""
import collections, re
import numpy as np
from traits import FITS, MOODS, THEMES
MOST, LEAST = 250, 3   # Films to a word.

# Words that people type and synopses rarely use: themes, genres and moods (dark, intense, fantastic, warm, epic; a minus turns one round). All parts of an entry add up.
EVERYDAY = {
    "tearjerker weepy crying sad emotional": "grief illness warm Drama", "feelgood uplifting wholesome cheerful cozy": "-dark warm Comedy Family", "heartwarming touching": "warm family friends", "inspiring inspirational motivational": "true sport warm Biography",
    "mindbending mindblowing twisty twist trippy surreal": "mind time fantastic Mystery", "creepy spooky scary terrifying frightening": "ghosts occult monsters Horror", "gory bloody brutal violent": "serial intense dark Horror Action", "gritty raw": "gangs dark Crime",
    "epic grand spectacle massive": "epic royal myth war", "dark bleak grim": "dark murder abuse", "lighthearted light easy fun funny hilarious": "-dark Comedy", "intense gripping edgy suspense suspenseful tense": "intense mind murder Thriller", "ghost ghosts haunted haunting supernatural paranormal": "ghosts", "mafia underworld gangster gangsters mob": "gangs Crime",
    "whodunit detective cop cops": "murder police Mystery", "zombie zombies vampire vampires werewolf": "monsters Horror", "superhero superheroes marvel dc": "heroes Superhero", "space alien aliens astronaut spaceship": "space", "robot robots ai cyberpunk": "tech", "timetravel timeloop multiverse": "time",
    "breakup heartbreak heartbroken": "love grief Romance", "romcom": "love marriage Romance Comedy", "wedding weddings": "marriage", "mythology mythological gods devotional": "myth faith", "period medieval kings royal": "royal History", "patriotic army soldiers": "war", "cricket football boxing wrestling": "sport Sport",
    "roadtrip travel": "journey", "lgbt lgbtq gay queer lesbian": "queer", "feminist": "women", "teen teenage highschool college campus": "school coming", "rural village": "village", "courtroom lawyer": "court", "political politics": "politics", "food cooking chef": "food", "dance dancing": "dance",
    "pets dog dogs": "animals", "comingofage growingup": "coming", "serialkiller slasher": "serial", "truestory reallife": "true", "secretagent spy spies": "spies", "martialarts kungfu assassin hitman": "fighters", "revenge vengeance": "revenge", "conman heist robbery": "heist", "friendship buddies": "friends", "motherhood fatherhood parenting siblings": "family",
}
one = lambda w: w[:-3] + "y" if w.endswith("ies") and len(w) > 4 else w[:-1] if w.endswith("s") and not w.endswith(("ss", "us", "is")) and len(w) > 3 else w   # The same in web/app.js.

def meanings(films, V, X, vocab, axes, info):
    """V: every film in 120 numbers. X: films by words. axes: the 120 numbers of every word."""
    slugs = [f["slug"] for f in films]; known = np.array([.15 * min(1, f["known"] / 60) + .02 * bool(f["poster"]) for f in films]); at = collections.defaultdict(list)
    for w, k in vocab.items(): at[one(w)].append(k)
    themes = {k: np.array([t.get(k, 0) for t in info["themes"]]) for k in THEMES}; genres = {g: np.array([g in f["genre"] for f in films], float) for g in {g for f in films for g in f["genre"]}}; mood = dict(zip(MOODS, np.clip(info["moods"], -1, 1).T))
    named = collections.defaultdict(dict); X = X.tocsc(); out = {}
    for text, parts in EVERYDAY.items():
        parts = parts.split(); s = sum(themes[p] if p in themes else genres[p] * .8 if p in genres else -mood[p[1:]] * .6 if p[0] == "-" else mood[p] * .6 for p in parts) / len(parts) ** .7
        subject = [p for p in parts if p in themes or p in genres]; s = s * (np.max([themes.get(p, genres.get(p)) for p in subject], 0) > .3)
        for w in text.split(): named[one(w)] = s
    for w in {*at, *named}:
        s = np.zeros(len(films)); ks = at.get(w, [])
        if ks:
            said = np.asarray(X[:, ks].max(1).todense()).ravel(); axis = axes[ks].sum(0); n = np.linalg.norm(axis); near = V @ (axis / n) if n else s
            s = np.where(said > 0, .45 + said, 0) + np.where((near > .5) | (said > 0), np.clip(near, 0, 1) * .5, 0)
        if w in named: s = s + np.where(named[w] > .3, named[w], 0)
        s = np.where(s > .25, s + known, 0); best = np.argsort(-s, kind="stable")[:MOST]; best = [slugs[i] for i in best if s[i] >= max(.25, s[best[0]] * .3)]
        if len(best) >= LEAST: out[w] = best
    return out
