# Written by hand

These five files hold everything made by hand. An update reads them and never overwrites them. Nothing can rebuild them, so keep a copy.

After a change, run `python update.py people` in the main folder. It takes about 2 minutes and prints entries whose film is no longer in the list.

| File | Holds |
|---|---|
| `synopses.json` | Synopses in our own words, by film, each with the page it was written from. `"facts": true` marks a film whose story nobody has told yet: the text then says only what is known |
| `details.json` | Cast, director, writer, music, genre, language, country and length for films that the big sources leave out, each with the page it was read on. `"Name\|Q123"` says which person of that name it is, by Wikidata number |
| `names.json` | Better spellings: names in another script, spelling mistakes, words that are not a name (`""` removes them). `"film-address: name"` applies to one film only. `"Name\|composer"` keeps somebody apart from others of that name, `"Name\|Q123"` says who it is |
| `fixes.json` | Everything else. Its first line explains each part |
| `stills-left-out.json` | Stills from trailers that must not be shown, because they hold a title, a logo or a promotional photo |

The parts of `fixes.json` used most:

| Part | For |
|---|---|
| `one_film` | Two entries that are one film |
| `right_title`, `right_director` | A wrong title or director in the sources |
| `not_a_film`, `short_films` | Series, concerts and shorts that do not belong here |
| `more_films` | A film no source lists on its own |
| `one_person`, `two_people` | People who were wrongly kept apart, or wrongly joined |
| `somebody_else`, `number` | A source that names the wrong person of that name |
| `about` | A better line about a person |
| `not_a_poster` | A wrong picture, by its Wikipedia file name or its IMDb number (`tt...`) |
| `photo_by` | Who took a photo, where the photo's page is unclear |

A film is named by its address: the part after `#film=` in the site's link. It stays the same when a title is corrected.

## Examples

A synopsis, in `synopses.json`:

```json
"film-address": {
 "text": "The story in two or three sentences, in our own words.",
 "from": "https://the-page-it-was-written-from"
}
```

Missing credits, in `details.json`:

```json
"film-address": {
 "from": "https://the-page-it-was-read-on",
 "director": ["Name"],
 "writer": ["Name"],
 "music": ["Name"]
}
```

These files are JSON: every text in double quotes, a comma between entries and none after the last. If one is broken, the update stops and names the line.
