"""Bakes every character into a trimmed atlas (WebP) + compact JSON manifest."""
import subprocess,struct,json,os,sys,time,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from paths import FORGE,OUT,RAW
IDLE,WALK,CHANT,CAST,DASH,HURT,FALL,ATK,RUN=range(9)
def loop(c,n,o=0): return [(c,(i+o)/n) for i in range(n)]
ATKT=[.10,.22,.36,.46,.52,.60,.70,.80,.91]
FULL={'idle':loop(IDLE,6),'walk':loop(WALK,8),'atk':[(ATK,t) for t in ATKT],'hurt':[(HURT,.25),(HURT,.72)],'fall':[(FALL,t) for t in (.18,.42,.66,.88,1.)]}
HERO={'idle':loop(IDLE,6),'walk':loop(WALK,8),'run':loop(RUN,8),'chant':loop(CHANT,6),'cast':[(CAST,t) for t in (.30,.38,.46,.56,.68,.80,.92)],'dash':[(DASH,.2),(DASH,.7)],'hurt':[(HURT,.25),(HURT,.72)],'fall':[(FALL,t) for t in (.18,.42,.66,.88,1.)]}
LUM={'idle':loop(IDLE,6),'walk':loop(WALK,8),'chant':loop(CHANT,6),'atk':[(CAST,t) for t in (.10,.18,.26,.38,.46,.56,.68,.80,.92)],'hurt':[(HURT,.25),(HURT,.72)],'fall':HERO['fall']}
FLY={'idle':loop(IDLE,8),'walk':loop(WALK,8),'atk':FULL['atk'],'hurt':FULL['hurt'],'fall':FULL['fall']}
PEACE={'idle':loop(IDLE,8),'walk':loop(WALK,8)}
ALLY={'idle':loop(IDLE,6),'walk':loop(WALK,8),'atk':[(ATK,t) for t in (.22,.36,.46,.54,.64,.78,.91)],'hurt':[(HURT,.3)]}
# id: (forge id, w,h,ax,ay, scale, clips, yaws, single-yaw clips)
S={}
S['player']=('player',300,250,140,228,1.0,HERO,[0,35,78,130,180],{'fall':[35,130]})
S['lumina']=('lumina',300,250,140,228,1.0,LUM,[32,148],{'fall':[32]})
for k in ('merchant','healer','smith','cartographer','ferryman'): S['npc-'+k]=(k,250,250,125,228,.97,PEACE,[24],{})
for k in ('lantern','echo','sentinel'): S['npc-'+k]=(k,260,250,130,228,.97,ALLY,[30,148],{})
for k in ('merchant','healer','smith','cartographer','ferryman','lantern','echo','sentinel'): S['boss-'+k]=(k+'+',340,330,170,300,1.2,FULL,[28,150],{'fall':[28]})
S['boss-smith']=('smith+',360,370,180,320,1.2,FULL,[28,150],{'fall':[28]})
BS={'thorn':1.32,'spore':1.22,'witch':1.26,'king':1.24,'hollow':1.24,'cometqueen':1.26,'constellation':1.22}
for k,sc in BS.items(): S['boss-'+k]=(k,440,420,220,384,sc,FULL,[26,150],{'fall':[26]})
S['boss-king']=('king',620,460,310,410,1.24,FULL,[26,150],{'fall':[26]})
S['boss-lumina']=('lumina',340,330,170,300,1.22,LUM,[28,150],{'fall':[28]})
S['boss-prism']=('prism',480,400,230,350,1.36,FULL,[40,140],{'fall':[40]})
S['boss-astral']=('astral',620,480,310,420,1.26,FULL,[38,142],{'fall':[38]})
for k in ('slime','mushroom','wisp','eye','stardust','astrolabe'): S[k]=(k,230,200,115,164,1.06,FULL,[30,150],{'fall':[30]})
for k in ('knight','shade'): S[k]=(k,230,220,115,190,1.04,FULL,[28,150],{'fall':[28]})
S['golem']=('golem',260,230,130,196,1.12,FULL,[28,150],{'fall':[28]})
for k in ('moth',): S[k]=(k,240,220,120,176,1.0,FLY,[26,150],{'fall':[26]})
for k in ('raven','starling'): S[k]=(k,280,230,140,180,.96,FLY,[34,146],{'fall':[34]})
def frames(sp):
    L=[]
    for name,fr in sp[6].items():
        for y in sp[8].get(name,sp[7]):
            for (c,t) in fr: L.append((name,y,c,t))
    return L
