# The reel outro: one strike -> the camera whips back to every drill -> flies into four of them -> the ask.
# python3 outro.py [all] [test]   ('all' = the one for any post: the whole of Strive Elite, not only drills)
#   Tiles, settings and layout rules come from marketing/program/drill-wall/life.py.
import sys,os,glob,subprocess,random,shutil,json,numpy as np
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import get_context
from PIL import Image,ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../../..')
src=open(ROOT+'/marketing/program/drill-wall/life.py').read(); exec(src.split("def dur(f)")[0])
OUTD=os.environ.get('OUT','/tmp/claude-0/s/374064086122/scratchpad/outro'); os.makedirs(OUTD,exist_ok=True)
W,H_=1080,1920; TW,TH,GAP,FPS=216,384,13,30; ALL='all' in sys.argv; TT=9.8; N=int(TT*FPS); Z0=W/TW; ZS=Z0*1.05; hc=(4,4)
D=ROOT+'/public/drills/'
# cell, clip, start second, landing time, crop, how long it holds
STOPS=[((3,3),D+'weak-foot-pop-and-juggle.mp4',.10,3.05,None,.5),((6,4),B+'/src/flag.mp4',2.85,3.95,'crop=821:1460:130:0',.5),
       ((5,6),D+'speed-kneel-and-drive.mp4',4.75,4.85,None,.5),((2,5),ROOT+'/public/pro/story/shooting.mp4',.2,5.75,None,.95)]
OUTT=6.7
if ALL:  # cell, clip or still, start, landing, crop, hold, where the words sit
    I=HERE+'/img/'; OUTT=6.72; TT=9.9
    STOPS=[((3,3),I+'week.jpg',0,2.98,None,.45),((6,4),D+'speed-zigzag-sprint.mp4',1.55,3.77,None,.45),((4,6),I+'courses.jpg',0,4.56,None,.45),((2,4),ROOT+'/public/pro/story/guest.mp4',3.9,5.35,None,.75,.64),((5,2),I+'friends.jpg',0,6.27,None,.45)]
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
NF=int(TT*15)+2
def load(c):
    f,b,s,y,_=c
    r=subprocess.run(['ffmpeg','-nostdin','-v','error','-threads','1','-i',f,'-vf',f'fps=15,scale={int(TW*1.3)}:-2,crop={TW}:{TH}:(iw-ow)/2:(ih-oh)*{min(1,y)},eq=contrast=1.06:saturation=1.12','-pix_fmt','rgb24','-f','rawvideo','-'],capture_output=True).stdout
    v=np.frombuffer(r,np.uint8).reshape(-1,TH,TW,3);n0=len(v);v=v[int(b[0]*n0):max(int(b[0]*n0)+8,int(b[1]*n0))];n=len(v);o=int((b[2]-b[0])*n0-2.3*15)
    return v[[(o+k)%n for k in range(NF)]]
used={s[1] for s in STOPS}|{B+'/src/flag.mp4'}
clips=[c for c in clips if c[0] not in used]
with ThreadPoolExecutor(4) as e: V=list(e.map(load,clips))
lay=src.split("# layout:")[1].split("\nT=30.")[0]; lay="# layout:"+lay
S=[c[2] for c in clips]; col=np.array([v[43].reshape(-1,3).mean(0) for v in V]); C=R=9
exec(lay)
fixed={s[0] for s in STOPS}; free=[c for c in cells if c not in fixed]
T=30.
for it in range(60000):
    p,q=rng.sample(free,2);b0=cost(p)+cost(q);G[p],G[q]=G[q],G[p];d=cost(p)+cost(q)-b0
    if d>0 and rng.random()>np.exp(-d/T): G[p],G[q]=G[q],G[p]
    T=max(.3,T*.9998)
def raw(f,vf,w=W,h=H_):
    r=subprocess.run(['ffmpeg','-nostdin','-v','error',*f,'-vf',vf,'-pix_fmt','rgb24','-f','rawvideo','-'],capture_output=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,h,w,3)
