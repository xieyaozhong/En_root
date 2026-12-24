/* Big rooms: the hand-dressed 960x540 shells are pulled apart nine-slice fashion, the gaps are filled with
 * repeats of their own set pieces, and pits, pools, lava or star wells are sunk into the floor. */
static float BW=960,BH=540,BX=480,BZ=289;static Floor (*baseFloor)(float,float)=0;
typedef struct { int k; float x,z,a,b; } Hole;            /* 0 rectangle (centre, half sizes)  1 ellipse */
static Hole HL[12]; static int nh=0,hkind=0;               /* 0 abyss 1 water 2 lava 3 star well */
static void hole(int k,float x,float z,float a,float b){Hole h={k,x,z,a,b};HL[nh++]=h;}
static float holeD(float x,float z){float best=1e9f;if(!nh)return best;float wob=(region_==0||hkind==2)?5.5f*vnoise(v3(x*.028f,3,z*.034f))+2.0f*vnoise(v3(x*.09f,5,z*.1f)):1.2f*vnoise(v3(x*.05f,3,z*.05f));
  for(int i=0;i<nh;i++){Hole*h=&HL[i];float dx=x-h->x,dz=z-h->z,d;if(h->k){float r=sqrtf(dx*dx/(h->a*h->a)+dz*dz/(h->b*h->b));d=(r-1)*fminf(h->a,h->b);}else{float qx=fabsf(dx)-h->a+14,qz=fabsf(dz)-h->b+14;float ox=fmaxf(qx,0),oz=fmaxf(qz,0);d=sqrtf(ox*ox+oz*oz)+fminf(fmaxf(qx,qz),0)-14;}best=fminf(best,d);}return best+wob;}
static Floor pitFloor(float x,float z,float depth){Floor F={S(sDark),-2.2f,v3(0,1,0),0};
  if(hkind==1){float r=sinf(x*.055f+3*vnoise(v3(x*.02f,1,z*.03f)))+sinf(z*.19f+2.2f*vnoise(v3(x*.03f,7,z*.03f)));float n=fbm(v3(x*.02f,4,z*.035f),3);F.mat=S(sGlass);F.emis=0;F.tone=-3.1f+1.5f*n-depth*.02f;if(r>1.72f)F.tone+=1.7f;else if(r>1.55f)F.tone+=.7f;
    int ix=(int)floorf(x/46),iz=(int)floorf(z/34);if(hash3(ix,iz,61)>.66f){float px=(ix+.5f+.25f*hash3(ix,iz,62))*46,pz=(iz+.5f+.25f*hash3(ix,iz,63))*34,R=8+3*hash3(ix,iz,64);float X=(x-px)/R,Z=(z-pz)/(R*.62f),q=X*X+Z*Z;float an=atan2f(X,Z)-hash3(ix,iz,65)*3;an=atan2f(sinf(an),cosf(an));if(q<1&&fabsf(an)>.28f){F.mat=q>.72f?S(sLeaf):S(sLeaf2);F.tone=-.5f+.5f*(X+Z);if(fabsf(sinf(an*3.5f))<.10f)F.tone-=.7f;}}}
  else if(hkind==2){float id,e;vor(x+4*vnoise(v3(x*.05f,2,z*.05f)),z,38,30,.7f,&id,&e);float h=fbm(v3(x*.02f,9,z*.025f),3);float hot=1.25f+h*2.6f;if(e<hot){F.mat=S(sFlame);F.emis=.7f;F.tone=e<hot*.45f?.6f:-.9f;}else if(e<hot+1.5f){F.mat=S(sGlow);F.emis=.3f;F.tone=-2.0f;}else{F.mat=S(sDark);F.tone=-1.5f+id*.4f+1.1f*sat(1-(e-hot)/7)+.6f*fbm(v3(x*.12f,3,z*.12f),2);F.n=nrm(v3(vnoise(v3(x*.2f,1,z*.2f))*.4f,1,vnoise(v3(x*.2f,8,z*.2f))*.4f));}}
  else{float n=fbm(v3(x*.012f,4,z*.018f),4);F.mat=hkind==3?S(sCloth2):S(sDark);F.tone=(hkind==3?-1.9f:-3.0f)+1.6f*n;float gl=fabsf(fbm(v3(x*.008f+4,2,z*.014f),3));if(hkind==3&&gl<.045f){F.mat=S(sCloth);F.tone=-1.9f+(0.045f-gl)*22;}
    int ix=(int)floorf(x/13),iz=(int)floorf(z/13);float st=hash3(ix,iz,3);if(st>(hkind==3?.62f:.86f)){float px=(ix+.5f+.3f*hash3(ix,iz,4))*13,pz=(iz+.5f+.3f*hash3(ix,iz,5))*13;float ax=fabsf(x-px),az=fabsf(z-pz);float b=(st-.62f)/.38f;if(ax+az<.6f+.7f*b||(b>.72f&&((ax<.34f&&az<3)||(az<.34f&&ax<3)))){F.mat=S(sGlow);F.emis=.6f;F.tone=-.9f+1.6f*b;}}}
  return F;}
