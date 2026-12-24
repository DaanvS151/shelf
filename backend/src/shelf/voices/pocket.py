"""Pocket TTS, Kyutai's small speech model: it says a text in the voice of a short clip.

On the processor only. Five networks work together: the encoder hears the clip, the conditioner
reads the text, the language model and its flow make one frame of speech after another, and the
decoder turns frames into sound. What the clip gives is the same for whatever is said, so a voice is
worked out once and kept.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections.abc import Iterator
from pathlib import Path
from typing import Any, NamedTuple

import numpy as np

RATE = 24_000
FRAME = 1920  # samples, which is 80 ms
LONGEST_CLIP = 16  # seconds
MOST_OF_A_FILE = 60  # seconds that are read of a recording, however long it goes on
EDGE = 0.2  # seconds of quiet that may stay around what is said in a clip
# Seconds of silence behind every clip before the model hears it. A clip that ends on its last sound
# makes the model begin in the middle of a breath, and it swallows the first words of what it says.
AFTER_A_CLIP = 0.3
LOUDNESS = 0.08  # of a clip, so that nobody shouts; about -22 dB
AT_ONCE = 5  # frames decoded together: the first sound comes sooner with fewer, the last later
AFTER_THE_END = 3  # frames, or the last sound is cut off
STEPS = 1  # of the flow; its makers use one
SPREAD = 0.7**0.5  # how lively: more also makes more slips of the tongue
MOST = 200  # characters said in one go, so that the pace follows the meaning; it gets lost in more
# Samples of silence around what is said, where the model leaves less. A loudspeaker that was asleep
# swallows the first sound, and without the rest behind it an answer seems to be cut off.
BEFORE, AFTER = round(0.1 * RATE), round(0.25 * RATE)
LEAD = round(0.25 * RATE)  # of silence that may stay before the first sound
AUDIBLE = 0.01
LOUDER = 1.7  # the model speaks softly, and a phone's loudspeaker is small
# The model hurries from one sentence to the next. For somebody who takes their time, a silence of
# their own lasts longer: never one within a sentence, and none gets longer than this.
A_REST, LONGEST_REST = round(0.18 * RATE), round(1.3 * RATE)

# Two mistakes in the published files, put right without changing their length. The encoder was
# made for clips of 1.04 seconds and dropped the rest: what it adds to the length must be 0. The
# language model copied a memory of 1000 frames at every step, most of it empty: now its size is up
# to us, which makes it twice as fast with the same outcome.
REPAIRS = {
    "encoder.onnx": [
        ((24960).to_bytes(8, "little"), bytes(8)),
        (b'\x1a\x04/Sub"\x03Sub', b'\x1a\x04/Sub"\x03Mul'),
    ],
    "lm_main.int8.onnx": [(b"\x0a\x03\x08\xe8\x07", b"\x0a\x03\x12\x01N")],
}
KINDS = {"tensor(float)": np.float32, "tensor(int64)": np.int64, "tensor(bool)": np.bool_}

State = dict[str, np.ndarray]


class Voice(NamedTuple):
    heard: State  # what the model remembers of the clip
    rests: float  # how many times as long this one is silent between sentences


class Pocket:
    """One passage at a time: not to be shared by two threads at once."""

    def __init__(self, folder: Path, threads: int = 2) -> None:
        self._folder, self._threads = folder, threads
        self._encoder = self._load("encoder.onnx")
        self._conditioner = self._load("text_conditioner.onnx")
        self._model = self._load("lm_main.int8.onnx")
        self._flow = self._load("lm_flow.int8.onnx")
        self._decoder = self._load("decoder.int8.onnx")
        self._words = Words(folder)

    def _load(self, name: str) -> Any:
        import onnxruntime  # here, so that the app itself does without

        network = (self._folder / name).read_bytes()
        for wrong, right in REPAIRS.get(name, []):
            if wrong not in network:
                raise ValueError(f"{name} is another version of the model than this was made for")
            network = network.replace(wrong, right)
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = self._threads
        # A thread without work sleeps, or it keeps the processor from others.
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        options.enable_cpu_mem_arena = False  # half the memory, and no slower
        return onnxruntime.InferenceSession(network, options, providers=["CPUExecutionProvider"])

    def listen(self, sound: np.ndarray, rests: float = 1) -> Voice:
        """What somebody sounds like, from a clip of them (see ``clip``, and ``rests``)."""
        sound = sound[: len(sound) // FRAME * FRAME]
        [heard] = self._encoder.run(None, {"audio": sound[None, None]})
        _, _, voice = self._step(_empty(self._model, 2, heard.shape[1]), read=heard)
        return Voice(voice, rests)

    def speak(self, text: str, voice: Voice) -> Iterator[np.ndarray]:
        """The sound, in pieces of 0.4 seconds, as soon as each is there."""
        for passage in passages(text):
            sound = unhurried(self._sound(passage, voice.heard), voice.rests)
            yield from map(louder, rested(sound, voice.rests))

    def _sound(self, passage: str, voice: State) -> Iterator[np.ndarray]:
        state = _empty(self._decoder, 1)
        frames: list[np.ndarray] = []
        for last, frame in self._frames(passage, voice):
            frames.append(frame)
            if last or len(frames) == AT_ONCE:
                latent = np.concatenate(frames, axis=1)
                sound, *kept = self._decoder.run(None, {"latent": latent, **state})
                state = dict(zip(state, kept, strict=True))
                frames = []
                yield sound.ravel().clip(-1, 1)

    def _frames(self, passage: str, voice: State) -> Iterator[tuple[bool, np.ndarray]]:
        """Frames of speech, and whether that was the last."""
        ids = self._words.ids(passage)
        [read] = self._conditioner.run(None, {"token_ids": np.array([ids])})
        longest = int((len(ids) / 3 + 2) * RATE / FRAME)  # three of them last at most a second
        _, _, state = self._step(_roomier(voice, len(ids) + longest), read=read)
        chance = np.random.default_rng(list(passage.encode()))  # the same words sound the same
        frame = np.full((1, 1, 32), np.nan, np.float32)  # which says: begin
        made, end = 0, longest
        while made < end:
            thought, over, state = self._step(state, said=frame)
            if over.item() > -4:
                end = min(end, made + AFTER_THE_END)
            x = chance.normal(0, SPREAD, (1, 32)).astype(np.float32)
            for step in range(STEPS):
                s, t = (np.array([[at / STEPS]], np.float32) for at in (step, step + 1))
                x += self._flow.run(None, {"c": thought, "s": s, "t": t, "x": x})[0] / STEPS
            frame = x[None]
            made += 1
            yield made >= end, frame

    def _step(
        self, state: State, said: np.ndarray | None = None, read: np.ndarray | None = None
    ) -> tuple[np.ndarray, np.ndarray, State]:
        said = np.zeros((1, 0, 32), np.float32) if said is None else said
        read = np.zeros((1, 0, 1024), np.float32) if read is None else read
        thought, over, *kept = self._model.run(
            None, {"sequence": said, "text_embeddings": read, **state}
        )
        return thought, over, dict(zip(state, kept, strict=True))


def _empty(network: Any, skip: int, room: int = 0) -> State:
    """What a network remembers before it has heard anything."""
    return {
        one.name: np.zeros([room if size == "N" else size for size in one.shape], KINDS[one.type])
        for one in network.get_inputs()[skip:]
    }


def _roomier(state: State, more: int) -> State:
    """The same memory, with room for so many frames more."""
    return {
        name: np.pad(value, [(0, 0), (0, 0), (0, more), (0, 0), (0, 0)])
        if value.ndim == 5
        else value
        for name, value in state.items()
    }


def unhurried(pieces: Iterator[np.ndarray], rests: float) -> Iterator[np.ndarray]:
    """The same sound, with every silence between two sentences ``rests`` times as long, filled with
    that same silence, so that the room somebody speaks in doesn't fall away."""
    before, still, begun = np.zeros(0, np.float32), 0, False
    for piece in pieces:
        heard = np.flatnonzero(np.abs(piece) > AUDIBLE)
        if len(heard):
            quiet = np.diff(heard, prepend=-1) - 1
            quiet[0] += still
            all_of_it, done, parts = np.concatenate([before, piece]), len(before), []
            for i in np.flatnonzero(quiet >= A_REST):
                if i or begun:
                    at = len(before) + int(heard[i])
                    again = all_of_it[max(0, at - A_REST) : at]
                    more = int(min(quiet[i] * rests, max(LONGEST_REST, quiet[i])) - quiet[i])
                    there_and_back = np.concatenate([again[::-1], again])
                    parts += [all_of_it[done:at], np.resize(there_and_back, max(0, more))]
                    done = at
            still, begun = len(piece) - 1 - int(heard[-1]), True
            before = all_of_it[-A_REST:]
            yield np.concatenate([*parts, all_of_it[done:]])
        else:
            still += len(piece)
            before = np.concatenate([before, piece])[-A_REST:]
            yield piece


