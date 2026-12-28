"""Turns the "author" field of a photo on Wikimedia Commons into a name that can stand beside the picture. people.py calls it.

The field is free text. It often holds a file name, a talk page, an address or a whole paragraph around the name:
    "User:SherryMagix"                                                          -> SherryMagix
    "Gage Skidmore from Peoria, AZ, United States of America"                   -> Gage Skidmore
    "Adam_Pally.jpg: Alex Erde from London derivative work: DarkCorsar (talk)"  -> Alex Erde, edited by DarkCorsar
    "https://www.youtube.com/@IGtamil"                                          -> IGtamil, YouTube
What no rule can read is written down by hand in fixes.json, photo_by."""
import html, json, pathlib, re
BY_HAND = json.loads((pathlib.Path(__file__).resolve().parent.parent / "by-hand" / "fixes.json").read_text(encoding="utf8"))["photo_by"]   # The first words of the field -> the name.
SITES = dict(youtube="YouTube", youtu="YouTube", twitter="Twitter", x="Twitter", instagram="Instagram", flickr="Flickr", facebook="Facebook")
ADDRESS = r"(?:https?://)?(?:www\.|m\.)?((?:[a-z0-9-]+\.)+(?:com|org|net|in|ru|se|tv|it|fr|de|jp|br|ar|hu|mv|vn|info|no|at|uk|pl|ua|ir|ph|id|nl|be|eu|ca|es|tr|me|io))(?:/(\S*))?"
CHANGED = r"(?:derivative(?: works?)?(?: ?:| by)?|(?:re)?(?:cropped|touched|mixed|edited|rotated)(?:[ ,]+(?:and )?[\w ]+?)? by|imagem remixada por)"

def maker(s):
    s = " ".join(html.unescape(html.unescape(s)).replace("Â©", "©").replace("\u200e", "").split())
    for start, name in BY_HAND.items():
        if s.startswith(start): return name
    if m := re.search(r'(?i)(?:credit|attribut\w*|cite)(?: \w+){0,2} (?:as|to):? ?["“„](.+?)["”“]', s): return m[1]   # The way the maker asks to be named.
    if m := re.search(r"(?i)no machine-readable author provided\. (.+?)(?:~\w+)? assumed|^dieses foto ist von (.+?) achtung|^(?:english ?: )?this (?:photo|image|picture|pic)(?:graph)? (?:was|is|has been) (?:taken|made|created|a work)(?: with a .+?)? by (?:wikipedia and wikimedia commons user )?(.+?)(?:autorem|\. |\.$| during| at the| and released| \(user|$)|^foto: ?fortepan .*?donor: (.+?)\.?$", s):
        s = ("Fortepan / " if m[4] else "") + next(filter(None, m.groups()))
    if m := re.match(r"(?i)(.*?)[\s.(〔\[]*(?:the )?original(?:ly)? upload(?:er was|ed by) (.+?)(?: at | \(|[.)〕]*$)", s): s = m[1].strip() or m[2]
    s = re.sub(r"\d\d:\d\d, \d+ \w+ \d{4} \(UTC\)|\s*\[\d+\]|(?i:\(original text ?:.*?\))|(?i:\s*[\[(](?:talk|uploads?|diskussion|discussion|discussão|contribs|talk · contribs|bicara / talk|youtube|[^()]{0,20}\| ?(?:talk|contribs))[\])])", "", s)
    if m := re.match(rf"(?i){CHANGED}\s*(.+?) (\S+\.jpe?g ?:.+)$", s): by = [m[2], m[1]]
    elif m := re.match(rf"(?i)(.+?)(?:[/;,.*\s-]*\*? ?{CHANGED}\s*(.*)|\(original version\)(.*?)\((?:crop|edit)[^)]*\))$", s): by = [m[1], m[2] or m[3] or ""]
    else: by = [s]
    return ", edited by ".join(list(dict.fromkeys(x for x in map(bare, by) if x and not re.fullmatch(r"(?i)(?:unknown(?: author)?)+|original|uploader", x)))[:2])

