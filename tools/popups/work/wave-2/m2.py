"""m2.py <answers.json,...> <out.json>: only the recipes, together"""
import json,sys
o={}
for f in sys.argv[1].split(','):
    for i,v in json.load(open(f)).items(): o[i]={'openings':v['openings']}
json.dump(o,open(sys.argv[2],'w'),ensure_ascii=False,indent=1);print(len(o))
