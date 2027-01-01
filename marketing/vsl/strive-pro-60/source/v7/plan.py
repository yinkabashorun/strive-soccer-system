import json
KS={'a':1.17}
D=dict(a=37.6,b=15.62,c=16.6,d=8.95,f=13.9,e=13.15,g=7.25,hw=12.0,ha=10.9)
G=.12
out={}
for v,o in(('web',['a','b','c','d','f','e','g','hw']),('app',['a','b','c','d','f','e','g','ha'])):
    t=0;L=[]
    for s in o:
        n=round((D[s]+G)/KS.get(s,1.1)*30);L.append([s,t,n]);t+=n
    out[v]={'segs':L,'frames':t}
json.dump(out,open('plan.json','w'));print({k:v['frames']/30 for k,v in out.items()})