def bake(id):
    sp=S[id];L=frames(sp);t0=time.time();tmp=f'{RAW}/bake_{id}.raw'
    subprocess.run([FORGE,'bake',sp[0],*map(str,sp[1:5]),str(2*sp[5]),tmp]+[f'{c}:{t:.4f}:{y}' for _,y,c,t in L],check=True)
    f=open(tmp,'rb');w,h,n=struct.unpack('3i',f.read(12));ims=[]
    for i in range(n):
        tip=struct.unpack('2f',f.read(8));a=np.frombuffer(f.read(w*h*4),np.uint8).reshape(h,w,4);ys,xs=np.where(a[...,3]>0)
        x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
        if x0==0 or y0==0 or x1==w or y1==h: print('  CLIPPED',id,L[i],(x0,y0,x1,y1),flush=True)
        ims.append((a[y0:y1,x0:x1].copy(),int(x0)-int(sp[3]),int(y0)-int(sp[4]),tip))
    os.remove(tmp)
    # shelf packing, tall frames first; identical frames share a cell
    order=sorted(range(n),key=lambda i:(-ims[i][0].shape[0],-ims[i][0].shape[1]));area=sum(m[0].shape[0]*m[0].shape[1] for m in ims);W=min(2048,max(256,int((area*1.08)**.5/64+1)*64));W=max(W,max(m[0].shape[1] for m in ims)+2)
    pos={};seen={};x=y=1;rowh=0
    for i in order:
        a=ims[i][0];k=(a.shape,a.tobytes())
        if k in seen: pos[i]=pos[seen[k]];continue
        seen[k]=i;hh,ww=a.shape[:2]
        if x+ww+1>W: x=1;y+=rowh+1;rowh=0
        pos[i]=(x,y);x+=ww+1;rowh=max(rowh,hh)
    H=y+rowh+1;A=np.zeros((H,W,4),np.uint8)
    for i in range(n):
        a=ims[i][0];px,py=pos[i];A[py:py+a.shape[0],px:px+a.shape[1]]=a
    # limit to 255 opaque colours: rare tones merge into their nearest frequent neighbour
    F=A.reshape(-1,4);M=F[:,3]>0;C=F[M][:,:3].astype(np.int32);key=(C[:,0]<<16)|(C[:,1]<<8)|C[:,2];u,inv,cnt=np.unique(key,return_inverse=True,return_counts=True)
    if len(u)>255:
        o=np.argsort(-cnt);keep=o[:255];rgb=np.stack([(u>>16)&255,(u>>8)&255,u&255],1).astype(np.float32);mp=np.arange(len(u))
        for j in o[255:]: mp[j]=keep[np.argmin(((rgb[keep]-rgb[j])**2*np.array([.9,1.6,.7])).sum(1))]
        F[M,:3]=rgb[mp[inv]].astype(np.uint8);A=F.reshape(H,W,4)
    Image.fromarray(A,'RGBA').save(f'{OUT}/{id}.webp',lossless=True,quality=90,method=6)
    man={'w':W,'h':H,'yaw':sp[7],'clips':{}}
    for i,(name,yw,c,t) in enumerate(L):
        a,ox,oy,tip=ims[i];man['clips'].setdefault(name,{}).setdefault(str(sp[7].index(yw)),[]).append([int(v) for v in (pos[i][0],pos[i][1],a.shape[1],a.shape[0],ox,oy,round(tip[0]),round(tip[1]))])
    man['top']=round(-min(f[5] for f in man['clips']['idle']['0'])/2)
    with open(f'{OUT}/{id}.json','w') as jf: json.dump(man,jf,separators=(',',':'))
    print(f'{id:18s} {n:3d} frames {W}x{H} {os.path.getsize(f"{OUT}/{id}.webp")/1024:7.0f} KB {time.time()-t0:6.1f}s',flush=True)
if __name__=='__main__':
    ids=sys.argv[1:] or list(S)
    with ThreadPoolExecutor(2) as ex: list(ex.map(bake,ids))
