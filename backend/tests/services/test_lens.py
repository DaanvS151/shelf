""" "Do I have this?" What the lens says about a book in the hand or a shelf in a shop."""

import asyncio
import uuid
from types import SimpleNamespace

import cv2
import httpx
import numpy as np
import pytest
from pydantic_ai import BinaryContent, ModelHTTPError, ModelResponse, TextPart, ToolCallPart
from pydantic_ai.models.function import FunctionModel

from shelf.ai.lens import LensBook, LensReading
from shelf.ai.web import Web
from shelf.api.app import create_app
from shelf.api.deps import get_reading_room, get_services, get_visitor
from shelf.config import Settings
from shelf.domain.types import BookCandidate
from shelf.imaging import encode_jpeg
from shelf.metadata import MetadataResolver, OpenLibrarySource, RetryPolicy
from shelf.metadata.base import create_http_client
from shelf.metadata.text import fold
from shelf.services import lens as lens_module
from shelf.services.enrich import Enricher
from shelf.services.lens import LensService, own
from shelf.services.library_view import LibraryView
from shelf.services.ops import apply_op
from shelf.services.snapshot import build_snapshot
from shelf.storage import Storage
from tests.fake_web import FakeWeb
from tests.virtual_shelf import build_house

OUR_DUNE, OTHER_DUNE, EMMA = "9780441013593", "9780340960196", "9780141439587"
MESSIAH, UNKNOWN = "9780593098233", "9780060175405"
BARCODES = {  # what the edition is called, and which work it is
    OTHER_DUNE: ("Dune", "Dune"),
    EMMA: ("Emma", "Emma"),
    MESSIAH: ("Dune Messiah (Dune Chronicles, Book 2)", "Dune Messiah"),
}


def volume(number, title, **more):
    return {"title": title, "position": str(number), "number": float(number), **more}


def our_library() -> LibraryView:
    """Dune, a Greene omnibus, Northern Lights and all of Tolkien's trilogy in one volume.
    Piranesi and Shantaram are on the wish list; the catalogue only knew the first."""
    names = {
        "herbert": "Frank Herbert",
        "greene": "Graham Greene",
        "pullman": "Philip Pullman",
        "tolkien": "J. R. R. Tolkien",
        "clarke": "Susanna Clarke",
    }
    return LibraryView(
        {
            "me": "reader",
            "authors": [{"id": key, "name": name} for key, name in names.items()],
            "works": [
                {"id": "dune", "title": "Dune", "authors": ["herbert"]},
                {"id": "novels", "title": "Collected Novels", "authors": ["greene"]},
                {"id": "brighton", "title": "Brighton Rock", "authors": ["greene"]},
                {"id": "northern", "title": "Northern Lights", "authors": ["pullman"]},
                {"id": "rings", "title": "The Lord of the Rings", "authors": ["tolkien"]},
                {"id": "piranesi", "title": "Piranesi", "authors": ["clarke"]},
            ],
            "copies": [
                {"id": "our-dune", "work": "dune", "status": "on_shelf", "isbn": OUR_DUNE},
                {"id": "our-novels", "work": "novels", "status": "lent", "contents": ["brighton"]},
                {"id": "our-northern", "work": "northern", "status": "on_shelf"},
                {"id": "our-rings", "work": "rings", "status": "on_shelf"},
            ],
            "items": [],
            "series": [
                {
                    "id": "s-dune",
                    "name": "Dune",
                    "volumes": [
                        volume(1, "Dune", work="dune"),
                        volume(2, "Dune Messiah", year=1969),
                        volume(3, "Children of Dune"),
                    ],
                },
                {
                    "id": "s-dark",
                    "name": "His Dark Materials",
                    "volumes": [
                        volume(1, "Northern Lights", work="northern"),
                        volume(2, "The Subtle Knife"),
                    ],
                },
                {
                    "id": "s-rings",
                    "name": "The Lord of the Rings",
                    "volumes": [
                        volume(1, "The Fellowship of the Ring", inside="rings"),
                        volume(2, "The Two Towers", inside="rings"),
                        volume(3, "The Return of the King", inside="rings"),
                    ],
                },
            ],
            "wishlist": [
                {
                    "id": "w1",
                    "title": "Piranesi",
                    "authors": ["Susanna Clarke"],
                    "work": "piranesi",
                },
                {"id": "w2", "title": "Shantaram", "authors": ["G. D. Roberts"]},
            ],
        }
    )


