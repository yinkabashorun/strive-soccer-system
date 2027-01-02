# Finds the ball in every frame: rough hand-marked spots, then the best-fitting circle near them.
import cv2,json,numpy as np
from scipy.ndimage import gaussian_filter1d as G
from concurrent.futures import ProcessPoolExecutor as P
D='/home/user/strive-soccer-system/public/drills/';S='/tmp/claude-0/s/374064086122/scratchpad/vsl/b/src/'
K=2.647
T={
'juggling-one-touch-keep-it-up':(62,[(12,193,246),(16,183,255),(19,173,287),(23,158,364),(24,154.5,358),(26,150,316),(30,143,249),(34,139,223)]),
'two-touch-ball-mastery-v2':(56,[(12,154,374),(16,142,390),(21,141,363),(26,147,342),(30,109,337),(34,83,335)]),
'wall-pass-touch-scissor':(53,[(33,182,391),(36,175,394),(39,170,394),(42,164,394),(45,158,394),(48,151,394),(51,145,393)]),
'juggling-thighs-high':(61,[(102,177,193),(106,171,221),(111,163,251),(115,163,206),(120,164,202),(125,167,257),(129,169,240)]),
'figure-8-dribble':(57,[(33,131,323),(36,144,337),(39,156,351),(42,142,357),(45,127,363),(48,112,368)]),
'flag':(48,[(20,118,262),(24,144,263),(33,143,264),(42,155,262),(51,191,259),(60,168,250)]),
'l-turn-roll-touch':(44,[(150,175,353),(154,205,354),(157,222,355),(161,230,353),(164,207,339),(168,173,334)]),
'shooting-dribble-through-and-shoot':(44,[(150,138,363),(153,111,364),(156,88,365),(159,84,362),(162,91,358),(165,95,356)]),
'eight-cone-freestyle':(57,[(198,92,262),(202,76,251),(205,76,248),(209,91,247),(212,95,247),(216,98,248)]),
'two-touch-ball-mastery-v1':(53,[(378,132,384),(382,156,385),(385,165,386),(389,142,380),(392,127,375),(396,143,358)]),
'elastico':(37,[(39,117,252),(44,125,254),(48,130,261),(52,136,267),(57,142,272),(61,147,275),(66,150,276)]),
'shooting-touch-past-left-side':(40,[(0,207,401),(3,167,384),(6,131,372),(9,109,361),(12,97,352)])}
def one(n):
    r0,k=T[n];c=cv2.VideoCapture((S if n=='flag' else D)+n+'.mp4');a,b=k[0][0],k[-1][0];c.set(1,a);out=[]
    f=[q[0] for q in k];th=np.linspace(0,2*np.pi,72,endpoint=False);cs,sn=np.cos(th),np.sin(th)
    for i in range(a,b+1):
        ok,im=c.read();s=720/im.shape[1];im=cv2.resize(im,None,fx=s,fy=s,interpolation=3)
        gx=np.interp(i,f,[q[1]*K for q in k]);gy=np.interp(i,f,[q[2]*K for q in k])
        L=cv2.GaussianBlur(cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(np.float32),(0,0),1.5)
        X=sum(np.stack([cv2.Sobel(L[...,j],5,1,0)**2,cv2.Sobel(L[...,j],5,0,1)**2]) for j in range(3));A=np.sqrt(X[0]);B=np.sqrt(X[1])
        best=(-1,);
        for step,span,rs,cen in((3,24,4,(gx,gy,r0)),(1,4,1,None)):
            if cen is None:cen=best[1:]
            bb=(-1e9,)
            for r in np.arange(cen[2]-rs*3,cen[2]+rs*3+.1,rs):
                for dx in range(-span,span+1,step):
                    for dy in range(-span,span+1,step):
                        x=cen[0]+dx;y=cen[1]+dy;xi=np.clip((x+r*cs).round().astype(int),0,719);yi=np.clip((y+r*sn).round().astype(int),0,im.shape[0]-1)
                        v=np.minimum(A[yi,xi]*abs(cs)+B[yi,xi]*abs(sn),60).mean()-.25*np.hypot(x-gx,y-gy)*.5-.4*abs(r-r0)*.3
                        if v>bb[0]:bb=(v,x,y,r)
            best=bb
        out.append(best[1:])
    o=np.array(out);o[:,2]=G(o[:,2],3);o[:,0]=G(o[:,0],.6);o[:,1]=G(o[:,1],.6)
    return n,dict(a=a,t=o.round(2).tolist())
if __name__=='__main__':
    with P(4) as p:json.dump(dict(p.map(one,T)),open('track.json','w'))
