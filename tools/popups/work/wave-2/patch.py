# what two drawers both changed: the golem and the shed of one, with the helmets of the other
_d={n:json.load(open(f'{B}draw/{n}.json'))['openings'] for n in('cellars','magic','ships')}
def _helmets(o):
    for p in o['people']:
        if 'dwarf' in p['what']:
            p['looks']=[l for l in p.get('looks',[]) if 'helmet' not in l]+['round iron helmet']
    return o
_F='55975b79-910b-5368-a598-a65b09052266';_T='bc9961c8-befd-50aa-ae7b-b1cc40f40226'
W[_F]['openings'][2]=_helmets(_d['magic'][_F]['3']);W[_T]['openings'][1]=_helmets(_d['cellars'][_T]['2'])
