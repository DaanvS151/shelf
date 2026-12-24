"""The small picture of Simple for the chooser on More: a few plain spines on a line, by day above and by night below."""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).parents[2] / 'src/styles/looks/cards/simple.webp'
W, H, FINE = 480, 260, 4
# how thick, how tall, and which colour of the set
SPINES = [(26, 138, 0), (18, 120, 1), (32, 152, 2), (22, 128, 3), (16, 144, 1), (28, 112, 4), (20, 136, 0)]
LEANS = (24, 132, 2, 12)  # the last one leans on the others
DAY = dict(page='#f7f3ec', line='#cbc1b2', cloths=['#8c9a74', '#d3c8b6', '#5a6b48', '#b98f6b', '#a69a88'])
NIGHT = dict(page='#1d1a17', line='#5a5249', cloths=['#8b9a72', '#5a5147', '#bccba3', '#a27a5b', '#7b7063'])


def picture(page, line, cloths):
    im = Image.new('RGB', (W * FINE, H * FINE), page)
    pen = ImageDraw.Draw(im)
    foot = 208 * FINE
    wide = sum(w + 3 for w, _, _ in SPINES) + 58
    x = (W - wide) // 2
    for w, tall, cloth in SPINES:
        pen.rounded_rectangle([x * FINE, foot - tall * FINE, (x + w) * FINE - 1, foot], 2 * FINE, cloths[cloth])
        x += w + 3
    w, tall, cloth, turn = LEANS
    one = Image.new('L', (w * FINE, tall * FINE), 0)
    ImageDraw.Draw(one).rounded_rectangle([0, 0, w * FINE - 1, tall * FINE - 1], 2 * FINE, 255)
    one = one.rotate(turn, expand=True, resample=Image.BICUBIC)
    im.paste(cloths[cloth], (x * FINE, foot - one.height + FINE), one)
    pen.rectangle([0, foot, W * FINE, foot + 2 * FINE], line)
    return im.resize((W, H), Image.LANCZOS)


both = Image.new('RGB', (W, 2 * H))
both.paste(picture(**DAY), (0, 0))
both.paste(picture(**NIGHT), (0, H))
both.save(OUT, quality=88, method=6)
print(OUT.name, OUT.stat().st_size, 'bytes')
