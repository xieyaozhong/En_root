/* Player mage and Lumina share one tailor-made body; palettes, hair and hat differ. */
static struct { int coat,coat2,lining,trim,ivory,ivory2,scarf,leather,sole,skin,hair,hat,band,star,glow,staff,gem,iris,white,lash,brow,mouth,blush,tights,book,page; } H[2];
static void heroMats(void){
  for(int L=0;L<2;L++){
    H[L].coat=cloth(L?0x5c4383:0x1f5f84);H[L].coat2=cloth(L?0x453063:0x18466a);H[L].lining=cloth(L?0xe0739f:0x24b3a6);H[L].trim=metal(L?0xe2b878:0xdcae5e);H[L].ivory=cloth(0xf1e9d6);H[L].ivory2=cloth(L?0xd9cfe0:0xc9d3d6);
    H[L].scarf=cloth(L?0xf08fb4:0x2fc4b4);H[L].leather=leather(L?0x6d4a57:0x6b4a34);H[L].sole=leather(0x35292e);H[L].skin=skin(L?0xfbdcc8:0xf6d3b4);H[L].hair=hairm(L?0xf0bfd3:0xc9d8e6);H[L].hat=cloth(L?0x4f3a78:0x1c5678);
    H[L].band=cloth(L?0xd96c98:0x22a79b);H[L].star=metal(0xffd977);H[L].glow=glow(L?0xffc4e2:0x9ffbe8,1);H[L].staff=metal(L?0xc9a0b8:0xb98a4c);H[L].gem=gemm(L?0xff9ccb:0x59ecd8,.72f);
    H[L].iris=cloth(L?0xa55a95:0x2a93a6);H[L].white=glow(0xfffdf6,1);H[L].lash=cloth(0x2a2233);H[L].brow=cloth(L?0xb97f98:0x8397ab);H[L].mouth=cloth(L?0xb0566a:0xa85a50);H[L].blush=skin(L?0xf6a9ac:0xf0a891);H[L].tights=cloth(L?0x3a2f52:0x27384f);H[L].book=leather(L?0x7a3f63:0x7c3a3a);H[L].page=cloth(0xf4ead0);
    mats[H[L].white].tex=0;}
}
static void hero(const Pose*o,int L){
  Body b=BODY;Rig rr_;Rig*r=&rr_;rigBuild(&b,o,r);const V cl_=o->cloth;float ph=o->phase;M Rc=r->Rc,Rp=r->Rp,Rh=r->Rh;
  /* legs, boots */
  for(int i=0;i<2;i++){group(2);tuck(cap(r->hp[i],r->kn[i],3.7f,3.0f,H[L].tights),5);tuck(cap(r->kn[i],add(r->an[i],v3(0,3,0)),3.0f,2.5f,H[L].tights),4);nogroup();boot(r,i,3.25f,H[L].leather,H[L].sole,H[L].trim);
    V kd=nrm(sub(r->kn[i],r->an[i]));gem(add(add(r->an[i],mul(kd,8.6f)),v3(0,0,3.6f)),v3(1.1f,1.5f,.9f),ident(),H[L].trim);}
  /* tunic: ivory under-robe with embroidered hem */
  group(3);ell(CH(0,15.2f,0),v3(7.7f,8.4f,5.4f),Rc,H[L].ivory);ell(CH(0,7.5f,.2f),v3(6.3f,8,4.9f),Rc,H[L].ivory);nogroup();
  Prim*q=skirt(PE(0,6.5f,.1f),PE(0,-3,.4f),add(PE(0,-15.5f,.8f),mul(cl_,.45f)),5.7f,4.4f,8.5f,7.3f,.55f,7,.75f,ph,0,0,H[L].ivory);pat(q,1,.86f,.95f,H[L].trim,0);
  /* long coat, open at the front, bright lining visible inside */
  float ow=.62f;q=skirt(PE(0,7.4f,-.2f),PE(0,-5,-1.0f),add(PE(0,-24,-2.6f),cl_),7.2f,5.9f,13.4f,11.4f,.60f,6,1.35f,ph+.6f,0,ow,H[L].coat);pat(q,1,.88f,.95f,H[L].trim,-1.7f);q->pp[4]=.70f;q->pp[5]=14;
  q=skirt(PE(0,7.2f,-.2f),PE(0,-5,-1.0f),add(PE(0,-23.4f,-2.6f),cl_),6.4f,5.1f,12.3f,10.3f,.45f,6,1.35f,ph+.6f,0,ow*1.02f,H[L].lining);
  /* jacket body with lapels */
  group(2.2f);q=ell(CH(0,16.2f,-.5f),v3(8.7f,8.6f,6.0f),Rc,H[L].coat);cut(q,v3(.0f,0,1),4.2f);q=ell(CH(0,8.6f,-.4f),v3(7.0f,7.2f,5.5f),Rc,H[L].coat);cut(q,v3(0,0,1),3.9f);nogroup();
  for(int s=-1;s<=1;s+=2){sheet(CH(s*3.4f,22.5f,4.0f),CH(s*3.9f,15,6.3f),CH(s*3.6f,6.4f,5.6f),mv(Rc,v3(1,0,-s*.5f)),1.5f,1.9f,1.5f,.42f,0,0,0,0,H[L].coat2);
    bez(CH(s*2.0f,22,4.8f),CH(s*2.3f,15,7.2f),CH(s*2.2f,6.4f,6.2f),.42f,.42f,H[L].trim);}
  for(int i=0;i<3;i++)ball(CH(0,18.2f-i*3.9f,6.0f-.1f*i),.85f,H[L].trim);
  /* belt, buckle, pouch and spell book */
  torus(PE(0,6.6f,0),6.5f,1.35f,mm(Rp,ident()),H[L].leather);P[np-1].p[2]=.42f;box(PE(0,6.6f,6.3f),v3(2.0f,1.7f,.7f),Rp,.4f,H[L].trim);gem(PE(0,6.6f,7.2f),v3(1.0f,1.0f,.6f),Rp,H[L].gem);
  {M R=mm(Rp,euler(0,-.55f,.12f));V c=add(PE(-7.6f,2.4f,3.2f),mul(cl_,.12f));box(c,v3(2.9f,3.9f,1.25f),R,.5f,H[L].book);box(add(c,mv(R,v3(.5f,0,0))),v3(2.75f,3.45f,.85f),R,.2f,H[L].page);box(add(c,mv(R,v3(-1.0f,0,1.3f))),v3(.4f,3.9f,.25f),R,.1f,H[L].trim);star(add(c,mv(R,v3(.7f,0,1.4f))),1.7f,.7f,4,.4f,R,H[L].trim);}
  {V c=add(PE(7.4f,3.0f,2.4f),mul(cl_,.1f));group(1.5f);ell(c,v3(2.2f,2.7f,1.8f),Rp,H[L].leather);nogroup();ball(add(c,v3(0,.6f,1.7f)),.65f,H[L].trim);}
  {V c=PE(0,3.6f,-7.6f);M B=mm(Rp,roty(PI));star(c,2.9f,1.15f,5,.8f,B,H[L].star);gem(add(c,mv(B,v3(0,0,.8f))),v3(.9f,.9f,.6f),B,H[L].gem);for(int s=-1;s<=1;s+=2)bez(add(c,v3(s*1.6f,.2f,.2f)),PE(s*4.6f,2.6f,-7.4f),PE(s*7.2f,5.0f,-3.6f),.5f,.5f,H[L].trim);}
  /* shoulder capelet with gold edge + brooch */
  q=skirt(CH(0,23.6f,-.4f),CH(0,20,-.6f),add(CH(0,12.6f,-1.0f),mul(cl_,.22f)),4.6f,4.0f,11.6f,8.6f,.55f,5,.65f,ph*.6f,0,.42f,H[L].coat2);pat(q,1,.86f,1.01f,H[L].trim,0);
  for(int s=-1;s<=1;s+=2)star(CH(s*7.6f,17.0f,5.2f),1.9f,.8f,4,.5f,mm(Rc,roty(s*.75f)),H[L].star);
  /* arms */
  for(int i=0;i<2;i++){V e=r->el[i],w=r->wr[i],s_=r->sh[i];V fd=nrm(sub(w,e));group(1.8f);cap(s_,e,3.7f,3.1f,H[L].coat);cap(e,add(e,mul(fd,5)),3.1f,3.2f,H[L].coat);nogroup();
    V m=lerp3(e,w,.42f),en=add(w,add(mul(fd,.2f),v3(0,-1.0f,0)));en=add(en,mul(cl_,.10f));Prim*c=skirt(m,lerp3(m,en,.5f),en,2.9f,2.9f,5.0f,4.7f,.5f,5,.35f,ph+i,0,0,H[L].coat);pat(c,1,.74f,.99f,H[L].trim,0);
    skirt(m,lerp3(m,en,.5f),lerp3(m,en,.96f),2.4f,2.4f,4.4f,4.1f,.4f,5,.35f,ph+i,0,0,H[L].lining);cap(lerp3(e,w,.6f),w,2.0f,1.8f,H[L].ivory2);handp(w,i?mul(o->wdir,.2f):fd,1.05f,H[L].skin);}
  /* scarf */
  group(1.6f);torus(CH(0,24.0f,.4f),4.7f,2.1f,mm(Rc,rotx(.10f)),H[L].scarf);ell(CH(1.6f,22.0f,5.0f),v3(2.6f,2.3f,1.7f),Rc,H[L].scarf);nogroup();
  q=sheet(CH(2.2f,22,5.6f),add(CH(3.6f,16.5f,8.2f),mul(cl_,.25f)),add(CH(4.6f,11.0f,7.4f),mul(cl_,.7f)),mv(Rc,v3(1,0,-.1f)),1.5f,2.2f,2.6f,.5f,.3f,2,.4f,ph,H[L].scarf);pat(q,1,.80f,.90f,H[L].ivory,0);
  gem(CH(1.5f,21.8f,6.9f),v3(1.7f,2.1f,1.0f),Rc,H[L].gem);torus(CH(1.5f,21.8f,6.5f),1.9f,.45f,mm(Rc,rotx(PI/2)),H[L].trim);
  /* head */
  cap(CH(0,22,0),r->head,2.7f,2.6f,H[L].skin);
  Face*f=&faces[0];memset(f,0,sizeof*f);f->c=r->head;f->R=Rh;f->r=9.6f;f->ex=.41f;f->ey=-.17f;f->ew=.245f;f->eh=.285f;f->iris=H[L].iris;f->white=H[L].white;f->lash=H[L].lash;f->brow=H[L].brow;f->mouth=H[L].mouth;f->blush=H[L].blush;f->nose=1;f->mouthW=.13f;f->open=o->mouth;f->style=(int)o->eyes;f->browTilt=o->glow>.2f?-.5f:.15f;
  group(3);q=ell(r->head,v3(9.6f,9.7f,9.4f),Rh,H[L].skin);pat(q,2,0,0,0,0);q=ell(HD(0,-4.6f,1.9f),v3(6.5f,5.5f,6.7f),Rh,H[L].skin);pat(q,2,0,0,0,0);nogroup();
  for(int s=-1;s<=1;s+=2)ell(HD(s*9.4f,-1.8f,-.4f),v3(1.5f,2.6f,1.9f),Rh,H[L].skin);
  /* hair: skull cap, swept fringe, side locks, long back hair */
  float sw=cl_.x*.35f,sz=cl_.z*.45f;
  #define HAIR(ax,ay,az,bx,by,bz,cx,cy,cz,r0,r1) pat(bez(HD(ax,ay,az),HD(bx,by,bz),HD(cx,cy,cz),r0,r1,H[L].hair),6,2.2f,.75f,0,0)
  group(1.7f);q=ell(HD(0,1.4f,-1.7f),v3(10.4f,10.0f,9.7f),Rh,H[L].hair);pat(q,6,3.2f,.7f,0,0);cut(q,v3(0,-.42f,1),4.6f);nogroup();
  group(1.0f);HAIR(-1.5f,4.6f,6.6f,-3.8f,4.6f,10.9f,-6.4f,-.2f,8.9f,2.6f,.6f);HAIR(1.4f,4.8f,7.0f,.2f,5.0f,11.2f,-1.9f,1.5f,10.5f,2.5f,.6f);HAIR(2.4f,4.8f,6.6f,4.6f,4.8f,10.9f,5.6f,.7f,9.5f,2.6f,.6f);HAIR(4.8f,4.4f,4.8f,8.4f,3.8f,8.0f,8.9f,-1.4f,5.6f,2.5f,.7f);HAIR(-4.8f,4.4f,4.8f,-8.4f,3.8f,8.0f,-9.0f,-1.0f,5.8f,2.5f,.7f);nogroup();
  if(!L){for(int s=-1;s<=1;s+=2){group(1.0f);HAIR(s*8.8f,1,2.0f,s*10.9f+sw,-7,3.8f,s*8.9f+sw*2,-17.5f,4.6f+sz*.4f,2.6f,.8f);HAIR(s*9.2f,1,-.5f,s*12.0f+sw,-8,.5f+sz*.5f,s*11.2f+sw*2,-19.5f,-1.0f+sz,3.0f,.8f);nogroup();torus(HD(s*9.6f+sw*1.2f,-10.2f,4.1f+sz*.25f),2.2f,.65f,Rh,H[L].trim);}
    group(1.4f);for(int i=0;i<5;i++){float x=(i-2)*4.0f;HAIR(x*.9f,3,-8.2f,x*1.25f+sw,-12,-12.0f+sz*.6f,x*1.15f+sw*2.4f,-25.5f-(i%2)*3.5f,-9.6f+sz*1.7f,3.9f,1.0f);}nogroup();}
  else{for(int s=-1;s<=1;s+=2){group(1.0f);HAIR(s*8.6f,2,3.0f,s*11.6f+sw,-5,5.8f,s*7.8f+sw*1.6f,-10.6f,7.6f,3.0f,.8f);HAIR(s*9.4f,1,-1.0f,s*13.4f+sw,-6,-.5f,s*10.4f+sw*1.6f,-12.0f,1.0f+sz*.4f,3.4f,.9f);nogroup();}
    group(1.4f);for(int i=0;i<5;i++){float x=(i-2)*4.2f;HAIR(x*.9f,3,-8.2f,x*1.4f+sw,-7,-12.4f+sz*.4f,x*1.15f+sw*1.6f,-12.6f-(i%2)*1.6f,-8.4f+sz*.8f,4.2f,1.1f);}nogroup();}
  /* witch hat: wavy brim, bent crown, ribbon band, star */
  float hs=cl_.x*.25f;M Rt=mm(Rh,euler(-.10f,.0f,.05f));
  #define HT(x,y,z) add(HD(0,7.0f,-.6f),mv(Rt,v3(x,y,z)))
  q=brim(HT(0,0,0),19.0f,18.2f,1.6f,3,1.8f,.6f+hs*.2f,.95f,Rt,H[L].hat);q=brim(HT(0,-.75f,0),18.2f,17.4f,1.6f,3,1.8f,.6f+hs*.2f,.45f,Rt,H[L].lining);
  /* gold piping on the brim edge */
  for(int i=0;i<26;i++){float a=i*TAU/26,a2=(i+1)*TAU/26;V e1=HT(18.8f*sinf(a),-1.6f+1.8f*sinf(3*a+.6f+hs*.2f),18.0f*cosf(a)),e2=HT(18.8f*sinf(a2),-1.6f+1.8f*sinf(3*a2+.6f+hs*.2f),18.0f*cosf(a2));cap(e1,e2,.72f,.72f,H[L].trim);}
  group(2.4f);bez(HT(0,0,0),HT(.6f,9.5f,-.6f),HT(-1.2f+hs,13.4f,-3.0f),9.7f,5.3f,H[L].hat);bez(HT(-1.2f+hs,13.2f,-3.0f),HT(-2.6f+hs*1.6f,19.0f,-5.6f),HT(-9.4f+hs*3,18.6f+cl_.y*.2f,-9.0f+cl_.z*.35f),5.2f,1.1f,H[L].hat);nogroup();
  torus(HT(.1f,2.0f,-.05f),9.25f,1.5f,Rt,H[L].band);P[np-1].p[2]=.35f;torus(HT(.1f,3.9f,-.1f),8.75f,.5f,Rt,H[L].trim);torus(HT(0,.5f,0),9.7f,.5f,Rt,H[L].trim);
  {V k=HT(.2f,2.4f,-10.6f);group(.8f);ball(k,1.7f,H[L].band);for(int s=-1;s<=1;s+=2)ell(add(k,mv(Rt,v3(s*2.7f,.6f,-.2f))),v3(2.7f,1.7f,1.1f),mm(Rt,rotz(s*.35f)),H[L].band);nogroup();for(int s=-1;s<=1;s+=2){Prim*q2=sheet(add(k,mv(Rt,v3(s*.7f,-.6f,-.4f))),add(add(k,mv(Rt,v3(s*2.2f,-3.2f,-5.0f))),mul(cl_,.25f)),add(add(k,mv(Rt,v3(s*3.8f+hs,-9.5f-s*.8f,-5.6f))),mul(cl_,.75f)),mv(Rt,v3(1,0,s*.25f)),.8f,1.35f,1.7f,.35f,0,2,.5f,ph+s,H[L].band);pat(q2,1,.84f,.93f,H[L].trim,0);}}
  star(HT(-2.2f,3.2f,9.9f),4.2f,1.75f,5,1.0f,mm(Rt,euler(-.10f,-.22f,.10f)),H[L].star);gem(HT(-2.4f,3.2f,11.0f),v3(1.2f,1.2f,.9f),Rt,H[L].gem);
  ball(HT(-9.6f+hs*3,18.2f+cl_.y*.2f,-9.0f+cl_.z*.35f),1.7f,H[L].star);
  if(L){/* crescent hair ornament and ribbon */q=torus(HT(-7.6f,3.4f,6.2f),2.6f,.95f,mm(Rt,rotx(PI/2)),H[L].star);cut(q,v3(1,.0f,.2f),1.2f);for(int s=-1;s<=1;s+=2)sheet(HT(-7.8f,2.0f,7.2f),HT(-8.0f+s*2,-1.5f,8.4f),HT(-8.2f+s*3+hs,-6.0f,8.0f),mv(Rt,v3(1,0,.3f)),.7f,1.3f,1.5f,.35f,0,0,0,0,H[L].scarf);}
  /* staff */
  V w=r->wr[1],d=nrm(o->wdir);M S=alongY(d,mv(Rc,v3(0,0,1)));
  #define ST(x,y,z) add(w,mv(S,v3(x,y,z)))
  cap(ST(0,-36,0),ST(0,24,0),1.15f,1.25f,H[L].staff);for(int i=0;i<3;i++)torus(ST(0,-7+i*1.7f,0),1.5f,.55f,S,H[L].leather);torus(ST(0,-34,0),1.4f,.8f,S,H[L].star);gem(ST(0,-37.5f,0),v3(1.4f,2.4f,1.4f),S,H[L].gem);
  torus(ST(0,13,0),1.6f,.7f,S,H[L].star);gem(ST(0,23.6f,0),v3(2.6f,2.2f,2.6f),S,H[L].star);
  if(!L){q=torus(ST(0,31.5f,0),6.6f,1.05f,mm(S,rotx(PI/2)),H[L].star);cut(q,v3(0,0,-1),4.4f);for(int s=-1;s<=1;s+=2){gem(ST(s*4.9f,36.2f,0),v3(1.2f,2.9f,1.2f),mm(S,rotz(-s*.35f)),H[L].star);gem(ST(s*7.4f,31.0f,0),v3(2.2f,1.1f,1.1f),S,H[L].star);}
    star(ST(0,31.6f,0),4.7f,2.0f,4,1.5f,S,H[L].glow);gem(ST(0,31.6f,0),v3(2.1f,2.9f,2.1f),S,H[L].white);}
  else{q=torus(ST(0,31.0f,0),6.2f,1.5f,mm(S,rotx(PI/2)),H[L].star);cut(q,v3(.75f,0,-.65f),2.2f);star(ST(1.2f,31.4f,0),4.2f,1.8f,5,1.4f,S,H[L].glow);gem(ST(1.2f,31.4f,0),v3(1.7f,2.3f,1.9f),S,H[L].white);for(int s=-1;s<=1;s+=2)sheet(ST(0,23,1),add(ST(s*2.5f,17,2),mul(cl_,.2f)),add(ST(s*4,9,1.5f),mul(cl_,.6f)),mv(S,v3(1,0,0)),.8f,1.4f,1.6f,.35f,0,2,.3f,ph,H[L].scarf);}
  handp(w,v3(0,0,.2f),1.05f,H[L].skin);tipOut=ST(0,32,0);
}
