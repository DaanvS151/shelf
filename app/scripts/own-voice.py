"""Makes the files with which the preview speaks in the librarians' own voices.

    python app/scripts/own-voice.py MODEL VOICES OUT [--voices]

MODEL   Pocket TTS as exported by sherpa-onnx (https://github.com/k2-fsa/sherpa-onnx/releases, tag tts-models):
        sherpa-onnx-pocket-tts-2026-01-26, which has the exact weights. The int8 one is only good for --voices.
        Pocket TTS is by Kyutai, https://github.com/kyutai-labs/pocket-tts, weights CC BY 4.0.
VOICES  a clip for each librarian, <key>.wav: backend/src/shelf/voices/clips.
OUT     goes beside the preview as own-voice/. It never goes into git.

With --voices, after changing a clip, it only makes what comes from the clips: the voices, and the recordings behind the
play buttons (public/people/<key>.mp3), which do go into git. That takes the int8 model, the one of the server at home.

Needs numpy, onnx, onnxruntime, soundfile, and clang with wasm-ld for the arithmetic (src/demo/ownvoice/kernels.c). How
the weights lie in memory is explained there.
"""

import argparse
import hashlib
import json
import re
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np

APP = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(APP.parent / "backend/src"))
from shelf.voices.pocket import RATE, Pocket, clip, sounds  # noqa: E402  the server at home hears a clip in the same way

KERNELS = APP / "src/demo/ownvoice/kernels.c"
PART = 8_000_000  # bytes in a file; a page may not have one above 32 MiB, and a small one is soon tried again
RECORDING = {"format": "MP3", "bitrate_mode": "VARIABLE", "compression_level": 0.5}
BLOCK = 64  # weights of four bits that share a scale


def weights(folder: Path, name: str) -> tuple[list, dict]:
    """The nodes of a graph in order, and its numbers; those of the int8 model are made into ordinary ones."""
    import onnx
    from onnx import numpy_helper

    file = folder / f"{name}.onnx"
    graph = onnx.load(file if file.exists() else folder / f"{name}.int8.onnx").graph
    values = {t.name: numpy_helper.to_array(t) for t in graph.initializer}
    for key in [k for k in values if k.endswith("_quantized")]:
        plain = key.removesuffix("_quantized")
        values[plain] = (values[key].astype(np.float32) - values[f"{plain}_zero_point"]) * values[f"{plain}_scale"]
    return list(graph.node), values


def products(nodes: list, values: dict) -> list[np.ndarray]:
    """The matrices without a name of their own, in the order in which they are used, as [out, in]."""
    names = [i.removesuffix("_quantized") for n in nodes if n.op_type.startswith("MatMul") for i in n.input]
    return [values[i].T for i in names if i in values and values[i].ndim == 2 and i.startswith("onnx::")]


def padded(w: np.ndarray, cols: int) -> np.ndarray:
    return np.pad(w, ((0, -w.shape[0] % 8), (0, -w.shape[1] % cols))).astype(np.float32)


