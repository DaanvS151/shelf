"""Draws a bookcase front the way the app places its books: the app's own poses, sizes and pictures, a pinhole camera and flat light."""
from work import HERE,REPO,WORK
import json,cv2,numpy as np,sys
def tex(f):
    c=f.shape;return f
class Cam:
    def __init__(s,x,y,z,tx,ty,f,W,H):
        s.e=np.array([x,y,z]);d=np.array([tx,ty,-.05])-s.e;d/=np.linalg.norm(d);r=np.cross(d,[0,1,0]);r/=np.linalg.norm(r);u=np.cross(r,d);s.R=np.array([r,u,d]);s.f=f;s.W=W;s.H=H
    def to(s,P):
        q=(np.asarray(P)-s.e)@s.R.T;return np.stack([s.W/2+s.f*q[:,0]/q[:,2],s.H/2-s.f*q[:,1]/q[:,2]],1),q[:,2]
def draw(img,zb,cam,P,T,shade):
    p,z=cam.to(P)
    if z.min()<.05: return
    x0,y0=np.floor(p.min(0)).astype(int)-1;x1,y1=np.ceil(p.max(0)).astype(int)+2;x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,cam.W),min(y1,cam.H)
    if x1<=x0 or y1<=y0: return
    u,v=p[1]-p[0],p[2]-p[0];a=u[0]*v[1]-u[1]*v[0]
    if abs(a)<1: return
    if T.ndim==1: T=np.tile(T[None,None],(4,4,1)).astype(np.uint8)
    # smaller first, so that it doesn't crawl
    w=max(np.linalg.norm(p[1]-p[0]),np.linalg.norm(p[2]-p[3]));h=max(np.linalg.norm(p[3]-p[0]),np.linalg.norm(p[2]-p[1]));tw,th=max(4,min(T.shape[1],int(w)+1)),max(4,min(T.shape[0],int(h)+1))
    T=cv2.resize(T,(tw,th),interpolation=cv2.INTER_AREA)
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[tw,0],[tw,th],[0,th]]),np.float32(p-[x0,y0]));c=cv2.warpPerspective(T,M,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    m=np.zeros((y1-y0,x1-x0),np.uint8);cv2.fillConvexPoly(m,np.round((p-[x0,y0])*16).astype(np.int32),255,shift=4)
    A=np.c_[p,np.ones(4)];k=np.linalg.lstsq(A,1/z,rcond=None)[0];yy,xx=np.mgrid[y0:y1,x0:x1];iz=k[0]*xx+k[1]*yy+k[2]
    on=(m>0)&(iz>zb[y0:y1,x0:x1]+1e-6);zb[y0:y1,x0:x1][on]=iz[on];img[y0:y1,x0:x1][on]=np.clip(c[on]*shade,0,255)
def box(s):
    t,h,d=s['size'];p=s['pose'];t=p.get('thick') or t;X=np.array([[-t/2,h/2,0],[t/2,h/2,0],[t/2,-h/2,0],[-t/2,-h/2,0],[-t/2,h/2,-d],[t/2,h/2,-d],[t/2,-h/2,-d],[-t/2,-h/2,-d]])
    c,n=np.cos(p['yaw']),np.sin(p['yaw']);X=np.stack([c*X[:,0]+n*X[:,2],X[:,1],-n*X[:,0]+c*X[:,2]],1)
    c,n=np.cos(p['roll']),np.sin(p['roll']);X=np.stack([c*X[:,0]-n*X[:,1],n*X[:,0]+c*X[:,1],X[:,2]],1);return X+[p['x'],p['y'],p['z']]
def render(U,pic,cam,only=None):
    img=np.full((cam.H,cam.W,3),(16,15,15),np.uint8);zb=np.zeros((cam.H,cam.W));D=U['depth']/1000
    for s in U['spaces']:
        l,r,f,t=s['left'],s['right'],s['floor'],s['tallest'];wood=np.array([44,42,40]) if U['width']>2100 else np.array([58,96,150])
        draw(img,zb,cam,[[l,t,-D],[r,t,-D],[r,f,-D],[l,f,-D]],wood,.35);draw(img,zb,cam,[[l,f,-D],[r,f,-D],[r,f,0],[l,f,0]],wood,.8);draw(img,zb,cam,[[l,t,0],[r,t,0],[r,t,-D],[l,t,-D]],wood,.3)
        draw(img,zb,cam,[[l,t,-D],[l,t,0],[l,f,0],[l,f,-D]],wood,.5);draw(img,zb,cam,[[r,t,0],[r,t,-D],[r,f,-D],[r,f,0]],wood,.5);draw(img,zb,cam,[[l-.01,f,0],[r+.01,f,0],[r+.01,f-.024,0],[l-.01,f-.024,0]],wood,1.1)
    page=np.array([150,178,196])
    for s in U['solids']:
        if not s['pose'] or (only and s['shelf'] not in only): continue
        X=box(s);T=pic(s['image']) if s.get('image') else None;col=np.array([int(s['colour'][i:i+2],16) for i in(5,3,1)])
        if T is None: T=np.tile(col[None,None],(8,8,1)).astype(np.uint8)
        if s.get('flat') and not s.get('art'): T=cv2.rotate(T,cv2.ROTATE_90_CLOCKWISE) # as the shader turns it
        if s['faceOut']: draw(img,zb,cam,X[[1,5,6,2]],T,.95);continue
        draw(img,zb,cam,X[[0,1,2,3]],T,.95);draw(img,zb,cam,X[[1,5,6,2]],col,.5);draw(img,zb,cam,X[[4,0,3,7]],col,.5);draw(img,zb,cam,X[[4,5,1,0]],page,.55);draw(img,zb,cam,X[[3,2,6,7]],page,.3)
    return img