static Floor bigFloor(float x,float z){float d=holeD(x,z);
  if(d<0){float dep=hkind==1?13.f:hkind==2?16.f:58.f,t;for(t=1;t<=dep;t+=1.25f)if(holeD(x,z-t)>=0)break;
    if(t<=dep){Floor F={S(sStone2),0,nrm(v3(0,.22f,1)),0};float id,e;brick(x+3*vnoise(v3(x*.05f,1,t*.1f)),t+900,31,12.5f,&id,&e);F.tone=.55f-t*.056f+id*.42f+.3f*vnoise(v3(x*.2f,2,t*.3f));if(e<.9f){F.mat=S(sDark);F.tone=-1.0f-t*.03f;}if(t<4.6f){F.mat=S(sTrim);F.tone=.35f-.12f*t;}else if(region_==0&&vnoise(v3(x*.07f,4,t*.05f))>.22f&&t<30+18*vnoise(v3(x*.12f,6,1))){F.mat=S(sLeaf);F.tone=-.2f-t*.05f+.6f*vnoise(v3(x*.6f,1,t*.5f));}
      if(hkind==2){F.emis=0;float g=sat((t-2)/dep);if(g>.35f&&e<1.4f){F.mat=S(sGlow);F.emis=.3f;F.tone=-1.4f+g;}}return F;}
    float edge=0;for(int i=0;i<3;i++){if(holeD(x+(i==0?9:i==1?-9:0),z+(i==2?8:0))>=0)edge=1;}Floor F=pitFloor(x,z,dep);if(hkind==1&&edge){F.tone+=1.1f;}return F;}
  Floor F=baseFloor(x-BX+480,z-BZ+289);
  if(d<11.5f){float a=x+z*.35f;float seg=a/23.f;float f=seg-floorf(seg);float id=hash3((int)floorf(seg),(int)floorf(z/40),19);F.mat=S(sTrim);F.tone=.10f+id*.34f+(d>9.2f?-.9f:d<2.2f?.55f:0);F.emis=0;F.n=nrm(v3(0,1,.12f));if(f<.07f||d>10.6f){F.mat=S(sDark);F.tone=-1.0f;}}
  else if(d<21&&region_!=3)F.tone-=.55f*(21-d)/9.5f;return F;}
