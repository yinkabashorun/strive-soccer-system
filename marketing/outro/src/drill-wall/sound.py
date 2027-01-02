# The strike itself, then one soft swish for every move of the camera (no music: Instagram audio goes on top).
import os,sys,subprocess,wave,numpy as np
from scipy.signal import butter,sosfilt
import glob; O=os.environ.get('OUT','/tmp/claude-0/s/374064086122/scratchpad/outro'); SR=48000; L=int(9.8*SR); x=np.zeros((L,2)); rng=np.random.default_rng(3)
k=subprocess.run(['ffmpeg','-v','error','-i',glob.glob('/root/.claude/uploads/*/8b25462d-IMG_0753.mov')[0],'-vn','-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
k=np.frombuffer(k,np.float32).astype(float)[int(1.47*SR):int(1.97*SR)]; k=k/max(1e-6,abs(k).max())*np.exp(-np.arange(len(k))/SR*9)
def add(a,t,g): i=int(t*SR);n=min(len(a),L-i);x[i:i+n]+=(a[:n,None] if a.ndim==1 else a[:n])*g
if 'all' not in sys.argv: add(k,1.22,.55)
def swish(d,lo,hi,a=0.55):
    n=int(d*SR);u=np.linspace(0,1,n);w=rng.normal(size=n);y=np.zeros(n);B=24
    for j in range(B):  # the pitch rises then falls, like air going past
        c=lo*(hi/lo)**np.sin(np.pi*(j+.5)/B); sos=butter(2,[c*.7/(SR/2),min(.95,c*1.4/(SR/2))],'band',output='sos'); m=np.clip(1-abs(u*B-j-.5),0,1); y+=sosfilt(sos,w)*m
    e=np.where(u<a,(u/a)**2.2,((1-u)/(1-a))**1.8); y*=e; y/=abs(y).max(); pan=u; return np.stack([y*np.cos(pan*np.pi/2*.7+.2),y*np.sin(pan*np.pi/2*.7+.35)],1)
add(swish(.95,260,2600),1.2,.5); add(swish(.7,320,3000),2.42,.45)
ALL='all' in sys.argv
for t in((3.38,4.17,4.96,6.05) if ALL else (3.5,4.4,5.28)): add(swish(.52,380,3400),t,.42)
add(swish(1.15,220,1900),6.65,.45)
n=int(1.4*SR);u=np.arange(n)/SR; thump=np.sin(2*np.pi*(52*u+18*np.exp(-u*14)/-14))*np.exp(-u*5.5); add(thump,1.24,.4); add(thump,7.35,.38)
x/=max(1,abs(x).max()/.8)
with wave.open(O+'/s.wav','wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype(np.int16).tobytes())