def grouped(w: np.ndarray, wide: int) -> np.ndarray:
    """Eight rows together, `wide` numbers of each in turn."""
    rows, cols = w.shape
    return w.reshape(rows // 8, 8, cols // wide, wide).swapaxes(1, 2)


def fitted(w: np.ndarray, low: int, high: int, tries: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The scale for each row of the last axis with which the least is lost."""
    top = np.take_along_axis(w, np.abs(w).argmax(-1)[..., None], -1)[..., 0]
    best, scale, whole = np.full(top.shape, np.inf), np.ones_like(top), np.zeros_like(w)
    for t in tries:
        s = np.where(top == 0, 1, top / t)
        for _ in range(2):  # the best scale for these whole numbers, and once more
            q = np.clip(np.rint(w / s[..., None]), low, high)
            some = (q * q).sum(-1)
            s = np.where(some > 0, (w * q).sum(-1) / np.maximum(some, 1), s)
            s = np.where(s == 0, 1, s)
        q = np.clip(np.rint(w / s[..., None]), low, high)
        lost = ((w - q * s[..., None]) ** 2).sum(-1)
        better = lost < best
        best, scale, whole = np.where(better, lost, best), np.where(better, s, scale), np.where(better[..., None], q, whole)
    return whole, scale.astype(np.float32)


class Pack:
    """All numbers behind each other, as they will lie in the memory of the page."""

    def __init__(self) -> None:
        self.data, self.size, self.index = [], 0, {}

    def put(self, name: str, kind: str, shape: tuple, *arrays: np.ndarray) -> None:
        raw = b"".join(np.ascontiguousarray(a).tobytes() for a in arrays)
        raw += bytes(-len(raw) % 16)
        self.index[name] = [kind, self.size, *shape]
        self.data.append(raw)
        self.size += len(raw)

    def plain(self, name: str, w: np.ndarray) -> None:
        flat = w.astype(np.float32).ravel()
        self.put(name, "f32", (len(flat),), np.pad(flat, (0, -len(flat) % 8)))

    def exact(self, name: str, w: np.ndarray, bias: np.ndarray | None = None) -> None:
        w = padded(w, 4)
        self.put(name, "p32", w.shape, grouped(w, 4))
        self.bias(name, bias)

    def eight(self, name: str, w: np.ndarray, bias: np.ndarray | None = None) -> None:
        w = padded(w, 16)
        q, scale = fitted(w, -127, 127, np.array([127.0]))
        self.put(name, "p8", w.shape, grouped(q.astype(np.int8), 16), scale, q.sum(-1).astype(np.float32))
        self.bias(name, bias)

    def four(self, name: str, w: np.ndarray, bias: np.ndarray | None = None) -> None:
        w = padded(w, BLOCK)
        rows, cols = w.shape
        q, scale = fitted(w.reshape(rows, cols // BLOCK, BLOCK), -8, 7, np.array([-8.7, -8, -7.3, -6.6, -6, 7, 7.7]))
        zero = (q.sum(-1) * scale).sum(-1).astype(np.float32).reshape(rows // 8, 32 // 4)
        nibbles = (q + 8).astype(np.uint8).reshape(rows, cols // 32, 2, 16)
        both = nibbles[:, :, 0] | nibbles[:, :, 1] << 4  # [row, col / 32, 16]
        both = both.reshape(rows // 8, 8, cols // BLOCK, BLOCK // 32, 16).transpose(0, 2, 3, 1, 4)
        scales = scale.reshape(rows // 8, 8, cols // BLOCK).swapaxes(1, 2)
        blocks = np.concatenate([np.ascontiguousarray(scales).view(np.uint8).reshape(rows // 8, cols // BLOCK, 32), both.reshape(rows // 8, cols // BLOCK, -1)], -1)
        self.put(name, "p4", w.shape, np.concatenate([zero.view(np.uint8).reshape(rows // 8, 32), blocks.reshape(rows // 8, -1)], -1))
        self.bias(name, bias)

    def bias(self, name: str, bias: np.ndarray | None) -> None:
        if bias is not None:
            self.plain(f"{name}.bias", bias)


def think(pack: Pack, folder: Path, big: str) -> None:
    """lm_main: from the words, and the sound so far, to what the next 80 ms should be."""
    nodes, values = weights(folder, "lm_main")
    first, *rest = products(nodes, values)
    pack.plain("begin", values["flow_lm.bos_emb"])
    pack.exact("listen", first)
    pack.eight("hear", encoder(folder)[1])
    for n in range(len(rest) // 4):
        layer = f"flow_lm.transformer.layers.{n}"
        for which in "12":
            pack.plain(f"mind.{n}.gain{which}", values[f"{layer}.norm{which}.weight"])
            pack.plain(f"mind.{n}.shift{which}", values[f"{layer}.norm{which}.bias"])
        for name, w in zip(["ask", "give", "up", "down"], rest[4 * n : 4 * n + 4], strict=True):
            getattr(pack, big)(f"mind.{n}.{name}", w)
    pack.plain("gain", values["flow_lm.out_norm.weight"])
    pack.plain("shift", values["flow_lm.out_norm.bias"])
    pack.plain("over", np.append(values["flow_lm.out_eos.weight"].ravel(), values["flow_lm.out_eos.bias"]))


def shape(pack: Pack, folder: Path, big: str) -> None:
    """lm_flow: from there, and some noise, to 32 numbers."""
    _, values = weights(folder, "lm_flow")
    v = lambda name: values[f"flow_net.{name}"]  # noqa: E731
    dense = lambda name, to, how: getattr(pack, how)(to, v(f"{name}.weight"), v(f"{name}.bias"))  # noqa: E731
    dense("input_proj", "flow.in", "exact")
    dense("cond_embed", "flow.given", big)
    scales = [values[k].ravel() for k in sorted((k for k in values if re.fullmatch(r"onnx::Mul_\d+", k)), key=lambda k: int(k.split("_")[-1]))]
    pack.plain("flow.turns", scales[0])  # the frequencies
    for n in range(2):
        dense(f"time_embed.{n}.mlp.0", f"flow.time{n}.a", "exact")
        dense(f"time_embed.{n}.mlp.2", f"flow.time{n}.b", "exact")
        pack.plain(f"flow.time{n}.gain", scales[n + 1])
    for n in range(6):
        block = f"res_blocks.{n}"
        dense(f"{block}.adaLN_modulation.1", f"flow.{n}.set", big)
        pack.plain(f"flow.{n}.gain", v(f"{block}.in_ln.weight"))
        pack.plain(f"flow.{n}.shift", v(f"{block}.in_ln.bias"))
        dense(f"{block}.mlp.0", f"flow.{n}.a", big)
        dense(f"{block}.mlp.2", f"flow.{n}.b", big)
    dense("final_layer.adaLN_modulation.1", "flow.set", big)
    dense("final_layer.linear", "flow.out", "exact")


def sing(pack: Pack, folder: Path, exact: set) -> None:
    """decoder: from 32 numbers to 1920 samples. Every convolution is written as a product with a window that moves."""
    nodes, values = weights(folder, "decoder")
    how = lambda name: pack.exact if name in exact else pack.eight  # noqa: E731
    pack.plain("std", values["emb_std"])
    pack.plain("mean", values["emb_mean"])
    pack.exact("widen", values["mimi.quantizer.output_proj.weight"][:, :, 0])
    pack.plain("spread", values["mimi.upsample.convtr.convtr.weight"][:, 0].T)  # [32 places, 512]
    rest = products(nodes, values)
    for n in range(2):
        layer = f"mimi.decoder_transformer.transformer.layers.{n}"
        for which in "12":
            pack.plain(f"voice.{n}.gain{which}", values[f"{layer}.norm{which}.weight"])
            pack.plain(f"voice.{n}.shift{which}", values[f"{layer}.norm{which}.bias"])
            pack.plain(f"voice.{n}.part{which}", values[f"{layer}.layer_scale_{which}.scale"])
        for name, w in zip(["ask", "give", "up", "down"], rest[4 * n : 4 * n + 4], strict=True):
            how(f"voice.{n}.{name}")(f"voice.{n}.{name}", w)

    def conv(name: str, to: str) -> None:
        w = values[f"mimi.decoder.model.{name}.weight"]  # [out, in, places]
        how(to)(to, w.swapaxes(1, 2).reshape(len(w), -1), values[f"mimi.decoder.model.{name}.bias"])

    def spread(name: str, to: str) -> None:
        w = values[f"mimi.decoder.model.{name}.weight"]  # [in, out, places], the places twice as many as it makes of one
        ins, outs, places = w.shape
        half = places // 2
        w = np.stack([w[:, :, half:], w[:, :, :half]])  # what the one before still gives, and this one
        w = w.transpose(3, 2, 0, 1).reshape(half * outs, 2 * ins)
        how(to)(to, w, np.tile(values[f"mimi.decoder.model.{name}.bias"], half))

    conv("0.conv", "sound.in")
    for n, at in enumerate([2, 5, 8]):
        spread(f"{at}.convtr", f"sound.{n}.more")
        conv(f"{at + 1}.block.1.conv", f"sound.{n}.a")
        conv(f"{at + 1}.block.3.conv", f"sound.{n}.b")
    conv("11.conv", "sound.out")


def words(pack: Pack, folder: Path) -> dict:
    """text_conditioner is only a table: a row of numbers for each piece of a word."""
    table = weights(folder, "text_conditioner")[1]["conditioner.embed.weight"].astype(np.float32)
    q, scale = fitted(table, -127, 127, np.array([127.0]))
    pack.put("words", "i8", table.shape, q.astype(np.int8))
    pack.plain("words.scale", scale)
    read = lambda name: json.loads((folder / name).read_text("utf-8"))  # noqa: E731
    vocab, scores = read("vocab.json"), read("token_scores.json")
    pieces = sorted(vocab, key=vocab.get)
    return {"pieces": pieces, "scores": [round(scores[p], 4) for p in pieces]}


def encoder(folder: Path) -> tuple[object, np.ndarray]:
    """The network that listens to a clip, without its last step: that table makes of 512 numbers the 1024 of lm_main."""
    import onnx

    model = onnx.load(folder / "encoder.onnx")
    graph = model.graph
    # It was made for clips of 1.04 seconds and cut off the rest: the padding that did that goes.
    pad = next(n for n in graph.node if n.op_type == "Pad")
    graph.node.remove(pad)
    for node in graph.node:
        node.input[:] = [pad.input[0] if name == pad.output[0] else name for name in node.input]
    last = graph.node[-1]
    table = next(t for t in graph.initializer if t.name in last.input)
    graph.node.remove(last)
    del graph.output[:]
    graph.output.append(onnx.helper.make_empty_tensor_value_info(next(i for i in last.input if i != table.name)))
    return model, onnx.numpy_helper.to_array(table).astype(np.float32).T


def voices(folder: Path, clips: Path, out: Path) -> None:
    """What the encoder hears in each clip: 512 numbers for every 80 ms, in half precision."""
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 2
    listen = onnxruntime.InferenceSession(encoder(folder)[0].SerializeToString(), options)
    who, data, at = {}, [], 0
    for file in sorted(clips.glob("*.wav")):
        [heard] = listen.run(None, {"audio": clip(file)[None, None]})
        data.append(heard.reshape(-1, 512).astype("<f2"))
        who[file.stem] = [at, len(data[-1]), sounds(file)]
        at += len(data[-1])
    if not who:
        raise SystemExit(f"No clips in {clips}")
    made = keep(out, "voices", b"".join(d.tobytes() for d in data))
    change(out, voices={**made, "who": who})
    print(f"{len(who)} voices, {made['bytes'] / 1e6:.1f} MB: {', '.join(who)}")


def recordings(folder: Path, clips: Path) -> None:
    """What everybody says when somebody taps the play button on their portrait."""
    import soundfile

    people = (APP / "src/lib/persona.ts").read_text("utf-8")
    speaker = Pocket(folder, threads=2)
    for key, _, text in re.findall(r"""^    key: '(\w+)',$.*?^    sample: (["'])(.*?)\2,$""", people, re.M | re.S):
        if (file := clips / f"{key}.wav").exists():
            sound = np.concatenate([*speaker.speak(text, speaker.listen(clip(file), sounds(file)))])
            with soundfile.SoundFile(APP / f"public/people/{key}.mp3", "w", RATE, 1, **RECORDING) as recording:
                # A test looks whether it is still that clip (backend/tests/voices/test_clips.py).
                recording.comment = f"clip {hashlib.sha256(file.read_bytes()).hexdigest()[:12]}"
                recording.write(sound)
            print(f"{key} says it in {len(sound) / RATE:.1f} seconds")


def engine(out: Path) -> None:
    files = {}
    for name, flags in {"quick": ["-mrelaxed-simd"], "plain": []}.items():
        file = out / f"{name}.wasm"
        command = "clang --target=wasm32 -O3 -msimd128 -mbulk-memory -ffreestanding -nostdlib -fno-builtin-memcpy -Wall".split()
        linker = [f"-Wl,{flag}" for flag in ["--no-entry", "--import-memory", "-z,stack-size=16384", "--strip-all"]]
        subprocess.run([*command, *flags, *linker, "-o", str(file), str(KERNELS)], check=True)
        files[name] = keep(out, name, file.read_bytes())  # the page hands over the bytes: no server has to know what wasm is
        file.unlink()
    change(out, engine=files)


def keep(out: Path, name: str, data: bytes) -> dict:
    """Packed as small as it gets, under a name that changes with what is in it, so that nobody keeps an old one."""
    packed = min((gzip(data, how) for how in (zlib.Z_HUFFMAN_ONLY, zlib.Z_DEFAULT_STRATEGY)), key=len)
    for old in out.glob(f"{name}-????????.bin"):
        old.unlink()
    file = f"{name}-{hashlib.sha256(packed).hexdigest()[:8]}.bin"
    (out / file).write_bytes(packed)
    return {"file": file, "bytes": len(packed)}


def gzip(data: bytes, how: int) -> bytes:
    press = zlib.compressobj(9, zlib.DEFLATED, 31, 9, how)
    return press.compress(data) + press.flush()


def change(out: Path, **what: object) -> None:
    file = out / "own-voice.json"
    now = json.loads(file.read_text("utf-8")) if file.exists() else {}
    file.write_text(json.dumps({**now, **what}, ensure_ascii=False, separators=(",", ":")), "utf-8")


def main() -> None:
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("model", type=Path)
    ask.add_argument("clips", type=Path)
    ask.add_argument("out", type=Path)
    ask.add_argument("--voices", action="store_true", help="only what comes from the clips")
    # With four bits it is 25 MB less, but then the voices often swallow a short first word: "Yes" 19 times out of 46, with eight never in 48.
    ask.add_argument("--big", choices=["four", "eight", "exact"], default="eight", help="how exact the largest part is")
    ask.add_argument("--exact", default="", help="parts of the decoder that keep ordinary numbers, with commas")
    a = ask.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    voices(a.model, a.clips, a.out)
    if a.voices:
        recordings(a.model, a.clips)
        return
    if not (a.model / "lm_flow.onnx").exists():
        raise SystemExit(f"{a.model} has rounded weights; this takes the exact ones")
    engine(a.out)
    pack = Pack()
    text = words(pack, a.model)
    think(pack, a.model, a.big)
    shape(pack, a.model, "eight" if a.big == "four" else a.big)
    sing(pack, a.model, set(filter(None, a.exact.split(","))))
    blob = b"".join(pack.data)
    known = json.dumps({"size": len(blob), "index": pack.index, **text}, ensure_ascii=False, separators=(",", ":"))
    change(a.out, known=keep(a.out, "known", known.encode()))
    starts = range(0, len(blob), PART)
    sound = pack.index["std"][1]  # from here on it is about sound, which a second worker makes: that needs only these parts
    parts = [{**keep(a.out, f"part{n:02}", blob[at : at + PART]), "at": at, **({"sound": True} if at + PART > sound else {})} for n, at in enumerate(starts)]
    change(a.out, parts=parts)
    print(f"{len(parts)} parts, {len(blob) / 1e6:.1f} MB, to fetch {sum(p['bytes'] for p in parts) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
