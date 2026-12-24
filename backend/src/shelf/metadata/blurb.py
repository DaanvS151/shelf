"""What sells, cut out of a description: praise, prizes, sales, films, printings, reviews.

Rules, not a model. Whole sentences go; of a sentence that tells the story only an opening, an aside
or an adjective goes. A story can be about a prize or a film too, so those words alone are not
enough: the sentence has to speak of this book or its author. When in doubt a word of praise stays,
because half a sentence is worse.
"""

from __future__ import annotations

import re
from collections.abc import Collection, Sequence

from shelf.metadata.text import _ADVERT, SHORTEST_ABOUT, about_in, fold, in_one_script

_any = re.IGNORECASE

# -------------------------------------------------------------------------------- the words

_BOOK = (
    r"(?:novels?|novellas?|books?|stor(?:y|ies)|tales?|fables?|series|trilogy|saga|sequels?|epics?"
    r"|debut|memoirs?|thrillers?|classics?|instal?lments?|works? of|fiction"
    r"|roman|boek|verhaal|storie|reeks|debuut|bundel)"
)
# What a book can be called too, though these are other things as well.
_KIND = (
    r"(?:chronicle|account|narrative|history|biography|portrait|exploration|collaboration|blend"
    r"|commentary|collection|volume|chapter|satire|anatomy|ending|conclusion|finale)"
)
_WRITER = r"(?:authors?|novelists?|writers?|journalists?|storytellers?|skrywers?|skryfster)"
_VERY = (
    r"(?:utterly|completely|wholly|deeply|totally|truly|critically|widely|highly|internationally"
    r"|brilliantly|beautifully|superbly|masterfully|luminously|richly|hilariously|achingly|most)"
)
_PRAISE = (
    rf"(?:{_VERY}[ -](?:written|crafted|observed|drawn|told|reali[sz]ed|imagined|original)"
    rf"|(?:{_VERY}[ -])?(?:stunning|gripping|thrilling|breathtaking|spellbinding|compelling"
    r"|riveting|enthralling|engrossing|captivating|mesmeri[sz]ing|dazzling|exhilarating"
    r"|electrifying|unforgettable|unputdownable|brilliant|masterful|masterly|magnificent|superb"
    r"|marvell?ous|ravishing|awesome|extraordinary|incredible|amazing|wonderful|remarkable"
    r"|astonishing|spectacular|sensational|triumphant|acclaimed|celebrated|renowned|beloved"
    r"|best-loved|timeless|unparalleled|unsurpassed|groundbreaking|ground-breaking|breakthrough"
    r"|powerful|haunting|heart-?breaking|heart-?wrenching|heart-?warming|warm-hearted|moving"
    r"|touching|tantali[sz]ing|delightful|delicious|charming|beguiling|irresistible|fascinating"
    r"|exciting|fun|hilarious|funny|witty|quintessential|visionary|landmark|classic"
    r"|popular|famous|ambitious|original|unique|award-winning|prize-winning|best-?selling"
    r"|onvergeetlike|aangrypende|boeiende|briljante|meesterlike|bekroonde))"
)
_PRAISES = rf"{_PRAISE}(?:(?:,? and |,? en |, | ){_PRAISE})*"
_THE = (
    r"(?:\b(?:an?|the|this|these|his|her|die|hierdie|[A-Z]\w+['\u2019]s)|(?<!\w)['\u2019\u00b4]n)"
)
_ABOUT_BOOKS = re.compile(rf"\b(?:{_BOOK}|{_WRITER})\b", _any)

