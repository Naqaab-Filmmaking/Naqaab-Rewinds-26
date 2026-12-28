"""Read who made a film and who plays in it from a Wikipedia article, in any language that has one."""
import html, re

# What the film boxes of the different Wikipedias call each job.
FIELDS = {
    "director": "director directors directed_by regie regia regista réalisation réalisateur réalisateurs realisation dirección direccion direção direcção realização direcció direccio regissör regi instruktør režie režisér réžia regisseur режисер режиссёр режиссер режисьор reżyseria rendező ohjaaja ohjaus yönetmen yöneten pengarah sutradara đạo_diễn 監督 监督 导演 導演 감독 במאי בימוי المخرج إخراج الإخراج کارگردان ہدایت_کار পরিচালক ପରିଚାଳକ ନିର୍ଦ୍ଦେଶକ निर्देशक दिग्दर्शक இயக்குனர் இயக்குநர் దర్శకత్వం దర్శకుడు സംവിധാനം ನಿರ್ದೇಶಕ σκηνοθεσία σκηνοθέτης zuzendaria zuzendari režija regizor režija redatelj режија режисёр ռեժիսոր rejissor quruluşçu_rejissor",
    "writer": "screenplay writer writers written_by screenwriter script scénario scénariste scenario drehbuch guion guión guionista guió roteiro argumento sceneggiatura sceneggiatore manus manuskript manusförfattare scénář scenár schrijver сценарист сценарий сценарії сценарій сценаріст scenariusz forgatókönyvíró forgatókönyv käsikirjoittaja käsikirjoitus senarist senaryo yazar penulis lakon_layar biên_kịch kịch_bản 脚本 编剧 編劇 각본 תסריט תסריטאי سيناريو السيناريو الكاتب کاتب نویسنده فیلمنامه‌نویس মুصنف রচয়িতা চিত্রনাট্যকার চিত্রনাট্য লেখক ଲେଖକ ଚିତ୍ରନାଟ୍ୟ लेखक पटकथा திரைக்கதை கதை రచన చిత్రానువాదం രചന തിരക്കഥ ಚಿತ್ರಕಥೆ σενάριο gidoia gidoigilea scenarij scenariu scenarist сценарио սցենարիստ ssenarist ssenari ssenari_müəllifi",
    "story": "story soggetto idea histoire história historia storia 原案 原作 কাহিনীকার কাহিনিকার କାହାଣୀ कहानी कथा కథ കഥ",
    "music": "music musique musik música musica musicista musiche hudba hudobný_skladateľ muziek композитор музика музыка zeneszerző zene säveltäjä musiikki müzik penata_musik âm_nhạc nhạc_phim 音楽 音乐 音樂 配乐 配樂 음악 מוזיקה מוסיקה موسيقى الموسيقى موسیقی সুরকার সঙ্গীত ସଙ୍ଗୀତ संगीत இசை సంగీతం സംഗീതം ಸಂಗೀತ μουσική musikk musika muzyka glazba muzică музыкант հեղինակ composer composers bəstəkar",
    "cast": "starring cast stars voices narrator acteur acteurs actrices besetzung reparto protagonistas protagonistes repartiment intérpretes elenco attori interpreti doppiatori_originali skådespelare rollista medverkande medvirkende hrají spelers rolverdeling актори актёры в_главных_ролях ролі główne_role obsada főszereplő szereplők näyttelijät pääosat oyuncular başroller pemeran diễn_viên 出演者 出演 主演 출연 שחקנים שחקנים_ראשיים البطولة بطولة ستارینگ بازیگران শ্রেষ্ঠাংশে ଅଭିନେତା ଅଭିନୟ कलाकार अभिनेता प्रमुख_कलाकार நடிப்பு తారాగణం അഭിനേതാക്കൾ ಪಾತ್ರವರ್ಗ πρωταγωνιστές ηθοποιοί aktoreak protagonistak glumci glavne_uloge distributie distribuție улоге դերերում actores rollarda baş_rollarda",
}
NAME = {n.replace("_", " "): role for role, names in FIELDS.items() for n in names.split()}
HEAD = re.compile(r"^(={2,4})[ \t]*(?:'''?)?[ \t]*((?:main |full |principal |voice |starring |lead )?(?:cast|voices|characters|starring|actors|cast (?:and|&) (?:characters|crew)|voice cast(?: and characters)?|besetzung|rollen|distribution|reparto|elenco|personaggi|interpreti|repartiment|rollista|obsazení|rolverdeling|cast en rollen|pemeran|в ролях|у ролях|актори|ролі|roles|rollista|elenco principal|personajes|演员|演員|主要演员|主要角色|角色|キャスト|登場人物・キャスト|登場人物|출연|등장인물|출연진|obsada|oyuncular|szereplők|näyttelijät|অভিনয়ে|অভিনয়শিল্পী|কুশীলব|অভিনয়|ଅଭିନୟ|ଅଭିନେତା|कलाकार|நடிகர்கள்|నటీనటులు|తారాగణం|അഭിനേതാക്കൾ|ಪಾತ್ರವರ್ಗ|طاقم العمل|שחקנים))\b[^=\n]*\1[ \t]*$", re.I | re.M)
CREW = re.compile(r"^[*:#]+[ \t]*'{0,3}(?:\[\[[^\]|]*\|)?\s*(réalisation|réalisateur|réalisatrice|scénario|scénariste|musique|regie|drehbuch|musik|dirección|guion|guión|música|regia|sceneggiatura|musiche|regi|manus|režie|scénář|hudba|directed by|director|screenplay|written by|writer|music|music by)(?:\]\])?[ \t]*'{0,3}[ \t]*:[ \t]*'{0,3}(.+)$", re.I | re.M)
JOB = {"réalisation": "director", "réalisateur": "director", "réalisatrice": "director", "regie": "director", "dirección": "director", "regia": "director", "regi": "director", "režie": "director", "directed by": "director", "director": "director", "musique": "music", "musik": "music", "música": "music", "musiche": "music", "hudba": "music", "music": "music", "music by": "music"}
LISTS = r"(?:plain ?list|flat ?list|ubl|unbulleted list|hlist|collapsible list|bulleted list|cast ?listing|cast ?list|plainlist|blist|vunblist|liste horizontale|liste déroulante|lista|ubl/sandbox|csv|cslist|comma separated entries|indented plainlist|startplainlist|tree list|ublist|pl|spml|단순목록|기호 없는 목록|kale lijst|lzo|lista simples|lista simple|lista plana|en varias líneas|lsv|liste simple|yalın liste|madde işaretsiz liste|قائمة بسيطة|قائمة غير مرقمة|قائمة مخفية|প্রান্তরতালিকা|অ-বুলেটকৃত তালিকা|řseznam)"
WRAP = r"(?:nowrap|nobr|small|smaller|big|no wrap|lang|lang-\w+|langx?|transl|unité|noflip|awrap|normal|nobold|resize|fontsize|vanchor|visible anchor|anchor|abbr|tooltip|wrap|color|font color|zh-hans|jpn|jpan|kor|nihongo2|nihongo krt|bold|nowrap begin|proper name|sort|hs|langr|lj|ly|jis90フォント|kayma|référence nécessaire|pas clair)"
NEAR = {"le": "en", "lk": "ko", "וו": "en", "وإو": "en"}   # Links to another Wikipedia whose template says which one.
JUNK = re.compile(r"(?i)[「」『』]|\b(?:dialogues?|anonymous|various|see (?:below|cast)|tba|tbd|tbc|n/?a|unknown|none|others?|et al|ensemble|more|full cast|list|see also|various artists|original score|soundtrack|based on|novel|manga|films?|studios?|pictures|productions?|entertainment|records|orchestra|episodes?|season|present(?:s|ed)|uncredited|wikidata|title|expand|bullets?|class|style|width)\b|https?:|\.com|[<>{}\[\]=]|\d{3}|^\W*$|\ufffd")

