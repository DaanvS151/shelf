"""The speech model: what it is given to read and to hear, and once for real when it is there."""

import os
import re
from pathlib import Path

import numpy as np
import pytest

soundfile = pytest.importorskip("soundfile")
from shelf.voices.pocket import (  # noqa: E402
    AFTER,
    AFTER_A_CLIP,
    BEFORE,
    FRAME,
    LEAD,
    LONGEST_CLIP,
    RATE,
    Pocket,
    Words,
    clip,
    passages,
    rested,
    rests,
    unhurried,
)

MODEL = Path(os.environ.get("SHELF_VOICE_MODEL_DIR", "data/pocket-tts"))
needs_model = pytest.mark.skipif(not (MODEL / "vocab.json").is_file(), reason="no speech model")


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("it is\n in the  study", ["It is in the study."]),
        ("There it is. It is here!", ["There it is. It is here!"]),
        ("“Who is it?” she said.", ["“Who is it?” she said."]),
        ("… — !", []),
        ("Of a sentence, this part,", ["Of a sentence, this part."]),
        # What the model would babble about.
        ("Read the Οδύσσεια 😀👍🏽 by Homer.", ["Read the by Homer."]),
        ("Οδύσσεια 😀", []),
        ("£5 for naïve Zoë.", ["£5 for naïve Zoë."]),
        ("", []),
    ],
)
def test_the_model_gets_whole_sentences(text, said):
    assert passages(text) == said


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("Yes. It is there. Good.", "Yes, It is there. Good."),
        ("No! Not that one.", "No, Not that one."),
        ("Of course. It is there.", "Of course. It is there."),
        ("Mr. Darcy is there.", "Mr. Darcy is there."),
        ("J. R. R. Tolkien wrote it.", "J. R. R. Tolkien wrote it."),
        ("Yes.", "Yes."),
        ("Yes: the first is missing.", "Yes, the first is missing."),
        ("No — it is upstairs; look there.", "No, it is upstairs; look there."),
        ("Well - who knows?", "Well, who knows?"),
        ("“Yes”: that is what he said.", "“Yes”, that is what he said."),
        ("You have: - Emma. - Dune.", "You have, Emma. Dune."),
        ("It is there. One thing: it is heavy.", "It is there. One thing: it is heavy."),
        ("At 10:30 we read aloud.", "At 10:30 we read aloud."),
    ],
)
def test_a_short_beginning_gets_a_comma(text, said):
    """Before another mark the model often swallows it, and with it the yes or the no."""
    assert passages(text) == [said]


def test_a_passage_is_said_in_one_go():
    said = "It is in the study. The third shelf, next to Emma. " * 3 + "Shall I show you the way?"
    assert passages(said) == [said]


def test_a_long_text_is_said_in_several_parts_and_nothing_is_lost():
    text = "A sentence of some length about books, " * 8 + "and the end. Then " + "x" * 450 + "."
    said = passages(text)
    assert max(map(len, said)) <= 201
    marks = re.compile(r"[ .,]")
    assert marks.sub("", "".join(said).lower()) == marks.sub("", text.lower())


def test_a_clip_may_come_from_any_recorder(tmp_path):
    seconds = np.arange(3 * 44_100) / 44_100
    tone = 0.01 * np.sin(2 * np.pi * 220 * seconds)
    silence = np.zeros(44_100)
    both = np.concatenate([silence, tone, silence])
    file = tmp_path / "vimes.wav"
    soundfile.write(file, np.stack([both, both], axis=1), 44_100, subtype="PCM_24")
    sound = clip(file)
    heard = np.flatnonzero(np.abs(sound) > 0.001)
    # Most of the second of silence on either side is gone.
    assert heard[0] / RATE == pytest.approx(0.2, abs=0.01)
    assert (heard[-1] - heard[0]) / RATE == pytest.approx(3, abs=0.02)
    said = sound[heard[0] : heard[-1]]
    assert np.sqrt(np.mean(said**2)) == pytest.approx(0.085, abs=0.005)  # no longer a whisper
    assert np.abs(np.fft.rfft(said)).argmax() / 3 == pytest.approx(220, abs=2)


@pytest.mark.parametrize("seconds", [8, 15.9, 25])
def test_silence_comes_behind_every_clip(tmp_path, seconds):
    """Without it the model swallows the first words of what it says."""
    noise = np.random.default_rng(1).normal(0, 0.1, int(seconds * RATE))
    soundfile.write(tmp_path / "vimes.wav", noise, RATE, subtype="FLOAT")
    sound = clip(tmp_path / "vimes.wav")
    assert len(sound) % FRAME == 0  # the model leaves out the rest of a frame
    silent = len(sound) - 1 - np.flatnonzero(sound)[-1]
    assert AFTER_A_CLIP == 0.3
    assert AFTER_A_CLIP * RATE <= silent < AFTER_A_CLIP * RATE + FRAME
    assert np.count_nonzero(sound) / RATE == pytest.approx(min(seconds, LONGEST_CLIP), abs=2)


