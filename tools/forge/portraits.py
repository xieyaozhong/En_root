"""Head-and-shoulder icons for the party strip, codex and banners."""
import subprocess,struct,numpy as np,sys,json
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from paths import FORGE,RAW,WORK
SZ=112
# id: (ppu, yaw, cx, cy, clip, t)
P={'player':(2.9,18,1,72,0,.1),'lumina':(2.9,18,1,72,0,.1),'merchant':(3.1,14,1,64,0,.1),'healer':(2.7,14,0,70,0,.1),'smith':(3.3,16,0,57,0,.1),'cartographer':(3.0,16,1,78,0,.1),'ferryman':(3.4,14,1,72,0,.1),'lantern':(3.2,16,1,66,0,.1),'echo':(3.1,16,0,64,0,.1),'sentinel':(3.2,16,0,76,0,.1),
 'thorn':(2.0,14,0,72,0,.1),'spore':(2.5,14,0,84,0,.1),'witch':(3.1,16,0,83,0,.1),'prism':(2.7,34,14,56,0,.1),'king':(2.8,16,0,82,0,.1),'hollow':(2.9,14,0,80,0,.1),'astral':(2.4,34,24,86,0,.1),'cometqueen':(3.0,16,0,87,0,.1),'constellation':(3.0,16,0,82,0,.1),
 'slime':(3.2,20,0,20,0,.1),'moth':(2.7,16,0,38,0,.1),'mushroom':(2.8,18,0,30,0,.1),'wisp':(2.9,14,0,30,0,.1),'knight':(3.4,18,1,55,0,.1),'eye':(3.0,14,0,33,0,.1),'shade':(3.4,14,0,62,0,.1),'golem':(2.4,16,0,42,0,.1),'raven':(3.2,40,8,42,0,.35),'stardust':(2.9,12,0,31,0,.1),'starling':(3.2,40,8,42,0,.35),'astrolabe':(2.5,16,0,32,0,.1)}
def run(id):
    p=P[id];o=f'{RAW}/portrait_{id}.raw';subprocess.run([FORGE,'portrait',id,str(SZ),*map(str,p),o],check=True)
    f=open(o,'rb');w,h,n=struct.unpack('3i',f.read(12));return Image.fromarray(np.frombuffer(f.read(w*h*4),np.uint8).reshape(h,w,4),'RGBA')
ids=sys.argv[1:] or list(P)
with ThreadPoolExecutor(2) as ex: im=dict(zip(ids,ex.map(run,ids)))
cols=8;rows=(len(ids)+cols-1)//cols;S=Image.new('RGB',(cols*SZ,rows*SZ),(30,44,62))
for i,k in enumerate(ids): S.paste(im[k],((i%cols)*SZ,(i//cols)*SZ),im[k])
S.resize((S.width*2,S.height*2),Image.NEAREST).save(f'{WORK}/portraits-preview.png')
A=Image.new('RGBA',(cols*SZ,rows*SZ))
for i,k in enumerate(ids): A.paste(im[k],((i%cols)*SZ,(i//cols)*SZ))
A.save(f'{WORK}/portraits.png');json.dump({k:[i%cols,i//cols] for i,k in enumerate(ids)},open(f'{WORK}/portraits.json','w'))
