"""Where everything is. The photos, the outlines, the library and the covers are not in this repository, which is public:
they are in the private repository shelf-library. Clone it beside this one, or name its folder in SHELF_WORK. Every script here works in that folder."""
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__));REPO=os.path.dirname(os.path.dirname(HERE))
WORK=os.path.abspath(os.environ.get('SHELF_WORK',os.path.join(os.path.dirname(REPO),'shelf-library')))
if not os.path.isdir(WORK): sys.exit(f'No folder {WORK}. Clone shelf-library there, or set SHELF_WORK to it.')
for d in ('state','covers','ship/data'): os.makedirs(os.path.join(WORK,d),exist_ok=True)
for p in (HERE,REPO+'/backend/src',WORK+'/covers'):
    if p not in sys.path: sys.path.insert(0,p)
os.chdir(WORK)