# Short articles often say it only in a sentence. A name is a link, or a run of capitalised words; the first ordinary word ends it.
CAP = "A-ZÀ-ÖØ-ÞŁŚŻŹŽŠČĆĐĎŇŘŤŞİĞŌŪĀĒĪ"
WORD = rf"(?:\[\[[^\]\n]+\]\]|(?:[{CAP}]\.\s?){{1,4}}(?:[{CAP}][\w'’-]+)?|(?:Jr|Sr|Dr|St|Md)\.|[{CAP}][\w'’-]+|(?:de|la|del|von|van|der|den|di|da|dos|das|du|bin|al|el|ten|ter)\b)"
WHO = rf"({WORD}(?:(?:\s*,\s*(?:and |& )?|\s+(?:and|&|y|e|et|und|och|og|en|i|a)\s+|\s+){WORD})*)"
SAID = {
    "en": {"director": r"(?:co-?)?directed(?: and (?:co-)?(?:written|produced|edited|shot))*(?: and \w+)? by", "writer": r"(?:written|screenplay|co-?written)(?: and (?:co-)?(?:directed|produced))*(?:,? (?:produced|edited),? and (?:directed|produced))?(?: (?:was|is) written| written)? by",
           "music": r"(?:(?:[Mm]usic|[Ss]core|[Ss]oundtrack|[Ss]ongs?)[^.\n\[\]]{0,60}?(?:composed|scored|written|done|provided|created)(?: and \w+)? by|[Mm]usic (?:is |was )?by|[Cc]omposed by|[Ss]core by)", "cast": r"(?:starring|stars|features|featuring|cast includes|starred by)(?: (?:an ensemble cast (?:of|including|that includes)|the ensemble cast of|actors?|newcomers?))?"},
    "es": {"director": r"(?:co)?dirigid[ao](?: y \w+)? por", "writer": r"(?:escrit[ao](?: y dirigid[ao])?|guion(?:izada)?) (?:por|de)", "cast": r"(?:protagonizad|interpretad)[ao] por", "music": r"(?:música|banda sonora)[^.\n]{0,30}? (?:compuesta por|de)"},
    "ca": {"director": r"(?:co)?dirigi(?:da|t) per", "cast": r"(?:protagonitza|interpreta)(?:da|t) per"}, "gl": {"director": r"dirixid[ao] por", "cast": r"(?:protagonizad|interpretad)[ao] por"},
    "pt": {"director": r"(?:dirigid|realizad)[ao](?: e \w+)? por", "writer": r"escrit[ao](?: e dirigid[ao])? por", "cast": r"(?:protagonizad|estrelad)[ao] por"},
    "fr": {"director": r"(?:co)?réalisée?(?: et \w+)? par", "writer": r"écrite?(?: et (?:co)?réalisée?)? par", "cast": r"avec"}, "it": {"director": r"(?:co-?)?dirett[oa](?: e \w+)? da", "writer": r"scritt[oa](?: e dirett[oa])? da", "cast": r"(?:interpretat[oa]|con protagonist[aei]) da"},
    "de": {"director": r"(?:Regie (?:führten?|führt)|unter der Regie von|(?:Spiel|Dokumentar|Fernseh|Animations|Kurz|Kino)?[Ff]ilm von)", "writer": r"(?:nach (?:einem|dem) )?Drehbuch (?:von|stammt von|schrieben?)"}, "nl": {"director": r"(?:geregisseerd door|onder regie van|van regisseur|in regie van)", "writer": r"geschreven(?: en geregisseerd)? door"},
    "sv": {"director": r"(?:regisserad|i regi) av", "writer": r"manus(?: skrivet)? av"}, "no": {"director": r"(?:regissert|i regi) av", "writer": r"manus(?: skrevet)? av"}, "da": {"director": r"(?:instrueret|i instruktion) af", "writer": r"manuskript af"},
    "eu": {"cast": r"(?!x)x"}, "ro": {"director": r"(?:regizat|în regia lui)(?: de)?", "cast": r"(?!x)x"}, "id": {"director": r"disutradarai oleh", "writer": r"ditulis(?: dan disutradarai)? oleh", "cast": r"dibintangi oleh"}, "ms": {"director": r"(?:diarahkan|arahan)(?: oleh)?", "cast": r"dibintangi oleh"}, "vi": {"director": r"do", "cast": r"với sự tham gia của"},
}
BOOK = re.compile(r"\b(?:novels?|novellas?|books?|manga|manhwa|comics?|graphic|memoirs?|plays?|short stor(?:y|ies)|webtoon|web novel|poems?|musical|biography|autobiography|articles?|essays?|series|novela|novelas|libro|cuento|roman|romans|livre|bande dessinée|nouvelle|romanzo|libro|Romans?|Buch(?:es)?|Bestsellers?|boek|roman(?:en)?|bok(?:en)?|cerpen|buku|romance|livro)\b(?![^.]{0,40}\b(?:film|screenplay|script)\b)", re.I)
SAID["simple"] = SAID["en"]; SAID = {lang: {role: re.compile(rx + r"\s+" + WHO) for role, rx in roles.items()} for lang, roles in SAID.items()}

