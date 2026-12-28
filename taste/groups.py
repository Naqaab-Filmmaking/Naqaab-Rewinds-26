"""The taste groups. Each has a name and an anchor: the genres, themes and kinds of film that make it what it is.

The anchors are only where a group starts. model.py then moves each group halfway towards the films it attracts, so the data decides who belongs, and the name stays true when new films arrive.
Numbers say how strongly something pulls: 1 is normal, a minus pushes away."""
GROUPS = {
    "action":     ("Big action", {"Action": 1.6, "fighters": 1, "spies": .5, "war": .3, "revenge": .4, "Adventure": .4, "story": .6}),
    "crime":      ("Crime and gangs", {"Crime": 1.6, "gangs": 1.2, "police": .8, "revenge": .5, "Thriller": .4, "Action": .3, "story": .5}),
    "heist":      ("Heists and cons", {"heist": 2.2, "Crime": .6, "Comedy": .4, "money": .4, "secrets": .3, "story": .4}),
    "mystery":    ("Mysteries and detectives", {"Mystery": 1.6, "police": 1.2, "murder": 1.1, "missing": .7, "Crime": .5, "secrets": .4, "story": .4}),
    "mind":       ("Tense thrillers", {"Thriller": 1.7, "mind": 1, "secrets": .5, "missing": .4, "survival": .4, "Horror": -.6, "Action": -.3, "story": .5}),
    "ghosts":     ("Ghosts and the supernatural", {"Horror": 1.4, "ghosts": 1.7, "occult": .9, "mind": .3, "story": .4}),
    "slasher":    ("Slashers and monsters", {"Horror": 1.4, "serial": 1.1, "monsters": 1.3, "survival": .9, "murder": .6, "ghosts": -.5, "story": .4}),
    "romcom":     ("Romantic comedies", {"Romance": 1.3, "Comedy": 1.3, "love": .9, "marriage": .5, "story": .4}),
    "love":       ("Love stories", {"Romance": 1.5, "Drama": .9, "love": 1.1, "marriage": .3, "Comedy": -.7, "story": .4}),
    "comedy":     ("Comedies", {"Comedy": 1.9, "friends": .4, "money": .3, "marriage": .3, "journey": .2, "Romance": -.6, "Horror": -.5, "Drama": .2, "story": .5}),
    "family":     ("Family dramas", {"Drama": 1.4, "family": 1.5, "grief": .8, "age": .5, "illness": .5, "marriage": .5, "village": .3, "story": .4}),
    "coming":     ("Growing up", {"Drama": .9, "coming": 1.8, "school": 1, "friends": .8, "family": .2, "story": .3}),
    "queer":      ("LGBTQ stories", {"queer": 2.6, "love": .4, "Drama": .5, "Romance": .3, "coming": .3}),
    "society":    ("Hard truths", {"Drama": 1.2, "society": 1, "abuse": 1.1, "prison": .8, "court": .9, "politics": .7, "women": .6, "migration": .6, "money": .2, "story": .4}),
    "history":    ("War and history", {"History": 1.5, "War": 1.3, "war": 1.1, "royal": .7, "politics": .3, "Drama": .4, "story": .4}),
    "lives":      ("True lives", {"Biography": 1.8, "true": 1.6, "Drama": .4, "story": .4}),
    "scifi":      ("Space and the future", {"Science fiction": 1.8, "space": 1, "tech": .9, "time": .8, "disaster": .6, "story": .4}),
    "myth":       ("Magic and myth", {"Fantasy": 1.6, "myth": 1.4, "Adventure": .6, "royal": .5, "faith": .3, "story": .4}),
    "heroes":     ("Superheroes", {"Superhero": 2, "heroes": 2.2, "Action": .6, "Science fiction": .3, "Adventure": .3, "story": .4}),
    "kids":       ("Fun for kids", {"Family": 1.6, "Animation": .8, "children": 1.3, "animation": .5, "animals": .8, "friends": .4, "christmas": .4, "Comedy": .3, "Adventure": .4}),
    "animation":  ("Animated worlds", {"Animation": 1.7, "animation": 1.4, "myth": .4, "time": .3, "fighters": .2, "Fantasy": .3, "Family": -.4, "children": -.6}),
    "music":      ("Music and concerts", {"Music": 1.8, "music": 1.6, "concert": 1.2, "dance": .7, "documentary": .2}),
    "sport":      ("Sport", {"Sport": 1.9, "sport": 2, "true": .2, "coming": .2}),
    "portraits":  ("Documentaries: people", {"Documentary": 1.3, "documentary": 1, "showbiz": 1, "artists": 1.1, "food": .3, "true": .3, "women": .2}),
    "world":      ("Documentaries: the world", {"Documentary": 1.4, "documentary": 1.1, "politics": 1, "war": .8, "society": .8, "migration": .7, "court": .4, "abuse": .4, "tech": .3, "faith": .3, "illness": .3}),
    "nature":     ("Documentaries: nature", {"Documentary": 1.1, "documentary": .8, "nature": 1.7, "animals": .9, "journey": .8, "sea": .8, "village": .4}),
}
