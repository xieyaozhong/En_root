"""Large half-length portraits for conversations."""
import subprocess,struct,sys,os,numpy as np
from PIL import Image
from paths import FORGE,MODELS as D,RAW,WORK
B={'lumina':(6.6,20,0,66),'merchant':(6.9,22,4,50),'healer':(6.2,18,2,56),'smith':(6.7,18,4,46),'cartographer':(6.4,20,4,64),'ferryman':(7.0,20,6,58),'lantern':(6.6,20,4,54),'echo':(6.6,20,4,52),'sentinel':(6.6,20,4,62)}
S=Image.new('RGB',(9*200,250),(46,52,86))
for i,(k,(ppu,yaw,cx,cy)) in enumerate(B.items()):
    subprocess.run([FORGE,'portrait',k,'400',str(ppu),str(yaw),str(cx),str(cy),'0','.1',f'{RAW}/bust.raw'],check=True)
    f=open(f'{RAW}/bust.raw','rb');w,h,n=struct.unpack('3i',f.read(12));a=Image.fromarray(np.frombuffer(f.read(w*h*4),np.uint8).reshape(h,w,4),'RGBA').crop((40,0,360,400));a.save(f'{D}/bust-{k}.webp',lossless=True,quality=90,method=6);print(k,os.path.getsize(f'{D}/bust-{k}.webp')//1024,'KB')
    t=a.resize((200,250),Image.LANCZOS);S.paste(t,(i*200,0),t)
S.save(f'{WORK}/busts-preview.png')
