from shelf.ai.schemas import ShelfItem
from shelf.domain.types import ItemKind, Orientation
from shelf.eval.scoring import (
    LabeledImage,
    LabeledItem,
    LabelFile,
    author_similarity,
    normalize_author,
    normalize_title,
    score_image,
)


def item(i, title=None, authors=(), kind=ItemKind.BOOK, orientation=Orientation.UNKNOWN, **kw):
    return ShelfItem(
        index=i,
        group=0,
        item_kind=kind,
        orientation=orientation,
        visible_text=kw.pop("visible_text", title or ""),
        title=title,
        authors=list(authors),
        confidence=0.9,
        **kw,
    )


def test_labels_file_is_valid_and_images_exist(samples_dir):
    labels = LabelFile.load(samples_dir / "labels.yaml")
    assert labels.status == "draft"
    for name, image in labels.images.items():
        assert (samples_dir / name).exists(), name
        assert image.expected


def test_normalisation():
    assert normalize_title("The Book Thief") == "book thief"
    assert normalize_title("Q & A") == "q and a"
    assert normalize_title("Die Uile in die gimnasium") == "uile in die gimnasium"
    assert normalize_title("Les Misérables") == "miserables"
    assert normalize_author("Blackmore, R.D.") == normalize_author("R. D. Blackmore")
    assert normalize_author("Saša Stanišić") == "sasa stanisic"
    assert author_similarity(["J. R. R. Tolkien"], ["J.R.R. Tolkien"]) == 100
    assert author_similarity([], ["X"]) == 0.0
    assert author_similarity(["X"], []) is None


def test_score_perfect_and_partial_readings():
    labels = LabeledImage(
        expected=[
            LabeledItem(title="The Lovely Bones", authors=["Alice Sebold"], orientation="flat"),
            LabeledItem(title="Q & A", authors=["Vikas Swarup"], orientation="flat"),
            LabeledItem(title=None, authors=["Graham Greene"], authors_only=True),
            LabeledItem(kind=ItemKind.NON_BOOK, notes="plant pot"),
            LabeledItem(title="Cranford", authors=["Elizabeth Gaskell"], optional=True),
        ]
    )
    predicted = [
        item(0, "THE LOVELY BONES", ["Alice Sebold"], orientation=Orientation.FLAT),
        item(1, "Q&A", ["Vikas Swarup"], orientation=Orientation.UPRIGHT),
        item(2, None, ["GRAHAM GREENE"], visible_text="GRAHAM GREENE | Heinemann/Octopus"),
        item(3, kind=ItemKind.NON_BOOK, visible_text=""),
        item(4, "The Da Vinci Code", ["Dan Brown"]),
    ]
    s = score_image("x.jpg", predicted, labels)
    assert (s.required, s.found_required, s.found_optional) == (4, 4, 0)
    assert s.recall == 1.0
    assert s.author_checked == 3 and s.author_correct == 3
    assert (s.orientation_checked, s.orientation_correct) == (2, 1)
    assert s.non_books_found == 1
    assert s.unmatched_predictions == ["The Da Vinci Code by Dan Brown"]
    assert s.missed == []


def test_wrong_title_is_not_matched_and_duplicates_match_one_to_one():
    labels = LabeledImage(
        expected=[
            LabeledItem(title="Die Uile en die rampokkers", authors=["Cor Dirks"]),
            LabeledItem(title="Die Uile en die rampokkers", authors=["Cor Dirks"]),
            LabeledItem(title="Going Postal", authors=["Terry Pratchett"]),
        ]
    )
    predicted = [
        item(0, "Die Uile en die Rampokkers", ["Cor Dirks"]),
        item(1, "Johnny and the Bomb", ["Terry Pratchett"]),
    ]
    s = score_image("y.jpg", predicted, labels)
    assert s.found_required == 1
    assert len(s.missed) == 2
    assert s.unmatched_predictions == ["Johnny and the Bomb by Terry Pratchett"]


def test_omnibus_contents_can_match_a_multi_work_title():
    labels = LabeledImage(
        expected=[LabeledItem(title="Nineteen Eighty-Four; Animal Farm", authors=["George Orwell"])]
    )
    predicted = [
        item(
            0, "George Orwell", ["George Orwell"], contents=["Nineteen Eighty-Four", "Animal Farm"]
        )
    ]
    assert score_image("z.jpg", predicted, labels).found_required == 1