def test_a_long_clip_ends_between_two_words(tmp_path):
    noise = np.random.default_rng(1).normal(0, 0.1, 30 * RATE)
    noise[15 * RATE : int(15.1 * RATE)] = 0
    soundfile.write(tmp_path / "vimes.wav", noise, RATE)
    said = np.flatnonzero(clip(tmp_path / "vimes.wav"))
    assert said[-1] / RATE == pytest.approx(15, abs=0.06)


def test_of_an_endless_recording_only_the_beginning_is_read(tmp_path, monkeypatch):
    monkeypatch.setattr("shelf.voices.pocket.MOST_OF_A_FILE", 4)
    noise = np.random.default_rng(1).normal(0, 0.1, 9 * RATE)
    soundfile.write(tmp_path / "vimes.wav", noise, RATE)
    assert len(clip(tmp_path / "vimes.wav")) / RATE == pytest.approx(4.3, abs=0.09)


def test_an_answer_has_silence_around_it_and_loses_nothing():
    word = np.full(4000, 0.2, np.float32)
    quiet = np.zeros(1000, np.float32)
    said = [np.concatenate([quiet, word]), np.concatenate([word, quiet]), quiet]
    sound = np.concatenate([*rested(iter(said))])
    assert np.array_equal(sound, np.pad(np.concatenate([word, word]), (BEFORE, AFTER)))
    roomy = [np.zeros(BEFORE + 5, np.float32), word, np.zeros(AFTER + 5, np.float32)]
    assert np.array_equal(np.concatenate([*rested(iter(roomy))]), np.concatenate(roomy))


def test_who_waits_before_they_begin_is_heard_sooner():
    silence, word = np.zeros(RATE, np.float32), np.full(4000, 0.2, np.float32)
    for pieces in ([silence, word], [np.concatenate([silence, word])], [silence, silence, word]):
        sound = np.concatenate([*rested(iter(pieces))])
        assert np.array_equal(sound, np.pad(word, (LEAD, AFTER)))


def test_who_takes_their_time_is_silent_for_longer_between_two_sentences(tmp_path):
    word, breath = np.full(5000, 0.2, np.float32), np.full(2000, 0.001, np.float32)
    rest = np.full(12000, 0.002, np.float32)
    said = np.concatenate([rest, word, breath, word, rest, word, rest])

    def spoken(times, pieces):
        return np.concatenate([*unhurried(iter(np.array_split(said, pieces)), times)])

    assert np.array_equal(spoken(1, 7), said)
    for pieces in (1, 7, 40):
        slow = spoken(1.5, pieces)
        assert len(slow) == len(said) + 6000  # only the one between two words, not a breath
        assert np.count_nonzero(slow == np.float32(0.002)) == 3 * 12000 + 6000
    assert len(spoken(100, 7)) == len(said) - 12000 + round(1.3 * RATE)

    (tmp_path / "rests.json").write_text('{"vimes": 1.5}')
    assert [rests(tmp_path / f"{who}.wav") for who in ("vimes", "jo")] == [1.5, 1]
    assert rests(tmp_path / "elsewhere/vimes.wav") == 1


def test_a_clip_without_a_sound_is_refused(tmp_path):
    soundfile.write(tmp_path / "vimes.wav", np.zeros(RATE * 5), RATE)
    with pytest.raises(ValueError, match="hardly a sound"):
        clip(tmp_path / "vimes.wav")


@needs_model
def test_words_are_cut_as_sentencepiece_does():
    words = Words(MODEL)
    said = "Yes, you have it. It is in the blue room, on the third shelf from the top."
    # What sherpa-onnx makes of it.
    assert words.ids(said) == [
        *[713, 262, 270, 290, 275, 263, 333, 277, 276, 265, 1944, 1055, 262, 288, 265, 1474],
        *[396, 1583, 340, 265, 881, 263],
    ]
    assert words.ids("isn\u2019t") == words.ids("isn't")
    assert words.ids("naïve") == words.ids("naive")
    assert words.ids("£") == [260, 198, 167]  # in bytes


@needs_model
def test_the_whole_clip_is_heard_and_the_same_words_sound_the_same():
    model = Pocket(MODEL)
    sound = np.random.default_rng(1).normal(0, 0.08, 4 * RATE).astype(np.float32)
    voice = model.listen(sound)
    assert next(v for v in voice.heard.values() if v.ndim == 5).shape[2] == 4 * RATE // FRAME
    once, again = (np.concatenate([*model.speak("It is here.", voice)]) for _ in range(2))
    assert 0.4 < len(once) / RATE < 6
    assert np.array_equal(once, again)
