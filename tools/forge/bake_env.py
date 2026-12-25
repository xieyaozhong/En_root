"""Renders the hall, the 12 rooms (three plans for each of four regions) and the 18 guardian arenas; raws are kept so the codec can be tuned without re-rendering."""
import subprocess,sys,os,time
from concurrent.futures import ThreadPoolExecutor
from paths import RAW,SCENE
B=['thorn','spore','witch','prism','king','hollow','astral','cometqueen','constellation','merchant','healer','smith','cartographer','ferryman','lantern','echo','sentinel','lumina']
J=[('hall','hall')]+[(r*10+p,f'room-{r}{"abc"[p]}') for r in range(4) for p in range(3)]+[(1000+(i+1)*10,f'stage-{b}') for i,b in enumerate(B)]
def go(j):
    t=time.time();o=f'{RAW}/{j[1]}.raw'
    if os.path.exists(o) and '-f' not in sys.argv: return
    subprocess.run([SCENE,*(['hall','0'] if j[0]=='hall' else ['big',str(j[0])]),'2','2',o+'.part'],check=True,stderr=subprocess.DEVNULL);os.rename(o+'.part',o);print(j[1],round(time.time()-t,1),flush=True)
want=[a for a in sys.argv[1:] if a!='-f']
with ThreadPoolExecutor(int(os.environ.get('JOBS','2'))) as ex: list(ex.map(go,[j for j in J if not want or j[1] in want]))
print('DONE',flush=True)
