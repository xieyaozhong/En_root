"""Turns every character into moving triangles for dungeon-live.js: assets/dungeon/live/ID.bin + dungeon-live-data.js.

  python3 live.py [ID ...] [-c]     -c also prints how far the triangles stray from the true shapes
  python3 live.py --large DIR ID    smaller triangles for one big still picture, written to DIR; the game's files stay as they are
"""
import json,os,struct,subprocess,sys,zlib,hashlib,numpy as np
from concurrent.futures import ThreadPoolExecutor
from paths import ROOT,WORK,HERE
OUT=f'{ROOT}/assets/dungeon/live';RAW=f'{WORK}/live';BIN=f'{WORK}/live-forge'
IDLE,WALK,CHANT,CAST,DASH,HURT,FALL,ATK,RUN=range(9);NAME=['idle','walk','chant','cast','dash','hurt','fall','atk','run']
BASE=[(IDLE,8,1),(WALK,12,1),(ATK,21,0),(HURT,6,0),(FALL,9,0)]
HERO=[(IDLE,8,1),(WALK,12,1),(RUN,12,1),(CHANT,8,1),(CAST,16,0),(DASH,4,0),(HURT,6,0),(FALL,9,0)]
LUM=[(IDLE,8,1),(WALK,12,1),(CHANT,8,1),(CAST,16,0),(HURT,6,0),(FALL,9,0)]
PEACE=[(IDLE,8,1),(WALK,12,1)]
ALLY=[(IDLE,8,1),(WALK,12,1),(ATK,21,0),(HURT,6,0)]
TR=('merchant','healer','smith','cartographer','ferryman');AL=('lantern','echo','sentinel')
# id: (forge id, size of the baked picture, clips)
S={'player':('player',1.,HERO),'lumina':('lumina',1.,LUM)}
for k in TR: S['npc-'+k]=(k,.97,PEACE)
for k in AL: S['npc-'+k]=(k,.97,ALLY)
for k in TR+AL: S['boss-'+k]=(k+'+',1.2,BASE)
for k,sc in {'thorn':1.32,'spore':1.22,'witch':1.26,'king':1.24,'hollow':1.24,'cometqueen':1.26,'constellation':1.22,'prism':1.36,'astral':1.26}.items(): S['boss-'+k]=(k,sc,BASE)
S['boss-lumina']=('lumina',1.22,LUM)
for k in ('slime','mushroom','wisp','eye','stardust','astrolabe'): S[k]=(k,1.06,BASE)
for k in ('knight','shade'): S[k]=(k,1.04,BASE)
S['golem']=('golem',1.12,BASE);S['moth']=('moth',1.,BASE)
for k in ('raven','starling'): S[k]=(k,.96,BASE)
for k in ('ignis','unda','lumen','umbra','astra','tempus','terra','vox'): S['patron-'+k]=('p-'+k,1.,[(IDLE,8,1)])
def read(p):
    b=open(p,'rb').read();assert b[:4]==b'WRL1';nu,nv,ni,nm,nk,nc=struct.unpack('6i',b[4:28]);o=28
    clips=[struct.unpack('3i',b[o+i*12:o+i*12+12]) for i in range(nc)];o+=nc*12
    M=[];
    for i in range(nm): c=np.frombuffer(b,np.uint8,28,o)[:27].reshape(9,3);p7=np.frombuffer(b,np.float32,8,o+28);M.append((c,p7));o+=60
    st=np.frombuffer(b,np.uint8,nu*(16+32+32+12),o).reshape(nu,92);o+=nu*92;head=st[:,:16].copy().view(np.int32);fl=st[:,16:].copy().view(np.float32)
    kd=[];ex=[]
    for k in range(nk): kd.append(np.frombuffer(b,np.float32,nu*16,o).reshape(nu,16));o+=nu*64;ex.append(np.frombuffer(b,np.float32,3+64,o));o+=67*4
    v=np.frombuffer(b,np.uint8,nv*48,o).reshape(nv,48);o+=nv*48;f=v[:,:44].copy().view(np.float32);pr=v[:,44:].copy().view(np.int32)[:,0];ix=np.frombuffer(b,np.int32,ni,o)
    return dict(clips=clips,mats=M,head=head,stat=fl,dyn=np.array(kd),extra=np.array(ex),v=f,prim=pr,ix=ix)
def planes(a):  # little numbers side by side squeeze better
    a=np.ascontiguousarray(a);return a.view(np.uint8).reshape(-1,a.itemsize).T.tobytes()