class BookSites(FakeWeb):
    """The open book sites, which also know a few barcodes."""

    last: str | None = None  # the site that answers when the other has long been heard

    def transport(self):
        return httpx.MockTransport(self._in_turn)

    async def _in_turn(self, request):
        if request.url.host == self.last:
            for _ in range(50):
                await asyncio.sleep(0)
        return self._answer(request)

    def _answer(self, request):
        kind, _, code = request.url.path.strip("/").removesuffix(".json").partition("/")
        if kind != "isbn" or code not in BARCODES:
            return super()._answer(request)
        self.requests.append(request)
        title, work = BARCODES[code]
        (known,) = self._search(httpx.QueryParams(title=work))
        edition = {"key": "/books/OL1M", "title": title, "works": [{"key": known["key"]}]}
        return httpx.Response(200, json={**edition, "isbn_13": [code]})

    @staticmethod
    def _search(params):
        """Only books by the writer who was asked for, as on the real site."""
        writer = fold(params.get("author", ""))
        return [b for b in FakeWeb._search(params) if writer in fold(b["author_name"][0])]


class Reader:
    """A model that sees these books in every photo it gets, or fails at every one.

    ``web`` is what another model finds when it searches the web: books, or an error. Without it
    there is no model that can search.
    """

    def __init__(
        self,
        *books: LensBook,
        error: Exception | None = None,
        beside: str | None = None,
        web: list[LensBook] | Exception | None = None,
    ) -> None:
        self.books, self.error, self.beside, self.web = books, error, beside, web
        self.searched: list[str] = []
        self.photos: list[np.ndarray] = []
        self.questions: list[str] = []

    async def model_for(self, role, pace=None):
        def read(messages, info):
            if self.error:
                raise self.error
            (photo,) = (
                c.data for c in messages[0].parts[0].content if isinstance(c, BinaryContent)
            )
            self.questions.append(messages[0].parts[0].content[0])
            self.photos.append(cv2.imdecode(np.frombuffer(photo, np.uint8), cv2.IMREAD_COLOR))
            books = [b.model_dump(mode="json", exclude_none=True) for b in self.books]
            answer = {"books": books, **({"beside": self.beside} if self.beside else {})}
            return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, answer)])

        return FunctionModel(read)

    async def searcher_for(self, role, pace=None):
        def search(messages, info):
            assert [t.kind for t in info.model_request_parameters.native_tools] == ["web_search"]
            self.searched.append(messages[0].parts[0].content)
            if isinstance(self.web, Exception):
                raise self.web
            return ModelResponse(parts=[TextPart(LensReading(books=self.web).model_dump_json())])

        return None if self.web is None else FunctionModel(search)


def seen(title: str, *authors: str, **more) -> LensBook:
    return LensBook(title=title, authors=list(authors), confidence=0.9, **more)


def photo(width: int = 1200, height: int = 900) -> bytes:
    return encode_jpeg(np.full((height, width, 3), 120, np.uint8))


@pytest.fixture
def web():
    return BookSites()


@pytest.fixture
async def http(web):
    async with create_http_client(transport=web.transport()) as client:
        yield client


@pytest.fixture
def lens(http):
    source = OpenLibrarySource(http, fetch_descriptions=False, retry=RetryPolicy(attempts=1))
    return LensService(Reader(), MetadataResolver([source], describe_top=0), http)


# -------------------------------------------------------------------------- one book


async def test_a_book_we_have_needs_nobody_elses_word(lens, web):
    (answer,) = await lens.check([seen("DUNE", "Herbert")], our_library())
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])
    assert answer["title"] == "Dune"  # the way we write it, not the way the cover shouts it
    assert answer["series"]["have"] == [1]
    assert answer["series"]["missing"] == [2, 3]
    assert web.requests == []


async def test_the_title_alone_is_enough_to_say_we_have_it(lens):
    (answer,) = await lens.check([seen("Dune")], our_library())
    assert answer["verdict"] == "have"


async def test_a_namesake_by_somebody_else_is_not_ours(lens):
    (answer,) = await lens.check([seen("Northern Lights", "Nora Roberts")], our_library())
    assert answer["verdict"] == "new"
    assert "copies" not in answer


async def test_a_special_edition_is_still_a_book_we_have(lens):
    book = seen("Dune: 50th Anniversary Edition", "Frank Herbert")
    (answer,) = await lens.check([book], our_library())
    assert (answer["verdict"], answer["title"]) == ("have", "Dune")


@pytest.mark.parametrize("words", ["Deluxe", "Illustrated Edition", "The Collector's Edition"])
async def test_a_fine_edition_is_still_a_book_we_have(lens, words):
    (answer,) = await lens.check([seen(f"Dune: {words}", "Frank Herbert")], our_library())
    assert (answer["verdict"], answer["title"]) == ("have", "Dune")


async def test_a_graphic_novel_is_not_the_novel_we_have(lens):
    book = seen("Dune: The Graphic Novel", "Frank Herbert", "Brian Herbert")
    (answer,) = await lens.check([book], our_library())
    assert answer["verdict"] == "new"


