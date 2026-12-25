static int curBoss=0;
static V gust;                          /* extra wind on every coat, cape and lock of hair (live.c measures with it) */
static void build(const char*id,int clip,float t){reset();GR=ident();GT=v3(0,0,0);Pose o;
  #define HUM(name,style,call) if(!strcmp(id,name)){humanPose(clip,t,style,1,&o);o.cloth=add(o.cloth,gust);call;return;}
  HUM("player",S_STAFF,hero(&o,0)) HUM("lumina",S_STAFF,hero(&o,1))
  HUM("p-ignis",S_SPELL,pignis(&o)) HUM("p-unda",S_SPELL,punda(&o)) HUM("p-lumen",S_SPELL,plumen(&o)) HUM("p-umbra",S_SPELL,pumbra(&o)) HUM("p-astra",S_SPELL,pastra(&o)) HUM("p-tempus",S_SPELL,ptempus(&o)) HUM("p-terra",S_SPELL,pterra(&o)) HUM("p-vox",S_SPELL,pvox(&o))
  HUM("merchant",S_SPELL,merchant(&o,curBoss)) HUM("healer",S_SPELL,healer(&o,curBoss)) HUM("smith",S_OVER,smith(&o,curBoss)) HUM("cartographer",S_SPELL,cartographer(&o,curBoss))
  HUM("ferryman",S_SPELL,ferryman(&o,curBoss)) HUM("lantern",S_SPELL,lantern(&o,curBoss)) HUM("echo",S_SPELL,echo(&o,curBoss)) HUM("sentinel",S_THRUST,sentinel(&o,curBoss))
  HUM("thorn",S_CLAW,(o.pole[0]=v3(-1,-.2f,-.3f),o.pole[1]=v3(1,-.2f,-.3f),clip==C_IDLE||clip==C_WALK?(o.hand[0]=add(o.hand[0],v3(-14,-12,4)),o.hand[1]=add(o.hand[1],v3(10,-17,-2)),0):(o.hand[0]=had(o.hand[0],v3(1.7f,1.3f,1.5f)),o.hand[1]=had(o.hand[1],v3(1.7f,1.3f,1.5f)),0),thorn(&o,curBoss))) HUM("spore",S_SPELL,spore(&o,curBoss)) HUM("witch",S_SPELL,witch(&o,curBoss)) HUM("king",S_SWEEP,king(&o,curBoss)) HUM("hollow",S_SPELL,hollowPriest(&o,curBoss))
  HUM("cometqueen",S_SPELL,cometqueen(&o,curBoss)) HUM("constellation",S_SWEEP,constellation(&o,curBoss))
  if(!strcmp(id,"prism")){prism(clip,t);return;} if(!strcmp(id,"astral")){astral(clip,t);return;}
  HUM("knight",S_SWEEP,knight(&o,0)) HUM("shade",S_CLAW,shade(&o,0)) HUM("golem",S_OVER,(o.hand[0]=v3(o.hand[0].x*1.6f-3,o.hand[0].y*1.05f,o.hand[0].z),o.hand[1]=v3(o.hand[1].x*1.3f+1,o.hand[1].y*1.05f,o.hand[1].z),clip==C_ATK?(o.hand[0]=v3(-o.hand[1].x*.8f,o.hand[1].y,o.hand[1].z),0):0,golem(&o,0)))
  #define CRT(name,call) if(!strcmp(id,name)){call;return;}
  CRT("slime",slime(clip,t)) CRT("moth",moth(clip,t)) CRT("mushroom",mushroom(clip,t)) CRT("wisp",wisp(clip,t)) CRT("eye",eyeball(clip,t)) CRT("raven",bird(clip,t,0)) CRT("starling",bird(clip,t,1)) CRT("stardust",stardust(clip,t)) CRT("astrolabe",astrolabe(clip,t))
  fprintf(stderr,"unknown model %s\n",id);exit(2);
}
int main(int argc,char**argv){
  commonMats();heroMats();
  if(!strcmp(argv[1],"portrait")){ /* forge portrait id size out : bust framed on the head */
    char nm[64];strcpy(nm,argv[2]);char*pl=strchr(nm,'+');if(pl){*pl=0;curBoss=1;}int sz=atoi(argv[3]);float ppu=atof(argv[4]),yaw=atof(argv[5]),cx=atof(argv[6]),cy=atof(argv[7]);int clip=atoi(argv[8]);float t=atof(argv[9]);build(nm,clip,t);Px*px=malloc(sizeof(Px)*sz*sz);uint8_t*buf=malloc(sz*sz*4);Cam c={sz,sz,sz*.5f-cx*ppu,sz*.5f+cy*ppu,yaw*DEG,8*DEG,0,ppu,2};render(&c,buf,px);FILE*f=fopen(argv[10],"wb");int hdr[3]={sz,sz,1};fwrite(hdr,4,3,f);fwrite(buf,1,sz*sz*4,f);fclose(f);return 0;}
  if(!strcmp(argv[1],"bake")){ /* forge bake id w h ax ay ppu out clip:t:yaw... ; writes tip + frame */
    char nm[64];strcpy(nm,argv[2]);char*pl=strchr(nm,'+');if(pl){*pl=0;curBoss=1;}int cw=atoi(argv[3]),ch=atoi(argv[4]);float ax=atof(argv[5]),ay=atof(argv[6]),ppu=atof(argv[7]);FILE*f=fopen(argv[8],"wb");int n=argc-9;Px*px=malloc(sizeof(Px)*cw*ch);uint8_t*buf=malloc(cw*ch*4);int hdr[3]={cw,ch,n};fwrite(hdr,4,3,f);
    for(int i=0;i<n;i++){int clip;float t,yaw;sscanf(argv[9+i],"%d:%f:%f",&clip,&t,&yaw);tipOut=v3(0,40,0);build(nm,clip,t);Cam c={cw,ch,ax,ay,yaw*DEG,17*DEG,0,ppu,2};render(&c,buf,px);V w=mv(roty(c.yaw),tipOut);float tp[2]={w.x*ppu*.5f,-(w.y*cosf(c.pitch)-w.z*sinf(c.pitch))*ppu*.5f};fwrite(tp,4,2,f);fwrite(buf,1,cw*ch*4,f);}
    fclose(f);return 0;}
  const char*id=argv[1];char nm[64];strcpy(nm,id);char*plus=strchr(nm,'+');if(plus){*plus=0;curBoss=1;}int cw=atoi(argv[2]),ch=atoi(argv[3]);float ax=atof(argv[4]),ay=atof(argv[5]);FILE*f=fopen(argv[6],"wb");int n=argc-7;
  Px*px=malloc(sizeof(Px)*cw*ch);uint8_t*buf=malloc(cw*ch*4);int hdr[3]={cw,ch,n};fwrite(hdr,4,3,f);
  for(int i=0;i<n;i++){int clip;float t,yaw;sscanf(argv[7+i],"%d:%f:%f",&clip,&t,&yaw);build(nm,clip,t);Cam c={cw,ch,ax,ay,yaw*DEG,17*DEG,0,2,2};render(&c,buf,px);fwrite(buf,1,cw*ch*4,f);}
  fclose(f);fprintf(stderr,"%s prims %d mats %d\n",id,np,nmat);return 0;}
