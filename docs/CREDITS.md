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

Where it comes from, and what was changed, is here when the clip is there: a line for everybody, or the tests fail.

| Librarian | The voice | Licence | What was changed |
|---|---|---|---|
