from work import HERE,REPO,WORK
import cv2,numpy as np
def polish(im,flat=None,strength=1.0):
    """Takes the haze of the flash off a spine, evens the light along it, and gives the ink its depth back."""
    a=im.astype(np.float32)/255;lin=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4);h,w=lin.shape[:2];ax=1 if w>=h else 0
    L=lin if ax==1 else lin.transpose(1,0,2);n=L.shape[1];lo=L.min(2)
    k=max(8,n//10);D=np.array([np.percentile(lo[:,max(0,c-k):c+k+1],2) for c in range(0,n,max(1,n//40))],np.float32)
    D=cv2.GaussianBlur(np.interp(np.arange(n),np.arange(0,n,max(1,n//40))[:len(D)],D)[None].astype(np.float32),(0,0),n/25)[0]
    base=np.percentile(D,15);veil=np.clip((D-base)*.8+min(base,.05)*.75,0,.22)*strength
    L=np.clip(L-veil[None,:,None],0,None)/(1-veil[None,:,None])
    Y=L@np.float32([.07,.72,.21]);top=np.percentile(Y,97);gain=float(np.clip(.62/max(top,.05),.8,2.2))**.7
    L=L*gain;L=np.where(L>.8,.8+.2*np.tanh((L-.8)/.2),L)
    g=np.where(L<=.0031308,L*12.92,1.055*np.clip(L,0,None)**(1/2.4)-.055)
    lab=cv2.cvtColor(np.clip(g,0,1).astype(np.float32),cv2.COLOR_BGR2LAB);l=lab[...,0]
    l=l+(l-cv2.GaussianBlur(l,(0,0),1.1))*.55;m=l/100;l=100*np.clip(m+.10*np.sin(2*np.pi*(m-.5))*.5*(1),0,1)
    lab[...,0]=l;lab[...,1:]*=1.12
    g=np.clip(cv2.cvtColor(lab,cv2.COLOR_LAB2BGR),0,1);g=(g*255).round().astype(np.uint8)
    return g if ax==1 else g.transpose(1,0,2).copy()
if __name__=='__main__':
    import pickle,sys;from packs import dec
    p=pickle.load(open('state/pics.pkl','rb'));rows=[]
    for k,v in list(p.items())[:57]:
        im=dec(v);b=polish(im);f=lambda x:cv2.resize(cv2.rotate(x,cv2.ROTATE_90_COUNTERCLOCKWISE) if x.shape[0]>x.shape[1] else x,(620,86))
        rows.append(np.vstack([f(im),f(b),np.zeros((8,620,3),np.uint8)]))
    cols=[np.vstack(rows[c::3]) for c in range(3)];H=max(c.shape[0] for c in cols);cols=[np.vstack([c,np.zeros((H-c.shape[0],620,3),np.uint8)]) for c in cols]
    I=np.hstack(cols);cv2.imwrite('state/pol1.jpg',I[:H//2]);cv2.imwrite('state/pol2.jpg',I[H//2:])
