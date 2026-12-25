"""Writes down how the hero looks when drawn live, so the game can tell a phone that paints it wrong (dungeon-live.js: check).

  python3 likeness.py      needs `pip install playwright` and Chrome; run it after live.py
"""
import functools,http.server,json,re,sys,threading
from playwright.sync_api import sync_playwright
from paths import ROOT
P=f'{ROOT}/dungeon-live-data.js'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=ROOT));threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--no-sandbox']);p=b.new_page();u=f'http://127.0.0.1:{s.server_port}/';p.goto(u+'privacy.html')
    for f in ('dungeon-live-data.js','dungeon-live.js'): p.add_script_tag(url=u+f)
    g=p.evaluate("async()=>{if(!DungeonLive.start({soft:true}))return DungeonLive.why;await DungeonLive.whenReady(['player']);return DungeonLive.likeness('player')}");b.close()
if not isinstance(g,list): sys.exit('no 3D drawing here: '+str(g))
t=open(P).read();t=re.sub(r'"probe":(null|\{[^}]*\})','"probe":'+json.dumps({'id':'player','grid':g},separators=(',',':')),t);open(P,'w').write(t);print('likeness kept,',sum(1 for v in g if v),'of',len(g),'values in use')
