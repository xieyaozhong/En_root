"""Renders the 4 region rooms, 18 guardian arenas and foreground strips; keeps raws so the codec can be tuned without re-rendering."""
import subprocess,sys,os,time
from concurrent.futures import ThreadPoolExecutor
from paths import RAW,SCENE
B=['thorn','spore','witch','prism','king','hollow','astral','cometqueen','constellation','merchant','healer','smith','cartographer','ferryman','lantern','echo','sentinel','lumina']
J=[('room',i,f'region-{i}') for i in range(4)]+[('arena',i+1,f'arena-{b}') for i,b in enumerate(B)]+[('front',i,f'front-{i}') for i in range(4)]
def go(j):
    t=time.time();o=f'{RAW}/{j[2]}.raw'
    if os.path.exists(o) and '-f' not in sys.argv: return
    subprocess.run([SCENE,j[0],str(j[1]),'2','2',o+'.part'],check=True,stderr=subprocess.DEVNULL);os.rename(o+'.part',o);print(j[2],round(time.time()-t,1),flush=True)
want=[a for a in sys.argv[1:] if a!='-f']
with ThreadPoolExecutor(1) as ex: list(ex.map(go,[j for j in J if not want or j[2] in want]))
print('DONE',flush=True)
