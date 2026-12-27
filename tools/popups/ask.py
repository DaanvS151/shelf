"""What run.mjs draws: the pop-ups, each with the height of its real cover and the colour of its spine.

    python ask.py <library.json> <popups.json> <folder with small-*.bin> <out.json>
"""
import glob, json, struct, sys
import cv2, numpy as np
library, popups, packs, out = sys.argv[1:]
L = json.load(open(library))
want = {}
colour = {i['copy']: i.get('colour') for i in L['items'] if i.get('copy')}
works = {w['id']: w for w in L['works']}
for c in L['copies']:
    w = want.setdefault(c['work'], {})
    if c.get('front') and 'front' not in w: w['front'] = c['front']
    if colour.get(c['id']) and 'cloth' not in w: w['cloth'] = colour[c['id']]
sizes, need = {}, {w['front'] for w in want.values() if 'front' in w} | {w['cover'] for w in L['works'] if w.get('cover')}
for p in glob.glob(packs + '/small-*.bin'):
    b = open(p, 'rb').read()
    n = struct.unpack('<I', b[:4])[0]
    for name, (start, size, _) in json.loads(b[4:4 + n]).items():
        if name in need:
            im = cv2.imdecode(np.frombuffer(b[4 + n + start:4 + n + start + size], np.uint8), 1)
            if im is not None: sizes[name] = im.shape[0] / im.shape[1]
made = {}
for id, r in json.load(open(popups)).items():
    if id not in works: continue
    w = want.get(id, {})
    front = w.get('front') or works[id].get('cover')
    made[id] = {'openings': r['openings'], 'tall': round(min(1.62, max(1.2, sizes[front])), 3) if front in sizes else 1.48, 'cloth': w.get('cloth') or '#5b2430'}
json.dump(made, open(out, 'w'), ensure_ascii=False)
print(len(made), 'pop-ups,', sum(m['tall'] != 1.48 for m in made.values()), 'with the height of their cover')