# Whoever is named after these words wrote the book or invented the characters. That is not a story or screenplay credit.
SOURCE = re.compile(r"(?i)[,;:(]?\s*\b(?:(?:dai |i )?personagg(?:i|io)\s+(?:di\b|creat[io])|characters?\s+(?:by|created)\b|based\s+(?:on|upon)\b|basat[oaie]\s+su\b|trat(?:to|ta)\s+d|(?:dal|dai|dalla|dagli|dalle)\s+(?:romanz|raccont|libr|fumett|videogioc|person|franchise|poem|ballat|manga|gioc|seri|webseri|omonim|film)|dall['\u2019]\s*omonim|(?:il\s+)?romanzo\b|d['\u2019]apr[eè]s\b|d['\u2019]une? (?:id[eé]e|œuvre)|adapt[eé]\w* d|nach\s+(?:dem|der|einem|einer|motiven)\b|basad[oa]\s+en\b|baseado\s+em\b|novela\b|vita da pecora)")
LEAD = re.compile(r"(?i)^(?:(?:storia|soggetto|sceneggiatura|sceneggiato|idea|dialoghi|historia|gui[oó]n|argumento|sc[eé]nario|histoire|dialogues?|musica|musiche|regia|et|and|und|con la collabora[sz]ione|filmmaking duo|voix|animation|additional (?:composer|music|writing|screenplay)|direction artistique)\s*(?:di|da|de|del|by|par|von|:|-)?\s+)(?=[A-ZÀ-Þ])")
# How cast lists join a name and a character, by language, and the other way round: "Skeletor, interpretato da Jared Leto".
AS = {"es": r"|\bes\b|\binterpreta a\b|\ben el papel de\b", "ca": r"|\bcom(?: an?| en)?\b|\bés\b|\ben el paper d(?:e|el|'en)\b", "it": r"|\binterpreta\b|\bnei panni (?:di|del|della|dell')", "pt": r"|\bé\b|\binterpreta\b", "fr": r"|\binterprète\b|\bdans le rôle d[eu]\b"}
BY = re.compile(r"^(.{2,80}?),?\s+(?:(?:interpretat|doppiat)[ao] da|interprétée? par|gespielt von|interpretad[ao] por|(?:played|portrayed|voiced) by|rolünde|চরিত্রে)\s+(.+)$")
PAIR = re.compile(r"\s*/\s*(?=[A-ZÀ-Þ])|\s+(?:and|&|et|og|och|und|ve|ja|y|e da|e|en|i)\s+(?=[A-ZÀ-Þ])"); DUB = re.compile(r"(?:,|\s+ed?)?\s+(?:(?:(?:doppiat|interpretat)[ao](?: in \w+)?|in italiano) da\b|\(voce|nella versione)")
OTHER = re.compile(r"(?i)^(?:décors?|costumes?|photographie|image|son|montage|langue originale|genre|pays[^:]*|production|producteurs?[^:]*|sociétés?[^:]*|kamera|schnitt|ausstattung|kostüme|ton|producer|cinematography|editing|editor|kreatív supervisor|hangmérnök\w*|vágó|szinkronrendező|gyártásvezető|produkciós \w+|magyar (?:dal)?szöveg|felvevő \w+)\s*:")
SMALL = set("de da do das dos di del della dei degli la le las los lo van von vom zu zum zur der den het ten ter te op el al bin binti ibn bint y e i af av ap ben bar dan san ka ng mac mc abu ul ur ud uz du des d' l' the of on tot und 't n'".split())
def shape(n, lang):
    """The part of an unlinked text that reads like a name. Names have capitals, so the first small word that is no "de" or "van" ends it."""
    out = []
    for w in n.split():
        if w[:1].islower() and "a" <= w[:1] <= "ɏ" and w.casefold() not in SMALL and not re.match(r"[dl]['’]", w):
            if lang != "en" or re.fullmatch(r"in|and|or|about|with|for|as|a|an|by|from|who|which|also|plays?|playing|at|is|was|to|appears?|makes?|has|have|returns?|reprises?|cast|voiced?|himself|herself|themselves|part|role|various", w): break
            w = w[0].upper() + w[1:]
        out.append(w)
    while out and out[-1] in SMALL: out.pop()   # Only as a small word: "Das" and "Ng" are surnames.
    return " ".join(out) if len(out) == len(n.split()) or len(out) > 1 else ""
