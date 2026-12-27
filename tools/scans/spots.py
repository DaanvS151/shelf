"""The order of the books on each shelf and where the app says they are, from the new places."""
from work import HERE,REPO,WORK
import sys;
from shelf.domain.geometry import PlacedItem,Compartment,group_items,reading_order,describe_position
from shelf.domain.types import Box,Orientation
def spots(lib):
    changed=0
    for u in lib['units']:
        for s in u['compartments']:
            B=[i for i in lib['items'] if i['shelf']==s['id'] and i['kind']=='book' and i.get('box')]
            if not B: continue
            P=[PlacedItem(id=i['id'],box=Box(x0=i['box'][0],y0=i['box'][1],x1=i['box'][2],y1=i['box'][3]),orientation=Orientation.FLAT if i.get('flat') else Orientation.UPRIGHT,lean_deg=i.get('lean') or 0) for i in B]
            g=group_items(P);o=reading_order(g);c=Compartment(id=s['id'],label=s['label'],polygon=[tuple(p) for p in s['polygon']])
            assert len(o)==len(B)
            for i in B:
                t=describe_position(i['id'],g,c);t=t[:-len(' in '+s['label'])] if t.endswith(' in '+s['label']) else t
                changed+=(i['order']!=o.index(i['id']))or i['where'].get('spot')!=t;i['order']=o.index(i['id']);i['where']['spot']=t
    return changed
if __name__=='__main__':
    import json;l=json.load(open('state/lib.json'));C={c['id']:c for c in l['copies']};W={w['id']:w for w in l['works']};print(spots(l))
    for lab in sys.argv[1:]: print(lab,' ; '.join(f"{i['order']} {W[C[i['copy']]['work']]['title'][:18] if i.get('copy') else '-'} [{i['where']['spot']}]" for i in sorted([i for i in l['items'] if i['where']['label']==lab and i['kind']=='book'],key=lambda i:i['order'])))
