"""Where everything is. The photos, the outlines, the library and the covers are not in this repository, which is public:
they are in a folder of their own, SHELF_WORK. Every script here works in that folder."""
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__));REPO=os.path.dirname(os.path.dirname(HERE))
WORK=os.path.abspath(os.environ.get('SHELF_WORK',os.path.join(REPO,'data','scans')))
if not os.path.isdir(WORK): sys.exit(f'No folder {WORK}. Set SHELF_WORK to the folder with the photos and the library.')
for d in ('state','covers','ship/data'): os.makedirs(os.path.join(WORK,d),exist_ok=True)
for p in (HERE,REPO+'/backend/src',WORK+'/covers'):
    if p not in sys.path: sys.path.insert(0,p)
os.chdir(WORK)
