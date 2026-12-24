# Credits

What the librarians' own voices on the server at home are made with. How it works is in
[ARCHITECTURE](ARCHITECTURE.md), how to switch it on in [SERVER](SERVER.md#their-own-voices).

## The speech model

**Pocket TTS** by [Kyutai](https://github.com/kyutai-labs/pocket-tts). The weights are
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were turned into ONNX files with
[pocket-tts-onnx-export](https://github.com/KevinAHM/pocket-tts-onnx-export) by KevinAHM, and made
smaller and published by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0). Shelf
changes two things in them while loading: the encoder hears the whole clip, and the language model
keeps a smaller memory. The licence travels along in the image, in `/voice-model`.

It runs with [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT). Sound is read and written
with [soundfile](https://github.com/bastibe/python-soundfile) (BSD), which brings libsndfile, LAME
and mpg123 (LGPL).

## The voices

Each is one clip in `backend/src/shelf/voices/clips`, named after the librarian.

The clips that are there now are stand-ins: four computer-made voices for fourteen people, made with
[Kokoro](https://github.com/hexgrad/kokoro) (Apache 2.0). The real ones replace them, and then their
sources and licences come here.
