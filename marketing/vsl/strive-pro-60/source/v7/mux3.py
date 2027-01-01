import json,subprocess as sp,glob,sys,re,numpy as np,wave
V='/home/user/strive-soccer-system/marketing/vsl/strive-pro-60/source';plan=json.load(open('plan.json'));KS={'a':1.17}
src=open('v3.html').read()
SG={m[0]:[float(x) for x in re.findall(r"\['\w+',([\d.]+),",m[1])] for m in re.findall(r"(\w+):\[((?:\['\w+',[\d.]+,[\d.]+\],?)+)\]",src[src.index('const SG='):src.index('const SV=')])}
SG['a']+=[6.2,9.0,11.2,13.65,15.35,16.95,18.6,20.15,21.6,23.5,25.15,26.95,31.05,33.3,35.45];SG['f']=[0,2.87,6.95,9.7]
HIT={'a':[5.16,26.1,31.7],'b':[14.6],'c':[2.3],'d':[8.0],'e':[10.4,11.85],'hw':[0],'ha':[0],'f':[2.87,6.95,9.85]}
sr=44100;rng=np.random.default_rng(3)
def whoosh():
    n=int(.42*sr);x=rng.standard_normal(n);f=np.fft.rfft(x);fr=np.fft.rfftfreq(n,1/sr);f*=np.exp(-((np.log(fr+1)-np.log(1400))**2)/.9);x=np.fft.irfft(f,n);e=np.sin(np.linspace(0,np.pi,n))**2.2;x*=e;return x/np.abs(x).max()*.10
def hit():
    n=int(.7*sr);t=np.arange(n)/sr;x=np.sin(2*np.pi*(48*t+26*(1-np.exp(-t*22))/22*3))*np.exp(-t*6);return x*.34
run=lambda a:sp.run(a,check=True)
for v in sys.argv[1:]:
    P=plan[v];D=P['frames']/30
    files=[f for s,_,_ in P['segs'] for f in sorted(glob.glob(f'seg/{s}-*.mp4'))]
    open(f'c_{v}.txt','w').write(''.join(f"file '{f}'\n" for f in files))
    s=np.zeros(int((D+1)*sr))
    for g,f0,_ in P['segs']:
        for i,c in enumerate(SG[g]):
            a=int((f0/30+c/KS.get(g,1.1)-.16)*sr)
            if a<0: continue
            w=whoosh();s[a:a+len(w)]+=w[:len(s)-a]
        for c in HIT.get(g,[]):
            a=int((f0/30+c/KS.get(g,1.1)+.02)*sr);w=hit();s[a:a+len(w)]+=w
    w=wave.open(f'sfx_{v}.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(s,-1,1)*32767).astype('<i2').tobytes());w.close()
    inp=[];fc='';n=len(P['segs'])
    for i,(g,f0,_) in enumerate(P['segs']):
        inp+=['-i',f'../v3/{g}.mp3'];fc+=f'[{i}]aresample=44100,atempo={KS.get(g,1.1)},loudnorm=I=-19:TP=-3,aresample=44100,adelay={round(f0/30*1000)}:all=1[v{i}];'
    run(['ffmpeg','-v','error','-y',*inp,'-filter_complex',fc+''.join(f'[v{i}]' for i in range(n))+f'amix=inputs={n}:normalize=0,apad,atrim=0:{D}[o]','-map','[o]','-ac','2','-ar','44100',f'vo3_{v}.wav'])
    run(['ffmpeg','-v','error','-y','-i',f'vo3_{v}.wav','-i',V+'/track1.mp3','-i',f'sfx_{v}.wav','-filter_complex',f"[1]asplit[x][y];[x]atrim=0:60,asetpts=N/SR/TB[a];[y]atrim=17:69,asetpts=N/SR/TB[b];[a][b]acrossfade=d=3,atrim=0:{D},afade=t=out:st={D-2.5}:d=2.5,volume=0.4[m];[0]asplit[v1][v2];[m][v1]sidechaincompress=threshold=0.04:ratio=3:attack=15:release=300[md];[v2][md][2]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5,atrim=0:{D}[o]",'-map','[o]','-ar','44100',f'mix3_{v}.wav'])
    run(['ffmpeg','-v','error','-y','-f','concat','-i',f'c_{v}.txt','-i',f'mix3_{v}.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',f'../strive-elite-vsl-v7-{v}.mp4'])