def louder(sound: np.ndarray) -> np.ndarray:
    """Peaks come close to 1 and never over it; what lies under 0.7 only gets louder."""
    sound = sound * LOUDER
    over = np.maximum(np.abs(sound) - 0.7, 0)
    return (np.sign(sound) * (np.abs(sound) - over + 0.3 * np.tanh(over / 0.3))).astype(np.float32)


def rested(pieces: Iterator[np.ndarray], rests: float = 1) -> Iterator[np.ndarray]:
    """The same sound with silence before and after it. Nothing of what is said is cut, but
    some voices wait a second before they begin, and of that only the last bit stays."""
    begun, still, lead = False, 0, np.zeros(0, np.float32)
    for piece in pieces:
        if not begun:
            piece = np.concatenate([lead, piece])
            quiet = _quiet(piece)
            if quiet == len(piece):
                lead = piece[-LEAD:]
                continue
            piece = np.pad(piece[max(0, quiet - LEAD) :], (max(0, BEFORE - quiet), 0))
            begun = True
        end = _quiet(piece[::-1])
        still = end if end < len(piece) else still + end
        yield piece
    after = round(AFTER * max(1, rests))
    if begun and still < after:
        yield np.zeros(after - still, np.float32)


def _quiet(sound: np.ndarray) -> int:
    """How many samples come before there is something to hear."""
    heard = np.flatnonzero(np.abs(sound) > AUDIBLE)
    return int(heard[0]) if len(heard) else len(sound)