def pack(id):
    fid,scale,clips=S[id];raw=f'{RAW}/{id}.raw';subprocess.run([BIN,fid,raw]+[f'{c}:{n}:{l}' for c,n,l in clips]+(['check'] if '-c' in sys.argv else []),check=True);d=read(raw);os.remove(raw)
    nu=len(d['head']);nk=len(d['dyn'])
    used=sorted(set(d['head'][:,1].tolist())|{int(p[2]) for p,h in zip(d['stat'][:,:8],d['head']) if h[3] in(1,4,7,8,10,11,12,14)}|{int(p[6]) for p,h in zip(d['stat'][:,:8],d['head']) if h[3]==1}|{int(p[1]) for p,h in zip(d['stat'][:,:8],d['head']) if h[3]==13}|{int(x) for e in d['extra'] for s in range(4) for x in e[3+s*16+4:3+s*16+10]});mi={m:i for i,m in enumerate(used)}
    mats=[{'c':d['mats'][m][0].reshape(-1).tolist(),'p':[round(float(x),4) for x in d['mats'][m][1]]} for m in used]
    head=d['head'].copy();head[:,1]=[mi[m] for m in head[:,1]];g={};head[:,2]=[g.setdefault(x,len(g)) for x in head[:,2].tolist()];stat=d['stat'].copy()
    for i,h in enumerate(head):
        if h[3] in(1,4,7,8,10,11,12,14): stat[i,2]=mi.get(int(stat[i,2]),0)
        if h[3]==1: stat[i,6]=mi.get(int(stat[i,6]),0) if stat[i,6]>0 else 0
        if h[3]==13: stat[i,1]=mi.get(int(stat[i,1]),0)
    # moving numbers: what never changes is kept once, the rest as 16-bit steps between its lowest and highest value
    D=d['dyn'].reshape(nk,-1);lo=D.min(0);hi=D.max(0);mov=np.where(hi-lo>4e-3)[0];rng=(hi-lo)[mov];q=np.round((D[:,mov]-lo[mov])/rng*65535).astype(np.uint16);dq=q.copy();dq[1:]=q[1:]-q[:-1]
    e=d['extra'];faces=[]
    for s in range(4):
        x=e[:,3+s*16:3+s*16+16]
        if np.abs(x[:,2]).max()>0: b0=x[0];faces.append({'a':[round(float(t),4) for t in b0[:4]],'m':[mi[int(t)] if t>0 else 0 for t in b0[4:10]],'w':round(float(b0[13]),4),'n':int(b0[15]),'k':[[round(float(t),3) for t in (r[10],r[11],r[12],r[14])] for r in x]})
        elif faces: break
    V=d['v'];pos=V[:,:4].astype(np.float16);nrm=np.round(np.clip(V[:,4:7],-1,1)*127).astype(np.int8);pc=V[:,7:10].astype(np.float16);ao=np.round(V[:,10]*255).astype(np.uint8);ix=d['ix'].astype(np.uint16);di=ix.copy();di[1:]=ix[1:]-ix[:-1];prim=d['prim'].astype(np.uint16);dp=prim.copy();dp[1:]=prim[1:]-prim[:-1]
    assert len(V)<65536,id
    meta={'s':nu,'v':len(V),'i':len(ix),'k':nk,'m':len(mov),'scale':scale,'clips':{NAME[c]:[n,l] for c,n,l in d['clips']},'mats':mats,'faces':faces,'tip':[[round(float(t),2) for t in r[:3]] for r in e]}
    blob=b''.join([planes(head[:,0].astype(np.uint16)),planes(head[:,1].astype(np.uint16)),planes(head[:,2].astype(np.uint16)),planes(head[:,3].astype(np.uint16)),planes(stat.astype(np.float32)),planes(lo.astype(np.float32)),planes(mov.astype(np.uint16)),planes(rng.astype(np.float32)),planes(dq),planes(di),planes(dp),planes(pos.T),planes(pc.T),planes(nrm.T),planes(ao)])
    mj=json.dumps(meta,separators=(',',':')).encode();mj+=b' '*(-len(mj)%4);b=zlib.compress(struct.pack('<I',len(mj))+mj+blob,9)
    os.makedirs(OUT,exist_ok=True);open(f'{OUT}/{id}.bin','wb').write(b);print(f'{id:18s} {len(V):6d} corners {len(ix)//3:6d} triangles {nu:4d} shapes {nk:3d} keys {len(b)/1024:7.0f} KB',flush=True);return id,len(b)
if __name__=='__main__':
    os.makedirs(RAW,exist_ok=True);subprocess.run(['gcc','-O3','-march=native','-ffast-math','-fwrapv','-w','-o',BIN,f'{HERE}/live.c','-lm'],check=True)
    if '--large' in sys.argv: i=sys.argv.index('--large');OUT=sys.argv[i+1];os.environ['LIVE_FINE']='.45';[pack(a) for a in sys.argv[i+2:]];sys.exit()
    ids=[a for a in sys.argv[1:] if a[0]!='-'] or list(S)
    with ThreadPoolExecutor(2) as ex: list(ex.map(pack,ids))
    h=hashlib.sha1();sz={}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.bin'): b=open(f'{OUT}/{f}','rb').read();h.update(b);sz[f[:-4]]=len(b)
    print('now run: python3 tools/forge/likeness.py');print('total %.2f MB'%(sum(sz.values())/1e6),'v',h.hexdigest()[:10])
    open(f'{ROOT}/dungeon-live-data.js','w').write('/* Generated by tools/forge/live.py — which characters exist as moving triangles. Do not edit by hand. */\n(function(d){if(typeof module===\'object\'&&module.exports)module.exports=d;if(typeof window!==\'undefined\')window.DungeonLiveData=d;})('+json.dumps({'v':h.hexdigest()[:10],'ids':sorted(sz),'probe':None},separators=(',',':'))+');\n')