def bare(c):
    """A character without the signs around it, but with the quotes of a nickname such as Lilypad "Lily"."""
    c = c.strip(" .,:;*|-\u2013\u2014\u201c\u201d"); n = c.count('"')
    if n % 2: c = c.replace('"', "") if c[:1] == '"' or c[-1:] == '"' and c.count(" ") == 0 else c + '"' if c.rfind('"') < len(c) - 2 else c.replace('"', "")
    elif n == 2 and c[0] == c[-1] == '"': c = c[1:-1]
    return c[1:-1] if len(c) > 2 and c[0] == c[-1] == "'" else c
def field(text, *names):
    """Value of a box field, up to the next field at the same nesting level."""
    m = re.search(r"(?:\n|\|)\s*\|?\s*(?:%s)\s*=" % "|".join(re.escape(n).replace("\\ ", "[ _]") for n in names), text, re.I)
    if not m: return ""
    depth = 0; i = s = m.end()
    while i < len(text):
        two = text[i:i + 2]
        if two in ("{{", "[["): depth += 1; i += 2; continue
        if two in ("}}", "]]"):
            if depth == 0: break
            depth -= 1; i += 2; continue
        if depth == 0 and text[i] == "|": break
        i += 1
    return text[s:i].strip()

def split_template(t):
    """The parts of a template between its own bars, leaving links and inner templates whole."""
    out = [""]; depth = 0; i = 0
    while i < len(t):
        two = t[i:i + 2]
        if two in ("{{", "[["): depth += 1; out[-1] += two; i += 2; continue
        if two in ("}}", "]]"): depth -= 1; out[-1] += two; i += 2; continue
        if t[i] == "|" and depth == 0: out.append("")
        else: out[-1] += t[i]
        i += 1
    return out

