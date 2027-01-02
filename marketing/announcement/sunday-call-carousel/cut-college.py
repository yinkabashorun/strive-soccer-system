import numpy as np, onnxruntime as ort, cv2
from scipy import ndimage as nd
im=cv2.imread('src.jpg'); S=3
big=cv2.resize(im,None,fx=S,fy=S,interpolation=cv2.INTER_LANCZOS4)
big=cv2.addWeighted(big,1.35,cv2.GaussianBlur(big,(0,0),3),-.35,0)
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(int); h,s_,v=hsv[...,0],hsv[...,1],hsv[...,2]
grass=((h>32)&(h<68)&(s_>75)&(v>60))
def mask(x0,y0,x1,y1):
    sub=im[y0:y1,x0:x1]; g=grass[y0:y1,x0:x1]
    fg=cv2.morphologyEx((~g).astype('u1'),cv2.MORPH_OPEN,np.ones((3,3)))
    sure=cv2.erode(fg,np.ones((7,7))); m=np.where(sure,1,np.where(fg>0,3,np.where(cv2.erode(g.astype('u1'),np.ones((5,5))),0,2))).astype('u1')
    cv2.grabCut(sub,m,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
    o=((m==1)|(m==3)).astype('f4'); o=cv2.resize(o,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC); o=(cv2.GaussianBlur(o,(0,0),2.2)*2-.6).clip(0,1)
    M=np.zeros((im.shape[0]*S,im.shape[1]*S),'f4'); M[y0*S:y1*S,x0*S:x1*S]=o; return M
me=mask(0,370,330,934); mates=np.maximum(mask(225,95,450,600),mask(430,0,684,470))
def biggest(m,pt):
    l,k=nd.label(m>.3); return m*(nd.binary_dilation(l==l[pt[1]*S,pt[0]*S],iterations=3))
poly=np.array([(234,450),(234,466),(245,475),(267,484),(274,484),(276,491),(287,502),(295,515),(298,528),(301,533),(303,541),(306,552),(307.500,562),(312,573),(342,573),(342,360),(222,360),(222,440)])*S
pm=np.zeros(me.shape,'u1'); cv2.fillPoly(pm,[poly.astype('i4')],1); pm=cv2.GaussianBlur(pm.astype('f4'),(0,0),1); legs=mask(222,360,345,580)*pm
mates=np.maximum(mates*(1-me*(1-pm)),legs); me=me*(1-pm)
me=biggest(me,(200,600)); m2=biggest(mates,(315,290)); m3=biggest(mates,(600,170)); mt=np.maximum(m2,m3); under=cv2.dilate((mt>.5).astype('u1'),cv2.getStructuringElement(2,(61,61)))*(cv2.erode((me>.9).astype('u1'),np.ones((5,5))))
hole=cv2.dilate((np.maximum(me,np.maximum(m2,m3))>.05).astype('u1'),np.ones((25,25)))
# clean grass: each hidden pixel borrows real grass from the same height
H=hole[::S,::S]; bg=im.copy(); lo=cv2.inpaint(cv2.GaussianBlur(im,(0,0),1),H,9,cv2.INPAINT_TELEA); lo=cv2.GaussianBlur(lo,(0,0),14).astype('f4')
det=im.astype('f4')-cv2.GaussianBlur(im,(0,0),14); free=~cv2.dilate(H,np.ones((45,45))).astype(bool)
pat=det[250:380,0:200] if free[250:380,0:200].mean()>.9 else det[620:800,380:640]
ty=np.tile(np.block([[[pat],[pat[:,::-1]]],[[pat[::-1]],[pat[::-1,::-1]]]]),(6,6,1))[:im.shape[0],:im.shape[1]]
f=cv2.GaussianBlur(H.astype('f4'),(0,0),2)[...,None]; bg=(im*(1-f)+(lo+ty)*f).clip(0,255).astype('u1')
cv2.imwrite('bg.jpg',cv2.resize(bg,None,fx=S,fy=S,interpolation=cv2.INTER_LANCZOS4),[1,95])
for nme,m in(('me',me),('mt',mt)):
    a=(cv2.GaussianBlur(m,(0,0),1.2)*1.3-.25).clip(0,1); a=np.maximum(a,under) if nme=='mt' else a; rgb=big.copy().astype('f4')
    ins=(m>.95)&((pm<.01) if nme=='me' else ((pm>.99)|(me<.01))); idx=nd.distance_transform_edt(~ins,return_distances=False,return_indices=True); rgb=np.where(ins[...,None],rgb,rgb[idx[0],idx[1]])
    cv2.imwrite(nme+'.png',np.dstack([rgb,a*255]).astype('u1'))
p=cv2.imread('me.png',-1);q=cv2.imread('mt.png',-1);base=np.full_like(big,120)
v=[cv2.imread('bg.jpg')]+[(base*(1-z[...,3:]/255.)+z[...,:3]*(z[...,3:]/255.)).astype('u1') for z in(p,q)]
cv2.imwrite('chk.jpg',cv2.resize(np.hstack(v),None,fx=.33,fy=.33,interpolation=cv2.INTER_AREA))