async def test_a_book_inside_a_collected_edition(lens):
    (answer,) = await lens.check([seen("Brighton Rock", "Graham Greene")], our_library())
    assert (answer["verdict"], answer["copies"]) == ("inside", ["our-novels"])


async def test_a_book_that_fills_a_gap(lens):
    (answer,) = await lens.check([seen("Dune Messiah", "Frank Herbert")], our_library())
    assert answer["verdict"] == "missing"
    assert (answer["series"]["name"], answer["series"]["number"]) == ("Dune", 2)
    assert answer["series"]["have"] == [1]


async def test_a_namesake_of_the_volume_we_lack_does_not_fill_the_gap(lens):
    (answer,) = await lens.check([seen("Dune Messiah", "Nora Roberts")], our_library())
    assert answer["verdict"] == "new"
    assert "series" not in answer


@pytest.mark.parametrize(
    "knife",
    [
        seen("The Subtle Knife", "Philip Pullman", series="His Dark Materials", volume="2"),
        seen("His Dark Materials: The Subtle Knife", "Philip Pullman"),
        seen("The Subtle Knife", "Philip Pullman"),
    ],
    ids=["series and number", "series in the title", "only the title"],
)
async def test_a_gap_is_seen_without_any_site_that_knows_the_book(lens, knife):
    (answer,) = await lens.check([knife], our_library())
    assert (answer["verdict"], answer["title"]) == ("missing", "The Subtle Knife")
    assert (answer["series"]["id"], answer["series"]["number"]) == ("s-dark", 2)


async def test_a_companion_to_a_series_we_collect_is_not_a_gap(lens):
    oxford = seen("Lyra's Oxford", "Philip Pullman", series="His Dark Materials")
    (answer,) = await lens.check([oxford], our_library())
    assert (answer["verdict"], answer["series"]["have"]) == ("new", [1])


async def test_part_of_a_series_we_have_nothing_of_is_simply_new(lens):
    mort = seen("Mort", "Terry Pratchett", series="Discworld", volume="4")
    (answer,) = await lens.check([mort], our_library())
    assert answer["verdict"] == "new"
    assert answer["series"] == {"name": "Discworld", "position": "4", "have": []}


async def test_a_book_on_the_wish_list(lens):
    (answer,) = await lens.check([seen("PIRANESI", "Susanna Clarke")], our_library())
    assert answer["verdict"] == "wished"
    assert "copies" not in answer
    assert answer["coverUrl"].startswith("/api/cover?ol=")


async def test_a_new_book_comes_with_all_it_takes_to_add_it(lens):
    (answer,) = await lens.check([seen("EMMA", "AUSTEN")], our_library())
    assert (answer["verdict"], answer["title"]) == ("new", "Emma")
    assert answer["authors"] == ["Jane Austen"]
    assert answer["year"] and answer["coverUrl"]
    record = BookCandidate.model_validate(answer["book"])  # goes back unchanged to add it
    assert (record.title, record.source) == ("Emma", "openlibrary")


async def test_a_book_no_site_knows_is_shown_as_it_was_read(lens):
    (answer,) = await lens.check([seen("Kombuis vol Stories", "Anna Botha")], our_library())
    assert (answer["verdict"], answer["title"]) == ("new", "Kombuis vol Stories")
    assert answer["authors"] == ["Anna Botha"]
    assert "book" not in answer


# ------------------------------------------------------------------------- the camera


async def test_a_whole_shop_shelf_is_answered_book_by_book(lens):
    lens.router = Reader(
        seen("Emma", "Jane Austen", box={"x0": 10, "y0": 20, "x1": 60, "y1": 900}),
        seen("Dune", "Frank Herbert", box={"x0": 70, "y0": 20, "x1": 120, "y1": 900}),
        seen("Dune Messiah", "Frank Herbert"),
    )
    answers = await lens.look(photo(4000, 3000), our_library())
    assert [a["verdict"] for a in answers] == ["new", "have", "missing"]
    assert answers[1]["box"] == [70, 20, 120, 900]  # so the photo can show which one is meant
    (sent,) = lens.router.photos
    assert sent.shape == (1200, 1600, 3)  # small enough to answer while somebody waits


async def test_looking_for_one_book_on_a_shelf(lens, web):
    """The reader is told what is looked for; only our own shelves matter, so nobody is asked."""
    lens.router = Reader(seen("Dune", "Frank Herbert"), seen("Something Else", "A Stranger"))
    ours = our_library()
    dune = next(work for work, data in ours.works.items() if data["title"] == "Dune")
    answers = await lens.look(photo(), ours, dune)
    assert [a.get("work") for a in answers] == [dune, None]
    assert web.requests == []
    assert "looks for Dune by Frank Herbert" in lens.router.questions[0]


