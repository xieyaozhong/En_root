"""Paints characters with the renderer the game itself uses (dungeon-live.js), in a hidden Chrome, for still pictures of any size.

  with Studio() as s: pictures = s.paint([dict(id='player', w=512, h=512, ppu=8, cx=4, cy=52, yaw=16, clip='idle', t=.1), ...])
  with Studio(large=['player']) as s: …       the same, cut into smaller triangles: for posters and icons

ppu: points to one model unit.  cx, cy: the model point in the middle of the picture.  yaw: degrees.
Needs `pip install playwright pillow` and Chrome.
"""
import base64,functools,http.server,io,os,subprocess,sys,threading
from PIL import Image
from playwright.sync_api import sync_playwright
from paths import HERE,ROOT,WORK
SHOT="""async([jobs])=>{const L=DungeonLive;if(!L.start({soft:true}))return 'no 3D drawing here: '+L.why;const out=[];
 for(const j of jobs){await L.whenReady([j.id]);if(!L.ready(j.id))return 'missing '+j.id;const S=Math.min(2,2000/Math.max(j.w,j.h)),k=j.ppu*S,m={},q=document.createElement('canvas');q.width=Math.round(j.w*S);q.height=Math.round(j.h*S);const x=q.width/2-j.cx*k,y=q.height/2+j.cy*k,c=L.solo(m,j.id,{clip:j.clip||'idle',t:j.t===undefined?.1:j.t,yaw:(j.yaw||0)*Math.PI/180,pitch:(j.pitch===undefined?8:j.pitch)*Math.PI/180,mix:0,frame:[x+4,y+4,q.width-x+4,q.height-y+4].map(Math.ceil)},k,2);
  q.getContext('2d').drawImage(L.canvas,c.x,c.y,c.w,c.h,Math.round(x-c.ox),Math.round(y-c.oy),c.w,c.h);out.push(q.toDataURL('image/png'));}return out;}"""
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
class Studio:
    def __init__(self,large=()): self.large=list(large)
    def __enter__(self):
        self.server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=ROOT));threading.Thread(target=self.server.serve_forever,daemon=True).start()
        self.pw=sync_playwright().start();self.browser=self.pw.chromium.launch(channel='chrome',args=['--no-sandbox']);self.page=self.browser.new_page()
        if self.large:
            d=f'{WORK}/large';subprocess.run([sys.executable,f'{HERE}/live.py','--large',d,*self.large],check=True)
            for k in self.large: self.page.route(f'**/live/{k}.bin*',functools.partial(lambda file,r:r.fulfill(path=file,content_type='application/octet-stream'),f'{d}/{k}.bin'))
        u=f'http://127.0.0.1:{self.server.server_port}/';self.page.goto(u+'privacy.html')
        for f in ('dungeon-live-data.js','dungeon-live.js','dungeon-models-data.js','dungeon-models.js'): self.page.add_script_tag(url=u+f)
        return self
    def __exit__(self,*a): self.browser.close();self.pw.stop();self.server.shutdown()
    def ask(self,js,arg=None): return self.page.evaluate(js,arg)
    def paint(self,jobs):
        r=self.ask(SHOT,[jobs])
        if isinstance(r,str): sys.exit(r)
        out=[]
        for j,d in zip(jobs,r): out.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA').convert('RGBa').resize((j['w'],j['h']),Image.LANCZOS).convert('RGBA'))
        return out