static float bigEdge(float x,float z){float X=x-480+BX,Z=z-289+BZ;float dx=fminf(X-24,BW-24-X),dz=fminf(Z-46,BH-28-Z);float e=fminf(dx,dz);if(nh)e=fminf(e,holeD(X,Z)*1.9f);return sat(1-e/150.f);}
static void moveP(Prim*q,float dx,float dz){V d=v3(dx,0,dz);q->c=add(q->c,d);q->bc=add(q->bc,d);switch(q->type){case CAP:q->a=add(q->a,d);q->b=add(q->b,d);break;case BEZ:case SKIRT:case SHEET:q->a=add(q->a,d);q->b=add(q->b,d);q->d=add(q->d,d);break;}}
static void expand(float dx,float dz){int n0=np,l0=nl;static int gm[8192];int gmax=curgrp;
  float cx=101+dx/4,cz=dz/4+100;
  for(int i=0;i<n0;i++){Prim q=P[i];V c=q.bc;if(q.type==BOX&&(q.a.x>300||q.a.z>200)){if(q.a.x>300){P[i].a.x+=dx*.5f;moveP(&P[i],dx*.5f,c.z>400?dz:0);}else{P[i].a.z+=dz*.5f;moveP(&P[i],c.x>480?dx:0,dz*.5f);}P[i].br=len(P[i].a);continue;}
    int X=c.x<352?0:c.x>608?2:1,Z=c.z<200?0:c.z>400?2:1;moveP(&P[i],X*dx*.5f,Z*dz*.5f);
    int horiz=c.z<130||c.z>478,side=c.x<150||c.x>810;
    #define DUP(ax,az,tag) {if(np<MAXP){Prim r=q;r.grp=q.grp+gmax*(tag);moveP(&r,ax,az);P[np++]=r;}}
    if(horiz&&!side&&X!=1&&c.x>150&&c.x<810){float ax=X?dx-cx:cx;DUP(ax,Z*dz*.5f,1+X)}
    if(side&&Z==1){DUP(X*dx*.5f,dz*.5f-cz,4)DUP(X*dx*.5f,dz*.5f+cz,5)}}
  curgrp=gmax*7;
  for(int i=0;i<l0;i++){Light l=lights[i];int X=l.p.x<352?0:l.p.x>608?2:1,Z=l.p.z<200?0:l.p.z>400?2:1;V p=l.p;lights[i].p=add(p,v3(X*dx*.5f,0,Z*dz*.5f));int horiz=p.z<150||p.z>478,side=p.x<150||p.x>810;
    #define DUL(ax,az) {if(nl<96){Light r=l;r.p=add(p,v3(ax,0,az));lights[nl++]=r;}}
    if(horiz&&!side&&X!=1)DUL(X?dx-cx:cx,Z*dz*.5f)if(side&&Z==1){DUL(X*dx*.5f,dz*.5f-cz)DUL(X*dx*.5f,dz*.5f+cz)}}
  (void)gm;}
/* keep dressing out of the holes and off the walkable lip */
static void clearHoles(void){if(!nh)return;int k=0;for(int i=0;i<np;i++){V c=P[i].bc;if(c.z>70&&c.x>30&&c.x<BW-30&&c.z<BH-30&&P[i].br<120&&holeD(c.x,c.z)<14)continue;P[k++]=P[i];}np=k;}
/* small growth, rubble and litter so a wide floor is never bare; low enough for anyone to walk across */
static void scatter(int rg,int seed){int n=rg==0?84:58;for(int i=0;i<n;i++){float u=hash1(seed+i*7)*.5f+.5f,v=hash1(seed+i*13+5)*.5f+.5f;float x=70+u*(BW-140),z=118+v*(BH-190);float r=sqrtf((x-BX)*(x-BX)+(z-BZ)*(z-BZ));if(!noInlay_&&r<196)continue;if(holeD(x,z)<30)continue;float e=bigEdge(x-BX+480,z-BZ+289);if(e<.12f&&(i&1))continue;int k=((int)(fabsf(hash1(seed+i*3))*1000))%10;
  if(rg==0){if(k<6){grass(x,z,.8f+.4f*hash1(i),seed+i*11,i&1?S(sLeaf):S(sLeaf2));if(k<3)grass(x+9,z+3,.7f,seed+i*17,S(sLeaf));}else if(k<8){rockp(v3(x,1.2f,z),v3(5+2*hash1(i),3.0f,4),S(sStone),1.2f);rockp(v3(x+8,1,z+3),v3(3,2,2.6f),S(sStone2),.9f);}else if(k==8)glowshroom(x,z,.55f,seed+i);else for(int j=0;j<4;j++)ell(v3(x+7*hash1(i*5+j),.6f,z+5*hash1(i*9+j)),v3(2.6f,.6f,1.6f),roty(j*1.3f),j&1?S(sLeaf2):S(sAccent));}
  else if(rg==1){if(k<3)bookpile(x,z,.62f,seed+i);else if(k<5){candle(x,0,z,.72f);nl--;}else if(k<8)for(int j=0;j<3;j++)box(v3(x+9*hash1(i*5+j),.5f+j*.3f,z+7*hash1(i*9+j)),v3(4.4f,.35f,5.6f),roty(hash1(i*3+j)*1.6f),.1f,S(sPage));else crystalc(x,z,.34f,seed+i),nl--;}
  else if(rg==2){if(k<5){rockp(v3(x,1.3f,z),v3(6+2*hash1(i),3.4f,4.6f),i&1?S(sStone):S(sDark),1.5f);rockp(v3(x+9,1,z+4),v3(3.4f,2.2f,3),S(sStone2),1);}else if(k<7)crystalc(x,z,.42f,seed+i),nl--;else if(k==7)swordStuck(x,z,.62f,seed+i);else for(int j=0;j<3;j++)box(v3(x+8*hash1(i*5+j),1,z+6*hash1(i*9+j)),v3(4.5f,1.2f,3.2f),euler(0,hash1(i*3+j)*1.6f,.12f),.5f,S(sStone));}
  else{if(k<4)grass(x,z,.7f,seed+i*11,S(sLeaf2));else if(k<6)rosebush(x,z,.42f,seed+i);else if(k<8)for(int j=0;j<7;j++)ell(v3(x+13*hash1(i*5+j),.5f,z+9*hash1(i*9+j)),v3(2.3f,.5f,1.5f),roty(j*1.1f),j&1?S(sFlower):S(sPage));else crystalc(x,z,.34f,seed+i),nl--;}}}