def names(v, lang, role):
    """Everybody named in a field, as [name, link, character]."""
    links = []; labels = []
    v = re.sub(r"<!--.*?-->|<ref[^>]*/\s*>|<ref.*?</ref>|<nowiki\s*/?>", "", v, flags=re.S | re.I)
    v = re.sub(r"\[\[(?:File|Image|Datei|Fichier|Archivo|Файл|Plik|Bild)\s*:(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", "", v, flags=re.I)
    def link(m):
        t, _, label = m[1].partition("|"); t = t.strip().lstrip(":"); label = (label or re.sub(r"\s*\(.*?\)$", "", t)).strip(); x = re.match(r"([a-z]{2,3}(?:-[a-z]+)?|w|d):(.+)", t)
        if x: lg, t = x[1], x[2].lstrip(":")
        else: lg = lang
        t = t.split("#")[0].replace("_", " ").strip()
        # One link round two names, as in [[BriTANicK|Brian McElhaney<br>Nick Kocher]], says nothing about either of them.
        if not t or re.search(r"<br|\n|, ", label): return label
        links.append([lg, t[:1].upper() + t[1:]]); labels.append(label); return label + f"\ue000{len(links) - 1}\ue001"
    v = re.sub(r"\[\[([^\[\]]+)\]\]", link, v); v = re.sub(r"\[https?:\S+ ?([^\]]*)\]", r"\1", v)
    def template(m):
        p = split_template(m[1]); n = p[0].strip().lower().replace("_", " "); arg = [re.sub(r"^\s*\d\s*=", "", x) for x in p[1:] if not re.match(r"\s*(?!\d\s*=)[\w -]+\s*=", x)]; named = dict(x.split("=", 1) for x in p[1:] if re.match(r"\s*[\w -]+\s*=", x))
        if re.fullmatch(r"(?:ill|interlanguage link(?: multi)?|link-interwiki|lien|illm|iw2?|не переведено(?: \d)?|нп\d?|llengua|enlace alternativo|tsl|internal link helper/\w+|link-\w+|le|lk|仮リンク|لینک میان ویکی|langrlink|קישור שפה|не перекладено(?: \d)?|임시링크|ligação interlinguística|ill2|وإو)", n):
            a = [x.strip() for x in arg]; label = (named.get("lt") or named.get("trad") or named.get("text") or named.get("texte") or (a[0] if a else "")).strip(); near = lang if n != "lien" else "fr"
            lg, t = (a[1], a[2] if len(a) > 2 and a[2] else a[0]) if len(a) > 1 and re.fullmatch(r"[a-z]{2,3}(?:-[a-z]+)?", a[1]) else (near, a[0] if a else "")
            code = r"[a-z]{2,3}(?:-[a-z]+)?"; own = NEAR.get(n) or (re.fullmatch(r"(?:link-|internal link helper/)(\w+)", n) or ["", ""])[1]
            if own and len(a) > 1: lg, t = own, a[1] or a[0]; label = (a[2] if len(a) > 2 and a[2] else a[0] or a[1]).strip()
            elif n == "קישור שפה" and len(a) > 1: lg, t = a[0] or "en", a[1]; label = (a[2] if len(a) > 2 and a[2] else a[1]).strip()
            elif n.startswith("не перекладено") and a: lg, t = (a[2] if len(a) > 2 and a[2] else "en"), (a[3] if len(a) > 3 and a[3] else a[0]); label = (a[1] if len(a) > 1 and a[1] else a[0]).strip()
            elif len(a) > 1 and re.fullmatch(code, a[0]) and not re.fullmatch(code, a[1]): lg, t = a[0], a[1]; label = (a[-1] if len(a) > 2 and a[-1] else a[1]).strip()   # The language comes first here.
            if n == "lien": lg = (named.get("lang") or "en").strip(); t = (named.get("trad") or label).strip(); label = (named.get("texte") or named.get("fr") or (a[0] if a else label)).strip()
            if not label: return ""
            links.append([lg, t]); labels.append(re.sub(r"\s*\([^)]*\)$", "", label)); return labels[-1] + f"\ue000{len(links) - 1}\ue001"
        if re.fullmatch(LISTS, n): return "\n" + "\n".join(arg) + "\n"
        if re.fullmatch(WRAP, n): return arg[-1] if arg and n not in ("nihongo krt",) else ""
        if n in ("nihongo", "nihongo foot"): return arg[0] if arg else ""
        if n == "sortname": return " ".join(x.strip() for x in arg[:2])
        if n in ("endash", "ndash"): return "\u2013"
        if n in ("br", "ש", "سخ", "clr", "-", "clear", "break", "·", "•", "dot", "middot", "bull", "hr"): return "\n"
        return ""
    for _ in range(8):
        u = re.sub(r"\{\{((?:[^{}]|(?<!\{)\{(?!\{)|(?<!\})\}(?!\}))*)\}\}", template, v)
        if u == v: break
        v = u
    v = re.sub(r"<br\s*/?>|</?(?:li|p|div|ul|ol)\b[^>]*>|\{\||\|\}|\|-", "\n", v, flags=re.I); v = re.sub(r"<(small|s|del|sup)\b[^>]*>(.*?)</\1>", lambda m: m[2] if m[1].lower() == "small" else "", v, flags=re.I | re.S); v = re.sub(r"<[^>]+>|'{2,}|&nbsp;|\u200b|\u200e|\u200f", " ", v); v = html.unescape(v).replace("\xa0", " ")
    # "Himesh Reshammiya Background Score: George Joseph" is two lines written as one.
    v = re.sub(r"(?i)\s+((?:background |original )?(?:score|songs?|bgm|dialogues?)\s*:)", r"\n\1", v); v = re.sub(r"\s*,\s*(Jr|Sr)\b\.?", r" \1.", v); out = []; seen = set()
    for line in re.split(r"\n", v):
        line = re.sub(r"^[\s*#:;•·|]+", "", line).strip()
        if not line or OTHER.match(re.sub("\ue000\\d+\ue001", "", line)) or re.match(r"(?i)[^:\ue000]{0,40}\b(?:songs?|score|bgm|music|lyrics|background|voices?|english|japanese|original|dub(?:bed|bing)?|cast|live.?action)\b[^:\ue000]{0,24}:?$", line): continue
        if role == "music": line = re.sub(r"(?i)^(?:songs?|(?:background |original |film )*score|bgm|music|composers?|komponist(?:en|in)?|musik|musique|musiche?|música)\s*(?:by)?\s*:\s*", "", line)
        if role in ("writer", "director", "story"): line = re.sub(r"(?i)^(?:(?:additional |original )?(?:screenplay|dialogues?|story|script|written|directed|writers?|directors?|adaptation|teleplay|drehbuch\w*|sc[ée]nario|sceneggiatura|gui[oó]n|and|&|by)\s*)+(?:by)?\s*:\s*", "", line)
        if role == "cast": line = re.sub(r"^(?:(?:[Cc]o-?)?(?:[Dd]irector|[Pp]roducer|[Cc]inematographer|[Pp]hotographer|[Nn]arrator)(?: and |,? )?)+(?=[A-Z])", "", line); line = re.sub(r"(?i)\s+(?:in|with|making|makes|has|plays|playing|portrays)\s+(?:an? |the |his |her |both |multiple )*(?:dual|double|triple|quadruple|cameo|special|guest|extended|brief|lead|small|title|titular|roles?|friendly)\b[^:]*?(?=\s+as\s|:|$)", "", line)
        if role in ("writer", "story"):
            line = SOURCE.split(line, maxsplit=1)[0]
            if lang == "it" and re.match(r"(?!storia|soggetto|idea)\S+ \S.*? di [A-Z]\S* [A-Z]", re.sub("\ue000\\d+\ue001", "", line), re.I): continue   # "Look Back di Tatsuki Fujimoto" is the book.
        if role == "cast" and re.search(r"\srol(?:ünde|lerinde)$", line):   # Turkish puts "in the role of" last. Without a link nobody can say where the name ends.
            if "\ue000" not in line: continue
            line = re.sub(r"(\ue001),?\s+(.+?)\s+rol(?:ünde|lerinde)$", r"\1 as \2", line)
        char = ""; first = re.match("([^\ue000]+)\ue000(\\d+)\ue001(.*)$", line, re.S)
        if role != "cast": pass
        elif m := BY.match(line): char, line = m[1], re.split(r"[;,]\s", DUB.split(m[2])[0])[0]
        # A line that begins with a link names the actor there. What follows is the character, however the language joins them.
        elif first and first[1].strip() == labels[int(first[2])] and re.match(r",?\s*(?:[^\W\dA-Z_]|[:(|–—-]|\.{3}|…)", first[3]) and not re.match(r",?\s*(?:and|und|et|y|e|e da|og|och|en|i|ja|ve|dan|с|и|та)\s+[A-ZÀ-ÞА-ЯІЇЄ]", first[3]):
            char = re.sub(r"^,?\s*(?:[:|–—-]|\.{3}|…)?\s*(?:[^\W\dA-ZÀ-Þ_][^\W_]*['’]?\s+){0,4}(?=[A-ZÀ-Þ\"“«\d]|[^\x00-\u024f])", "", first[3]) or " "; line = line[:first.start(3)]
        # "Name: Character", "Name as Character" and "Name ... Character" are how cast lists are written.
        elif (m := re.match(r"(.{3,60}?)\s*(?::(?=\s|[A-ZÀ-Þ])|\u2013|\u2014|\|(?!\s*\w+=)|(?<=\s)-(?=\s)|\.{3}|…|\b(?:as|As(?=\s+[A-Z])|como|com a|nel ruolo di|als|rôle de|sebagai|jako|mint|som|olarak)\b%s)\s*(.+)$" % AS.get(lang, ""), line)) and not re.search(r"\w,\s\w", m[1]): line, char = m[1], m[2]
        pair = PAIR.split(line) if char else []; pair = pair if len(pair) > 1 and all("\ue000" in x or len(x.split()) > 1 for x in pair) else [line]
        for x in (pair if char else re.split(r",(?![^()（]*[)）])|;|、|，|\s/\s|/(?=\ue000|[A-Z])|\s[&+]\s|\s·\s|\s•\s|\|(?!\s*\w+=)|(?<=[\w.\ue001)])\s+(?:and|und|et|y|e da|e|och|og|ja|ve|en|i|и|та|dan)\s+(?=[A-ZÀ-ÞА-ЯІЇЄ])", line)):
            i = re.search("\ue000(\\d+)\ue001", x); raw = LEAD.sub("", re.sub("\ue000\\d+\ue001", "", x).strip()); note = re.search(r"[(（]([^)）]*)[)）]", raw); n = re.sub(r"\s*[(（][^)）]*[)）]?", "", raw); n = re.sub(r"\s+", " ", n).strip(" .,:;*\"'“”„«»-–—|") + ("." if re.search(r"\b(?:Jr|Sr|ml|st|[A-Z])\.\s*$", raw) and not raw.strip().endswith("..") else "")
            if "(" not in n: n = n.strip(" )")
            n = re.sub(r"\s*:\s.*$|\s+(?:as|som|in|en|and|et|og|und)$|(?i:\s+(?:penampilan (?:khusus|spesial).*|- Allvetaren\b.*))$", "", n).strip(" /|")
            if not i: n = shape(n, lang)
            if not (1 < len(n) < 60) or JUNK.search(n) or len(n.split()) > 6 or (n[:1].islower() and " " not in n): continue
            if n.casefold() in seen: continue
            seen.add(n.casefold()); c = re.sub("\ue000\\d+\ue001", "", char); c = re.sub(r"\s*[(（\[].*", "", c); c = bare(re.split(r"[;,]\s|(?<!\b[A-Z])(?<!\bMr)(?<!\bMs)(?<!\bMrs)(?<!\bDr)(?<!\bSr)(?<!\bSra)(?<!\bJr)(?<!\bSt)(?<!\bLt)(?<!\bSgt)(?<!\bCpt)(?<!\bCapt)(?<!\bCol)(?<!\bGen)(?<!\bProf)(?<!\bRev)(?<!\bDet)(?<!\bInsp)(?<!\bFr)\.\s|\s[-–—]\s|:\s", c)[0])
            if role == "cast" and not c and note and re.match(r"[A-Z]", note[1]) and len(note[1]) < 34 and not JUNK.search(note[1]) and lang in ("de", "it", "id"): c = note[1]
            out.append([n, links[int(i[1])] if i else None, c if 1 < len(c) < 44 and not re.match(r"(?i)(?:a|an|the|der|die|das|ein|eine|un|una|une|le|la|her|his)\s[a-z]", c) else ""])
    return out