async def test_of_two_books_with_one_title_it_is_the_one_that_is_looked_for(lens):
    ours = our_library()
    ours.works["other"] = {"id": "other", "title": "Dune", "authors": []}
    lens.router = Reader(seen("Dune"))
    (answer,) = await lens.look(photo(), ours, "other")
    assert answer["work"] == "other"


async def test_nothing_readable_in_the_photo(lens, web):
    assert await lens.look(photo(), our_library()) == []
    assert web.requests == []


@pytest.mark.parametrize("code", [None, "9781485701156"])
async def test_a_model_that_fails_is_explained_in_words(lens, code, monkeypatch):
    monkeypatch.setattr("shelf.services.looks.by_number", lambda *_: None)
    lens.router = Reader(error=ModelHTTPError(502, "home-model", "out of memory"))
    room = SimpleNamespace(current=lambda library, user: SimpleNamespace(view=our_library()))
    app = create_app(Settings())
    app.dependency_overrides = {
        get_services: lambda: SimpleNamespace(lens=lens, sessions=None),
        get_reading_room: lambda: room,
        get_visitor: lambda: SimpleNamespace(library_id=uuid.uuid4(), user_id=uuid.uuid4()),
    }
    server = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=server, base_url="https://shelf.test") as phone:
        files = {"photo": ("cover.jpg", photo(), "image/jpeg")}
        answer = await phone.post("/api/lens", files=files, data={"isbn": code} if code else {})
    assert answer.status_code == 409
    said = answer.json()["detail"]  # the app shows this sentence
    assert "isn't answering" in said
    if code:
        assert code in said and "Type the title" in said


# --------------------------------------------------------------------------- barcodes


@pytest.mark.parametrize("code", [OUR_DUNE, "978-0-441-01359-3", "0-441-01359-7"])
async def test_the_barcode_of_our_own_copy(lens, web, code):
    (answer,) = await lens.check_isbn(code, our_library())
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])
    assert web.requests == []


async def test_another_edition_of_a_book_we_have(lens):
    (answer,) = await lens.check_isbn(OTHER_DUNE, our_library())
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])


async def test_the_barcode_of_a_new_book(lens):
    (answer,) = await lens.check_isbn(EMMA, our_library())
    assert (answer["verdict"], answer["title"]) == ("new", "Emma")
    assert BookCandidate.model_validate(answer["book"]).isbn13 == [EMMA]  # this very edition


async def test_the_isbn_of_another_book_does_not_change_the_title_in_the_hand(lens):
    emma = seen("Emma", "Jane Austen", isbn=OTHER_DUNE)  # misread, or of the book beside it
    (answer,) = await lens.check([emma], our_library())
    assert (answer["verdict"], answer["title"]) == ("new", "Emma")


async def test_a_barcode_nobody_knows_and_one_that_is_no_book(lens, web):
    assert await lens.check_isbn(UNKNOWN, our_library()) == []
    web.requests.clear()
    assert await lens.check_isbn("5449000000996", our_library()) == []  # a tin of cola
    assert web.requests == []


async def test_a_barcode_fills_a_gap_when_the_catalogue_adds_the_series_to_the_title(lens):
    (answer,) = await lens.check_isbn(MESSIAH, our_library())
    assert answer["title"] == "Dune Messiah"
    assert answer["verdict"] == "missing"


# ------------------------------------------------------- a barcode that is in no catalogue

WORKBOOK = "9781485701156"
WORKBOOK_TITLE = "Smart-Kids English First Additional Language Grade 1 Workbook"


async def test_the_book_is_read_beside_a_barcode_nobody_knows(lens):
    lens.router = Reader(seen("EMMA", "Jane Austen"), web=[seen("Another Book")])
    (answer,) = await lens.check_isbn(UNKNOWN, our_library(), photo())
    assert (answer["verdict"], answer["title"]) == ("new", "Emma")
    assert answer["coverUrl"]  # the title was looked up
    book = BookCandidate.model_validate(answer["book"])
    assert (book.source, book.isbn) == ("openlibrary", UNKNOWN)
    assert UNKNOWN in lens.router.questions[0]
    assert lens.router.searched == []  # no need


async def test_a_number_is_looked_up_on_the_web_when_the_photo_does_not_tell(lens):
    lens.router = Reader(beside="Smart-Kids,\n Pearson", web=[seen(WORKBOOK_TITLE)])
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert (answer["verdict"], answer["title"]) == ("new", WORKBOOK_TITLE)
    book = {"source": "manual", "title": WORKBOOK_TITLE, "isbn": WORKBOOK}
    assert answer["book"] == book
    (asked,) = lens.router.searched
    assert WORKBOOK in asked and "Smart-Kids, Pearson" in asked