def bare(x):
    """One name, without everything around it."""
    x = re.sub(r"(?i)^\*? ?(?:file ?:|image ?:)?[^:/]{3,200}?\.(?:jpe?g|png|gif|tiff?|webm|ogv)\s*:?\s*", "", x.strip(" */").lstrip(".")); x = re.sub(r"(?i)\boriginal(?: photo| work)? ?: ?", "", x)
    x = re.sub(r"(?i)\s*[\[(]?=? ?(?:https?://commons\.wikimedia\.org/wiki/)?\b(?:\w\w:)?(?:user|benutzer(?:in)?|utilisateur|usuario|utente|участник) ?: ?([^()\[\]]+)[\])]?", lambda k: k[1] if not x[:k.start()].strip() else "", x)
    x = re.sub(r'(?i)^(?:flickr )?user "?([^"]+)"?(?= on flickr|$)', r"\1", x)
    if m := re.fullmatch(ADDRESS, x.strip("[]")):   # Nothing but an address.
        site = SITES.get(m[1].split(".")[0]); who = re.match(r"(?:c/|user/|people/|photos/|@)?([^/?]+)", m[2] or "") if site else None
        return f"{who[1]}, {site}" if who and who[1] not in ("channel", "watch") and not re.search(r"\d@N\d", who[1]) else site or m[1]
    x = re.sub(r"^https?://\S+\s+(?=\S)", "", x)   # An address in front of the name, in brackets or behind it.
    x = re.sub(r"\s*[\[(<][^()\[\]]*(?:https?:|www\.|\w@\w|\w\.(?:com|org|net|in|hu|br|de|jp)\b)[^()\[\]]*[\])>]?", "", x)
    x = re.sub(r"(?i)(?:[\s,/·|:©&-]|\b(?:at|on|and|website|url|see|via|portfolio)\b)*(?:https?://|www\.|\b[a-z]+\.com/|\S+@\w+\.)\S*.*$", "", x) or x
    if not re.match(r"Official \w+ \w+ Photo", x): x = re.sub(r"(?i)^(?:the )?(?:official |staff )?(?:photo(?:s|graph|graphs|grapher|graphed|graphy|graphie)?|foto|fotos|fotó|фото|fotograf(?:in|ie)?|pictures?|pic|image|author|autor|credit|copyright|video)(?: credit)? ?(?:(?:taken|made|by|di|de)\b|:|©)(?: ?(?:(?:taken|by)\b|:|©))*(?: flickr user)? ?|^[©\s-]+|^photographer (?=[A-Z])|^photo (?=[A-Z][a-z]+ [A-Z])", "", x)
    x = re.sub(r"(?i)\s*\((?:wikimedia commons account|flickr profile|flickr account|left on|far right|uploader|original\))[^)]*\)?.*$", "", x)
    x = re.sub(r"^(.{2,70}?),? from [^\W\d_][^:;]*$", r"\1", x)   # Flickr's importer adds where the maker lives.
    x = re.sub(r"(?i)\s*\(?\b(?:transferr?ed (?:from|by)|via) .*$| at (?:the )?(?:\w+ )?wikipedia(?: project)?\b.*$| (?:at|on) (?:en\.wikipedia(?:\.org)?|flickr|wikimedia commons|youtube|フォト蔵)\.?$", "", x)
    x = re.sub(r"\s+[\u2010-\u2015-]\s+|[\u2010-\u2015-]\s+(?=[A-Z])", ", ", x); x = re.sub(r"[\u2010-\u2015]", "-", x).replace("|", "/"); x = re.sub(r"\(\s*\)|\s+(?=[,;)])", "", x)
    for a, b in ("()", "[]"):
        if x.count(a) > x.count(b): x = x[:x.rfind(a)]
    x = re.sub(r"^(.{5,})\s*\1$", r"\1", " ".join(x.split())); x = re.sub(r"[\s,;:/*|=&©-]+$", "", x).lstrip(" ,;:/*|=")
    return re.sub(r"(?<=[^\W\d_]{4})\.$|(?<=\))\.$", "", x)