def rests(file: Path) -> float:
    """How much longer the one in this clip is silent between sentences: rests.json beside it."""
    try:
        return float(json.loads((file.parent / "rests.json").read_bytes()).get(file.stem, 1))
    except (OSError, ValueError, TypeError, AttributeError):
        return 1


def clip(file: Path) -> np.ndarray:
    """Somebody's voice from a file, whatever it was recorded with: wav, flac, ogg or mp3.

    It comes in whole frames, as the model hears them. app/scripts/own-voice.py uses this too."""
    import soundfile

    with soundfile.SoundFile(file) as recording:
        rate = recording.samplerate
        sound = recording.read(MOST_OF_A_FILE * rate, dtype="float32", always_2d=True).mean(axis=1)
    if rate != RATE:
        waves = np.fft.rfft(sound)
        size = round(len(sound) * RATE / rate)
        fitting = np.zeros(size // 2 + 1, waves.dtype)
        both = min(len(waves), len(fitting))
        fitting[:both] = waves[:both]
        sound = np.fft.irfft(fitting, size) * (size / len(sound))
    heard = np.flatnonzero(np.abs(sound) > 0.02 * np.abs(sound).max(initial=0))
    if len(heard) < RATE:
        raise ValueError(f"there is hardly a sound in {file.name}")
    edge = round(EDGE * RATE)
    sound = _shorter(sound[max(0, heard[0] - edge) : heard[-1] + edge])
    louder = min(LOUDNESS / np.sqrt(np.mean(sound**2)), 0.95 / np.abs(sound).max())
    whole = -(-(len(sound) + round(AFTER_A_CLIP * RATE)) // FRAME) * FRAME
    return np.pad(sound * louder, (0, whole - len(sound))).astype(np.float32)


def _shorter(sound: np.ndarray) -> np.ndarray:
    """The first sixteen seconds at most, ending where it is quietest and not halfway a word."""
    most, look = LONGEST_CLIP * RATE, 2 * RATE
    if len(sound) <= most:
        return sound
    loud = np.convolve(sound[most - look : most] ** 2, np.ones(RATE // 20), "valid")
    return sound[: most - look + RATE // 40 + int(loud.argmin())]


# ------------------------------------------------------------------------------- text


def passages(text: str) -> list[str]:
    """What is said in one go: as many whole sentences as fit. The model wants a capital and a full
    stop."""
    text = re.sub(r"\s+", " ", "".join(map(_sayable, text))).strip()
    text = LIST_MARK.sub("", text)
    parts: list[str] = []
    for sentence in re.split(r"(?<=[.!?…]) |(?<=[.!?…][\"')\u201d\u2019]) ", text):
        for piece in _pieces(sentence):
            if parts and len(parts[-1]) + len(piece) < MOST:
                parts[-1] += " " + piece
            else:
                parts.append(piece)
    return [_tidy(part) for part in parts if re.search(r"\w", part)]


def _pieces(sentence: str) -> Iterator[str]:
    """A sentence that is too long, cut at a comma or else between two words."""
    while len(sentence) > MOST:
        at = max(sentence.rfind(mark, 0, MOST) for mark in (", ", "; ", ": ", "\u2014 "))
        at = at + 1 if at > 0 else sentence.rfind(" ", 0, MOST)
        at = at if at > 0 else MOST
        yield sentence[:at]
        sentence = sentence[at:].strip()
    yield sentence


def _tidy(part: str) -> str:
    part = SHORT_START.sub(r"\1,", FIRST_WORD.sub(r"\1,", part)).rstrip(" ,;:\u2013\u2014-")
    part = part[0].upper() + part[1:]
    return part if re.search(r"[.!?\u2026][\"')\u201d\u2019]?$", part) else part + "."


def _sayable(letter: str) -> str:
    """The model reads the Latin alphabet. Over another, or over emoji, it babbles for a minute."""
    if letter in JOINERS:
        return " "
    if letter < "\u0370" or unicodedata.category(letter) not in OTHER_LETTERS:
        return letter
    return letter if "LATIN" in unicodedata.name(letter, "") else " "


class Words:
    """Text in the pieces the model knows, as SentencePiece cuts it: the likeliest row of them."""

    def __init__(self, folder: Path) -> None:
        self._number: dict[str, int] = json.loads((folder / "vocab.json").read_bytes())
        self._score: dict[str, float] = json.loads((folder / "token_scores.json").read_bytes())
        self._longest = max(map(len, self._number))

    def ids(self, text: str) -> list[int]:
        text = "".join(map(self._known, text))
        text = "\u2581" + text.replace(" ", "\u2581")
        best: list[tuple[float, int, list[int]]] = [(0.0, 0, [])]  # score, start, ids: per place
        for end in range(1, len(text) + 1):
            found = []
            for start in range(max(0, end - self._longest), end):
                piece = text[start:end]
                if piece in self._number:
                    score = best[start][0] + self._score[piece]
                    found.append((score, start, [self._number[piece]]))
            if not found:  # a letter it doesn't know goes in bytes
                spelled = [self._number[f"<0x{b:02X}>"] for b in text[end - 1].encode()]
                found.append((best[end - 1][0] - 100, end - 1, spelled))
            best.append(max(found, key=lambda one: one[0]))
        ids: list[int] = []
        while end:
            _, end, piece_ids = best[end]
            ids = piece_ids + ids
        return ids

    def _known(self, letter: str) -> str:
        """The nearest thing the model has read: no curly quotes, few accents."""
        if letter in self._number:
            return letter
        return PLAIN.get(letter) or unicodedata.normalize("NFD", letter)[0]


# "Yes. It is there." The model often swallows a word that stands by itself before it goes on, and
# with it the answer: "Yes" was lost 7 times out of 18, and with a comma behind it never. Before a
# colon or a dash it happens too, and also with a few words together.
FIRST_WORD = re.compile(r"^(?!\W?(?:Mrs?|Ms|Dr|St|Prof)\.)(\W?[^\W\d_]{2,})[.!](?=\s)")
SHORT_START = re.compile(
    r"^([^.,!?;:\u2026\u2013\u2014]{1,30}?)(?:\s*[:;\u2013\u2014]|\s+-)+(?=\s)"
)
LIST_MARK = re.compile(r"(?:^|(?<=[.!?:;] ))[-\u2013\u2014\u2022] ")
OTHER_LETTERS = {"Lu", "Ll", "Lt", "Lm", "Lo", "Mn", "Mc", "Me", "So", "Sk", "Cs"}
JOINERS = "\u200d\ufe0f"  # which make one emoji of a few

PLAIN = {
    **dict.fromkeys("\u2018\u2019\u02bc", "'"),
    **dict.fromkeys("\u201c\u201d\u201e\u00ab\u00bb", '"'),
    "\u2026": "...",
}