async def test_a_number_is_looked_up_on_the_web_without_a_photo_too(lens):
    lens.router = Reader(web=[seen("Dune", "Frank Herbert", isbn="978-1-4857-0115-6")])
    (answer,) = await lens.check_isbn(WORKBOOK, our_library())
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])
    assert answer["book"]["isbn"] == WORKBOOK  # for whoever adds it as a second copy
    assert lens.router.photos == []


async def test_with_a_search_service_any_model_looks_up_a_number(lens, http):
    offered = []

    class Home(Reader):
        async def searcher_for(self, role, pace=None):
            def search(messages, info):
                offered.append({t.name for t in info.function_tools})
                assert not info.model_request_parameters.native_tools
                found = LensReading(books=[seen("Emma", "Jane Austen")])
                return ModelResponse(parts=[TextPart(found.model_dump_json())])

            return FunctionModel(search)

    lens.router, lens.web = Home(), Web("http://search.test", http)
    (answer,) = await lens.check_isbn(WORKBOOK, our_library())
    assert answer["title"] == "Emma"
    assert offered == [{"search_web", "read_web_page"}]


async def test_a_number_is_not_guessed_when_the_search_service_is_away(lens):
    class Home(Reader):
        async def searcher_for(self, role, pace=None):
            def search(messages, info):
                if len(messages) == 1:
                    return ModelResponse(parts=[ToolCallPart("search_web", {"query": WORKBOOK})])
                found = LensReading(books=[seen("Emma", "Jane Austen")])
                return ModelResponse(parts=[TextPart(found.model_dump_json())])

            return FunctionModel(search)

    away = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(502)))
    lens.router, lens.web = Home(), Web("http://search.test", away)
    assert await lens.check_isbn(WORKBOOK, our_library()) == []


async def test_a_page_about_another_number_is_no_answer(lens):
    lens.router = Reader(web=[seen("Emma", "Jane Austen", isbn=EMMA)])
    assert await lens.check_isbn(WORKBOOK, our_library()) == []


async def test_the_publisher_in_the_number_helps_to_find_it(lens):
    lens.router = Reader(web=[])
    assert await lens.check_isbn("9780798100007", our_library()) == []
    assert "Human & Rousseau" in lens.router.searched[0]


async def test_what_was_found_behind_a_number_before_is_known_at_once(lens, web):
    """The front was photographed after it, and nobody has to do that twice."""
    lens.router = Reader(error=RuntimeError("no need to ask"))
    before = {"title": WORKBOOK_TITLE, "authors": ["A. Botha"], "verdict": "new"}
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo(), before)
    assert (answer["title"], answer["book"]["isbn"]) == (WORKBOOK_TITLE, WORKBOOK)
    before = {"title": "Dune", "authors": ["Frank Herbert"], "book": {"isbn": WORKBOOK}}
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), None, before)
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])
    assert not any("/isbn/" in r.url.path for r in web.requests)


@pytest.mark.parametrize(
    ("other", "title"),
    [
        (BookCandidate(source="b", title="Plant Care", authors=["P. Fern"]), None),
        (BookCandidate(source="b", title="Emma: A Novel", authors=[]), "Emma"),
        (BookCandidate(source="b", title="Die Buurmeisie", authors=["Jane Austen"]), "Emma"),
    ],
    ids=["another book", "the same one", "in translation"],
)
async def test_two_catalogues_that_disagree_give_no_book(lens, other, title):
    class Both:
        async def resolve(self, query, *, limit=None):
            books = [BookCandidate(source="a", title="Emma", authors=["Jane Austen"]), other]
            return [b.model_copy(update={"isbn13": [EMMA], "score": 1}) for b in books]

    lens.resolver = Both()
    assert [a["title"] for a in await lens.check_isbn(EMMA, our_library())] == [title][
        : bool(title)
    ]


async def test_a_number_nobody_can_find_stays_unknown(lens):
    failing = ModelHTTPError(429, "cloud-model", "too many questions")
    for reader in (Reader(), Reader(web=[]), Reader(web=failing)):
        lens.router = reader
        assert await lens.check_isbn(WORKBOOK, our_library()) == []
        assert await lens.check_isbn(WORKBOOK, our_library(), photo()) == []


async def test_a_search_that_never_ends_is_given_up(lens, monkeypatch):
    async def forever(role, pace=None):
        await asyncio.Event().wait()

    monkeypatch.setattr(lens_module, "SEARCH_PATIENCE", 0.05)
    lens.router.searcher_for = forever
    async with asyncio.timeout(5):
        assert await lens.check_isbn(WORKBOOK, our_library()) == []


