"""Paints the still pictures of the cast with the same renderer the game uses (dungeon-live.js): small round faces, the
half-length figures of conversations and the eight spirits.  Run it after live.py and likeness.py.

  python3 stills.py                 everything (faces, busts, patrons)
  python3 stills.py faces           one kind

Needs `pip install playwright numpy pillow` and Chrome.
"""
import base64,functools,http.server,io,json,os,sys,threading
from PIL import Image
from playwright.sync_api import sync_playwright
from paths import MODELS,ROOT,WORK
FACE=224;COLS=8
# id: (points to a unit at 112 px, turn, what stands in the middle, moment of the idle movement)
FACES={'player':(2.9,18,1,72,.1),'lumina':(2.9,18,1,72,.1),'merchant':(3.1,14,1,64,.1),'healer':(2.7,14,0,70,.1),'smith':(3.3,16,0,57,.1),'cartographer':(3.0,16,1,78,.1),'ferryman':(3.4,14,1,72,.1),'lantern':(3.2,16,1,66,.1),'echo':(3.1,16,0,64,.1),'sentinel':(3.2,16,0,76,.1),
 'thorn':(2.0,14,0,72,.1),'spore':(2.5,14,0,84,.1),'witch':(3.1,16,0,83,.1),'prism':(2.7,34,14,56,.1),'king':(2.8,16,0,82,.1),'hollow':(2.9,14,0,80,.1),'astral':(2.4,34,24,86,.1),'cometqueen':(3.0,16,0,87,.1),'constellation':(3.0,16,0,82,.1),
 'slime':(3.2,20,0,20,.1),'moth':(2.7,16,0,38,.1),'mushroom':(2.8,18,0,30,.1),'wisp':(2.9,14,0,30,.1),'knight':(3.4,18,1,55,.1),'eye':(3.0,14,0,33,.1),'shade':(3.4,14,0,62,.1),'golem':(2.4,16,0,42,.1),'raven':(3.2,40,8,42,.35),'stardust':(2.9,12,0,31,.1),'starling':(3.2,40,8,42,.35),'astrolabe':(2.5,16,0,32,.1)}
SHOT="""async([jobs])=>{const L=DungeonLive;if(!L.start({soft:true}))return 'no 3D drawing here: '+L.why;const out=[];
 for(const j of jobs){await L.whenReady([j.id]);if(!L.ready(j.id))return 'missing '+j.id;const S=2,k=j.ppu*S,m={},q=document.createElement('canvas');q.width=j.w*S;q.height=j.h*S;const x=q.width/2-j.cx*k,y=q.height/2+j.cy*k,c=L.solo(m,j.id,{clip:'idle',t:j.t,yaw:j.yaw*Math.PI/180,pitch:8*Math.PI/180,mix:0,frame:[x+4,y+4,q.width-x+4,q.height-y+4].map(Math.ceil)},k,2);
  q.getContext('2d').drawImage(L.canvas,c.x,c.y,c.w,c.h,Math.round(x-c.ox),Math.round(y-c.oy),c.w,c.h);out.push(q.toDataURL('image/png'));}return out;}"""
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=ROOT));threading.Thread(target=s.serve_forever,daemon=True).start()
want=set(sys.argv[1:]) or {'faces','busts','patrons'}
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--no-sandbox']);p=b.new_page();u=f'http://127.0.0.1:{s.server_port}/';p.goto(u+'privacy.html')
    for f in ('dungeon-live-data.js','dungeon-live.js','dungeon-models-data.js','dungeon-models.js'): p.add_script_tag(url=u+f)
    def paint(jobs):
        r=p.evaluate(SHOT,[jobs]);
        if isinstance(r,str): sys.exit(r)
        out=[]
        for j,d in zip(jobs,r):
            im=Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA');out.append(im.convert('RGBa').resize((j['w'],j['h']),Image.LANCZOS).convert('RGBA'))
        return out
    fig=p.evaluate("DungeonModels.figures");who=lambda n,boss=False:p.evaluate("([n,b])=>DungeonModels.resolve(n,b)",[n,boss])
    if 'faces' in want:
        z=FACE/112;ids=list(FACES);ims=paint([dict(id=who(k,False),ppu=v[0]*z,yaw=v[1],cx=v[2],cy=v[3],t=v[4],w=FACE,h=FACE) for k,v in FACES.items()]);A=Image.new('RGBA',(COLS*FACE,-(-len(ids)//COLS)*FACE))
        for i,im in enumerate(ims): A.paste(im,(i%COLS*FACE,i//COLS*FACE))
        A.save(f'{WORK}/portraits.png');json.dump({'size':FACE,'cols':COLS,'ids':ids},open(f'{WORK}/portraits.json','w'));A.save(f'{MODELS}/portraits.webp',quality=90,alpha_quality=95,method=6);print('faces',A.size,os.path.getsize(f'{MODELS}/portraits.webp')//1024,'KB')
    for kind,scale in (('busts',2),('patrons',1.25)):
        if kind not in want: continue
        L=[(k,v) for k,v in fig.items() if k.startswith('patron-')==(kind=='patrons')];ims=paint([dict(id=k if kind=='patrons' else who(k),ppu=v[0]*scale,yaw=v[1],cx=v[2],cy=v[3],t=.1,w=round(v[4][0]*scale),h=round(v[4][1]*scale)) for k,v in L])
        for (k,v),im in zip(L,ims): f=f"{MODELS}/{k if kind=='patrons' else 'bust-'+k}.webp";im.save(f,quality=88,alpha_quality=92,method=6);print(os.path.basename(f),im.size,os.path.getsize(f)//1024,'KB')
    b.close()