# Nobody says these in a story.
_SELLS = re.compile(
    r"(?:#\s?1|\b(?:New York|Sunday) Times|\bUSA Today)\W+(?:[\w#]+\W+){0,3}best-?\s?sell"
    r"|\b(?:from|by) (?:the )?(?:\w+[ -]+){0,5}best-?\s?selling\b"
    rf"|\b(?:best-?\s?selling|award-winning) (?:\w+ )?{_BOOK}\b"
    r"|\bbest-?\s?sell(?:ers? list|erdom)\b"
    r"|\b(?:million|thousand|\d[\d,. ]*000) (?:copies|readers)\b"
    r"|\bcopies (?:sold|shipped|in print)\b"
    r"|\bmillions of (?:copies|readers)\b|\blegions of [^.]*(?:readers|fans)\b"
    r"|\btranslated into (?:\w+ ){0,3}languages\b|\bbooktok\b|\btour de force\b"
    r"|\b(?:three|several|many|multiple|numerous|countless) (?:\w+ )?adaptations\b"
    r"|\bbookseller favou?rite\b|\bmust-read\b|\bpage-turner\b|\bhighly recommended\b"
    r"|\b(?:essential|triumphant|compelling|interesting) read\b|\bfeast for the (?:senses|mind)\b"
    r"|\bnow an? (?:\w+ ){0,3}(?:motion picture|film|movie|(?:tv|television|netflix) series)\b"
    r"|\bmajor (?:motion picture|film|movie)\b|\bfeature films\b|\bfilm franchise\b"
    r"|\b(?:film|movie|tv) tie-in\b|\bsoon to be a (?:major|film|movie|motion)\b"
    r"|\b(?:this|new|revised|updated|anniversary|deluxe|expanded|paperback|hardcover|hardback"
    r"|kindle|digital) (?:\w+ ){0,2}edition\b|\bthese (?:\w+ ){0,2}editions\b"
    r"|\bphotographic covers?\b|^\W*(?:for the first time, )?an edition of\b"
    r"|\breading group guide\b|\b(?:fore|after)word\b|\bintroduction by [A-Z]"
    r"|\bfrom the author of\b"
    rf"|^(?:from|by|van) (?:the |die )?(?:[\w#'\u2019-]+[ -]+){{0,6}}{_WRITER} (?:of|van)\b"
    r"|\bbonus (?:material|content|chapter)|\bexclusive extras?\b"
    r"|\b(?:short|long)-?listed for\b|\b100 (?:best|greatest)\b"
    r"|\b(?:nebula|hugo|booker|newbery|whitbread|costa) (?:award|prize|medal)s?\b"
    r"|\bnational book award\b"
    r"|\b(?:critical|critic|reviewer)s?['\u2019]? (?:acclaim|praise|success)\b"
    r"|\breception of the book\b|\bwell[- ]received\b|\bbeen (?:named|voted) (?:one|a|the)\b"
    r"|\bblitsverkoper|\btopverkoper|\beksemplare\b.*\bverkoop\b|\bbekroon met\b"
    r"|\b(?:hertzog|hofmeyr|m-net-|atkv-)\w*pr[yu]s|^(?:for )?ages \d",
    _any,
)
# These can be the story as well, unless the sentence speaks of the book.
_HONOURED = re.compile(
    r"\bbest-?\s?sell\w*|\b(?:award|prize|medal)s?\b|\b\w+prys\b|\bbekroon\w*|\bacclaimed\b", _any
)
_FILMED = re.compile(
    r"\b(?:film|movie|motion picture|television|tv)\b|\badaptations?\b|\bverfilm\w*|\bfilmed\b"
    r"|\bstarring\b|\b\d+ pages\b|\bcopies\b|\bpoll\b|\bpaperback\b",
    _any,
)
_THE_AUTHOR = re.compile(
    rf"\bis the (?:[\w-]+ ){{0,3}}{_WRITER} of\b|\blives (?:in|with)\b|\bhas written\b"
    r"|\breturns with an?\b",
    _any,
)
_THE_BOOK = re.compile(
    rf"^\W*(?:(?:this|hierdie) (?:[\w'\u2019-]+ ){{0,2}}{_BOOK}\b"
    rf"|(?:the|die) (?:[\w'\u2019-]+ ){{0,2}}{_BOOK}\b"
    r"(?! (?:her|his|he|she|they|that|behind|of|about|wat|sy|hy|oor|van))|adapted\b"
    r"|it (?:has )?(?:won|received|sold)\b|winner of|wenner van)",
    _any,
)
# How good it is, in a sentence that speaks of books or writers.
_GLOWS = re.compile(
    rf"{_THE} {_PRAISES}(?: [\w'\u2019,-]+){{0,4}} {_BOOK}\b"
    rf"|\b{_BOOK} (?:is|remains|was) (?:[\w-]+ ){{0,3}}{_PRAISE}\b"
    r"|\b(?:masterpiece|masterwork|triumph of (?:storytelling|imagination)"
    r"|literary (?:sensation|achievement|event)|(?:master|gifted) storyteller"
    r"|storyteller of"
    r"|(?:breathtaking|stunning) (?:achievement|accomplishment|skill)|will (?:delight|enthrall?)"
    rf"|(?:completely|utterly|truly|simply) {_PRAISE}"
    r"|captivat(?:ed|ing) (?:audiences|readers|millions)|stolen the hearts"
    r"|(?:hailed|praised|acclaimed) (?:as|by|for)|hailed an?|critics|classic of|best works"
    r"|of (?:our|all) (?:time|age)|unsurpassed|timeless"
    r"|(?:(?:one|some) of (?:the|our)|his|her|\w+['\u2019]s) (?:[\w-]+,? ){0,4}"
    r"(?:greatest|finest|funniest|best|important|original|enduring|remarkable|essential"
    r"|influential|visionary)(?:,? \w[\w-]*){0,5} (?:novelists?|writers?|storytellers?"
    r"|satirists?|novels?|books?|works?|epics?|series|classics?|portraits? of)"
    rf"|(?:greatest|finest|best) {_BOOK}"
    r" (?:in the (?:\w+ )?language|ever|of the (?:year|\w+ century))"
    r"|(?:place|father)\b[^.]*\b(?:literature|novel)|meesterwerk|mees geliefde)\b",
    _any,
)
# People doing things: it is the story, however well that is told.
_TELLS = re.compile(
    r"\b(?:who|whose|whom|wie|wat)\b"
    r"|\b(?:when|after|until|where|while|if|wanneer|terwyl|toe)"
    r" (?:he|she|they|his|her|their|the|an?|two|one|hy|sy|hulle|die|'n)\b"
    r"|\bas (?:he|she|they|his|her|their)\b",
    _any,
)
_REVIEW = re.compile(
    r"[\"\u201d]\s*(?:[-\u2013\u2014]+|\()\s*(?:the )?[A-Z][^.!?]{0,60}[).]*$"
    r"|^[-\u2013\u2014]+\s*(?:the )?[A-Z][^.!?]{0,60}\.?$"
)
# "OATHS SWORN . . ."
_SHOUTS = re.compile(r"^\W*(?:[A-Z][A-Z'\u2019-]+[ ,]+)+[A-Z][A-Z'\u2019-]+[ ,]*(?:\. ?\.|…|!|$)")
# "This is a novel.": nothing but praise was in it.
_BARE = re.compile(
    rf"^(?:.{{1,60}} is )?(?:an?|the|['\u2019]n) (?:[\w-]+ ){{0,3}}{_BOOK}\W*$", _any
)
_GOES_ON = re.compile(r"^\W*(?:it|this|the (?:\w+ )?(?:film|movie|book|novel))\b", _any)
# It leans on the sentence before.
_LEANS = re.compile(
    r"^\W*(?:(?:and|but|yet|so|then|for|now|en|maar) (?:it )?)?(?:he|she|they|his|her|their"
    r"|him|them|these|those|such|both|neither|each|hy|sy|hulle|haar|hul)\b|^\W*(?:and|but|yet) it\b"
    rf"|^\W*this (?!is\b|(?:[\w'\u2019-]+ ){{0,3}}(?:{_BOOK}|{_KIND})\b)"
    r"|(?-i:^\W*\w[^A-Z]*, (?:he|she|they|hy|sy|hulle) )",  # "Infusing his works with romance, he"
    _any,
)