async def test_the_web_helps_when_the_reader_fails(lens):
    failing = ModelHTTPError(502, "home-model", "out of memory")
    lens.router = Reader(error=failing, web=[seen("Emma", "Jane Austen")])
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert answer["title"] == "Emma"
    lens.router = Reader(error=failing, web=[])
    with pytest.raises(ModelHTTPError):
        await lens.check_isbn(WORKBOOK, our_library(), photo())


async def test_a_number_is_not_given_to_one_of_several_books(lens):
    lens.router = Reader(seen("Emma", "Jane Austen"), seen("Piranesi", "Susanna Clarke"))
    answers = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert [a["title"] for a in answers] == ["Emma", "Piranesi"]
    assert not any("isbn" in a["book"] for a in answers)


async def test_a_photo_of_a_book_with_another_number(lens):
    """Somebody already held up the next book."""
    lens.router = Reader(seen("Emma", "Jane Austen", isbn=EMMA))
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert answer["title"] == "Emma" and "isbn" not in answer["book"]
    lens.router = Reader(seen("Emma", isbn=EMMA), seen("Piranesi", isbn=WORKBOOK))
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert (answer["title"], answer["book"]["isbn"]) == ("Piranesi", WORKBOOK)


async def test_a_record_with_almost_that_title_is_another_book(lens):
    class Nearly:
        async def resolve(self, query, *, limit=None):
            if query.isbn:
                return []
            title = "Smart-Kids English Home Language Grade 1 Workbook"
            return [BookCandidate(source="openlibrary", title=title, score=0.84)]

    lens.resolver, lens.router = Nearly(), Reader(seen(WORKBOOK_TITLE))
    (answer,) = await lens.check_isbn(WORKBOOK, our_library(), photo())
    assert answer["title"] == answer["book"]["title"] == WORKBOOK_TITLE


async def test_one_book_in_the_hand_can_take_a_number_that_was_read_before(lens):
    """The app adds that number to the record, so there has to be one."""
    lens.router = Reader(seen(WORKBOOK_TITLE, "A. Botha"))
    (answer,) = await lens.look(photo(), our_library())
    assert answer["book"] == {"source": "manual", "title": WORKBOOK_TITLE, "authors": ["A. Botha"]}


@pytest.mark.db
@pytest.mark.parametrize("code", [EMMA, WORKBOOK])
async def test_the_second_scan_knows_the_number_at_once(lens, web, sessions, code):
    """Also when the catalogue's record is of another edition."""

    def view():
        with sessions() as db:
            return LibraryView(build_snapshot(db, house.library, house.user))

    with sessions.begin() as db:
        house = build_house(db)
    lens.router = Reader(seen("Emma", "Jane Austen"))
    (answer,) = await lens.check_isbn(code, view(), photo())
    op = {"id": str(uuid.uuid4()), "kind": "add_book", "book": answer["book"]}
    with sessions.begin() as db:
        copy = apply_op(db, house.library, house.user, op)["copy"]

    asked, lens.router = len(web.requests), Reader(error=RuntimeError("no need to ask"))
    (again,) = await lens.check_isbn(code, view(), photo())
    assert (again["verdict"], again["copies"]) == ("have", [copy])
    assert len(web.requests) == asked


# -------------------------------------------------------------------- sites that are down


async def test_owning_it_is_answered_even_if_the_catalogue_never_answers(lens, monkeypatch):
    class Silent:
        async def resolve(self, query, *, limit=None):
            await asyncio.Event().wait()

    monkeypatch.setattr(lens_module, "CATALOGUE_PATIENCE", 0.05)
    lens.resolver = Silent()
    books = [seen("Dune", "Frank Herbert"), seen("Emma", "Jane Austen"), seen("Piranesi")]
    async with asyncio.timeout(5):
        answers = await lens.check(books, our_library())
    assert [a["verdict"] for a in answers] == ["have", "new", "wished"]


async def test_without_wikidata_the_book_itself_is_still_known(lens, web):
    web.wikidata_down = True
    (answer,) = await lens.check([seen("Emma", "Jane Austen")], our_library())
    assert answer["verdict"] == "new"
    assert "coverUrl" in answer and "book" in answer  # Open Library did answer


@pytest.mark.parametrize("last", ["query.wikidata.org", "openlibrary.org"])
async def test_the_answer_is_the_same_whichever_site_is_the_last(lens, web, last):
    web.last = last
    library = our_library()
    library.snapshot["series"].clear()
    library.snapshot["wishlist"].append({"title": "Dune Messiah", "authors": ["Frank Herbert"]})
    books = [seen("Children of Dune"), seen("Dune Messiah", "Frank Herbert")]
    answers = await lens.check(books, library)
    assert [a["verdict"] for a in answers] == ["new", "wished"]
    assert [a.get("series", {}).get("position") for a in answers] == ["3", "2"]


