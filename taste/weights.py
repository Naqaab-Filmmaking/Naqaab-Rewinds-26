"""How much each kind of likeness counts when two films are compared. The numbers are shares: only their size next to each other matters.

Change one, run `python update.py taste`, and look at the difference with `python taste/check.py "Film title"`."""
# TODO(human): these shares are a first guess that tests well. Set them to what your club thinks makes two films feel alike.
WEIGHTS = {
    "genre": 24,      # comedy with comedy, horror with horror. Rare genres count for more than common ones such as drama.
    "themes": 30,     # what the story is about: revenge, grief, heists, a road trip
    "mood": 12,       # how it feels: dark or light, calm or intense, real or fantastic
    "words": 18,      # the wording of the synopses, which catches what no theme names
    "form": 8,        # documentary, animation, children's film or live-action story
    "culture": 10,    # language and part of the world
    "people": 6,      # the same director, writer or actors
}
