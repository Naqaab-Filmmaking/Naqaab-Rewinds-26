# Tests

Run these in the main folder after an update or a change. Each takes about a minute and ends with how many checks passed. They need Microsoft Edge.

| Command | Checks |
|---|---|
| `python tests/people.py` | Reading and matching of names, the database, and that the site's files say the same |
| `python tests/page.py` | The page in a real browser at four widths, from a small phone to a desktop: search, filters, sorting, film and person windows, the whole list |
| `python tests/search.py` | Searches in whole sentences, compared with the database |
| `python tests/taste.py` | The similar films, and that nothing else of the model reaches the site |

`npm test` checks the vote (`voting.test.js`) and the admin panel (`admin.test.js`) on a database of its own.

They only read. A line that starts with `FAILED` names the check and what was found instead.
