"""Bakes props into atlases: common, one per region, and boss covers. Frame = [x,y,w,h,ox,oy] in art px, origin = footprint centre."""
import subprocess,struct,json,os,sys,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from paths import OUT,RAW,SCENE
A={}
for r in range(4):
    A[f'props-{r}']={'pillar':r*100+0,'column':r*100+1,'wall':(r*100+2,460,150,230,100),'door':(r*100+3,220,300,110,240),'exit':(r*100+4,220,260,110,210),'prism':r*100+5,'plinth':r*100+13,'chest':r*100+33}
A['props-common']={'campfire':(10,220,200,110,140),'training':(11,220,200,110,140),'cleanse':(212,220,240,110,180),'relic':114,'cursed':215,'potion':16,'satchel':17,'card':118,
 'altar':(220,220,260,110,190),'well':(121,220,260,110,190),'cache':(22,220,240,110,180),'inscription':(123,220,260,110,190),'wish':(324,220,260,110,190),'letter':(325,220,240,110,180),
 'spring':(30,240,240,120,120),'blossomOpen':31,'blossomShut':32,
 'mirror':140,'rosebush':(341,240,200,120,140),'crystal':(142,220,220,110,160),'crater':(243,220,200,110,140),'totem':44,'eclipse':145,'starpost':346,'bramble':(47,240,220,120,130),'prismgate':(148,220,260,110,190),'coin':49,'healflower':(50,200,200,100,130),'soulLantern':51,'comet':(352,220,260,110,200),'candles':53}
B=['thorn','spore','witch','prism','king','hollow','astral','cometqueen','constellation','merchant','healer','smith','cartographer','ferryman','lantern','echo','sentinel','lumina']
A['props-covers']={b:(1001+i,240,300,120,220) for i,b in enumerate(B) if b not in('cometqueen','cartographer','echo','lumina')}
A['props-hall']={'lamp':(160,240,320,120,250),'book':(161,220,220,110,150),'sphere':(162,220,240,110,180),'trials':(163,240,300,120,230),'stele':(164,220,260,110,190)}
def raw(what,id,w,h,ax,ay,tag):
    o=f"{RAW}/prop_{tag.replace('/','-')}.raw";subprocess.run([SCENE,what,str(id),'2','3',o,str(w*2),str(h*2),str(ax*2),str(ay*2)],check=True,stderr=subprocess.DEVNULL);f=open(o,'rb');W,H,n=struct.unpack('3i',f.read(12));L=[np.frombuffer(f.read(W*H*4),np.uint8).reshape(H,W,4) for _ in range(n)];f.close();os.remove(o);return L
def trim(a,ax,ay,name):
    ys,xs=np.where(a[...,3]>0);x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1;H,W=a.shape[:2]
    if x0==0 or y0==0 or x1==W or y1==H: print('  CLIPPED',name,(x0,y0,x1,y1),'of',W,H)
    return a[y0:y1,x0:x1].copy(),int(x0)-ax*2,int(y0)-ay*2
def job(t):
    at,name,sp=t;id,w,h,ax,ay=sp if isinstance(sp,tuple) else (sp,220,240,110,180)
    return [(name,)+trim(raw('prop',id,w,h,ax,ay,at+name)[0],ax,ay,at+'/'+name)]
def pack(at,items):
    items.sort(key=lambda t:-t[1].shape[0]);area=sum(t[1].shape[0]*t[1].shape[1] for t in items);W=max(256,int((area*1.12)**.5/64+1)*64,max(t[1].shape[1] for t in items)+2);x=y=1;rh=0;pos=[]
    for t in items:
        hh,ww=t[1].shape[:2]
        if x+ww+1>W:x=1;y+=rh+1;rh=0
        pos.append((x,y));x+=ww+1;rh=max(rh,hh)
    H=y+rh+1;im=np.zeros((H,W,4),np.uint8);F={}
    for (n,a,ox,oy),(px,py) in zip(items,pos): im[py:py+a.shape[0],px:px+a.shape[1]]=a;F[n]=[int(v) for v in (px,py,a.shape[1],a.shape[0],ox,oy)]
    Image.fromarray(im,'RGBA').save(f'{OUT}/{at}.webp',lossless=True,quality=90,method=6)
    with open(f'{OUT}/{at}.json','w') as f: json.dump({'w':W,'h':H,'f':F},f,separators=(',',':'))
    print(at,W,H,os.path.getsize(f'{OUT}/{at}.webp')//1024,'KB',flush=True)
if __name__=='__main__':
    want=sys.argv[1:] or list(A)
    with ThreadPoolExecutor(2) as ex:
        for at in want:
            items=[i for r in ex.map(job,[(at,n,s) for n,s in A[at].items()]) for i in r]
            if at=='props-common':
                for k in range(4):
                    for i,a in enumerate(raw('flame',k,40,56,20,44,f'fl{k}')): items.append((f'flame{k}{i}',)+trim(a,20,44,f'flame{k}{i}'))
            pack(at,items)
