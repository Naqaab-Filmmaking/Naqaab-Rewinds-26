"""The characteristics films are compared on.

THEMES  what a film is about. Each has a label, the words that hint at it in a synopsis, and the words that name it in a Wikipedia category.
MOODS   how it feels, on five scales from -1 to 1, worked out from genres, themes and a few telling words.

To add a characteristic, add a line to THEMES and run `python update.py taste`. Nothing else has to change."""
import re

# key: (label, words in a synopsis or plot, words in a category). Words match from their start: "aveng" finds avenge, avenger and avenging. A $ ends the word.
THEMES = {
    "revenge": ("Revenge", "reveng aveng vengeance vengeful retribution vendetta", "revenge vigilante"),
    "family": ("Family ties", "estranged siblings brothers$ sisters$ grandmother grandfather grandparent reconcil fatherhood motherhood stepfather stepmother father|and|son mother|and|daughter father|and|daughter mother|and|son his|father her|father his|mother her|mother family|secrets family|home", "families siblings brothers sisters father mother parent grandparent parenting inheritance"),
    "love": ("Love story", "falls|in|love fall|in|love falling|in|love romance love|story lovers love|triangle soulmate first|love lover true|love", "romance romantic unrequited"),
    "marriage": ("Marriage", "marriage married marry wedding bride groom$ husband wife divorc newlywed honeymoon matchmak fiance", "marriage wedding divorce infidelity"),
    "coming": ("Growing up", "coming-of-age coming|of|age teenage teenager adolescen growing|up puberty childhood boyhood girlhood", "coming-of-age teenage teen adolescence"),
    "school": ("School and college", "high|school school college university student classmate teacher professor campus", "school university student educator teacher college"),
    "friends": ("Friendship", "friendship best|friend old|friends group|of|friends childhood|friend friends", "friendship friends"),
    "grief": ("Grief and loss", "grief griev mourn bereave widow funeral loss|of|his loss|of|her loss|of|their death|of|his death|of|her death|of|their tragic|death", "grief death widow funeral"),
    "gangs": ("Gangs and underworld", "gangster mafia mobster cartel underworld drug|lord drug|ring gangs$ gang|war gang|leader gang|member criminal|gang smuggl crime|boss kingpin drug|deal", "organised|crime gangster mafia smuggling illegal|drug yakuza triad"),
    "police": ("Police and detectives", "detective investigat police cop$ cops$ trooper inspector sheriff forensic", "police detective"),
    "murder": ("Murder", "murder killer$ killing whodunit homicide killed body|is|found corpse", "murder whodunit matricide patricide"),
    "serial": ("Serial killers", "serial|killer slasher masked|killer psychopath sadistic", "serial|killer slasher"),
    "heist": ("Heists and cons", "heist robbery robber con|artist con|man thief thieves steal stolen loot scam swindl", "heist robbery con|artist theft"),
    "spies": ("Spies and agents", "spy$ spies espionage secret|agent cia$ mi6 fbi$ undercover intelligence|agency covert double|agent", "spy espionage intelligence|agency research|&|analysis mi6 undercover"),
    "court": ("Law and justice", "courtroom court lawyer attorney trial$ judge$ wrongful verdict lawsuit prosecutor", "legal courtroom lawyer justice wrongful law$"),
    "politics": ("Politics and power", "politic election minister$ corrupt government president senator dictator regime activis protest revolution", "politic corruption election activist communism dictator rebellion presidents"),
    "war": ("War", "war$ soldier army military battle|of battlefield troops wartime veteran invasion warzone genocide", "war$ military veteran battle genocide soldiers"),
    "survival": ("Survival", "surviv stranded trapped wilderness lost|at|sea stay|alive hunted", "survival death|games escape"),
    "disaster": ("Disaster", "apocalyp disaster pandemic virus outbreak earthquake tsunami asteroid plague end|of|the|world catastroph", "apocalyptic disaster viral|outbreak impact|events dystopian pandemic"),
    "monsters": ("Monsters and creatures", "monster creature shark zombie undead vampire werewol kaiju dinosaur beast predator", "monster shark zombie vampire werewolves kaiju dinosaur natural|horror"),
    "ghosts": ("Ghosts and curses", "ghost haunt evil|spirit possessed possession exorcis curse demon$ demons$ demonic paranormal supernatural entity", "ghost haunted supernatural possession exorcism curse demon"),
    "occult": ("Cults and witchcraft", "witch occult cult$ ritual satan black|magic sorcer sect$", "witchcraft cults satanism occult folk|horror"),
    "mind": ("Mind games", "paranoi obsess nightmare sanity hallucinat delusion memory|loss amnesia psychologic manipulat descends|into", "psychological amnesia mind|control memory stalking"),
    "time": ("Time and other worlds", "time|loop time|travel parallel|universe parallel|world alternate|reality multiverse travels|back|in|time another|world reincarnat", "time|travel time|loops parallel|universes reincarnation isekai"),
    "space": ("Space and aliens", "outer|space astronaut alien$ aliens planet galaxy extraterrestrial spaceship spacecraft interstellar", "space|adventure outer|space extraterrestrial alien astronaut"),
    "tech": ("AI and technology", "artificial|intelligence ai$ robot android virtual|reality algorithm hacker cyber simulation deepfake", "artificial|intelligence robots android virtual|reality technological hacking cyberpunk video|games"),
    "myth": ("Magic and myth", "magic myth legend$ legends$ god$ gods goddess prophecy wizard fairy dragon folklore enchanted sacred divine", "magic mythology deities fairy|tale folklore sword|and|sorcery ramayana mahabharata princess"),
    "heroes": ("Superheroes", "superhero super|hero superpower super|power supervillain", "superhero marvel dc|comics"),
    "fighters": ("Fighters and assassins", "martial|art kung|fu assassin hitman mercenar bounty|hunter fighter warrior swordsman samurai ninja bodyguard", "martial|arts assassin hitmen samurai mercenar gun|fu bodyguard"),
    "sport": ("Sport", "football cricket boxing boxer wrestl championship athlete coach$ tournament racing olympic basketball soccer runner tennis hockey", "sports football cricket boxing wrestling basketball racing ice|hockey athletics sportspeople"),
    "music": ("Music", "singer band$ musician concert rapper album songwriter orchestra music pop|star composer guitarist tour$ idol", "musical concert singers music rock|music hip|hop k-pop opera"),
    "dance": ("Dance", "dance dancing ballet choreograph", "dance ballet"),
    "showbiz": ("Film, stage and fame", "actor$ actress filmmak film|director movie|star theatre theater hollywood bollywood celebrity fame$ stardom comedian audition", "actors filmmaking entertainers film|directors theatre television comedians films|about|films"),
    "artists": ("Artists and writers", "writer$ novelist painter poet artist$ author$ sculptor photographer", "writers painters artists poets photographers"),
    "food": ("Food", "chef restaurant cook cuisine bakery culinary recipe", "chefs food cooking restaurants chocolate"),
    "journey": ("Journeys", "road|trip journey|across journey|through journey|to voyage trek$ pilgrimage expedition travels adventure$ adventures$ sets|out|on", "road|movies vacationing tourism travel treasure"),
    "christmas": ("Christmas", "christmas santa$ holiday|season", "christmas santa"),
    "animals": ("Animals", "dog$ dogs$ cat$ cats$ puppy animal horse wolf wolves elephant bird bear$ tiger lion", "animals dogs cats horses birds wolves elephants pets talking|animals"),
    "queer": ("LGBTQ lives", "queer gay$ lesbian transgender trans$ bisexual same-sex drag|queen homosexual lgbt nonbinary non-binary", "lgbt gay lesbian transgender gender|transition"),
    "women": ("Women's lives", "feminis patriarch misogyn sexism women's housewife pregnan abortion", "women feminist pregnancy violence|against|women"),
    "faith": ("Faith", "faith$ church priest nun$ nuns$ monk religio temple bishop pastor christian muslim islam jesus prayer spiritual", "religio christian catholic islam hindu god$ buddhis jews nuns"),
    "migration": ("Migration and roots", "immigra migrant refugee diaspora asylum exile undocumented homeland foreign|country", "immigration refugees migrant immigrant diaspora"),
    "society": ("Class and injustice", "caste racis discriminat inequality poverty slum oppress injustice marginali working-class exploitation", "caste racism social|class poverty social|issues discrimination slavery police|brutality"),
    "village": ("Village and small town", "village small|town rural farm$ farmer countryside", "rural farmers villages small|town"),
    "sea": ("Sea and islands", "island$ ocean sea$ sailor fisherman fishermen ship$ beach submarine coast", "seas islands sailing fishermen pirates beaches submarine"),
    "nature": ("Nature and climate", "climate|change environmental forest jungle wildlife ecolog glacier mountain nature|and", "environmental climate nature forests mountaineering"),
    "illness": ("Illness and recovery", "cancer illness disease depress dementia alzheimer addict alcoholi mental|health terminally|ill terminal|illness disab autis", "cancer mental|health depression alcoholism addiction disability alzheimer hiv disease blind"),
    "abuse": ("Abuse and trauma", "abuse abusive rape sexual|assault domestic|violence traffick trauma", "abuse rape domestic|violence trafficking"),
    "age": ("Later life", "elderly retirement aging ageing old|man old|woman nursing|home pensioner seventy eighty", "old|age"),
    "money": ("Money and ambition", "business startup entrepreneur ceo$ debt wealth billionaire millionaire fortune corporate bankrupt", "business wealth companies gambling upper|class"),
    "work": ("Working life", "workplace office$ offices$ coworker co-worker colleague boss$ career intern$ interns$ magazine newspaper employe corporate fashion salesm fired$ assistant$", "workplace fashion journalism newspapers advertising office"),
    "true": ("True story", "true|story real-life real|life true|events based|on|the|life real|events", "biographical actual|events real|people memoirs non-fiction biograph historical|drama docudrama"),
    "royal": ("Kings and old worlds", "king$ queen$ prince$ princess empire emperor century kingdom colonial dynasty royal medieval ancient", "royalty century historical middle|ages period empire"),
    "missing": ("Missing and kidnapped", "kidnap abduct missing disappear hostage vanish captive ransom", "missing|people kidnapping abduction hostage"),
    "prison": ("Prison", "prison jail inmate convict$ incarcerat prisoner death|row", "prison capital|punishment"),
    "secrets": ("Secrets and betrayal", "secret betray affair$ infidel deceit deception blackmail conspiracy hidden|truth dark|past lies$ cover-up", "infidelity conspiracy blackmail adultery"),
    "identity": ("Swapped identities", "body|swap swap imposter impostor mistaken|identity doppelg false|identity lookalike pretend", "body|swapping lookalikes impostors identity"),
    "online": ("Life online", "influencer social|media viral online internet dating|app podcast livestream youtube streamer", "social|media internet influencers podcasts"),
}
# These words are often only a figure of speech ("haunted by her past"), so a theme here counts in full only for a film of a fitting genre.
FITS = {k: set(g.split(",")) for k, g in {"ghosts": "Horror,Fantasy,Mystery,Thriller,Animation", "occult": "Horror,Fantasy,Mystery,Thriller,Documentary", "monsters": "Horror,Fantasy,Science fiction,Animation,Adventure,Action", "myth": "Fantasy,Animation,Adventure,Family,Horror,Action,Religion,Music", "space": "Science fiction,Animation,Fantasy,Adventure,Documentary",
    "serial": "Horror,Thriller,Crime,Mystery", "survival": "Thriller,Horror,Action,Adventure,War,History,Science fiction,Documentary", "disaster": "Thriller,Horror,Action,Science fiction,Adventure,Documentary,History", "war": "War,Action,History,Drama,Documentary,Biography,Thriller", "fighters": "Action,Thriller,Crime,Adventure,Animation,Fantasy,History", "heroes": "Superhero,Action,Science fiction,Animation,Fantasy,Comedy", "mind": "Horror,Thriller,Mystery,Drama,Science fiction,Crime"}.items()}