def said(text, lang):
    """The same from ordinary sentences, for articles whose box leaves it out. Links count, and so do names of at least two words."""
    prose = re.sub(r"<ref[^>]*/\s*>|<ref.*?</ref>|<!--.*?-->", "", text, flags=re.S)
    while (u := re.sub(r"\{\{[^{}]*\}\}", "", prose)) != prose: prose = u
    prose = re.split(r"\n==", prose, maxsplit=1)[0]; out = {}
    for role, rx in SAID.get(lang, {}).items():
        # "Based on the novel written by Suzanne Collins" names the author of the book, not the screenwriter.
        if m := next((m for m in rx.finditer(prose) if role != "writer" or not BOOK.search(re.split(r"[.!?]\s|\n", prose[max(0, m.start() - 90):m.start()])[-1])), None):
            got = [[re.sub(r"['\u2019]s$|(?:\s+(?:de|la|del|von|van|der|den|di|da|dos|das|du|bin|al|el|ten|ter))+$", "", n), l, ""] for n, l, _ in names(m[1], lang, role) if l or len(n.split()) > 1 and not re.search(r"['\u2019]s$|\b(?:South|North|Netflix|Prime|Film|The)\b", n)]
            if got: out[role] = got[:12 if role == "cast" else 4]
    return out

