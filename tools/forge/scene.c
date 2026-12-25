#include "core.h"
#include "render.h"
#include "rig.h"
#include "parts.h"
#include "npc.h"
#include "boss.h"
#include "boss2.h"
#include "env.h"
#include "rooms.h"
#include "arenas.h"
#include "big.h"
#include "hall.h"
#ifdef PROPS
#include "props.h"
#endif
int main(int argc,char**argv){commonMats();const char*what=argv[1];int id=atoi(argv[2]);float ppu=atof(argv[3]);int ss=atoi(argv[4]);FILE*f=fopen(argv[5],"wb");
  if(!strcmp(what,"hall")){hall();int w=BW*ppu,h=BH*ppu;uint8_t*b=malloc((size_t)w*h*4);renderEnv(w,h,0,0,ppu,ss,b,1);int hdr[3]={w,h,1};fwrite(hdr,4,3,f);fwrite(b,1,(size_t)w*h*4,f);fprintf(stderr,"hall prims %d lights %d\n",np,nl);}
  else if(!strcmp(what,"big")){int kind=id/1000,rid=(id%1000)/10,plan=id%10;bigRoom(kind,rid,plan);int w=BW*ppu,h=BH*ppu;uint8_t*b=malloc((size_t)w*h*4);renderEnv(w,h,0,0,ppu,ss,b,1);int hdr[3]={w,h,1};fwrite(hdr,4,3,f);fwrite(b,1,(size_t)w*h*4,f);fprintf(stderr,"big %d %d %d prims %d lights %d\n",kind,rid,plan,np,nl);}
  else if(!strcmp(what,"room")||!strcmp(what,"front")||!strcmp(what,"arena")){if(what[0]=='r')room(id);else if(what[0]=='a')arena(id);else frontLayer(id);int w=960*ppu,h=540*ppu;uint8_t*b=malloc(w*h*4);renderEnv(w,h,0,0,ppu,ss,b,what[0]!='f');int hdr[3]={w,h,1};fwrite(hdr,4,3,f);fwrite(b,1,w*h*4,f);fprintf(stderr,"%s %d prims %d lights %d\n",what,id,np,nl);}
#ifdef PROPS
  else propMain(what,id,ppu,ss,f,argc,argv);
#endif
  fclose(f);return 0;}
