# The ball never moves, the world changes around it. python3 outro.py [test]   (OUT=<folder> with track.json and t_*.png)
import cv2,json,os,sys,subprocess,numpy as np
from multiprocessing import Pool
cv2.setNumThreads(1)
H=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.abspath(H+'/../../../..');D=ROOT+'/public/drills/';O=os.environ['OUT'];FLAG=os.environ.get('FLAG','/tmp/claude-0/s/374064086122/scratchpad/vsl/b/src/flag.mp4')
FPS=60;END=9.9;CX,CY,R=540,965,92
TR=json.load(open(O+'/track.json'))
SH=[('juggling-one-touch-keep-it-up',12,20),('two-touch-ball-mastery-v2',12,16),('wall-pass-touch-scissor',36,12),('juggling-thighs-high',112,12),('figure-8-dribble',33,11),('flag',24,13),('l-turn-roll-touch',150,6),('shooting-dribble-through-and-shoot',155,8),('eight-cone-freestyle',205,7),('two-touch-ball-mastery-v1',382,6),('elastico',49,6),('shooting-touch-past-left-side',0,13)]
ST=np.cumsum([0]+[s[2] for s in SH])/30; T1=ST[-2]+5/30   # the world closes here
T2=T1+.34; T3=T2+.72; STEP=.54; T4=T3+5*STEP; T5=T4+.42
cl=lambda x:float(np.clip(x,0,1)); eo=lambda x:1-(1-cl(x))**3; eio=lambda x:(lambda u:u*u*(3-2*u))(cl(x))
back=lambda x:(lambda u:1+2.2*(u-1)**3+1.2*(u-1)**2)(cl(x))
def frames(path,a,n,w=None):
    c=cv2.VideoCapture(path);c.set(1,a);o=[]
    for _ in range(n):
        ok,im=c.read()
        if not ok:break
        o.append(im if w is None else cv2.resize(im,(w,int(im.shape[0]*w/im.shape[1])),interpolation=3))
    return o
def png(n): return cv2.imread(f'{O}/t_{n}.png',-1).astype(np.float32)
def over(f,l,a=1,dy=0,s=1,c=(540,960)):
    if a<=.003:return f
    if dy or s!=1: l=cv2.warpAffine(l,np.float32([[s,0,c[0]*(1-s)],[0,s,c[1]*(1-s)+dy]]),(1080,1920))
    k=l[...,3:]*(a/255);return f*(1-k)+l[...,:3]*k
# --- the ball on its own: a plain black and white ball, the one in the logo
g=(1+5**.5)/2;P=np.array([(0,a,b*g) for a in(1,-1) for b in(1,-1)]);P=np.vstack([P,P[:,[1,2,0]],P[:,[2,0,1]]]);P/=np.linalg.norm(P[0])
HX=np.array([P[i]+P[j]+P[k] for i in range(12) for j in range(i) for k in range(j) if min(P[i]@P[j],P[j]@P[k],P[i]@P[k])>.4]);HX/=np.linalg.norm(HX,axis=1)[:,None]
def rot(ax,t):
    a=np.array(ax,float);a/=np.linalg.norm(a);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def toface(p,d): # turn p to look at d
    d=np.array(d,float);d/=np.linalg.norm(d);ax=np.cross(p,d);return rot(ax,np.arccos(np.clip(p@d,-1,1)))
REST=toface(P[0],(.12,-.17,1))
def ball(r,spin):
    S=2;n=int(r*S)+4;y,x=np.mgrid[-n:n+1,-n:n+1]/(r*S);q=x*x+y*y;z=np.sqrt(np.clip(1-q,0,1));N=np.stack([x,y,z],-1)
    M=N@(rot((.35,1,.2),spin)@REST)  # into the ball's own space
    a=(M@P.T).max(-1)/2.3274;hs=np.sort(M@HX.T,-1)/2.2673;b=hs[...,-1];e=.0055
    pent=np.clip((a-b)/e*.5+.5,0,1);seam=np.clip(1-(b-np.maximum(hs[...,-2],a))/(e*1.1),0,1)*(1-pent)
    col=238*(1-pent)+22*pent;col=col*(1-seam*.62)
    L=np.clip(N@np.array([-.42,-.62,.66]),0,1);sh=.34+.74*L;rim=np.clip(1-z,0,1)**3*np.clip(N@np.array([.8,.3,.2]),0,1)*120
    sp=np.clip(N@np.array([-.25,-.4,.88]),0,1)**60*55;c=np.clip(col*sh+sp,0,255)
    im=np.stack([c*.96+rim*.55,c*.985+rim*.8,c+rim],-1);al=np.clip((1-np.sqrt(q))*r*S/1.5,0,1)
    im=np.dstack([np.clip(im,0,255),al*255]).astype(np.float32);return cv2.resize(im,None,fx=1/S,fy=1/S,interpolation=3)
