# The life's work opening: strike -> whip back to a wall of every drill -> drift -> dive back in (loops).
import subprocess,glob,os,sys,random,shutil,numpy as np
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import get_context
from PIL import Image,ImageDraw
B='/tmp/claude-0/s/374064086122/scratchpad/vsl/b'; DR='/home/user/strive-soccer-system/public/drills'
STRIKE=glob.glob('/root/.claude/uploads/*/8b25462d-IMG_0753.mov')[0]
TW,TH,GAP,N,FPS,C,R=256,320,14,216,30,9,9
fs=[f for f in sorted(glob.glob(DR+'/*.mp4')) if not f.endswith(('-course.mp4','-outside.mp4'))]
BEST={0:.35,1:.25,2:.45,3:.6,4:.45,6:.65,9:.1,10:.35,11:.35,12:.4,13:.8,14:.15,15:.55,16:.75,17:.35,18:.35,19:.95,20:.15,21:.15,23:.55,24:.75,25:.25,26:.75,27:.55,28:.25,29:.55,30:.05,31:.35,32:.75,33:.45,34:.5,35:.5,36:.35,37:.35,39:.8,40:.35,41:.45,42:.05,43:.35,44:.85,45:.85,46:.85,47:.75,48:.6,49:.55,50:.95,51:.65,52:.35,53:.35,54:.45,55:.45,56:.65,57:.4,58:.25,59:.3,61:.45,62:.2,63:.25,65:.3,66:.45,67:.35,69:.35,70:.75,71:.25,72:.35,73:.65,74:.35,75:.5,76:.35,77:.35,78:.15,79:.35,80:.55,81:.45,82:.35,83:.3}
def setting(i):
    if i in (1,2,3,4,6,24,25,26,27,28,29,39,40,55,73): return 'indoor'
    if 30<=i<=30 or i in (69,72,74,75,76,77,78,79): return 'brick'
    if 31<=i<=37: return 'gym'
    if 41<=i<=54: return 'turf'
    if i in (56,57,59,61,65): return 'sky'
    if i in (58,62,63,66,67): return 'navy'
    return 'grass'