# ----------------------------------------------------------------- parts that go by themselves

# "In this stunning sequel, Eragon …": what follows is a sentence of its own.
_OPENING = re.compile(
    rf"^(?:in (?=[^,]*\b{_PRAISE}\b)(?:this|hierdie|his|her|their) (?:most )?"
    rf"(?:[\w'\u2019-]+,? (?:and |yet |en )?){{0,5}}?"
    rf"(?:{_BOOK}|{_KIND}|tragedy|comedy)(?: yet)?"
    r"|in the tradition of [^,]+(?=, (?:an?|the|this) )"
    r"|(?:\w+ )?(?:hailed|praised|regarded) as [^,]+"
    r"|winner of [^,]+|an? [^,]*(?:sensation|bestseller)), "
    r"(?![^.]*\b(?:prize|award|medal)s?\b)"
    r"(?=[A-Z]|an? |two |three |this |he |she |they |we |['\u2019]n "
    r"|the (?!first|second|third|last|final|\w+th\b))"
    r"|^winner of [^,]*?(?:prize|award|medal)s? (?=this |the |an? )",
    _any,
)
# "From the author of X, a story of …", and the same in the middle.
_FROM_AUTHOR = re.compile(
    rf"(?:^|, )(?:from|by|van) (?:the |an? |die )?(?:[\w#'\u2019-]+[ -]+){{0,6}}"
    rf"{_WRITER} (?:of|van) [^,.;:!?]+, ?"
    r"(?=(?:that|which|set|about|this|comes|is|follows|an?|the|wat|['\u2019]n)\b)",
    _any,
)
# "A gripping, unforgettable novel" -> "A novel"
_ADJECTIVES = re.compile(
    rf"(?:^|(?<!one of )(?<!some of )(?P<the>{_THE}) (?<!the (?=most ))){_PRAISES},? "
    rf"(?!(?:and|but|yet|or|en) )(?=(?:\w[\w'\u2019-]* ){{0,3}}(?:{_BOOK}|{_KIND})\b)",
    _any,
)
# "by Nobel Prize-winning British author" -> "by British author", if that is who wrote it
_HONOURS = re.compile(
    r"(?:\b(?P<the>[Aa]n?) )?(?:(?:[A-Z][\w'\u2019]+ )+(?:Prize|Award)-winning"
    r"|(?:(?:#\s?1|New York Times|Sunday Times|[Ii]nternational(?:ly)?) )*[Bb]est-?selling"
    rf"|[Aa]ward-winning|(?:[Cc]ritically )?[Aa]cclaimed) (?=(?:\w+ ){{0,2}}{_WRITER}\b)"
)
_CREDIT = re.compile(
    r"(?:^|(?<=[\s.!?…\"\u201d]))\s*(?:[-\u2013\u2014]+\s*|[(\[])(?:from |provided by |source: ?)?"
    r"(?:the )?(?:publisher|(?:book |dust )?jacket|(?:back )?cover|inside flap"
    r"|container|amazon|goodreads|w\. ?w\. ?norton)\b[^.\n]{0,30}"
    r"(?:\.com)?[.)\]]*\s*$",
    _any,
)
# "Also contained in:" and all that comes after it.
_LISTS = re.compile(
    r"^\W*(?:(?:also )?contain(?:s|ed in)|see also|preceded by|followed by)\b\W*(?::|$).*",
    _any | re.MULTILINE | re.DOTALL,
)
# Contents ("The raven --"), or a page of the book itself.
_NO_TEXT = re.compile(r"\s--\n|^\W*(?:from the book|excerpt)\s*:", _any)