static void bigRoom(int kind,int id,int plan){ /* kind 0 region room, 1 guardian arena */
  nh=0;hkind=0;int noInlay=0;if(kind==0){BW=1600;BH=1120;}else{BW=1440;BH=1040;}BX=BW*.5f;BZ=BH*.5f+19;edgeFn=bigEdge;
  if(kind==0){region_=id;static const int hk[4][3]={{1,0,1},{3,3,0},{2,2,0},{3,3,3}};hkind=hk[id][plan];
    #define R4(x,z,a,b) hole(0,x,z,a,b);
    #define E4(x,z,a,b) hole(1,x,z,a,b);
    switch(id*3+plan){
    case 0:E4(322,372,150,84)E4(1282,816,150,84)break;
    case 1:R4(228,584,200,62)R4(800,584,206,62)R4(1372,584,200,62)noInlay=1;break;
    case 2:E4(800,590,262,138)noInlay=1;break;
    case 3:break;
    case 4:R4(486,420,118,62)R4(1114,420,118,62)R4(486,772,118,62)R4(1114,772,118,62)break;
    case 5:R4(330,470,300,56)R4(1270,716,300,56)noInlay=1;break;
    case 6:E4(292,800,146,74)E4(1308,392,146,74)break;
    case 7:R4(396,372,176,84)R4(1204,372,176,84)R4(396,812,176,84)R4(1204,812,176,84)break;
    case 8:R4(516,384,52,118)R4(516,800,52,118)R4(1084,384,52,118)R4(1084,800,52,118)break;
    case 9:E4(286,372,118,66)E4(1314,372,118,66)E4(286,830,118,66)E4(1314,830,118,66)break;
    case 10:E4(800,590,236,128)noInlay=1;break;
    case 11:R4(330,716,300,54)R4(1270,470,300,54)noInlay=1;break;}
  }else{region_=AD[id].rg;if(id==B_smith){hkind=2;E4(196,872,112,54)E4(1244,872,112,54)E4(196,300,112,54)E4(1244,300,112,54)}else if(id==B_ferry){hkind=1;R4(300,268,210,46)R4(1140,268,210,46)R4(300,850,210,46)R4(1140,850,210,46)}else if(id==B_astral||id==B_comet){hkind=3;E4(208,300,118,60)E4(1232,300,118,60)E4(208,866,118,60)E4(1232,866,118,60)}else if(id==B_spore){hkind=1;E4(220,850,130,64)E4(1220,290,130,64)}}
  if(kind==0)room(id);else arena(id);baseFloor=floorFn;floorFn=bigFloor;if(noInlay)noInlay_=1;else noInlay_=0;
  expand(BW-960,BH-540);clearHoles();scatter(region_,kind*300+id*31+plan*7+5);
  if(hkind==2)for(int i=0;i<nh;i++)light(HL[i].x,10,HL[i].z,150,.85f,kind?AD[id].flame_:0xff7a3a);if(hkind==3)for(int i=0;i<nh;i++)light(HL[i].x,8,HL[i].z,120,.35f,kind?AD[id].glow_:0xa8c8ff);if(hkind==1)for(int i=0;i<nh;i++)light(HL[i].x,8,HL[i].z,120,.30f,kind?AD[id].glow_:0x8ff5d8);
  light(BX,40,BZ,260,.22f,kind?AD[id].glow_:0xffffff);}