def words(s):
    """'secret|agent cia$' -> a pattern for 'secret agent...' or the whole word 'cia'."""
    return re.compile(r"(?<![\w-])(?:" + "|".join(re.escape(w.rstrip("$")).replace(r"\|", r"[\s,-]+") + (r"(?![\w-])" if w.endswith("$") else "") for w in s.split()) + ")", re.I)
IN_TEXT = {k: words(v[1]) for k, v in THEMES.items()}; IN_CATS = {k: words(v[2]) for k, v in THEMES.items()}; LABEL = {k: v[0] for k, v in THEMES.items()}
# Categories that say who made a film, or where, and nothing about the story.
DULL = re.compile(r"directed by|produced by|written by|scored by|screenplays by|\bstubs?\b|language .*films$|shot in|(?:Pictures|Studios|Entertainment|company\)|Productions) films|upcoming|distributed|debut|IMAX|3D films|4DX|ScreenX|D-Box|Dolby|original films|production (?:company|companies)|set in (?!the \d|\d|space|schools?|prison|forests|hotels)|articles|Wikipedia|deaths|births", re.I)

# Scales: light(-1) to dark(1), calm to intense, real to fantastic, cool to warm-hearted, small to epic.
MOODS = ("dark", "intense", "fantastic", "warm", "epic")
FEEL = {   # genre or theme: how far it pushes each scale, in the order of MOODS
    "Drama": (.2, -.1, -.2, .2, -.1), "Comedy": (-.8, -.2, 0, .4, -.2), "Thriller": (.6, .8, 0, -.4, .1), "Documentary": (0, -.5, -1, 0, -.3), "Romance": (-.3, -.4, -.1, .9, -.1), "Horror": (1, .8, .5, -.7, 0), "Action": (.2, 1, .1, -.3, .6), "Crime": (.7, .5, -.2, -.4, 0),
    "Animation": (-.5, 0, .7, .4, .2), "Family": (-.8, -.3, .3, .9, 0), "Fantasy": (0, .2, 1, .1, .6), "History": (.2, 0, -.4, 0, .6), "Science fiction": (.2, .4, .9, -.1, .6), "Mystery": (.5, .4, .1, -.3, 0), "Adventure": (-.3, .5, .4, .2, .8), "Music": (-.4, -.1, -.2, .5, .1), "Biography": (0, -.2, -.6, .2, .2),
    "War": (.8, .7, -.5, -.1, .9), "Sport": (-.3, .4, -.4, .5, .2), "Superhero": (0, .8, .9, 0, 1), "Religion": (0, -.3, .1, .4, .1), "Western": (.3, .6, -.1, -.2, .5),
    "revenge": (.7, .8, 0, -.4, .2), "family": (0, -.2, 0, .7, -.2), "love": (-.2, -.3, 0, .9, -.1), "marriage": (-.1, -.2, 0, .5, -.3), "coming": (-.1, -.2, 0, .5, -.3), "friends": (-.3, 0, 0, .6, -.1), "grief": (.7, -.3, 0, .4, -.3), "gangs": (.7, .8, 0, -.5, .2), "police": (.4, .5, 0, -.3, 0), "murder": (.8, .6, 0, -.6, 0), "serial": (1, .9, 0, -.8, 0),
    "heist": (0, .7, 0, -.1, .1), "spies": (.3, .8, 0, -.4, .5), "politics": (.4, .1, -.3, -.2, .2), "war": (.7, .6, -.3, -.1, .7), "survival": (.6, .9, .1, -.1, .4), "disaster": (.7, .8, .4, -.2, .8), "monsters": (.6, .8, .9, -.4, .5), "ghosts": (.8, .6, .8, -.4, 0), "occult": (.9, .6, .7, -.6, 0), "mind": (.8, .5, .2, -.5, -.2), "time": (0, .2, .9, .1, .3), "space": (.1, .4, .9, 0, .8),
    "tech": (.3, .3, .6, -.2, .2), "myth": (0, .2, .9, .1, .6), "heroes": (0, .8, .9, 0, .9), "fighters": (.3, 1, .1, -.3, .5), "christmas": (-.8, -.3, .1, .9, -.1), "animals": (-.5, -.1, .1, .7, 0), "journey": (-.3, .1, .1, .3, .4), "abuse": (.9, .3, -.3, -.3, -.2), "illness": (.5, -.2, -.3, .3, -.3), "royal": (.1, .1, .1, 0, .7), "prison": (.7, .4, -.2, -.3, 0), "missing": (.6, .6, 0, -.2, 0), "food": (-.5, -.4, -.1, .6, -.2), "dance": (-.5, 0, 0, .5, 0), "sport": (-.3, .4, -.4, .5, .2),
}
TELLING = [(words(w), v) for w, v in {
    "hilarious hilarity comic comedic quirky zany laugh feel-good lighthearted playful": (-.8, 0, 0, .4, 0), "chilling terrify brutal gruesome sinister gritty bloody bleak harrowing disturbing deadly horrif": (.9, .6, 0, -.6, 0), "heartwarming tender touching uplifting heartfelt gentle bittersweet intimate": (-.2, -.5, 0, .9, -.3),
    "race|against|time explosive high-stakes relentless pulse-pounding dangerous": (.3, .9, 0, -.3, .2), "epic grand legendary sweeping massive": (0, .3, .1, 0, .8), "surreal dreamlike strange mysterious eerie": (.3, 0, .6, -.2, 0)}.items()]