def paste(f,im,cx,cy,a=1):
    h,w=im.shape[:2];x,y=int(round(cx-w/2)),int(round(cy-h/2));x0,y0,x1,y1=max(x,0),max(y,0),min(x+w,1080),min(y+h,1920)
    if x1<=x0 or y1<=y0:return
    i=im[y0-y:y1-y,x0-x:x1-x];k=i[...,3:]/255*a;f[y0:y1,x0:x1]=f[y0:y1,x0:x1]*(1-k)+i[...,:3]*k
yy,xx=np.mgrid[0:1920,0:1080].astype(np.float32)
def glow(cy,a=1): d=np.hypot(xx-540,(yy-cy)*.8);return np.exp(-(d/430)**2)[...,None]*np.array([26,44,58],np.float32)*a+np.float32([9,9,10])
# --- what goes round the ball
CW,CH=430,520
def card(im,fit=False):
    h,w=im.shape[:2]
    if fit: q=np.full((CH,CW,3),12,np.uint8);hh=int(h*CW/w);q[(CH-hh)//2:(CH-hh)//2+hh]=cv2.resize(im,(CW,hh),interpolation=3);im=q
    else:
        s=max(CW/w,CH/h);im=cv2.resize(im,(int(w*s+.5),int(h*s+.5)),interpolation=3);y=(im.shape[0]-CH)//2;x=(im.shape[1]-CW)//2;im=im[y:y+CH,x:x+CW]
    m=np.zeros((CH*2,CW*2),np.uint8);r=68;cv2.rectangle(m,(r,0),(CW*2-r,CH*2),255,-1);cv2.rectangle(m,(0,r),(CW*2,CH*2-r),255,-1)
    for a in(r,CW*2-r-1):
        for b in(r,CH*2-r-1):cv2.circle(m,(a,b),r,255,-1)
    m=cv2.resize(m,(CW,CH),interpolation=3);e=cv2.erode(m,np.ones((7,7)),borderValue=0);k=((m.astype(float)-e)/255)[...,None].clip(0,1);im=im*(1-k)+np.array([112,176,206])*k
    return np.dstack([im,m]).astype(np.float32)
I=H+'/../drill-wall/img/'
def setup():
    global CLIP,CARDS,TX,LOGO,BALLS
    CLIP=[]
    for n,a,k in SH:
        fr=frames(FLAG if n=='flag' else D+n+'.mp4',a,k);m=np.mean([cv2.cvtColor(x,6)[::8,::8].mean() for x in fr]);CLIP.append((fr,float(np.clip(112/m,.8,1.3))))
    w=cv2.imread(I+'week.jpg');c=cv2.imread(I+'courses.jpg');fr=cv2.imread(I+'friends.jpg')
    grid=['weak-foot-pop-and-juggle','speed-the-cross','elastico','shooting-dribble-through-and-shoot','strength-v-ups','juggling-thighs-high','wall-pass-touch-scissor','two-touch-ball-mastery-v2','l-turn-roll-touch']
    off=[50,40,30,100,30,60,20,10,60];vs=[frames(D+n+'.mp4',o,90,150) for n,o in zip(grid,off)];G=[]
    for i in range(90):
        q=np.full((CH,CW,3),12,np.uint8)
        for j,v in enumerate(vs):
            im=v[i%len(v)];h=im.shape[0];hh=170;y=int((h-hh)*.62);im=im[y:y+hh,6:144];a,b=divmod(j,3);q[2+a*173:2+a*173+hh,4+b*142:4+b*142+138]=im
        G.append(card(q))
    gu=[card(x[int(x.shape[0]*.12):int(x.shape[0]*.12)+int(x.shape[1]*CH/CW)]) for x in frames(ROOT+'/public/pro/story/guest.mp4',117,80)]
    CARDS=[[card(w[512:512+1100,86:996])],G,[card(c[512:512+1100,86:996])],gu,[card(fr[612:1236,90:990],True)]]
    TX={k:png(k) for k in('a0','a1','b','c0','c1','c2','c3','c4','d0','d1')}
    l=cv2.imread(ROOT+'/public/strive-logo-512.png',-1);l=cv2.resize(l,(1000,1000),interpolation=3).astype(np.float32)
    k=l[...,3:]/255;rgb=l[...,:3]*k+255*(1-k);y,x=np.mgrid[:1000,:1000];q=np.hypot(x-499.5,y-499.5);rgb[q>478]=255
    LOGO=np.dstack([rgb,np.clip(497-q,0,1)*255]).astype(np.float32)
def ring(f,cy,r,p,a=1):
    q=np.zeros((1920,1080),np.uint8);cv2.ellipse(q,(540*8,int(cy*8)),(int(r*8),int(r*8)),-90,0,360*p,255,5,cv2.LINE_AA,3)
    k=q[...,None]/255.*a;return f*(1-k)+np.float32([120,189,216])*k
def world(t):
    i=int(np.searchsorted(ST,t+1e-6,'right'))-1;i=min(i,len(SH)-1);n,a,k=SH[i];j=min(int((t-ST[i])*30+1e-4),k-1);fr,g=CLIP[i];im=fr[j];s=im.shape[1]/720
    x,y,r=TR[n]['t'][min(a+j-TR[n]['a'],len(TR[n]['t'])-1)];x*=s;y*=s;r*=s
    u=t-ST[i];z=R/r*(1+(4.6*(1-eo(t/.42)) if t<.42 else 0));th=(1-eo(u/.4))*.085*(1 if i%2 else -1)*(i>0)
    c,sn=np.cos(th)*z,np.sin(th)*z;m=np.float32([[c,-sn,540-c*x+sn*y],[sn,c,CY-sn*x-c*y]])
    w=cv2.warpAffine(im,m,(1080,1920),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)
    # below the edge of the clip: the same ground, soft and dark, never a mirrored boot
    h0=im.shape[0]*(.752 if n=='flag' else 1);v=cv2.invertAffineTransform(m);ys=v[1,0]*xx+v[1,1]*yy+v[1,2];k=np.clip((h0-6-ys)*z/150,0,1)[...,None];k=k*k*(3-2*k)
    far=cv2.resize(cv2.GaussianBlur(cv2.resize(w,(135,240),interpolation=3),(0,0),9),(1080,1920)).astype(np.float32)*.5
    b=cv2.GaussianBlur(w,(0,0),2);w=w.astype(np.float32);w=(w+(w-b)*.45);w=(w*k+far*(1-k))*g;return (w-118)*1.06+118
def orbit(f,t,cy,front,app):
    u=(t-T3)/STEP;i=np.floor(u);v=u-i;pos=min(i+eio((v-.62)/.38),4.0) if u>0 else 0
    L=[]
    for c in range(5):
        th=((c-pos)*2*np.pi/5+np.pi)%(2*np.pi)-np.pi;z=np.cos(th);L.append((z,c,th))
    for z,c,th in sorted(L):
        if (z>0.25)!=front:continue
        e=back((app-c*.06)/.7) if app<1.3 else 1
        if e<=.02:continue
        d=(z+1)/2;s=(.44+.6*d**1.5)*max(e,.02);x=540+np.sin(th)*455*e;y=cy+(-185+545*d)*e-(0 if front else 0)
        q=CARDS[c];im=q[int(max(t-T3,0)*30)%len(q)];w=max(.1,abs(np.cos(th*.42)));im=cv2.resize(im,(max(2,int(CW*s*w)),max(2,int(CH*s))),interpolation=cv2.INTER_AREA);im=im.copy();im[...,:3]*=.32+.68*d**1.3
        paste(f,im,x,y,cl(e*2))
def frame(i):
    t=i/FPS
    if t<T2:
        f=world(min(t,ST[-1]-.001));f=np.clip(f,0,255)
        f=f*(1-.5*np.clip((yy-1080)/300,0,1)[...,None]*eo((t-.3)/.3))
        if t<T1:
            f=ring(f,CY,R+17,cl(t/T1),eo((t-.35)/.3))
        for k,a in(('a0',.38),('a1',.72)):
            e=eo((t-a)/.28);f=over(f,TX[k],e*(1-eo((t-T1+.1)/.16)),(1-e)*40)
        if t>=T1-.001:
            u=cl((t-T1)/(T2-T1));rad=R+(1120-R)*(1-u)**2.2;d=np.hypot(xx-540,yy-CY);k=np.clip(rad-d,0,1)[...,None];f=f*k+glow(CY,u)*(1-k);f=ring(f,CY,max(rad,R+17*(1-0*u)),1,1)
            if u>.55: b=ball(R,-(T2-t)*16-3);paste(f,b,540,CY,eo((u-.55)/.4))
        return np.clip(f,0,255).astype(np.uint8)
    if t<T4+.0:
        m=eio((t-(T3-.3))/.42);cy=CY+(735-CY)*m;f=glow(cy);app=(t-(T3-.22))/.55
        if app>0: orbit(f,t,cy,False,app)
        hit=np.exp(-(t-T2)*9)*np.sin((t-T2)*34)*.10;sp=-3+(t-T2)*2.6
        paste(f,ball(R*(1+hit),sp),540,cy)
        r=R+17+ (t-T2)*900
        if t-T2<.4:f=ring(f,CY,r,1,(1-(t-T2)/.4)*.8)
        if app>0: orbit(f,t,cy,True,app)
        e=back((t-T2)/.26);f=over(f,TX['b'],cl((t-T2)/.12)*(1-eo((t-T3+.26)/.14)),0,.86+.14*e,(540,1140))
        for k in range(5):
            a=T3+k*STEP-(.02 if k else .0);z=T3+(k+1)*STEP-.1;e=eo((t-a)/.2);f=over(f,TX[f'c{k}'],e*(1-eo((t-z)/.1) if k<4 else 1-eo((t-T4+.06)/.1)),(1-e)*26)
        return np.clip(f,0,255).astype(np.uint8)
    # everything goes back into the ball, the ball becomes the logo
    u=(t-T4);cy0=735;BY,BD=520,212;e=eio(u/.42);cy=cy0+(BY-cy0)*e;f=glow(cy+120*e);sp=-3+(T4-T2)*2.6
    tot=-round(sp/(2*np.pi)+.5)*0;goal=2*np.pi*np.ceil((sp+4)/(2*np.pi));spin=sp+(goal-sp)*eo(u/.62)
    if u<.3:
        q=eio(u/.26)
        for c in range(5):
            th=(c-4)*2*np.pi/5;d=(np.cos(th)+1)/2;s=(.44+.6*d**1.5)*(1-q)
            if s<.03:continue
            im=CARDS[c][int((t-T3)*30)%len(CARDS[c])];im=cv2.resize(im,(max(2,int(CW*s)),max(2,int(CH*s))),interpolation=3);im=im.copy();im[...,:3]*=.32+.68*d;paste(f,im,540+np.sin(th)*455*(1-q),cy+(-185+545*d)*(1-q),1)
    r=R+(BD/2-R)*e;coin=eo((u-.34)/.36);S=500*218/218;lc=BY+(256-110)*S/512
    if coin>0:
        rad=r+(S/2-r)*coin;ccy=cy+(lc-cy)*coin;L=cv2.resize(LOGO,(int(S),int(S)),interpolation=cv2.INTER_AREA);lay=np.zeros((1920,1080,4),np.float32);lay[...,:3]=255
        k=np.clip(rad-np.hypot(xx-540,yy-ccy),0,1);y0=int(lc-S/2);la=eo((u-.5)/.2);bl=lay[y0:y0+int(S),540-int(S/2):540+int(S/2)];bl[...,:3]=255*(1-la*L[...,3:]/255)+L[...,:3]*la*L[...,3:]/255;lay[...,3]=k*255;f=over(f,lay);f=ring(f,ccy,rad+13,1,coin)
    fade=1-eo((u-.52)/.2)
    if fade>0: paste(f,ball(r,spin),540-3*S/512*coin,cy,fade)
    for k,a in(('d0',.52),('d1',.78)):
        e=eo((u-a)/.3);f=over(f,TX[k],e,(1-e)*36)
    return np.clip(f,0,255).astype(np.uint8)
def job(i): cv2.imwrite(f'{O}/f/{i:04d}.jpg',frame(i),[1,96]);return i
if __name__=='__main__':
    os.makedirs(O+'/f',exist_ok=True);setup();N=int(END*FPS);ids=list(range(0,N,12 if 'test' in sys.argv else 1))
    print('T',[round(float(x),2) for x in(T1,T2,T3,T4)],[round(float(x),2) for x in ST])
    with Pool(4) as p:
        for _ in p.imap_unordered(job,ids,4):pass
    if 'test' in sys.argv:
        A=[cv2.resize(cv2.imread(f'{O}/f/{i:04d}.jpg'),(198,352)) for i in ids];A+=[A[0]*0]*(-len(A)%10);cv2.imwrite(O+'/test.jpg',np.vstack([np.hstack(A[j:j+10]) for j in range(0,len(A),10)]))
