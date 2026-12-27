"""Where everything is: the photos, the outlines, the books and the covers are in library/, or in the folder that SHELF_WORK names. Every script here works in that folder."""
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__));REPO=os.path.dirname(os.path.dirname(HERE))
WORK=os.path.abspath(os.environ.get('SHELF_WORK',os.path.join(REPO,'library')))
if not os.path.isdir(WORK): sys.exit(f'No folder {WORK}. Set SHELF_WORK to the folder with the photos and the library.')
for d in ('state','covers','ship/data'): os.makedirs(os.path.join(WORK,d),exist_ok=True)
for p in (HERE,REPO+'/backend/src',WORK+'/covers'):
    if p not in sys.path: sys.path.insert(0,p)
os.chdir(WORK)
