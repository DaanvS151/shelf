"""For drawing things for the pop-ups in python: see draw/README.md"""
import math, re
from pathlib import Path
OUT = Path(__file__).resolve().parents[3] / 'app/scripts/popup-things'
def f(v): return f'{v:.1f}'.rstrip('0').rstrip('.')
def P(pts): return 'M' + 'L'.join(f'{f(x)} {f(y)}' for x, y in pts) + 'Z'
def S(pts, n=5, closed=True):
    """smooth through these"""
    k = len(pts); out = []
    g = (lambda i: pts[i % k]) if closed else (lambda i: pts[min(k - 1, max(0, i))])
    for i in range(k if closed else k - 1):
        a, b, c, e = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(n):
            t = s / n
            out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3) for j in (0, 1)))
    if not closed: out.append(pts[-1])
    return out
def pts(s): return [tuple(map(float, w.split(','))) for w in s.split()]
def sm(s, n=5): return P(S(pts(s), n))
def pg(s): return P(pts(s))
def C(x, y, r, q=1, n=24): return P([(x + r * math.cos(i / n * 2 * math.pi), y + r * q * math.sin(i / n * 2 * math.pi)) for i in range(n)])
def B(x, y, w, h): return P([(x, y), (x + w, y), (x + w, y + h), (x, y + h)])
def R(line, wide, end=None, smooth=True):
    """a strip along a line"""
    p = pts(line) if isinstance(line, str) else line
    p = S(p, 6, False) if smooth and len(p) > 2 else p
    end = wide if end is None else end
    L, Q = [], []
    for i, (x, y) in enumerate(p):
        a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]
        d = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        w = (wide + (end - wide) * i / (len(p) - 1)) / 2
        L.append((x - (b[1] - a[1]) / d * w, y + (b[0] - a[0]) / d * w)); Q.append((x + (b[1] - a[1]) / d * w, y - (b[0] - a[0]) / d * w))
    return P(L + Q[::-1])
def use(name, at, colours={}):
    """another drawing, put down here, in other colours"""
    t = (OUT / f'{name}.svg').read_text()
    body = t[t.index('>', t.index('<svg')) + 1:t.rindex('</svg>')]
    return f'<g transform="{at}">' + re.sub(r'fill="(#[0-9a-f]{6})"', lambda m: f'fill="{colours.get(m[1], m[1])}"', body) + '</g>'
def write(name, wide, high, *parts):
    body = ''.join(p if isinstance(p, str) else f'  <path fill="{p[0]}" fill-rule="evenodd" d="{"".join(p[1:])}"/>\n' for p in parts)
    (OUT / f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {wide} {high}"><!-- paper: ours -->\n{body}</svg>\n')
WOOD, DEEP, PALE = '#8a5f3c', '#54331f', '#b98a55'
def colours(name): return re.findall(r'fill="(#[0-9a-f]{6})"', (OUT / f'{name}.svg').read_text())
