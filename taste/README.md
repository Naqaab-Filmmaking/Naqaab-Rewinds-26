# Similar films, and what words mean

The site gets only the results: the row "Similar films" and the word lists for the search box. Everything else stays in the database.

After a change here, run `python update.py taste` in the main folder.

## How two films are compared

Every film is described in seven ways, and two films are as alike as those descriptions overlap, from 0 to 1.

| Kind | Example | Share |
|---|---|---|
| Themes | revenge, grief, heists, road trips | 30 |
| Genre | rare genres count for more than drama | 24 |
| Words | the wording of the synopses | 18 |
| Mood | dark, intense, fantastic, warm, epic | 12 |
| Culture | language and part of the world | 10 |
| Form | documentary, animation, children's film, story | 8 |
| People | the same director, writer or actors | 6 |

## The files

| File | Holds |
|---|---|
| `weights.py` | The shares above. The easiest place to start |
| `traits.py` | The themes and moods, and the words that point to them |
| `groups.py` | The taste groups, and what pulls a film into each |
| `sense.py` | What everyday words in the search box mean, such as "scary" or "heist" |
| `model.py` | Does the work, and writes `data/taste.json`, `data/taste.npz` and `data/sense.json` |
| `guess.py` | Films someone probably watched: a starting chance for each film, the 28 kinds, and the people who link films. Reads `data/cache/views.json`, writes `data/guess.json`. [web](../web/README.md) explains how the page uses it |
| `publish.py` | Puts the result in the database and on the site. The build calls it |
| `check.py` | `python taste/check.py "Scream 7"` shows a film's themes, moods and closest films with the reasons. Without a title it tests the whole model against chance |

## Later: taste profiles

`data/taste.npz` holds the coordinates of every film. The average of the films a person likes is a point in the same space, and the films closest to it are what to suggest.

## Its limits

The model knows synopses, genres and categories, not the films themselves. A film that nobody has written about gets no similar films.
