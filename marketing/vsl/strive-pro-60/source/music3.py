import numpy as np, wave
import json
WP=json.load(open('warp.json'))
def W(x):
    for (a0,b0),(a1,b1) in zip(WP,WP[1:]):
        if x<=a1: return b0+(x-a0)*(b1-b0)/(a1-a0)
    return WP[-1][1]
SR=44100; T=67.8; n=int(SR*T)
pad=np.zeros(n); drum=np.zeros(n); fx=np.zeros(n); bass=np.zeros(n)
rng=np.random.default_rng(3)
def put(buf,at,seg):
    i0=int(at*SR)
    if i0>=n or i0+len(seg)<=0: return
    a=max(0,i0); b=min(n,i0+len(seg)); buf[a:b]+=seg[a-i0:b-i0]
hz=lambda m:440*2**((m-69)/12)
def tone(f,dur,amp,att,rel,harm=(1,.35,.12),trem=.15):
    L=int((dur+rel)*SR); t=np.arange(L)/SR
    w=sum(h*np.sin(2*np.pi*f*(k+1)*t) for k,h in enumerate(harm))*(1+trem*np.sin(2*np.pi*.3*t))
    env=np.minimum(1,t/att)*np.where(t<dur,1,np.exp(-(t-dur)/(rel/3)))
    return w*env*amp
def pluck(f,amp,dec=3.0):
    L=int(.9*SR); t=np.arange(L)/SR
    return (np.sin(2*np.pi*f*t)+.3*np.sin(2*np.pi*2*f*t)*np.exp(-t*6))*np.minimum(1,t/.004)*np.exp(-t*dec)*amp
def kick(amp=1):
    L=int(.35*SR); t=np.arange(L)/SR; f=48+90*np.exp(-t*35)
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*9)*amp
def noise(L):
    x=rng.standard_normal(L); return x
def hat(amp=.18,dec=55):
    L=int(.08*SR); t=np.arange(L)/SR; x=np.diff(noise(L+1))
    return x*np.exp(-t*dec)*amp
def clap(amp=.35):
    L=int(.25*SR); t=np.arange(L)/SR; x=noise(L); x=x-np.convolve(x,np.ones(8)/8,'same')
    env=np.exp(-t*18)+.6*np.exp(-np.maximum(0,t-.012)*30)*(t>.012)
    return x*env*amp
def lp(x,k=30):
    for _ in range(3): x=np.convolve(x,np.ones(k)/k,'same')
    return x
chords=[[48,55,59,62,64],[45,52,55,60,64],[41,48,52,57,60],[43,50,55,59,62]]
roots=[36,33,29,31]
bar=4.4; beat=bar/8   # 109 bpm, 8 eighth-beats? -> beat = quarter at 109 bpm: 0.55s
# section energy: 0 calm, 1 build, 2 groove, 3 half, 4 groove+
def sec(t):
    if t<W(12.9): return 0
    if t<W(21.85): return 1
    if t<W(41.15): return 2
    if t<W(47.0): return 3
    if t<W(60.1): return 4
    return 2
k=0; s=W(21.85)-bar*5
while s<T:
    ch=chords[k%4]; r=roots[k%4]
    for m in ch: put(pad,s,tone(hz(m),bar,.05 if m>50 else .065,1.5,2.5))
    for j in range(8):
        at=s+j*beat; e=sec(at)
        if at>=T: break
        # arp plucks (16ths in groove)
        arp=[ch[2]+12,ch[3]+12,ch[4]+12,ch[3]+12,ch[2]+24,ch[4]+12,ch[3]+12,ch[2]+12]
        if e>=1 and at>3: put(pad,at+.02,pluck(hz(arp[j]),.03 if e<2 else .038))
        if e in (2,4): put(pad,at+beat/2,pluck(hz(arp[(j+3)%8]),.022,4))
        # drums
        if e in (2,4):
            if j%2==0: put(drum,at,kick(.9))
            if j==5: put(drum,at+beat/2,kick(.5))
            if j%4==2: put(drum,at,clap(.3 if e==2 else .34))
            put(drum,at+beat/2,hat(.12)); put(drum,at,hat(.05))
            if e==4 and j%2==1: put(drum,at+beat*.75,hat(.07,80))
            # bass
            bf=hz(r) if j%4!=3 else hz(r+7)
            put(bass,at,tone(bf,beat*.8,.2,.01,.1,harm=(1,.25),trem=0))
        elif e==1:
            if j%4==0 and at>16: put(drum,at,kick(.55))
            put(drum,at+beat/2,hat(.05))
        elif e==3:
            if j==0: put(drum,at,kick(.7))
            if j==4: put(drum,at,clap(.2))
    s+=bar; k+=1
# riser into 21.85 and 47.0 and 60.1
def riser(end,dur,amp):
    L=int(dur*SR); t=np.arange(L)/SR; x=noise(L)
    k=np.linspace(60,4,L).astype(int)
    y=np.array([0.0]*L)
    x=lp(x,6)*np.linspace(0,1,L)**2
    put(fx,end-dur,x*amp)
riser(W(21.85),2.4,.25); riser(W(47.0),1.6,.2); riser(W(60.1),1.8,.2)
def impact(at,amp=1):
    put(drum,at,kick(1.1*amp)); L=int(1.2*SR); t=np.arange(L)/SR
    put(fx,at,lp(noise(L),20)*np.exp(-t*4)*.4*amp)
for at in [21.85,47.0,52.25,53.15,60.1]: impact(W(at),.8)
def whoosh(at,amp=.05,dur=.6):
    L=int(dur*SR); x=lp(noise(L),30); t=np.arange(L)/SR; env=np.sin(np.pi*t/dur)**2
    put(fx,at-dur/2,x*env*amp*6)
for at in [4.75,27.15,31.2,33.45,35.75,41.15,54.9]: whoosh(W(at))
def tick(at,amp=.05,f=1800):
    L=int(.08*SR); t=np.arange(L)/SR; put(fx,at,np.sin(2*np.pi*f*t)*np.exp(-t*60)*amp)
for at in [24.18,25.85,27.75,28.1,28.45,28.8,31.2,31.32,31.44,31.56,47.9,48.15,48.6,48.85,49.9,50.6,51.3,55.5,55.8,56.1]: tick(W(at))
# duck the half section a bit, mix
pad_lp=pad
mix=pad*1.0+bass*.9+drum*.55+fx*.9
fade=np.ones(n); fi=int(1.2*SR); fo=int(2.5*SR); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo)
mix*=fade; mix=np.tanh(mix*1.4)/1.4; mix/=np.max(np.abs(mix))+1e-9; mix*=.6
s16=(mix*32767).astype(np.int16)
w=wave.open('music3.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.stack([s16,s16],1).tobytes()); w.close()
