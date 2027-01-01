import json
K=1.08
D=dict(a=25.72,b=15.62,c=14.45,d=8.95,f=14.12,e=13.15,g=7.25,hw=12.0,ha=10.9)
G=.12
out={}
for v,o in(('web',['a','b','c','d','f','e','g','hw']),('app',['a','b','c','d','f','e','g','ha'])):
    t=0;L=[]
    for s in o:
        n=round((D[s]+G)/K*30);L.append([s,t,n]);t+=n
    out[v]={'segs':L,'frames':t}
json.dump(out,open('plan.json','w'));print({k:v['frames']/30 for k,v in out.items()})
