import math, random,struct, json
from math import sin,cos,pi
from random import uniform as u, choice
from functools import lru_cache
import numpy as np
from scipy.spatial.transform import Rotation
random.seed(3)
V=[];I=[];M={};xx=zz=0;ang=0
@lru_cache(None)
def rgb(c):return bytes.fromhex(c)
def tint(c,s=1):
 return bytes(max(0,min(255,round(x*s))) for x in (rgb(c) if isinstance(c,str) else c))
def face(c,*p):
 a=[]
 for i,(x,y,z) in enumerate(p):
  v=(xx+x*cos(ang)-z*sin(ang),y,zz+x*sin(ang)+z*cos(ang),rgb(c) if isinstance(c,str) else c[i] if type(c)==list else c)
  if v not in M:M[v]=len(V);V.append(v)
  a.append(M[v])
 for i in range(2,len(p)):I.extend((a[0],a[i-1],a[i]))
def box(x,y,z,w,h,d,c,top=True):
 a=x-w/2;b=x+w/2;l=y-h/2;t=y+h/2;r=z-d/2;f=z+d/2
 face(c,(a,l,f),(b,l,f),(b,t,f),(a,t,f))
 face(tint(c,.76),(b,l,f),(b,l,r),(b,t,r),(b,t,f))
 face(tint(c,1.05),(a,l,r),(a,l,f),(a,t,f),(a,t,r))
 if top:
  face(tint(c,1.09),(a,t,f),(b,t,f),(b,t,r),(a,t,r))
  if l>.1:face(tint(c,.63),(a,l,r),(b,l,r),(b,l,f),(a,l,f))
def panel(x,y,z,w,h,c,c2=None):
 face(c if not c2 else [tint(c),tint(c),tint(c2),tint(c2)],(x-w/2,y-h/2,z),(x+w/2,y-h/2,z),(x+w/2,y+h/2,z),(x-w/2,y+h/2,z))