# the live part of each clip (start, end, the moment that lands first); it repeats, so a square is never standing still or empty
SEG={1:(.22,.55,.33),2:(.25,.95,.5),3:(.3,.78,.55),4:(.08,.95,.3),6:(.15,.5,.35),24:(.2,.95,.45),25:(.2,.5,.3),26:(0,.28,.12),27:(.08,.6,.3),28:(.08,.45,.25),29:(.45,.75,.58),39:(.5,.92,.7),40:(0,.5,.3),55:(.1,.6,.4),
41:(.2,.62,.38),42:(0,.28,.1),43:(.15,.7,.4),44:(.6,1,.8),45:(.55,.97,.78),46:(.35,.97,.55),47:(.5,1,.7),48:(.3,.85,.55),49:(.5,1,.7),50:(.0,.3,.08),51:(.3,1,.6),52:(.2,.6,.35),53:(.25,.6,.38),54:(.25,.62,.42)}
# 3 = the middle of the wall, 0 = the edges
ACT={i:3 for i in (2,3,4,6,24,27,28,39,41,44,45,46,48,49,54)};ACT.update({i:2.4 for i in (26,29,40,42,43,47,50,51,52,53,55,78,79,74,70,71,81,17,16,19,61)});ACT.update({i:1.6 for i in (0,1,11,14,21,23,25,30,69,72,76,77,9,73,80,82,83,66)});ACT.update({i:1 for i in (31,33,37,35,32,34,36,67,75,65)})
ACT.update({74:1.2,79:1.7,78:1.9,55:1.5,70:2,71:2.2,39:3.4,41:3.3,48:3.3,4:3.2,54:3.3})
YC={'indoor':.6,'brick':.6,'gym':.55,'turf':.45,'sky':.72,'navy':.85,'grass':.62}
NEAR=.0
clips=[(fs[i],SEG.get(i,(0,1,b)),setting(i),YC[setting(i)],ACT.get(i,0)) for i,b in BEST.items()]
for f,b,y in ((B+'/src/flag.mp4',(.14,.97,.5),.08),(B+'/src/flag.mp4',(.14,.97,.78),.1),(B+'/src/cone.mp4',(0,1,.35),.17),(B+'/src/cone.mp4',(0,1,.8),.17)): clips.append((f,b,'gary',y,3.2))
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
HIT=2.9
def load(c):
    f,b,s,y,_=c;d=dur(f);r=subprocess.run(['ffmpeg','-nostdin','-v','error','-threads','1','-i',f,'-vf',f'fps=15,scale={TW}:-2,crop={TW}:{TH}:0:(ih-oh)*{y},eq=contrast=1.06:saturation=1.12','-pix_fmt','rgb24','-f','rawvideo','-'],capture_output=True).stdout
    v=np.frombuffer(r,np.uint8).reshape(-1,TH,TW,3);n0=len(v);v=v[int(b[0]*n0):max(int(b[0]*n0)+8,int(b[1]*n0))];n=len(v);o=int((b[2]-b[0])*n0-HIT*15)
    return np.stack([v[(o+k)%n] for k in range(N//2+1)])
with ThreadPoolExecutor(4) as e: V=list(e.map(load,clips))
S=[c[2] for c in clips]; col=np.array([v[43].reshape(-1,3).mean(0) for v in V]); hc=C//2,R//2
# layout: no two of the same setting touch (corners too), neighbours far apart in colour, strong ones near the middle
rng=random.Random(7); cells=[(x,y) for y in range(R) for x in range(C) if (x,y)!=hc]
pool=list(range(len(clips)));act=[i for i,c in enumerate(clips) if c[2] in('turf','sky','indoor','navy')];rng.shuffle(act);a=(pool+act)[:len(cells)];rng.shuffle(a);G=dict(zip(cells,a))
def dist(p): return max(abs(p[0]-hc[0]),abs(p[1]-hc[1]))
def nb(p): return [(p[0]+i,p[1]+j) for i in(-1,0,1) for j in(-1,0,1) if (i or j)]
def cost(p):
    i=G[p];c=0
    for q in nb(p):
        if q==hc: c+=40 if S[i] in('gary','turf') else 0;continue
        if q in G:
            j=G[q];c+=60 if S[i]==S[j] or {S[i],S[j]}=={'gary','turf'} else 0;c+=max(0,70-np.abs(col[i]-col[j]).sum()/1.5)*.12
            if i==j:c+=200
    w=np.hypot(p[0]-hc[0],p[1]-hc[1]); c+=w*clips[i][4]*4.5
    return c
T=30.
for it in range(120000):
    p,q=rng.sample(cells,2);b0=cost(p)+cost(q);G[p],G[q]=G[q],G[p];d=cost(p)+cost(q)-b0
    if d>0 and rng.random()>np.exp(-d/T): G[p],G[q]=G[q],G[p]
    T=max(.3,T*.9999)
print('touching pairs in the same setting:',sum(S[G[p]]==S[G[q]] for p in cells for q in nb(p) if q in G)//2, 'tiles',len(cells),'unique',len(set(G.values())))
r=subprocess.run(['ffmpeg','-nostdin','-v','error','-i',STRIKE,'-vf','fps=60,scale=1080:1920,eq=contrast=1.1:saturation=1.18','-pix_fmt','rgb24','-f','rawvideo','-'],capture_output=True).stdout
H=np.frombuffer(r,np.uint8).reshape(-1,1920,1080,3);print('strike frames',len(H))
ss=lambda x:(lambda t:t*t*(3-2*t))(min(1,max(0,x)))
def hero(t):   # clip seconds: a run-up in slow motion, contact at 1.5 as the camera lets go
    if t>5.2: return .30+(t-5.2)*.2          # dive back: arrives at .70, where the video starts
    return min(3.0,.70+t*.62 if t<1.3 else 1.506+(t-1.3)*.9)
def himg(t):
    c=hero(t);j=min(len(H)-1,int(c*60));y=int(165-115*ss((c-.7)/.8));return Image.fromarray(H[j][y:y+1350])
Z0=1080/TW
def cam(t):
    o=ss((t-1.42)/1.2); o=1-(1-o)**1.6; i=ss((t-5.55)/1.6); i=i**1.5
    z=np.exp(np.log(Z0)*(1-o)+np.log(.86)*o); z=z*np.exp(-.12*ss((t-2.3)/3.2)); z=np.exp(np.log(z)*(1-i)+np.log(Z0)*i)
    k=ss((t-1.6)/1.2)*(1-i); u=(t-1.6)/4.2
    dx,dy=1.25*np.sin(2*np.pi*u*.9)*k,0.95*np.sin(2*np.pi*u*.9+1.1)*k-.1*k
    return z,dx,dy,-9*o*(1-i)
TT=N/FPS
def one(t,tc=None):
    tc=t if tc is None else tc
    z,dx,dy,a=cam(t);w,h=TW*z,TH*z;px,py=(TW+GAP)*z,(TH+GAP)*z
    W,Hh=(1080,1350) if abs(a)<.05 else (1340,1560); im=Image.new('RGB',(W,Hh),(9,9,9)); rad=max(2,int(16*z*(1-ss((z-2.4)/1.8))))
    for (x,y) in cells+[hc]:
        cx=W/2+(x-hc[0]-dx)*px; cy=Hh/2+(y-hc[1]-dy)*py
        if cx+w/2<0 or cx-w/2>W or cy+h/2<0 or cy-h/2>Hh: continue
        sz=(max(1,round(w)),max(1,round(h)))
        ti=himg(tc) if (x,y)==hc else Image.fromarray(V[G[(x,y)]][min(N//2,int(t*15))])
        if ti.size!=sz: ti=ti.resize(sz,Image.BILINEAR if z>1.3 else Image.LANCZOS)
        m=Image.new('L',sz,0);ImageDraw.Draw(m).rounded_rectangle((0,0,sz[0]-1,sz[1]-1),rad if z<Z0-.02 else 0,fill=255)
        im.paste(ti,(round(cx-w/2),round(cy-h/2)),m)
    if W!=1080: im=im.rotate(a,Image.BICUBIC).crop(((W-1080)//2,(Hh-1350)//2,(W+1080)//2,(Hh+1350)//2))
    return im
OUT=B+'/f/life'
def fr(i):
    t=i/FPS; z=cam(t)[0]; v=abs(np.log(cam(t+.033)[0]/z)); k=5 if v>.05 else 3 if v>.02 else 1
    f=np.mean([np.asarray(one(min(TT-.001,t+j*.02/k),t),np.float32) for j in range(k)],0) if k>1 else np.asarray(one(t))
    Image.fromarray(f.astype(np.uint8)).save(f'{OUT}/{i:04d}.jpg',quality=94)
if 'sheet' in sys.argv:
    W=Image.new('RGB',(C*200,R*152));D=ImageDraw.Draw(W)
    for (x,y),i in G.items():
        for k,t in enumerate((2.4,3.6,4.8)): W.paste(Image.fromarray(V[i][int(t*15)]).resize((64,80)),(x*200+k*65,y*152))
        D.text((x*200,y*152+82),os.path.basename(clips[i][0])[:28],fill='yellow')
    W.crop((0,0,C*200,R*152)).save('/tmp/claude-0/s/374064086122/scratchpad/c.jpg',quality=92);sys.exit()
if __name__=='__main__':
    shutil.rmtree(OUT,ignore_errors=True);os.makedirs(OUT)
    idx=list(range(0,N,12)) if 'test' in sys.argv else range(N)
    with get_context('fork').Pool(4) as p: p.map(fr,idx,chunksize=2)