def still(f): return np.asarray(Image.open(f).convert('RGB').resize((W,H_),Image.LANCZOS))[None]
def big(s):  # full size from just before the camera lands until it has left
    if s[1].endswith('.jpg'): return still(s[1])
    return raw(['-ss',str(s[2]),'-i',s[1]],('' if not s[4] else s[4]+',')+'fps=30,scale=1080:1920:flags=lanczos,unsharp=5:5:.5,eq=contrast=1.07:saturation=1.14')[:66]
with ThreadPoolExecutor(4) as e: BIG=list(e.map(big,STOPS))
HERO=raw(['-ss','0.25','-i',B+'/src/cone.mp4'],'crop=821:1460:130:0,fps=30,scale=1080:1920:flags=lanczos,unsharp=5:5:.5,eq=contrast=1.08:saturation=1.16') if ALL else raw(['-i',STRIKE],'fps=60,scale=1080:1920,eq=contrast=1.1:saturation=1.18')
if ALL:
    for c,f in (((6,6),'week'),((1,5),'courses')):
        if c in G: V.append(np.repeat(still(HERE+f'/img/{f}.jpg')[:,::5,::5][:,:TH,:TW],NF,0)); G[c]=len(V)-1
ss=lambda x:(lambda t:t*t*t*(t*(t*6-15)+10))(min(1,max(0,x)))
def stop_img(k,t):
    s=STOPS[k];b=BIG[k];i=int((t-(s[3]-.35))*30)
    return b[min(len(b)-1,max(0,i))]
def himg(t): return HERO[int(t*30)%len(HERO)] if ALL else HERO[min(len(HERO)-1,int(min(3.,.72+t*.62 if t<1.25 else 1.495+(t-1.25)*.9)*60))]
# camera: (time arrives, x, y, zoom); between tiles it backs off enough to see where it is going
def cam(t):
    if t<1.28: return Z0*(1+.03*t),0,0,0
    o=ss((t-1.28)/.85)
    if t<STOPS[0][3]-.62:
        z=np.exp(np.log(Z0*1.038)*(1-o)+np.log(1.0)*o)*np.exp(-.07*max(0,t-1.9)); return z,0,0,-8*o
    seq=[(STOPS[0][3]-.62,0,0,np.exp(-.07*(STOPS[0][3]-.62-1.9)),-8)]+[(s[3],s[0][0]-4,s[0][1]-4,ZS,0,s[5]) for s in STOPS]+[(OUTT+.95,0,0,.93,-8)]
    for k,(a,b) in enumerate(zip(seq,seq[1:])):
        t0=a[0] if k==0 else a[0]+a[5]; t1=b[0]
        if t<=t1 or k==len(seq)-2:
            if t<t0: return ZS*(1+.05*(t-a[0])/a[5]),a[1],a[2],0
            u=ss((t-t0)/(t1-t0)); za=a[3]*(1.05 if k else 1)
            dip=0 if k in(0,len(seq)-2) else 1.15*np.sin(np.pi*u)
            z=np.exp(np.log(za)*(1-u)+np.log(b[3])*u-dip); rot=a[4]*(1-u)+b[4]*u+(0 if k in(0,len(seq)-2) else (-5 if k%2 else 5)*np.sin(np.pi*u))
            if t>t1: z*=np.exp(-.03*(t-t1))
            dr=max(0,t-t1)*.07
            return z,a[1]*(1-u)+b[1]*u+dr,a[2]*(1-u)+b[2]*u+dr*.5,rot
