import subprocess,glob,os,random,shutil,numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw
B='/tmp/claude-0/s/374064086122/scratchpad/vsl/b'
TW,TH,G,N=250,334,16,180; C=7
fs=[f for f in sorted(glob.glob('/home/user/strive-soccer-system/public/drills/*.mp4')) if not f.endswith(('-course.mp4','-outside.mp4'))]
def load(f):
    d=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
    r=subprocess.run(['ffmpeg','-nostdin','-v','error','-threads','1','-ss',str(min(.6,d/6)),'-stream_loop','-1','-i',f,'-t','6','-vf',f'fps=15,scale={TW}:{TH}:force_original_aspect_ratio=increase,crop={TW}:{TH}:(iw-ow)/2:(ih-oh)*0.62','-pix_fmt','rgb24','-f','rawvideo','-'],capture_output=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,TH,TW,3)
with ThreadPoolExecutor(4) as e: V=list(e.map(load,fs))
print(len(V),'drills'); random.Random(4).shuffle(V)
V=V[:len(V)//C*C]; R=len(V)//C; L=R*(TH+G)
m=Image.new('L',(TW,TH),0);ImageDraw.Draw(m).rounded_rectangle((0,0,TW-1,TH-1),22,fill=255);m=(np.asarray(m)/255.)[...,None]
W,H=C*(TW+G),2100
def coeffs(dst,src):
    A=[];b=[]
    for (x,y),(u,v) in zip(dst,src): A+=[[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]];b+=[u,v]
    return np.linalg.solve(np.array(A,float),np.array(b,float))
K=coeffs([(-330,-60),(1230,-330),(1500,1500),(-150,1560)],[(0,0),(W,0),(W,H),(0,H)])
out=f'{B}/f/wall';shutil.rmtree(out,ignore_errors=True);os.makedirs(out)
def fr(i):
    c=np.full((H,W,3),10,np.uint8)
    for k in range(C):
        off=i/N*L*(1 if k%2 else -1)*(1 if k%2 else 1)
        for j in range(R):
            v=V[k*R+j]; y=int((j*(TH+G)+off)%L)
            for yy in (y,y-L):
                if yy>=H or yy+TH<=0: continue
                t=v[(i//2)%len(v)];a,b=max(0,yy),min(H,yy+TH);x=k*(TW+G)
                c[a:b,x:x+TW]=(t*m+10*(1-m)).astype(np.uint8)[a-yy:b-yy]
    Image.fromarray(c).transform((1080,1350),Image.PERSPECTIVE,K,Image.BICUBIC).save(f'{out}/{i:04d}.jpg',quality=93)
with ThreadPoolExecutor(4) as e: list(e.map(fr,range(N)))