_GLUED = re.compile(r"(?<=[A-Za-z]{2}[.!?])(?=[A-Z][a-z])|(?<=[a-z][.!?][\"\u201d])(?=[A-Z][a-z])")
_ENDS = re.compile(
    r"[.!?…][\"\u201d\u2019')]*\s+(?=[\"\u201c\u2018]?(?:[A-ZÀ-Þ\d]|['\u2019\u00b4]n\s))"
)
_NO_END = re.compile(
    r"(?:^|[\s(.\"\u201c])(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Prof|Sgt|Capt|Lt|Col|Gen|Jr|Sr|No"
    r"|Vol|vs|Mnr|Mev|Ds)\.\s+$"
)


def _is_open(piece: str) -> bool:
    return piece.count('"') % 2 == 1 or piece.count("\u201c") > piece.count("\u201d")


def _sentences(line: str) -> list[str]:
    """What somebody says stays in one piece."""
    out, start, quotes = [], 0, not _is_open(line)
    for end in _ENDS.finditer(line):
        piece = line[start : end.end()]
        if not (_NO_END.search(piece) or (quotes and _is_open(piece))):
            out.append(piece.strip())
            start = end.end()
    return [*out, line[start:].strip()] if line[start:].strip() else out


def _tidy(text: str) -> str:
    """The marks of a library around it: a credit, quotes around every paragraph, dashes."""
    bare = _LISTS.sub("", _CREDIT.sub("", text)).strip()
    if bare[:1] == bare[-1:] == '"' and (bare.count('"') == 2 or '" "' in bare):
        bare = bare[1:-1].replace('" "', " ")
    bare = re.sub(r"\*([^*\n]+)\*", r"\1", bare)
    bare = _GLUED.sub(" ", bare)
    bare = re.sub(r"(?<=prize|award)\s*[-\u2013\u2014]+\s*winning", "-winning", bare, flags=_any)
    return re.sub(r" ?-- ?", "\u2014", bare)


