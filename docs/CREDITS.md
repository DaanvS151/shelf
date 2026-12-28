# Credits

The work of others that is in Shelf: the voices, and things in the rooms of the genres. How it all works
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

## The pop-up books

Everything that stands up out of the pages is ours: the things (`app/scripts/popup-things`), the people
(`app/src/popup/figure`) and the places (`app/src/popup/places`). No credit is needed for them.

## The rooms of the genres

Walls, wood, windows, books, candles, carpets and hangings are ours, made with code in `twin/genres`. These things in the rooms
were made by others and are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Their size, colours and light were changed,
and they are only in the finished picture, not as models. The same list is in the app, in `app/public/licences/rooms.txt`.

**Fantasy**

| What | By |
|---|---|
| [Armillary sphere (astrolabe)](https://sketchfab.com/3d-models/d9c7e19aeef940fcac65efc964534a9c) | Stellarator |
| [Planispheric astrolabe](https://sketchfab.com/3d-models/f6dac1748e964711ad4331767317d7b9) | Virtual Museums of Małopolska |
| [Kirza Boots](https://sketchfab.com/3d-models/fac9f2745c0f47f5b4e63e2aaf8228f8) | unwave |
| [Old Candle Holder](https://sketchfab.com/3d-models/6d5c188ddfe143db90961503933f17d9) | Scar56 |
| [Chesterfield Sofa](https://sketchfab.com/3d-models/6efef1ffcc5d49e7bcd8b50fdccaff59) | Nelesh_surve |
| [Copper coffee pot](https://sketchfab.com/3d-models/4d4f126e6a0d4988bf2d05027576def1) | Lassi Kaukonen |
| [Dragon statuette](https://sketchfab.com/3d-models/6e142983fac847ec97adaeef74ecf829) | Loïc Norgeot |
| [Firewood LOW POLY](https://sketchfab.com/3d-models/4929d9f83c4c465792dcdc07fa342e57) | Igor |
| [Simple Tea Kettle](https://sketchfab.com/3d-models/e640e4eb430c40b6b376e93d306fa2bd) | iedalton |
| [wingback chair](https://sketchfab.com/3d-models/152976a05b5942788e101f336eb90aa1) | Ben Esquilla |

**Afrikaans**

| What | By |
|---|---|
| [Armchair Chesterfield](https://sketchfab.com/3d-models/c0e3ebb460d84e249e9043e0c4f6a648) | Medji |
| [Firewood LOW POLY](https://sketchfab.com/3d-models/4929d9f83c4c465792dcdc07fa342e57) | Igor |
| [Kettle](https://sketchfab.com/3d-models/04342898e09c4b82a037b2830fd8ddd6) | Warkarma |
| [Kerosene Lamp (Vintage, WW2)](https://sketchfab.com/3d-models/8311e7e4233a429ab7e70c451d9c0367) | Warkarma |
| [Vintage Radio](https://sketchfab.com/3d-models/b21a849e084345faad4316fa879088af) | Martin Trafas |

**Thriller**

| What | By |
|---|---|
| [Armchair Chesterfield](https://sketchfab.com/3d-models/c0e3ebb460d84e249e9043e0c4f6a648) | Medji |
| [Bowler Hat](https://sketchfab.com/3d-models/3c3f5bfb98284924a70cf410ab532bc9) | Joycestick |

**Old classics**

| What | By |
|---|---|
| [Cat sleeping, a 3D scan](https://sketchfab.com/3d-models/ae07a741be6944e8ba5e2657069d3aaf) | Alben Tan |
| [Floor Globe](https://sketchfab.com/3d-models/0318ad51a7294885b452ff4f408353ba) | SneakyMrRed |
| [Green banker's lamp](https://sketchfab.com/3d-models/70659923adc74413ba983516139e222d) | MAR.COS. |

**Adventure**

| What | By |
|---|---|
| [Vintage Sextant](https://sketchfab.com/3d-models/39a7bf5a9da94c2c9ca2d9a34d71435f) | Happymiel4 |
| [Antique Telescope & Tripod](https://sketchfab.com/3d-models/096f3a6f0c11495a944fb7cf523318c1) | Alanna Smylie |
| [Hourglass](https://sketchfab.com/3d-models/59538eb3cf054896b3aa97249746a53c) | Natalie Crabtree |

The photographed materials, and some chairs, chests and stools, are CC0, from [Poly Haven](https://polyhaven.com) and
[ambientCG](https://ambientcg.com). They ask for no credit; we name them with thanks.
