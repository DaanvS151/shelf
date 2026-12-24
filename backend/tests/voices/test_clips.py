"""Everybody has a clip, and it says where it comes from. Without clips there are no voices at home
at all, so when there are none this fails."""

import hashlib
from pathlib import Path

import pytest

from shelf.ai.personas import PERSONAS

REPOSITORY = Path(__file__).parents[3]
CLIPS = REPOSITORY / "backend/src/shelf/voices/clips"


def test_everybody_has_a_clip_and_nobody_else():
    assert {file.stem for file in CLIPS.glob("*.wav")} == set(PERSONAS)


@pytest.mark.parametrize("key", PERSONAS)
def test_a_clip_has_its_text_and_says_where_it_comes_from(key):
    assert (CLIPS / f"{key}.txt").read_text("utf-8").strip()
    credits = (REPOSITORY / "docs/CREDITS.md").read_text("utf-8")
    assert f"| `{key}` |" in credits, "that goes in docs/CREDITS.md"


@pytest.mark.parametrize("key", PERSONAS)
def test_the_play_button_has_the_same_voice(key):
    """app/scripts/own-voice.py writes in a recording which clip it was made of."""
    soundfile = pytest.importorskip("soundfile")
    clip = hashlib.sha256((CLIPS / f"{key}.wav").read_bytes()).hexdigest()[:12]
    with soundfile.SoundFile(REPOSITORY / f"app/public/people/{key}.mp3") as recording:
        assert recording.comment == f"clip {clip}"
