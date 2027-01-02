# Every cut is a touch on the ball, closer and closer together, then air. No music: Instagram audio goes on top.
import os,wave,numpy as np
from scipy.signal import butter,sosfilt
O=os.environ['OUT'];SR=48000;L=int(9.9*SR);x=np.zeros((L,2));rng=np.random.default_rng(5)
CUT=[0,.667,1.2,1.6,2,2.367,2.8,3,3.267,3.5,3.7,3.9];T1,T2,T3,T4,ST=4.07,4.41,5.13,7.83,.54
def add(a,t,g):
    i=int(t*SR);n=min(len(a),L-i);x[i:i+n]+=(a[:n,None] if a.ndim==1 else a[:n])*g
def touch(f=118,d=.16):
    n=int(d*SR);u=np.arange(n)/SR;b=np.sin(2*np.pi*(f*u+f*.5*np.exp(-u*60)/-60))*np.exp(-u*30)
    c=sosfilt(butter(2,[500/(SR/2),2600/(SR/2)],'band',output='sos'),rng.normal(size=n))*np.exp(-u*85)*.55;return b+c
def swish(d,lo,hi,a=.55):
    n=int(d*SR);u=np.linspace(0,1,n);w=rng.normal(size=n);y=np.zeros(n);B=24
    for j in range(B):
        c=lo*(hi/lo)**np.sin(np.pi*(j+.5)/B);y+=sosfilt(butter(2,[c*.7/(SR/2),min(.95,c*1.4/(SR/2))],'band',output='sos'),w)*np.clip(1-abs(u*B-j-.5),0,1)
    y*=np.where(u<a,(u/a)**2.2,((1-u)/(1-a))**1.8);y/=abs(y).max();return np.stack([y*np.cos(u*1.1+.2),y*np.sin(u*1.1+.35)],1)
def thump(f=50,d=1.3): n=int(d*SR);u=np.arange(n)/SR;return np.sin(2*np.pi*(f*u+18*np.exp(-u*14)/-14))*np.exp(-u*5.5)
for i,t in enumerate(CUT): add(touch(108+i*5),t,.34+.012*i)
add(swish(.5,260,2400,.25),0,.34);add(swish(1.5,240,3400,.9),T2-1.42,.42);add(thump(),T2-.02,.6);add(touch(95,.25),T2-.02,.5)
add(swish(.6,320,2600),T3-.35,.4)
for k in range(1,5): add(swish(.42,360,3000),T3+k*ST-.3,.34)
add(swish(.6,300,3200,.8),T4-.12,.44);add(thump(56),T4+.42,.5);add(touch(110,.2),T4+.42,.36)
x/=max(1,abs(x).max()/.8)
with wave.open(O+'/s.wav','wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype(np.int16).tobytes())