# ------------------------------------------------------------------ what we really have


async def test_a_volume_we_have_under_another_title_is_ours(lens):
    compass = seen("The Golden Compass", "Philip Pullman", series="His Dark Materials", volume="1")
    (answer,) = await lens.check([compass], our_library())
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-northern"])
    # Both names, or nobody would believe it.
    assert (answer["title"], answer["as"]) == ("The Golden Compass", "Northern Lights")


async def test_a_volume_inside_our_one_volume_edition_is_ours(lens):
    towers = seen("The Two Towers", "J. R. R. Tolkien", series="The Lord of the Rings", volume="2")
    (answer,) = await lens.check([towers], our_library())
    assert (answer["verdict"], answer["copies"]) == ("inside", ["our-rings"])


@pytest.mark.parametrize(
    "book",
    [
        seen("The Lord of the Rings: The Return of the King", "J. R. R. Tolkien"),
        seen("Dune: House Atreides", "Brian Herbert"),
        seen("Dune: House Atreides"),
    ],
    ids=["the next volume", "a sequel by the son", "a sequel by who knows"],
)
async def test_another_book_that_starts_with_the_same_title_is_not_ours(lens, book):
    library = our_library()
    library.works["rings"]["title"] = "The Lord of the Rings: The Two Towers"
    (answer,) = await lens.check([book], library)
    assert answer["verdict"] != "have"


def with_series(library: LibraryView, name: str, *titles: str, writer: str) -> LibraryView:
    """We have the first of these volumes."""
    library.snapshot["authors"].append({"id": writer, "name": writer})
    library.snapshot["works"].append({"id": titles[0], "title": titles[0], "authors": [writer]})
    library.snapshot["copies"].append({"id": "first", "work": titles[0], "status": "on_shelf"})
    volumes = [volume(n + 1, t) for n, t in enumerate(titles)]
    volumes[0]["work"] = titles[0]
    library.snapshot["series"].append({"id": "s", "name": name, "volumes": volumes})
    return LibraryView(library.snapshot)


KINGS = ("A Song of Ice and Fire", "A Clash of Kings", "A Storm of Swords")
DREAMS = ("Malazan Book of the Fallen", "Dust of Dreams", "The Crippled God")


@pytest.mark.parametrize(
    ("series", "ours", "gap"),
    [
        (KINGS, "A Song of Ice and Fire: A Clash of Kings", "{0}: {2}"),
        (KINGS, "A Song of Ice and Fire, Book 1: A Clash of Kings", "{2} - {0}"),
        (DREAMS, "Malazan Book of the Fallen: Dust of Dreams", "{0}: {2}"),
        (DREAMS, "Dust of Dreams: Malazan Book of the Fallen", "{2}: {0}"),
        (DREAMS, "Dust of Dreams - Book One of the Malazan Book of the Fallen", "{0} - {2}"),
        (DREAMS, "Jo Writer: Dust of Dreams", "Jo Writer: {2}"),
    ],
)
def test_the_name_of_a_series_beside_the_title(series, ours, gap):
    library = with_series(our_library(), *series, writer="Jo Writer")
    answer = own(seen(ours, "Jo Writer"), library)
    assert (answer["verdict"], answer["copies"]) == ("have", ["first"])
    answer = own(seen(gap.format(*series), "Jo Writer"), library)
    assert (answer["verdict"], answer["series"]["number"]) == ("missing", 2)


@pytest.mark.parametrize("name", ["Dune", "Dune Chronicles", "The Dune Saga"])
def test_a_series_that_is_called_like_its_first_volume(name):
    library = our_library()
    library.snapshot["series"][0]["name"] = name
    for title in ("Dune: Book 1 of Dune", "Dune - Dune", "Dune (Dune, 1)"):
        assert own(seen(title, "Frank Herbert"), library)["verdict"] == "have", title
    for title in ("Dune: Dune Messiah", "Dune Chronicles, Book 2: Dune Messiah"):
        answer = own(seen(title, "Frank Herbert"), library)
        assert (answer["verdict"], answer["series"]["number"]) == ("missing", 2), title
    for title in ("Dune: Book 2 of Dune", "Dune: Heretics of Dune"):
        assert "copies" not in own(seen(title, "Frank Herbert"), library), title


def test_a_volume_of_a_series_that_only_the_cover_tells_about():
    library = our_library()
    library.snapshot["series"].clear()
    messiah = seen("Dune: Dune Messiah", "Frank Herbert", series="Dune", volume="2")
    assert own(messiah, library)["verdict"] == "new"