def one(t,tc):
    z,dx,dy,a=cam(t); w,h=TW*z,TH*z;px,py=(TW+GAP)*z,(TH+GAP)*z; r=abs(np.radians(a))
    Wd,Hd=(W,H_) if abs(a)<.05 else (int(W*np.cos(r)+H_*np.sin(r))+4,int(H_*np.cos(r)+W*np.sin(r))+4)
    im=Image.new('RGB',(Wd,Hd),(9,9,9)); rad=int(17*z*(1-ss((z-2.2)/2.4)))
    for c in cells+[hc]:
        cx=Wd/2+(c[0]-hc[0]-dx)*px; cy=Hd/2+(c[1]-hc[1]-dy)*py
        if cx+w/2<0 or cx-w/2>Wd or cy+h/2<0 or cy-h/2>Hd: continue
        k=next((i for i,s in enumerate(STOPS) if s[0]==c),None)
        a_=himg(tc) if c==hc else stop_img(k,tc) if k is not None else V[G[c]][min(NF-1,int(tc*15))]
        sz=(max(1,round(w)),max(1,round(h))); ti=Image.fromarray(a_)
        if ti.size!=sz: ti=ti.resize(sz,Image.BILINEAR,reducing_gap=2)
        x0,y0=round(cx-w/2),round(cy-h/2)
        if rad>1:
            m=Image.new('L',sz,0);ImageDraw.Draw(m).rounded_rectangle((0,0,sz[0]-1,sz[1]-1),rad,fill=255); im.paste(ti,(x0,y0),m)
        else: im.paste(ti,(x0,y0))
    if (Wd,Hd)!=(W,H_): im=im.rotate(a,Image.BICUBIC); l,u=(Wd-W)//2,(Hd-H_)//2; im=im.crop((l,u,l+W,u+H_))
    return im
TXT={k:Image.open(f'{OUTD}/t_{k}.png').convert('RGBA') for k in ('one','all',*[f'w{i}' for i in range(len(STOPS))],'e0','e1','e2','e3')}
E=lambda x:1-(1-min(1,max(0,x)))**3
def put(im,k,o,y=0,sc=1.):
    if o<=.01: return im
    t=TXT[k]
    if sc!=1.: n=t.resize((round(W*sc),round(H_*sc)),Image.BICUBIC);t=Image.new('RGBA',(W,H_));t.paste(n,(round(60*(1-sc)),round(500*(1-sc))))
    a=t.getchannel('A').point(lambda v:int(v*o)); im.paste(t.convert('RGB'),(0,round(y)),a); return im
yy=np.linspace(0,1,H_)[:,None,None]
def frame(i):
    t=i/FPS; z0,x0,y0,a0=cam(max(0,t-.008));z1,x1,y1,a1=cam(t+.008)
    v=abs(np.log(z1/z0))*900+np.hypot(x1-x0,y1-y0)*230*z0+abs(a1-a0)*14; k=int(min(18,max(1,v/7)))
    f=np.mean([np.asarray(one(t+(j/k-.5)*.02,t),np.float32) for j in range(k)],0) if k>1 else np.asarray(one(t,t),np.float32)
    end=ss((t-OUTT-.1)/.8); top=max(E(t/.1)*(1-ss((t-1.25)/.15)),ss((t-1.6)/.25)*(1-ss((t-2.35)/.25)),*[ss((t-s[3]+.22)/.2)*(1-ss((t-s[3]-s[5]+.02)/.15)) for s in STOPS])
    mid=next((s[6] for s in STOPS if len(s)>6 and s[3]-.25<t<s[3]+s[5]+.13),.22); app=any(s[1].endswith('.jpg') and s[3]-.3<t<s[3]+s[5]+.15 for s in STOPS); sh=1-(.8 if mid>.5 else 0 if app else .62)*top*np.clip(1-abs(yy-mid)/.24,0,1)**1.2; sh=sh*(1-.74*end); im=Image.fromarray(np.clip(f*sh,0,255).astype(np.uint8))
    im=put(im,'one',E((t+.05)/.2)*(1-ss((t-1.25)/.14)))
    p=E((t-1.72)/.28); im=put(im,'all',p*(1-ss((t-2.38)/.2)),0,1.14-.14*p)
    for n,s in enumerate(STOPS): q=E((t-s[3]+.16)/.24); im=put(im,f'w{n}',q*(1-ss((t-s[3]-s[5]+.03)/.13)),(1-q)*60)
    for n in range(4): q=E((t-OUTT-.55-.2*n)/.4); im=put(im,f'e{n}',q,(1-q)*46)
    return im
def save(i): frame(i).save(f'{OUTD}/f/{i:04d}.jpg',quality=95)
if __name__=='__main__':
    shutil.rmtree(OUTD+'/f',ignore_errors=True);os.makedirs(OUTD+'/f')
    with get_context('fork').Pool(4) as p: p.map(save,range(0,N,9) if 'test' in sys.argv else range(N),chunksize=1)
