"""Deals the drawn pop-ups out to readers, with the spoiled ones among them under names that give nothing away.

    python batch.py <library.json> <out folder> [how many in a batch]
"""
import json, os, random, shutil, sys
library, out = sys.argv[1:3]
size = int(sys.argv[3]) if len(sys.argv) > 3 else 24
L = json.load(open(library)); W = {w['id']: w for w in L['works']}; A = {a['id']: a['name'] for a in L['authors']}
P = lambda n: os.path.join(out, n)
real, spoiled = json.load(open(P('all.json'))), json.load(open(P('planted.json')))
names = json.load(open(P('names.json'))) if os.path.exists(P('names.json')) else {'batches': {}, 'keys': {}}
done = set(names['keys'].values())
dice = random.Random(len(done) + 7)
ready = [i for i in real if i not in done and os.path.exists(P(f'all/{i}.jpg')) and os.path.exists(P(f'all/{i}.json'))]
bad = [i for i in spoiled if i not in done]
left = sum(i not in done for i in real)
dice.shuffle(bad)
os.makedirs(P('read'), exist_ok=True)
while len(ready) >= size or (ready and len(ready) == left):
    n = len(names['batches']) + 1
    mine, ready = ready[:size], ready[size:]
    left -= len(mine)
    for b in list(bad):
        if sum('~' in i for i in mine) < 2 and b.split('~')[0] not in mine: mine.append(b); bad.remove(b)
    dice.shuffle(mine)
    books = []
    for i in mine:
        key = f'{n:02d}-{dice.randrange(1000, 9999)}'
        while key in names['keys']: key = f'{n:02d}-{dice.randrange(1000, 9999)}'
        names['keys'][key] = i
        w = W[i.split('~')[0]]
        shutil.copy(P(('planted/' if '~' in i else 'all/') + i + '.jpg'), P(f'read/{key}.jpg'))
        put = lambda p: {k: p[k] for k in ('who', 'what', 'does', 'holds', 'feels', 'colour', 'skin', 'looks', 'far', 'at') if p.get(k)}
        books.append({'key': key, 'title': w['title'], 'author': ', '.join(A[a] for a in w.get('authors', [])), 'year': w.get('year'), 'about': w.get('about'), 'picture': os.path.abspath(P(f'read/{key}.jpg')),
                      'openings': [{'say': o['say'], 'place': o['place'], 'time': o.get('time'), 'weather': o.get('weather'), 'people': [put(p) for p in o.get('people', [])], 'things': [put(t) for t in o.get('things', [])]} for o in (spoiled if '~' in i else real)[i]['openings']]})
    json.dump(books, open(P(f'read/batch-{n:02d}.json'), 'w'), ensure_ascii=False, indent=1)
    names['batches'][f'{n:02d}'] = len(mine)
json.dump(names, open(P('names.json'), 'w'), indent=1)
print(names['batches'], 'spoiled left:', len(bad), 'real left:', left)
