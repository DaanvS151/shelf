# Credits

What the librarians' own voices are made with, on the server at home and in the preview. How it works
is in [ARCHITECTURE](ARCHITECTURE.md), how to switch it on in [SERVER](SERVER.md#their-own-voices).

## The speech model

**Pocket TTS** by [Kyutai](https://github.com/kyutai-labs/pocket-tts). The weights are
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were turned into ONNX files with
[pocket-tts-onnx-export](https://github.com/KevinAHM/pocket-tts-onnx-export) by KevinAHM, and made
smaller and published by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0). Shelf
changes two things in them while loading: the encoder hears the whole clip, and the language model
keeps a smaller memory. The licence travels along in the image, in `/voice-model`. The preview has the same weights,
rounded and packed by `app/scripts/own-voice.py`, with `app/public/licences/pocket-tts.txt`.

It runs with [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT). Sound is read and written
with [soundfile](https://github.com/bastibe/python-soundfile) (BSD), which brings libsndfile, LAME
and mpg123 (LGPL).

## The voices

Each is one clip in `backend/src/shelf/voices/clips`, named after the librarian.

None of them is a recording of a person saying these words. [VoxCPM2](https://github.com/OpenBMB/VoxCPM) by
OpenBMB (weights Apache 2.0) spoke a few sentences of ours with somebody's voice and accent as its example,
and with a direction such as "gruff, matter-of-fact, dry and suspicious". The examples come from
collections that allow this. Nobody in them was asked to play a librarian, and none is an actor known from
the part.

What was changed afterwards is the same for everybody: cut to about ten seconds, and the rumble of the room below
60 Hz (105 Hz for the high voices) taken out. Four were made 10% faster, and Vimes 6% slower. His voice was also
made a little hoarse, by a program that weakens every second beat of the vocal cords. The person from London doesn't sound like that.

A line for everybody, or the tests fail.

| Librarian | Whose voice was the example | Licence of that recording |
|---|---|---|
| `plain` | Speaker p254 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an Englishman | CC BY 4.0 |
| `nell` | Speaker p280 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: a Frenchwoman | CC BY 4.0 |
| `elizabeth` | Speaker p276 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an Englishwoman | CC BY 4.0 |
| `vimes` | Speaker p243 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: a man from London | CC BY 4.0 |
| `gandalf` | gmaskell92, who gave their voice in Kyutai's [voice donations](https://huggingface.co/kyutai/tts-voices): a man with an English accent | CC0 |
| `atticus` | Nobody: an old judge from Mississippi described in words | - |
| `nemo` | Speaker p251 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an Indian man | CC BY 4.0 |
| `granny` | Speaker p267 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an Englishwoman | CC BY 4.0 |
| `ramotswe` | Speaker 6206 of [SLR32](https://www.openslr.org/32/), North-West University and Google: a Setswana woman | CC BY-SA 4.0 |
| `hester` | Speaker p323 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: a South African woman | CC BY 4.0 |
| `sam` | Speaker p288 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an Irish woman | CC BY 4.0 |
| `jo` | Speaker p305 of [VCTK](https://doi.org/10.7488/ds/2645), University of Edinburgh: an American woman | CC BY 4.0 |
| `poirot` | Nobody: a French voice described in words, which then spoke English | - |
| `becky` | Nobody: a voice described in words | - |

The clip of `ramotswe` may only be passed on under CC BY-SA 4.0 too. Whoever passes on Shelf leaves this table in.

## The things in the pop-up books

The animals, ships, houses and everything else that stands up out of the pages are cut from two free sets;
`app/scripts/popup-kit.txt` lists which drawing became what.

- Icons from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and its other contributors,
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Changed: cut as two layers of paper and coloured, and
  some turned, mirrored or without a part.
- [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (high contrast) by Microsoft, MIT. Changed in the same way.

What neither had is in `app/scripts/popup-things`, drawn by us or made from one of the two; each file says which. All
names and both licences are in `app/public/licences/popup-things.txt`.
