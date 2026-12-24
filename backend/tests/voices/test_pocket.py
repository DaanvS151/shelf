"""The speech model: what it is given to read and to hear, and once for real when it is there."""

import os
from pathlib import Path

import numpy as np
import pytest

soundfile = pytest.importorskip("soundfile")
from shelf.voices.pocket import FRAME, RATE, Pocket, Words, clip, sentences  # noqa: E402

MODEL = Path(os.environ.get("SHELF_VOICE_MODEL_DIR", "data/pocket-tts"))
needs_model = pytest.mark.skipif(not (MODEL / "vocab.json").is_file(), reason="no speech model")


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("it is\n in the  study", ["It is in the study."]),
        ("Yes. It is here!", ["Yes. It is here!"]),
        ("“Who is it?” she said.", ["“Who is it?” she said."]),
        ("… — !", []),
        ("", []),
    ],
)
def test_the_model_gets_whole_sentences(text, said):
    assert sentences(text) == said


def test_a_long_text_is_said_in_several_breaths_and_nothing_is_lost():
    text = "A sentence of some length about books, " * 8 + "and the end. Then " + "x" * 450 + "."
    said = sentences(text)
    assert max(map(len, said)) <= 201
    assert "".join(said).lower().replace(" ", "").replace(".", "") == text.lower().replace(
        " ", ""
    ).replace(".", "")


def test_a_clip_may_come_from_any_recorder(tmp_path):
    seconds = np.arange(3 * 44_100) / 44_100
    tone = 0.01 * np.sin(2 * np.pi * 220 * seconds)
    silence = np.zeros(44_100)
    both = np.concatenate([silence, tone, silence])
    file = tmp_path / "vimes.wav"
    soundfile.write(file, np.stack([both, both], axis=1), 44_100, subtype="PCM_24")
    sound = clip(file)
    assert len(sound) / RATE == pytest.approx(3, abs=0.02)  # and the silence is gone
    assert np.sqrt(np.mean(sound**2)) == pytest.approx(0.08, abs=0.002)  # no longer a whisper
    assert np.abs(np.fft.rfft(sound)).argmax() / 3 == pytest.approx(220, abs=2)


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
    assert next(v for v in voice.values() if v.ndim == 5).shape[2] == 4 * RATE // FRAME
    once, again = (np.concatenate([*model.speak("It is here.", voice)]) for _ in range(2))
    assert 0.4 < len(once) / RATE < 6
    assert np.array_equal(once, again)
