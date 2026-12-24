"""Half-length portraits of the eight roots for the blessing screen."""
import subprocess,struct,sys,os,numpy as np
from PIL import Image
from paths import MODELS,FORGE,WORK
B={'ignis':(6.6,16,0,60),'unda':(6.6,-14,0,58),'lumen':(6.1,14,0,60),'umbra':(6.6,-16,0,60),'astra':(6.5,16,0,59),'tempus':(6.0,-10,0,60),'terra':(6.0,12,0,62),'vox':(6.6,18,0,59)}
SIZE=440;k0=SIZE/400;only=sys.argv[1:] or list(B)
for k in only:
    ppu,yaw,cx,cy=B[k];o=f'{WORK}/patron-{k}.raw';subprocess.run([FORGE,'portrait','p-'+k,str(SIZE),str(ppu*k0),str(yaw),str(cx),str(cy),'0','.1',o],check=True)
    with open(o,'rb') as f: w,h,n=struct.unpack('3i',f.read(12));a=Image.fromarray(np.frombuffer(f.read(w*h*4),np.uint8).reshape(h,w,4),'RGBA')
    a.save(f'{MODELS}/patron-{k}.webp',quality=88,alpha_quality=92,method=6);print(k,os.path.getsize(f'{MODELS}/patron-{k}.webp')//1024,'KB')