def _capital(text: str) -> str:
    return re.sub(r"^((?:['\u2019\u00b4]n )?)(\w)", lambda m: m[1] + m[2].upper(), text)


def _closed(match: re.Match[str]) -> str:
    """What stands between the two parts of the sentence around an aside."""
    before, after = match.string[: match.start()], match.string[match.end() :]
    if not before:
        return ""
    return ", " if "," in before or re.match(r"(?:an?|the)\b|\W", after, _any) else " "


def _plain(match: re.Match[str]) -> str:
    the = match["the"] or ""
    if the.lower() in {"a", "an"}:
        vowel = re.match(r"[ai]|e(?!u)|o(?!ne)|u(?!ni|s[ei])", match.string[match.end() :], _any)
        the = the[0] + ("n" if vowel else "")
    return f"{the} " if the else ""


def _named(text: str, authors: Sequence[str]) -> re.Pattern[str] | None:
    """How the text speaks of who wrote it: the surname alone once the whole name was there."""
    names = []
    for author in authors:
        first, last = author.split()[:1], author.split()[-1:]
        if len(author.split()) > 1 and (letters := re.match(r"\w+", first[0])):
            whole = rf"\b{letters[0]}[\w.]*\W+(?:[\w.]+\W+){{0,3}}?{re.escape(last[0])}\b"
            names.append(rf"\b{re.escape(last[0])}\b" if re.search(whole, text) else whole)
    return re.compile("|".join(names)) if names else None


def without_selling(text: str, title: str, authors: Sequence[str]) -> str:
    """The description without what sells it. Can be empty."""
    named = _named(text, authors)
    # One or two words can be a person in it: "Emma", "Oliver Twist".
    long_title = fold(title) if len(title.split()) > 2 else None

    def trimmed(sentence: str) -> str:
        told = _FROM_AUTHOR.sub(_closed, _OPENING.sub("", sentence))
        if _ABOUT_BOOKS.search(told):
            told = _ADJECTIVES.sub(_plain, told)
        if named and named.search(told):
            told = _HONOURS.sub(_plain, told)
        return told if told == sentence else _capital(told)

    def sells(sentence: str, told: str, after_a_cut: bool) -> bool:
        """``told`` is what is left of the sentence."""
        if _ADVERT.search(told) or _SELLS.search(told) or _REVIEW.search(told):
            return True
        in_capitals = _SHOUTS.search(told) or (told.isupper() and len(told) > 20)
        if in_capitals and fold(title) not in fold(told):
            return True
        goes_on = after_a_cut and bool(_GOES_ON.search(told))
        author = bool(named and named.search(told))
        if author and _THE_AUTHOR.search(told):
            return True
        its = goes_on or _THE_BOOK.search(told) or (long_title and long_title in fold(told))
        if (its and _FILMED.search(told)) or ((its or author) and _HONOURED.search(told)):
            return True
        if told != sentence and _BARE.search(told):
            return True
        bookish = its or author or _ABOUT_BOOKS.search(told)
        return bool(bookish and _GLOWS.search(told) and not _TELLS.search(told))

    lines = []
    cut = False  # the sentence before is gone
    for line in text.split("\n"):
        kept = []
        for sentence in _sentences(line):
            told = trimmed(sentence)
            cut = sells(sentence, told, cut) or (cut and bool(_LEANS.search(told)))
            if not cut:
                kept.append(told)
        if fold(" ".join(kept)) != fold(title):  # the title as a heading
            lines.append(" ".join(kept))
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def synopsis(
    text: str | None,
    source: str,
    title: str,
    authors: Sequence[str],
    languages: Collection[str | None],
) -> tuple[str, str] | tuple[None, None]:
    """What a catalogue tells about a book, fit to keep, and where it is from: the ``source``, or
    ``source-shortened``. Nothing when nobody here reads it or too little is left."""
    plain = about_in(text, languages)
    if not plain or not in_one_script(plain) or _NO_TEXT.search(plain):
        return None, None
    tidy = _tidy(plain)
    told = without_selling(tidy, title, authors)
    if len(told) < SHORTEST_ABOUT:
        return None, None
    return told, source if told.split() == tidy.split() else f"{source}-shortened"