def floor(x,z,w,d,c,y=.01):face(c,(x-w/2,y,z-d/2),(x-w/2,y,z+d/2),(x+w/2,y,z+d/2),(x+w/2,y,z-d/2))
def orb(x,y,z,w,h,d,c,n=6):
 phase=u(0,6.28);rings=[]
 for i,(r,dy) in enumerate([(0,-1),(.86,-.47),(.86,.47),(0,1)]):
  ring=[]
  for k in range(n):
   t=k*2*pi/n+phase+i*pi/n; rr=u(.83,1.17)*r
   ring.append((x+math.cos(t)*w*rr,y+h*(dy+(u(-.22,.22) if r else 0)),z+math.sin(t)*d*rr))
  rings.append(ring)
 for i in range(3):
  for k in range(n):
   p=[rings[i][k-1],rings[i][k],rings[i+1][k],rings[i+1][k-1]]
   p=[p[0],p[2],p[3]] if i==0 else p[:3] if i==2 else p
   cols=[tint(c,min(1.18,.83+.24*(b-y)/h-.11*(a-x)/w+.1*(f-z)/d)) for a,b,f in p]
   if c=="FFFFFF":cols=[bytes([min(255,198+v[0]//4),min(255,205+v[1]//4),min(255,218+v[2]//4)]) for v in cols]
   face(cols,*p)
def tree(x,z,h):
 box(x,.32*h,z,.05*h,.64*h,.05*h,'805639')
 col=choice(['7FBD48','459862','68AE48','499946','6FB541'])
 for i in range(45):
  a=i*2.4;r=.245 if i<32 else .11
  b= (i/46)*.37
  orb(x+sin(a)*r*h,h*(.61+b),z+cos(a)*r*h,h*u(.085,.166),h*u(.095,.144),h*.145,tint(col,u(.82,1.19)+b/4),5)
def text(s,x,y,z,scale,c):
 chars={'N':'0600 0066 6660','P':'0600 0050 5061 6162 6253 5303','A':'0630 3066 1454','M':'0600 0034 3460 6066','K':'0006 0360 2366','W':'0016 1633 3356 5660','L':'0006 0666','C':'6010 1001 0105 0516 1666','R':'0600 0050 5061 6162 6253 5303 3366','S':'6010 1001 0102 0213 1353 5364 6465 6556 5606','B':'0600 0050 5061 6162 6253 5303 5364 6465 6556 5606','O':'5010 1001 0105 0516 1656 5665 6561 6150','T':'0060 3036','E':'0006 0666 0060 0353','I':'3036','U':'0005 0516 1656 5665 6560'}
 for i,ch in enumerate(s):
  for seg in chars.get(ch,'').split():
   a,b,d,e=map(int,seg);r=math.atan2(e-b,d-a);tx=cos(r)*.68;ty=sin(r)*.68
   def at(a,b):return (x+((i-(len(s)-1)/2)*9.8+a-3)*scale,y+(3-b)*scale,z)
   face(c,at(a-tx+ty,b-ty-tx),at(d+tx+ty,e+ty-tx),at(d+tx-ty,e+ty+tx),at(a-tx-ty,b-ty+tx))
white='FBF9ED';blue='1558AE';navy='113D7C';glass='25466A'
def roof(x,y,z,w,d,h):
 a=x-w/2;b=x+w/2;f=z+d/2;r=z-d/2
 l=a+min(w*.38,d*.36);m=b-(l-a)
 face('CE5630',(a,y,f),(b,y,f),(m,y+h,z),(l,y+h,z))
 face('AD3E21',(b,y,f),(b,y,r),(m,y+h,z))
 face('E5753C',(a,y,r),(a,y,f),(l,y+h,z))
 face('9C3320',(a,y,r),(b,y,r),(m,y+h,z),(l,y+h,z))
 for i in range(1,11):
  k=i/11
  face('B04327',(a+(l-a)*k,y+h*k+.01,f-d/2*k),(b+(m-b)*k,y+h*k+.01,f-d/2*k),(b+(m-b)*k,y+h*k+.04,f-d/2*k),(a+(l-a)*k,y+h*k+.04,f-d/2*k))
 box(x,y-.13,z,w,.27,d,'913B27');box(x,y-.37,z,w-.12,.22,d-.12,white)
def building(n):
 w=n*4
 box(0,5.4,-4,w,10.8,8,'DFE3D9');roof(0,11.62,-3,w+2.3,12.4,2.7)
 for i in range(3):
  y=i*3.6
  box(0,y+.2,1,w+.3,.4,2.65,white)
  box(0,y+.23,2.37,w+.3,.12,.12,blue)
  for j in range(n):
   x=4*(j-(n-1)/2)
   panel(x,y+1.9,.02,3.66,2.8,'1B354C',choice(['6796B6','91C2D6','75B7CC']))
   for t in (-1.62,-.8,0,.8,1.62):panel(x+t,y+1.9,.04,.07,2.8,glass)
   panel(x,y+2.8,.05,3.66,.07,glass)
   if i>0:
    panel(x,y+1.02,2.11,3.97,1.1,'2465B2','539FCE')
    panel(x,y+1.58,2.12,4,.08,glass)
    for t in (-1,0,1):panel(x+t,y+1.03,2.12,.04,1.1,'D6E3DE')
 for j in range(n+1):
  x=4*(j-n/2);box(x,5.6,2.05,.42,11.2,.59,white)
  if j%3==0:box(x,5.52,2.47,.71,11.1,.43,blue)
 box(0,10.93,1,w+.5,.58,2.99,white)
# Atmospheric backdrop
panel(0,26,-90,420,150,'FFFFFF','2399E8')
panel(0,30,-88,400,78,'F3FEFF','49A9F7')
for x in range(-82,90,36):
 y=u(25,37)
 for j in range(8):
  orb(x+u(-12,12),y+u(-1.5,1.5),u(-83,-73),u(4,11),u(1.5,5.3),3,'FFFFFF')
for x in range(-60,70,5):orb(x,-4,-39,18,u(10,17),12,'87BDB9')
floor(0,0,190,145,'83BA4F',-.03)
building(9)
for s in [-1,1]:
 xx=s*19.3;zz=9;ang=s*pi/2
 building(5)
 xx=zz=ang=0
# Elevated central entrance
box(0,6.52,2.9,11.4,13.04,.7,blue)
panel(0,7,3.28,10.65,11.9,'163C5D','6AC6F6')
for a,b,c,d in [(-5.15,-3.8,-1.72,-3.11),(-3.34,-3.05,-.93,-1.18),(1.3,3.2,5.21,3.2)]:
 face([rgb('245277')]*2+[rgb('7BCCED')]*2,(a,4.7,3.31),(b,4.7,3.31),(c,11.4,3.31),(d,11.4,3.31))
for i in range(-5,6):
 box(i*.916,7.45,3.42,.103,10.7,.27,navy)
for i in (1,3.8,5,7.3,8.5,10.9,12):box(0,i,3.46,10.4,.105,.25,glass)
for s in [-1,1]:
 box(5.45*s,6.5,3.34,.66,13,.9,white)
 box(6.3*s,5.9,3.02,1.22,11.8,.79,navy)
 for j in range(5):box((5.81+j*.245)*s,5.96,3.59,.134,11.92,.33,'D08845')
box(0,12.26,3.72,11.9,1.98,.96,'1451A0')
text('SMA CAKRAWALA',0,12.23,4.24,.079,'FFFFFF')
box(0,13.42,3.11,12.55,.39,2.93,white)
roof(0,13.93,-.7,13.9,10.75,3.09)
# Canopy and doors
box(0,4.18,5,11.84,.45,4.16,blue);box(0,4.5,5,12.4,.43,4.3,white)
for s in [-1,1]:
 box(s*5,2,6.48,.67,4,.73,white);box(s*5,.71,6.48,.83,1.42,.89,navy)
 box(s*1.03,1.9,3.7,1.98,3.48,.27,glass);panel(s*1.03,1.91,3.86,1.79,3.22,'265B79','6DA1BC')
 box(s*.24,1.76,3.9,.067,.85,.1,'D3DFE1')
text('PERPUSTAKAAN',0,4.124,7.11,.029,'FFFFFF')
for s in [-1,1]:
 for i in [1,2]:
  x=s*(2.09+i*1.12)
  panel(x,2.06,3.69,1.11,2.67,'1F6384','93C8DC')
  box(x+s*.56,2.06,3.72,.046,2.69,.05,'11273B')
 for i in range(2):
  x=s*(3.65+i*1.1);z=6.7+i*.9;y=.82
  box(x,y,z,.82,.81,.82,'FBEAD9');box(x,y+.35,z,.91,.16,.91,'FFF4EE')
  for j in range(6):orb(x+u(-.32,.32),y+u(.59,1.04),z+u(-.28,.28),.29,.43,.3,choice(['85C223','5B9D19','6BB512']))

for i in range(4):box(0,.05*i,6.4,11.2,.12*i+.1,6-i*.59,'D9D7C9')
# Forecourt paving and landscaped borders
floor(0,19,31.6,36,'E3CFB5')
floor(0,21,8,36,'F4E6D2',.019)
for j in range(8,43):
 floor(0,j,32,.026,'BCAE9F',.025)
for j in range(-16,17):
 floor(j,21,.02,34,'B9ACA2',.024)
for s in [-1,1]:
 floor(s*4,21,.29,36,'92796A',.028)
 for z in (10,22):
  box(s*10.28,.15,z,10.83,.3,8.84,'EDEAE1')
  box(s*10.28,.33,z,10.51,.13,8.52,'75BB42')
  for a in range(8):
   x=s*(5.95+1.2*a)
   orb(x,.92,z+3.39,1.1,.74,.89,choice(['639D25','97CD46','68B636']))
   for j in range(6):orb(x+u(-.55,.55),u(1.15,1.47),z+u(3.67,4.07),.17,.14,.22,choice(['FF577C','FFB82E','FF6B3B']),4)
  for a in range(5):
   orb(5.72*s,.85,z-3.2+1.58*a,.89,.68,1.03,choice(['82C031','AACA36']))
  for a in range(2):
   tree(s*(10+4*a),z+u(-1,1),u(5.25,7.3))
 for x,z in ((14,27),(16,31),(14,32),(24,25),(28,28),(11,35)):
  tree(x*s,z,u(7,12))
 for z in (10,20,28):
  box(s*5.38,1.89,z,.12,3.73,.12,'263D48');box(s*5.38,3.82,z,.48,.68,.48,'FFFCDE');box(s*5.38,4.18,z,.66,.13,.66,'364650')
# Flag Indonesia
x=-5.35;z=11.9
box(x,5,z,.123,10,.12,'EAECE3')
orb(x,10.1,z,.18,.18,.18,'FFD46A')
for i in range(12):
 def fl(k,y):return (x-k*.258,y+.16*sin(k*.67)-.021*k,z+.27*sin(k*.82))
 for y,c in [(9.95,'F2262A'),(9.03,'FFFFFF')]:
  face(tint(c,1-.11*sin(i*.8)),fl(i,y),fl(i+1,y),fl(i+1,y-.93),fl(i,y-.93))
# Entry pillars at sides
for s in (-1,1):
 box(s*5.55,1.55,28,1.61,3.12,1.62,white)
 box(s*5.55,3.24,28,1.85,.35,1.93,blue)
 box(s*5.55,1.4,28.86,.92,2.82,.14,navy)
 box(s*11,1.07,28,9.93,2.14,.43,white)
 for i in range(17):box(s*(6.59+.49*i),2.56,28,.14,.94,.18,glass)
 box(s*11,3.04,28,9.93,.11,.19,glass)
for s in (-1,1):
 for i in (1,2):
  x=s*(2.09+i*1.12)
  for k in range(5):
   h=.84+k*.43
   box(x,h,3.704,1.07,.054,.023,'B59374')
   a=-.49
   while a<.44:
    w=u(.037,.11)
    if a+w>.5:break
    bh=u(.19,.359)
    color=choice(['836750','77A0A9','E6AB67','487B93','D28B79','B3B8A6','6D9883'])
    panel(x+a+w*.5,h+.03+bh*.5,3.72,w-.009,bh,color,tint(color,1.39))
    a+=w
 x=1.04*s
 face('F4F8FD',(x-.02*s,1.96,3.87),(x-.02*s,2.28,3.87),(x-.412*s,2.43,3.87),(x-.412*s,2.11,3.87))
 face('C7DDF2',(x+.02*s,1.96,3.87),(x+.02*s,2.28,3.87),(x+.412*s,2.43,3.87),(x+.412*s,2.11,3.87))

# camera
def cam(t):
 k=t*t*(3-2*t);x=4.2*(1-k)-1.8*sin(k*pi);y=8.3-6*k;z=36.4-21.4*k
 target=np.array([-1.28*(1-k),7.6-4.45*k,3.8]);pos=np.array([x,y,z])
 f=pos-target;f/=np.linalg.norm(f);r=np.cross([0,1,0],f);r/=np.linalg.norm(r);up=np.cross(f,r)
 return pos,Rotation.from_matrix(np.stack([r,up,f],axis=1)).as_quat()
def floats(a):return np.array(a,dtype='<f4').tobytes()
N=len(V);print(N,len(I)//3)
P=[v[:3] for v in V];C=b''.join(v[3]+b'\xff' for v in V)
A=np.array(I,dtype='<u4')
ts=np.linspace(0,12,289)
poses,qs=zip(*(cam(t/12) for t in ts))
for i in range(1,len(qs)):
 if np.dot(qs[i-1],qs[i])<0:qs[i][:]*=-1
fov=.758
raw=struct.pack('<IIIf',len(P),len(I),len(ts),fov)+floats(P)+C+A.tobytes()+floats(poses)+floats(qs)
open('mesh','wb').write(raw)