async def test_a_wish_the_catalogue_did_not_know_is_recognised_too(lens):
    (answer,) = await lens.check([seen("Shantaram", "G. D. Roberts")], our_library())
    assert answer["verdict"] == "wished"


@pytest.mark.parametrize(
    "title", ["Brighton Rock; Stamboul Train", "Stamboul Train and Brighton Rock"]
)
async def test_a_collection_is_known_by_the_titles_in_it(lens, title):
    library = our_library()
    library.works["train"] = {"id": "train", "title": "Stamboul Train", "authors": ["greene"]}
    library.snapshot["copies"][1]["contents"] = ["brighton", "train"]
    (answer,) = await lens.check([seen(title, "Graham Greene")], library)
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-novels"])
    assert (answer["title"], answer["as"]) == (title, "Collected Novels")


@pytest.mark.parametrize(
    "book",
    [
        seen("Brighton Rock; Stamboul Train; The Quiet American", "Graham Greene"),
        seen("Dune / Dune Messiah", "Frank Herbert"),
        seen("Brighton Rock; Stamboul Train", "Alexander McCall Smith"),
    ],
    ids=["one of three we lack", "one of two we lack", "by somebody else"],
)
async def test_a_collection_we_have_only_a_part_of_is_not_ours(lens, book):
    library = our_library()
    library.works["train"] = {"id": "train", "title": "Stamboul Train", "authors": ["greene"]}
    library.snapshot["copies"][1]["contents"] = ["brighton", "train"]
    assert own(book, library)["verdict"] == "new"


def test_a_second_title_after_or_is_the_same_book():
    library = our_library()
    library.works["dune"]["title"] = "Frankenstein"
    book = seen("Frankenstein; or, The Modern Prometheus", "Frank Herbert")
    assert own(book, library)["verdict"] == "have"


@pytest.mark.parametrize("title", ["Dune; A Novel", "Northern Lights; His Dark Materials 1"])
def test_a_subtitle_after_a_semicolon_is_no_second_book(title):
    writer = "Frank Herbert" if title.startswith("Dune") else "Philip Pullman"
    assert own(seen(title, writer), our_library())["verdict"] == "have"


@pytest.mark.parametrize("first", [True, False])
def test_a_volume_in_the_house_goes_before_a_gap(first):
    """Another series lists the same title."""
    library = our_library()
    other = {
        "id": "s-earth",
        "name": "Middle-earth",
        "volumes": [
            volume(1, "The Hobbit"),
            volume(2, "The Two Towers"),
            volume(9, "The Lord of the Rings", work="rings"),
        ],
    }
    library.snapshot["series"].insert(0 if first else 99, other)
    answer = own(seen("The Two Towers", "J. R. R. Tolkien"), library)
    assert (answer["verdict"], answer["copies"]) == ("inside", ["our-rings"])


async def test_a_title_in_numbers_is_the_same_in_words(lens):
    library = our_library()
    library.works["dune"]["title"] = "Nineteen Eighty-Four"
    (answer,) = await lens.check([seen("1984", "Frank Herbert")], library)
    assert (answer["verdict"], answer["copies"]) == ("have", ["our-dune"])


async def test_a_wished_book_still_says_which_gap_it_fills(lens):
    library = our_library()
    library.works["knife"] = {"id": "knife", "title": "The Subtle Knife", "authors": ["pullman"]}
    wish = {"id": "w3", "title": "The Subtle Knife", "authors": ["Philip Pullman"], "work": "knife"}
    library.snapshot["wishlist"].append(wish)
    (answer,) = await lens.check([seen("The Subtle Knife", "Philip Pullman")], library)
    assert (answer["verdict"], answer["series"]["number"]) == ("wished", 2)
    assert answer["series"]["have"] == [1]


@pytest.mark.db
async def test_a_wished_volume_is_not_one_we_have(lens, http, sessions, tmp_path):
    async def change(kind, **fields):
        op = {"id": str(uuid.uuid4()), "kind": kind, **fields}
        with sessions.begin() as db:
            apply_op(db, house.library, house.user, op)
        await enricher.run(house.library)

    def view():
        with sessions() as db:
            return LibraryView(build_snapshot(db, house.library, house.user))

    with sessions.begin() as db:
        house = build_house(db)
    enricher = Enricher(sessions, Storage(tmp_path), http)
    dune = {"source": "manual", "title": "Dune", "authors": ["Frank Herbert"]}
    await change("add_book", book=dune)
    (messiah,) = await lens.check([seen("Dune Messiah", "Frank Herbert")], view())
    assert messiah["series"]["have"] == [1]

    await change("wish", title=messiah["title"], authors=messiah["authors"], book=messiah["book"])
    (children,) = await lens.check([seen("Children of Dune", "Frank Herbert")], view())
    assert children["series"]["have"] == [1]
