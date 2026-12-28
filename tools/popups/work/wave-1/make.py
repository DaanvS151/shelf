"""The fourteen of the first wave, written down. python make.py -> popups.json"""
import json
def P(who, what, at, colour, does, looks, skin='light', holds=None, feels=None, **k):
    o = dict(who=who, what=what, at=at, colour=colour, skin=skin, does=does)
    if feels: o['feels'] = feels
    if holds: o['holds'] = holds
    return {**o, 'looks': looks, **k}
def T(what, at, **k): return dict(what=what, at=at, **k)
def O(place, time, weather, things, people, say): return dict(place=place, time=time, weather=weather, things=things, people=people, say=say)
B = {}
exec(open('/home/user/popup/w1/books.py').read())
bad = [(b, i + 1, len(o['say'])) for b, v in B.items() for i, o in enumerate(v) if not 90 <= len(o['say']) <= 200]
print(len(B), 'books; too short or too long:', bad)
json.dump({b: {'openings': v} for b, v in B.items()}, open('/home/user/popup/w1/popups.json', 'w'), ensure_ascii=False, indent=1)