ACTORS = re.compile(r"(?i)(?:(?:main|full|voice) )?cast|starring|actors|besetzung|distribution|reparto|elenco(?: principal)?|interpreti|repartiment|rollista|obsazení|rolverdeling|pemeran|в ролях|у ролях|актори|obsada|oyuncular|szereplők|näyttelijät")   # Headings below which a name on its own is an actor, not a character.
PLAYER = re.compile(r"(?i)\W*(?:actors?|actress(?:es)?|actor/actress|cast|artist|performer|played by|voice(?: actor)?|darsteller\w*|schauspieler\w*|sprecher\w*|acteurs?|actrices?|interprètes?|attor[ei]|interpret[ei]s?|actor/actriz|актёр\w*|актер\w*|исполнител\w*|актор\w*|herec|skådespelare|oyuncu|pemeran|演员|演員|俳優|キャスト|배우)\W*")
PART = re.compile(r"(?i)\W*(?:roles?|characters?|part|rolle[nr]?|figur|rôles?|personnages?|personagg\w+|ruol[oi]|personajes?|papel|personage[mn]?s?|роль|роли|персонаж\w*|role|postava|rol(?:len)?|karakter|peran|tokoh|角色|役名|役|배역|역할)\W*")
def table(t, stars=()):
    """The rows of a cast table as lines, "* Actor as Character", if its headings say which column is which. Now and then the two headings are mixed up. The stars named in the article's box show it."""
    out = []
    for part in re.findall(r"\{\|[^\n]*\n(.*?)\n\|\}", t, re.S):
        rows = [[re.sub(r"^\s*(?:[\w-]+\s*=\s*(?:\"[^\"]*\"|\S+)\s*)+\|(?!\|)", "", c).strip() for c in re.split(r"\|\||!!|\n\s*[|!]", re.sub(r"^\s*[|!]", "", row.strip()))] for row in re.split(r"(?:^|\n)\|-[^\n]*", re.sub(r"^\s*\|\+[^\n]*", "", part)) if row.strip()]
        head = next((i for i, r in enumerate(rows) if any(PLAYER.fullmatch(c) for c in r) and any(PART.fullmatch(c) for c in r)), None)
        if head is None: continue
        r = [c for c in rows[head]]; a = next(i for i, c in enumerate(r) if PLAYER.fullmatch(c)); b = next(i for i, c in enumerate(r) if PART.fullmatch(c))
        star = lambda k: sum(re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", r[k]).strip(" '").casefold() in stars for r in rows[head + 1:] if len(r) > k)
        if star(b) > star(a): a, b = b, a
        for r in rows[head + 1:]:
            r = [re.sub(r"^\(([^()]*)\)$", r"\1", c) for c in r]   # German tables put an actor in brackets who is only heard.
            if len(r) > max(a, b) and r[a]: out.append(f"* {r[a]} as {r[b]}" if r[b] else f"* {r[a]}")
    return out
def read(text, lang):
    """{"director": [[name, link, ""], ...], "writer": ..., "story": ..., "music": ..., "cast": [[name, link, character], ...]}"""
    out = {}; top = re.split(r"\n==[^=]", text, maxsplit=1)[0]
    found = {re.sub(r"[_\s]+", " ", k).strip().lower() for k in re.findall(r"(?:\n|\|)\s*\|?\s*([^\n|=\[\]{}<>]{2,40}?)\s*=", top)}
    for role in FIELDS:
        got = []
        for k in sorted((k for k in found if NAME.get(k) == role), key=lambda k: (k not in ("screenplay", "starring"), k)):
            for p in names(field(top, k), lang, role):
                if p[0].casefold() not in {g[0].casefold() for g in got}: got.append(p)
        if got: out[role] = got
    if m := HEAD.search(text):   # The cast list further down has everybody, and the characters.
        rest = re.sub(r"\bas\s*:?\s*\n\s*\*\*+\s*", "as ", text[m.end():])   # Several characters below one name: the first is the main one.
        rest = re.split(r"^={2,%d}[^=]" % len(m[1]), rest, maxsplit=1, flags=re.M)[0]; have = {p[0].casefold(): p for p in out.get("cast", [])}
        rest = re.sub(r"\{\{\s*Obsazení herec\s*\|(.+?)\|([^|{}\[\]]*?)\}\}", r"* \1 as \2", rest); rest = re.sub(r"\{\{\s*ВРолях\s*\|([^|{}]+)\|[^|{}]*\|([^|{}]*)\}\}", lambda m: f"* {m[1]} as {m[2]}" if m[2].strip() else f"* {m[1]}", rest)
        lines = [x for x in rest.split("\n") if re.match(r"\s*\*[^*]", x)] or table(rest, have) or [f"* {a} as {b}" for a, b in re.findall(r"^\|\s*((?:'''?)?\[\[[^\]\n]+\]\](?:'''?)?)\s*(?:\|\||\n\|)\s*(?:\w+\s*=\s*\W?\d+\W?\s*\|)?\s*(?![-+}])((?:\[\[[^\]\n]+\]\]|[^\n|]){1,60})", rest, re.M)]; sure = ACTORS.fullmatch(m[2].strip())
        for x in lines[:60]:
            for n, l, c in names(re.sub(r"\s*\{\{\s*(?:-|–|snd|spnd|spaced ndash)\s*\}\}\s*", " as ", x), lang, "cast")[:1]:
                if (h := have.get(n.casefold())): h[1] = h[1] or l; h[2] = h[2] or c
                elif c or l or sure and len(n.split()) > 1 and x.strip(" *.,;") == n: out.setdefault("cast", []).append([n, l, c]); have[n.casefold()] = out["cast"][-1]
    for role, people in said(text, lang).items():
        if role not in out: out[role] = people
    for k, v in CREW.findall(text):
        role = JOB.get(k.lower(), "writer")
        if role not in out and (got := names(v, lang, role)): out[role] = got[:4]
    return out
