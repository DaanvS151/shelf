"""merge.py: wave 2 as it stands (w2.json), and the older ones that are mended (old.json), with the better openings from draw/*.json"""
import json,glob
B='/home/user/popup/w2/'
W={};O={}
for k in range(1,7): W.update({i:{'openings':v['openings']} for i,v in json.load(open(f'{B}make/m{k}.json')).items()})
for f in sorted(glob.glob(B+'fix/a*.json')): O.update({i:{'openings':v['openings']} for i,v in json.load(open(f)).items()})
for f in sorted(glob.glob(B+'draw/*.json')):
    for i,v in json.load(open(f)).get('openings',{}).items():
        for n,o in v.items():
            t=W if i in W else O
            if i not in t: print('?',f,i);continue
            t[i]['openings'][int(n)-1]=o
try: exec(open(B+'patch.py').read())
except FileNotFoundError: pass
# what was mended after a second reader, the last word
for f in sorted(glob.glob(B+'mend/*.json')):
    for i,v in json.load(open(f)).items(): (W if i in W else O)[i]={'openings':v['openings']}
json.dump(W,open(B+'w2.json','w'),ensure_ascii=False,indent=1);json.dump(O,open(B+'old.json','w'),ensure_ascii=False,indent=1);print(len(W),len(O))
