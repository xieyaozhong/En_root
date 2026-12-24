/* The eight roots: half-length figures seen only on the offer screen. Built from the same costume parts as everyone else. */
typedef struct { int sk,hair,hair2,iris,brow,a,b,c,trim,gemc,lit,blush,white; } PM;
static void pmat(PM*m,uint32_t sk,uint32_t hair,uint32_t hair2,uint32_t iris,uint32_t brow,uint32_t a,uint32_t b,uint32_t c,uint32_t trim,uint32_t gemc,uint32_t lit,uint32_t blush){m->sk=skin(sk);m->hair=hairm(hair);m->hair2=hairm(hair2);m->iris=cloth(iris);m->brow=cloth(brow);m->a=cloth(a);m->b=cloth(b);m->c=cloth(c);m->trim=metal(trim);m->gemc=gemm(gemc,.75f);m->lit=glow(lit,1);m->blush=skin(blush);}
/* chest, sleeves, collar and head shared by all of them */
static Face* pbody(Rig*r,const Pose*o,PM*m,float chest,float R,int sleeve){
  g_torso(r,chest,chest*.70f,m->a,22);group(2.2f);Prim*q=ell(CH(0,16,-.5f),v3(chest*1.10f,8.8f,chest*.80f),r->Rc,m->b);cut(q,v3(0,0,1),chest*.52f);nogroup();
  q=g_robe(r,o,8,8,chest*1.02f,chest*1.9f,.86f,7,1.2f,.5f,m->b,1.6f);hem(q,.86f,.94f,m->trim,0,0,0);torus(PE(0,6.6f,0),chest*.96f,1.5f,r->Rp,m->c);P[np-1].p[2]=.4f;gem(PE(0,6.6f,chest*.92f),v3(2.0f,2.0f,1.0f),r->Rp,m->gemc);
  for(int s=-1;s<=1;s+=2)bez(CH(s*2.2f,22.4f,chest*.62f),CH(s*3.4f,16,chest*.86f),CH(s*1.6f,7.5f,chest*.80f),.75f,.75f,m->trim);
  for(int i=0;i<2;i++)g_sleeve(r,o,i,3.7f,sleeve?7.2f:5.2f,sleeve?3.0f:1.4f,m->b,m->c,m->trim,m->sk);
  cap(CH(0,22,0),r->head,2.9f,2.7f,m->sk);Face*f=g_face(0,r,R,m->iris,m->brow,o);f->blush=m->blush;f->eh=.285f;g_head(r,R,m->sk,0);return f;}
static void skull(Rig*r,PM*m,float R){group(1.7f);Prim*q=ell(HD(0,1.4f,-1.7f),v3(R*1.09f,R*1.05f,R*1.02f),r->Rh,m->hair);pat(q,6,3.2f,.7f,0,0);cut(q,v3(0,-.42f,1),R*.48f);nogroup();}
static void pignis(const Pose*o){static PM m;ONCE(pmat(&m,0xd9966a,0xf0592e,0xffb347,0xd8401e,0x9a3420,0xf2e3cc,0xb2332e,0x6d1f2b,0xf0bd5a,0xff9a3c,0xffd27a,0xe07a55);)Body b={31,23,9.4f,4.6f,12,11,10.4f,4,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,8.6f,9.6f,0);f->browTilt=-.55f;f->mouthW=.17f;f->eh=.25f;skull(r,&m,9.6f);
  /* hair burns upward */
  group(1.3f);for(int i=0;i<9;i++){float a=(i-4)*.36f,h=16+7*cosf(a*1.3f)+(i%2)*3.5f;HAIRM(i%3==1?m.hair2:m.hair,sinf(a)*8.6f,4.6f+3*cosf(a),-1.5f,sinf(a)*13.5f+(i%2?2:-2),8+h*.45f,-2.5f,sinf(a)*(i%2?10:15.5f),6+h,-3.6f,4.4f,.5f);}
  HAIRM(m.hair,-1.0f,6,6.5f,-3.6f,6.4f,11.2f,-6.8f,1.8f,9.6f,2.6f,.5f);HAIRM(m.hair2,1.4f,6,6.8f,2.2f,8.4f,11.4f,.4f,3.4f,11.2f,2.2f,.5f);HAIRM(m.hair,3.0f,5.4f,6.6f,6.2f,6.4f,10.4f,8.0f,1.8f,8.4f,2.6f,.5f);for(int s=-1;s<=1;s+=2){HAIRM(m.hair,s*8.6f,2,2,s*11.4f,-3,4.2f,s*9.4f,-10,5.6f,2.8f,.6f);HAIRM(m.hair2,s*9.4f,1,-1,s*13.4f,-6,1,s*11.6f,-15,2.0f,3.0f,.6f);}nogroup();
  /* laurel of flames, bare shoulders with bronze plates */
  {V c=HD(0,5.6f,-.6f);torus(c,9.9f,1.0f,mm(r->Rh,rotx(-.16f)),m.trim);for(int i=-3;i<=3;i++){float a=i*.40f;V p=add(c,mv(r->Rh,v3(sinf(a)*10.1f,1.8f-.2f*i*i*.2f,cosf(a)*10.1f)));gem(p,v3(1.3f,i%2?2.4f:3.6f,1.0f),mm(r->Rh,roty(a)),i%2?m.trim:m.gemc);}}
  g_mantle(r,o,22,10,6.4f,13.0f,m.c,m.trim,.55f);for(int i=0;i<2;i++)g_pauldron(r,i,6.0f,m.trim,m.gemc,2);star(CH(0,19.5f,8.2f),3.0f,1.3f,8,.7f,r->Rc,m.trim);gem(CH(0,19.5f,8.9f),v3(1.4f,1.8f,.9f),r->Rc,m.gemc);
  {V w=add(r->wr[1],v3(0,6,3));group(2);ell(w,v3(3.6f,4.4f,3.2f),ident(),M_fire);bez(w,add(w,v3(2,7,0)),add(w,v3(-1.0f,13.5f,0)),3.4f,.4f,m.gemc);bez(w,add(w,v3(-3,5,1)),add(w,v3(-3.6f,9.5f,1)),2.6f,.3f,M_fire);nogroup();ball(add(w,v3(0,.4f,2.0f)),1.9f,M_white);}
}
static void punda(const Pose*o){static PM m;static int pearl,fin;ONCE(pmat(&m,0xe4eef4,0x2f8fc4,0x7fdcec,0x1f7fa8,0x2f6f94,0xe9f7f8,0x2a6fae,0x1d4a80,0xbfe6ee,0x7cecff,0xc9fbff,0xb8c8ee);pearl=skin(0xf7f2f7);fin=cloth(0x5fc8dc);)Body b={31,23,8.4f,4.4f,12,11,10.4f,4,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,7.8f,9.6f,1);f->browTilt=.28f;skull(r,&m,9.6f);
  group(1.3f);HAIRM(m.hair,-1.2f,5.2f,6.8f,-4.2f,5.4f,11.2f,-8.4f,-1.8f,8.2f,2.8f,.6f);HAIRM(m.hair2,.6f,5.4f,7.0f,3.6f,5.8f,11.2f,8.2f,-1.2f,8.4f,2.7f,.6f);for(int s=-1;s<=1;s+=2)for(int k=0;k<3;k++){float w=s*(9.0f+k*2.0f);HAIRM(k==1?m.hair2:m.hair,s*8.6f,3-k,1.5f-k*2.2f,w+s*4.4f,-8-k*2,4.2f-k*3,w-s*1.5f,-19-k*3,3.6f-k*3,3.2f,2.2f);HAIRM(k==1?m.hair2:m.hair,w/9*8.0f-s*1.5f,-18-k*3,3.6f-k*3,w+s*5,-26-k*2,5-k*3,w+s*1.0f,-34-k*2,4-k*3,2.4f,.5f);}
  for(int i=0;i<4;i++){float x=(i-1.5f)*5.4f;HAIRM(i%2?m.hair2:m.hair,x,3,-8,x*1.6f,-12,-12,x*1.5f,-30,-9,4.4f,1.6f);}nogroup();
  for(int s=-1;s<=1;s+=2)for(int k=0;k<3;k++){V e=HD(s*9.6f,-.6f-k*1.3f,-.6f);blade(e,add(e,mv(r->Rh,v3(s*(7.5f-k*1.4f),4.2f-k*3.2f,-2.6f))),mv(r->Rh,v3(0,.3f,1)),1.9f,.55f,.6f,fin);}
  {V c=HD(0,6.4f,-.4f);torus(c,9.4f,.85f,mm(r->Rh,rotx(-.18f)),m.trim);for(int i=-4;i<=4;i++){float a=i*.34f;V p=add(c,mv(r->Rh,v3(sinf(a)*9.6f,1.6f+(i%2?0:1.8f),cosf(a)*9.6f)));ball(p,i%2?1.15f:1.6f,pearl);if(!(i%2))cap(p,add(p,v3(0,3.6f-abs(i)*.4f,0)),.5f,.3f,m.trim);}gem(add(c,mv(r->Rh,v3(0,1.2f,10.4f))),v3(2.0f,2.6f,1.1f),r->Rh,m.gemc);}
  for(int k=0;k<2;k++){Prim*q=skirt(CH(0,23-k*2,0),CH(0,19-k*3,.3f),CH(0,14.5f-k*4.5f,.4f),5.2f+k,4.6f,11.8f+k*1.8f,9.6f+k,.5f,9,1.5f,o->phase+k,0,.3f,k?m.c:fin);hem(q,.84f,1.0f,m.trim,0,0,0);}for(int i=-2;i<=2;i++)ball(CH(i*2.6f,17.6f+fabsf(i)*1.2f,9.4f-fabsf(i)*.8f),1.2f,pearl);
  {V w=add(r->wr[1],v3(0,7.5f,3));group(1);ball(w,5.0f,m.gemc);nogroup();ball(add(w,v3(-1.6f,1.8f,3.6f)),1.5f,M_white);for(int i=0;i<2;i++)torus(w,6.8f+i*1.8f,.55f,mm(rotx(.5f+i*.5f),rotz(i*.8f)),m.lit);for(int i=0;i<5;i++){float a=i*1.26f+o->phase;ball(add(w,v3(sinf(a)*9,cosf(a)*8,1)),.9f,m.lit);}}
}
static void plumen(const Pose*o){static PM m;ONCE(pmat(&m,0xfbe0c4,0xf6dc92,0xfff6d2,0xd99a1e,0xc09a4c,0xffffff,0xf5ecd4,0xd9a63c,0xf0c457,0xffe07a,0xfff3b8,0xf3a890);)Body b={31,23,8.8f,4.4f,12,11,10.4f,4,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,8.0f,9.6f,0);f->browTilt=.05f;f->mouthW=.16f;skull(r,&m,9.6f);
  group(1.2f);HAIRM(m.hair,-.6f,5.4f,7,-4.4f,5.8f,11.2f,-7.6f,-1.0f,8.8f,2.7f,.5f);HAIRM(m.hair2,.8f,5.6f,7.2f,1.2f,6.6f,11.6f,-.8f,.8f,10.6f,2.3f,.5f);HAIRM(m.hair,2.2f,5.4f,6.8f,5.8f,5.8f,10.6f,7.4f,-.6f,8.8f,2.6f,.5f);for(int s=-1;s<=1;s+=2){HAIRM(m.hair,s*8.6f,2,2.4f,s*12.0f,-4,4.8f,s*8.0f,-9.6f,7.0f,3.2f,.5f);HAIRM(m.hair2,s*9.2f,2,-1,s*13.6f,-5,.5f,s*10.6f,-11.5f,2.6f,3.4f,.6f);}for(int i=0;i<4;i++){float x=(i-1.5f)*5.2f;HAIRM(m.hair,x,3,-8,x*1.5f,-6,-12,x*1.2f,-12,-8,4.4f,1);}nogroup();
  /* sunburst halo */
  {M S=mm(r->Rh,rotx(PI/2));V c=HD(0,2.5f,-9);torus(c,18.5f,.95f,S,m.trim);torus(c,21.0f,.5f,S,m.lit);for(int i=0;i<16;i++){float a=i*TAU/16;V d=mv(r->Rh,v3(sinf(a),cosf(a),0));blade(add(c,mul(d,19.0f)),add(c,mul(d,i%2?25.0f:31.0f)),mv(r->Rh,v3(0,0,1)),i%2?1.5f:2.3f,.7f,.9f,i%2?m.lit:m.trim);}}
  {V c=HD(0,5.4f,-.4f);torus(c,9.9f,.8f,mm(r->Rh,rotx(-.18f)),m.trim);gem(add(c,mv(r->Rh,v3(0,1.6f,10.2f))),v3(1.7f,3.0f,1.0f),r->Rh,m.gemc);for(int s=-1;s<=1;s+=2)for(int k=0;k<3;k++){float a=s*(.32f+k*.26f);blade(add(c,mv(r->Rh,v3(sinf(a)*10,.6f,cosf(a)*10))),add(c,mv(r->Rh,v3(sinf(a)*11.6f+s*1.5f,4.4f-k*.6f,cosf(a)*10.8f))),mv(r->Rh,v3(sinf(a),0,cosf(a))),1.0f,.5f,.8f,m.trim);}}
  g_mantle(r,o,23,9,5.4f,12.8f,m.b,m.trim,.5f);for(int i=0;i<2;i++)g_pauldron(r,i,6.2f,m.trim,m.lit,3);star(CH(0,18.6f,8.0f),4.2f,1.7f,8,.8f,r->Rc,m.trim);ball(CH(0,18.6f,8.9f),1.5f,m.lit);
  {V w=add(r->wr[1],v3(0,7,3));star(w,7.6f,2.4f,8,1.6f,ident(),m.lit);ball(w,2.6f,M_white);torus(w,9.4f,.5f,rotx(PI/2),m.trim);}
}
static void pumbra(const Pose*o){static PM m;static int fe,fe2,eye,veil;ONCE(pmat(&m,0xcdb9d8,0x2d2444,0x4c3a78,0xb48cff,0x3a2c58,0x3a2d5e,0x2a2046,0x1b1530,0xa89ad0,0xb98cff,0xdcc4ff,0xa884c4);fe=hairm(0x2c2440);fe2=hairm(0x46376e);eye=glow(0xd9b8ff,1);veil=cloth(0x4a3a78);)Body b={32,23,8.8f,4.4f,12,11,10.6f,4,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,8.0f,9.6f,1);f->iris=eye;f->white=m.c;f->browTilt=-.35f;f->eh=.27f;f->ew=.26f;f->mouthW=0;skull(r,&m,9.6f);
  group(1.2f);HAIRM(m.hair,-1.5f,5.2f,6.8f,-5.4f,4.8f,11.0f,-8.2f,-4.4f,8.0f,3.0f,.6f);HAIRM(m.hair2,1.0f,5.2f,6.8f,1.2f,6.0f,11.8f,-1.2f,1.0f,11.4f,2.5f,.5f);HAIRM(m.hair,4.0f,5,6,8.4f,3.4f,9.4f,8.8f,-7,7.0f,3.0f,.6f);for(int s=-1;s<=1;s+=2){HAIRM(m.hair,s*8.8f,1,1.5f,s*12.2f,-11,5.2f,s*9.0f,-27,8.0f,3.4f,.6f);HAIRM(m.hair2,s*9.0f,0,-1.5f,s*13.4f,-12,2.6f,s*12.4f,-30,5.0f,3.0f,.6f);}nogroup();
  g_hood(r,o,1.06f,m.b,m.trim,5,0);
  /* half veil */
  {Prim*q=ell(HD(0,-3.4f,1.2f),v3(9.6f,6.4f,9.8f),r->Rh,veil);cut(q,v3(0,1,0),2.2f);cut(q,v3(0,-.2f,-1),-2.0f);hollow(q,.5f);bez(HD(-9.0f,-1.6f,4.0f),HD(0,-1.0f,15.4f),HD(9.0f,-1.6f,4.0f),.5f,.5f,m.trim);for(int i=-2;i<=2;i++)gem(HD(i*3.0f,-2.6f-fabsf(i)*.2f,10.9f-i*i*.55f),v3(.7f,1.2f,.6f),r->Rh,m.gemc);}
  /* crescent and raven shoulders */
  {M S=mm(r->Rh,rotx(PI/2));Prim*q=torus(HD(0,13.5f,2.0f),6.4f,1.5f,S,m.trim);cut(q,v3(0,0,-1),1.2f);ball(HD(0,14.4f,2.0f),2.0f,m.lit);}
  for(int s=-1;s<=1;s+=2)for(int k=0;k<11;k++){float a=-.9f+k*.24f;V c=CH(s*(8.0f+k*.45f),23-k*.35f,sinf(a)*6);blade(c,add(c,mv(r->Rc,v3(s*(9+k%3*2.2f),-6+((k*5)%4)*1.6f+4,sinf(a)*5))),mv(r->Rc,v3(0,.8f,.6f)),2.3f,.6f,.5f,k%2?fe:fe2);}
  g_mantle(r,o,23.6f,8,5.4f,10.6f,m.c,m.trim,.4f);gem(CH(0,19.6f,7.8f),v3(2.4f,3.2f,1.4f),r->Rc,m.gemc);torus(CH(0,19.6f,7.2f),3.0f,.55f,mm(r->Rc,rotx(PI/2)),m.trim);
  {V w=add(r->wr[1],v3(0,7,3));ball(w,4.4f,m.c);torus(w,6.0f,.9f,rotx(PI/2),m.lit);for(int i=0;i<6;i++){float a=i*TAU/6;bez(w,add(w,v3(sinf(a)*6,cosf(a)*6,2)),add(w,v3(sinf(a+.7f)*9,cosf(a+.7f)*9,1)),1.6f,.3f,m.gemc);}}
}
static void pastra(const Pose*o){static PM m;static int st2;ONCE(pmat(&m,0xfbe2d4,0x35306e,0xf08fc4,0xc4569c,0x544a8c,0xf4ecff,0x3f3a86,0xd873ac,0xf4d07a,0xffa6d6,0xffe6f4,0xf6a4b4);st2=metal(0xffe6a0);)Body b={30,22,8.0f,4.2f,11.5f,10.6f,10.4f,4,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,7.4f,9.8f,1);f->browTilt=.18f;f->eh=.31f;f->mouthW=.17f;f->open=.35f;skull(r,&m,9.8f);
  group(1.2f);HAIRM(m.hair,-2.4f,5.4f,7,-4.6f,5.4f,11.4f,-6.0f,-.8f,10,2.6f,.5f);HAIRM(m.hair2,0,5.6f,7.4f,-.4f,6.2f,12,-1.6f,.2f,11.2f,2.4f,.5f);HAIRM(m.hair,2.4f,5.4f,7,4.2f,5.6f,11.4f,3.8f,-.4f,10.6f,2.5f,.5f);HAIRM(m.hair,5,5,5,8.4f,4.4f,8.4f,8.8f,-2.4f,6.8f,2.6f,.5f);HAIRM(m.hair,-5,5,5,-8.4f,4.4f,8.4f,-9.0f,-2.4f,6.8f,2.6f,.5f);
  for(int s=-1;s<=1;s+=2){for(int k=0;k<3;k++)HAIRM(k==1?m.hair2:m.hair,s*9.6f,6.5f,-3,s*(19+k*1.5f),4-k*4,-2+k*2,s*(17.5f+k*.8f),-20-k*4,1+k*2,3.8f,.6f);}nogroup();for(int s=-1;s<=1;s+=2){star(HD(s*10.6f,7.4f,-1.4f),4.2f,1.8f,5,1.6f,mm(r->Rh,roty(s*.6f)),st2);ball(HD(s*11.2f,7.4f,-.4f),1.2f,m.lit);star(HD(s*10.0f,-5.6f,1.4f),2.0f,.9f,5,.8f,r->Rh,st2);}
  /* a constellation for a circlet */
  {float A[7][2]={{-.95f,1.0f},{-.62f,3.6f},{-.30f,1.8f},{0,4.8f},{.32f,2.2f},{.66f,3.8f},{.98f,1.2f}};V pv=v3(0,0,0);for(int i=0;i<7;i++){V p=HD(sinf(A[i][0])*10.6f,5.4f+A[i][1],cosf(A[i][0])*10.6f-.8f);if(i)cap(pv,p,.34f,.34f,m.trim);pv=p;if(i==3)star(p,2.8f,1.2f,4,.9f,r->Rh,m.lit);else ball(p,.95f,m.lit);}}
  g_mantle(r,o,23.6f,10,4.8f,12.6f,m.b,m.trim,.42f);for(int i=0;i<9;i++){float a=-1.1f+i*.275f;ball(CH(sinf(a)*11.0f,16.4f-((i*3)%4)*1.2f,cosf(a)*8.4f),.7f,m.lit);}group(1.4f);for(int s=-1;s<=1;s+=2)ell(CH(s*3.2f,21.6f,6.6f),v3(3.2f,2.0f,1.4f),mm(r->Rc,rotz(s*.35f)),m.c);nogroup();star(CH(0,21.6f,8.0f),2.6f,1.1f,5,.9f,r->Rc,st2);
  {V w=add(r->wr[1],v3(0,8,3));star(w,6.4f,2.8f,5,2.0f,rotz(.2f),m.lit);ball(w,1.9f,M_white);torus(w,8.4f,.45f,mm(rotx(1.1f),rotz(.4f)),m.trim);for(int i=0;i<4;i++){float a=i*1.57f+.4f;star(add(w,v3(sinf(a)*9.5f,cosf(a)*8.5f,0)),1.5f,.6f,4,.6f,ident(),st2);}}
}
static void ptempus(const Pose*o){static PM m;static int face_,hand,gear;ONCE(pmat(&m,0xeccdb2,0xe9eef4,0xb9c9d6,0x2b8f8a,0xd6dee6,0xdfe9e6,0x25605f,0x163f46,0xd8a955,0x7be0d8,0xc9fff8,0xdca58a);face_=cloth(0xf3ecd8);hand=metal(0x3a3140);gear=metal(0xb98a4c);)Body b={31,23,9.6f,4.8f,12,11,10.4f,4,1.05f};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,8.8f,9.5f,0);f->browTilt=.22f;f->eh=.20f;f->mouthW=0;skull(r,&m,9.5f);
  /* clock behind the head */
  {M S=mm(r->Rh,rotx(PI/2));V c=HD(0,4.0f,-11.5f);cyl(add(c,mv(r->Rh,v3(0,0,-1.0f))),add(c,mv(r->Rh,v3(0,0,.2f))),21,21,.4f,face_);torus(c,21.4f,1.7f,S,m.trim);torus(c,16.8f,.4f,S,gear);for(int i=0;i<12;i++){float a=i*TAU/12;V d=mv(r->Rh,v3(sinf(a),cosf(a),0));cap(add(c,mul(d,i%3?17.8f:16.4f)),add(c,mul(d,19.6f)),i%3?.55f:.95f,i%3?.55f:.95f,hand);}for(int i=0;i<18;i++){float a=i*TAU/18;V d=mv(r->Rh,v3(sinf(a),cosf(a),0));box(add(c,mul(d,24.0f)),v3(1.6f,1.5f,1.0f),mm(r->Rh,rotz(-a)),.4f,gear);}}
  group(1.2f);for(int s=-1;s<=1;s+=2){HAIRM(m.hair,s*3,6.4f,5.5f,s*8.8f,8.6f,6.4f,s*11.8f,1.5f,2.6f,3.0f,.8f);HAIRM(m.hair2,s*8.8f,3,0,s*13.6f,-1,2.0f,s*12.6f,-11,2.8f,3.4f,.7f);HAIRM(m.hair,s*9,2,-3,s*13.8f,-6,-3,s*12.4f,-17,-1,3.4f,.7f);}
  /* moustache, brows and a long parted beard */
  for(int s=-1;s<=1;s+=2){HAIRM(m.hair,s*.6f,-4.4f,9.8f,s*4.6f,-3.8f,10.9f,s*7.8f,-7.6f,8.8f,1.7f,.4f);HAIRM(m.hair,s*2.0f,1.9f,9.5f,s*4.4f,3.0f,9.8f,s*7.0f,1.6f,8.0f,.95f,.4f);}for(int i=-2;i<=2;i++)HAIRM(i%2?m.hair2:m.hair,i*2.6f,-7.0f,7.2f-fabsf(i)*.9f,i*3.0f,-15,10.6f-fabsf(i)*.6f,i*1.1f,-26+fabsf(i)*3.0f,9.4f,3.0f,.5f);nogroup();torus(HD(0,-18.5f,10.0f),2.6f,.8f,r->Rh,m.trim);
  /* monocle */
  {M S=mm(r->Rh,mm(roty(.36f),rotx(PI/2)));V c=HD(3.9f,-1.2f,9.3f);torus(c,2.9f,.45f,S,m.trim);bez(add(c,mv(r->Rh,v3(2.6f,-1.0f,-.2f))),HD(9.6f,-9,8.0f),HD(8.6f,-15,5.0f),.28f,.28f,m.trim);}
  g_mantle(r,o,24,10,6.0f,13.6f,m.c,m.trim,.52f);for(int i=0;i<2;i++){float s=i?1:-1;V c=CH(s*10.2f,19.6f,3.8f);M S=mm(r->Rc,mm(roty(s*.6f),rotx(PI/2)));torus(c,3.6f,.9f,S,gear);for(int k=0;k<9;k++){float a=k*TAU/9;box(add(c,mv(S,v3(sinf(a)*4.7f,0,cosf(a)*4.7f))),v3(.9f,.8f,.9f),mm(S,roty(a)),.2f,gear);}ball(c,1.5f,m.gemc);}
  {V w=add(r->wr[1],v3(0,7.5f,3));for(int s=-1;s<=1;s+=2){cyl(add(w,v3(0,s*7.2f,0)),add(w,v3(0,s*6.0f,0)),4.4f,4.4f,.4f,m.trim);bez(add(w,v3(0,s*6.0f,0)),add(w,v3(0,s*3.4f,0)),w,3.8f,.8f,m.gemc);for(int k=-1;k<=1;k+=2)cap(add(w,v3(k*3.9f,-6.2f,0)),add(w,v3(k*3.9f,6.2f,0)),.5f,.5f,m.trim);}ball(add(w,v3(0,-4.2f,2.4f)),1.3f,m.lit);}
}
static void pterra(const Pose*o){static PM m;static int lf,lf2,stone,ant,pet;ONCE(pmat(&m,0xa56b48,0x4f7d3a,0x86ad4c,0x5c8a2c,0x36562a,0xd9c49a,0x6d4a34,0x4a3226,0xc99c56,0xd8e07a,0xf2ffb0,0xc07850);lf=cloth(0x6fa044);lf2=cloth(0x3f6f3a);stone=leather(0x8d8478);ant=skin(0xdcc6a0);pet=cloth(0xffd6a4);)Body b={32,24,11.4f,5.4f,12.6f,11.4f,10.6f,3.6f,1.1f};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,10.2f,10.0f,0);f->browTilt=.12f;f->mouthW=.17f;f->eh=.24f;skull(r,&m,10.0f);
  group(1.3f);HAIRM(m.hair,-1,5.8f,7.2f,-5,6.4f,11.4f,-9.0f,-.4f,8.6f,3.0f,.6f);HAIRM(m.hair2,1,5.8f,7.2f,4.6f,6.6f,11.6f,8.8f,-.2f,8.8f,3.0f,.6f);nogroup();
  /* two thick braids with leaves */
  for(int s=-1;s<=1;s+=2){for(int k=0;k<8;k++){V c=HD(s*(10.4f+(k%2)*1.5f),-3-k*4.0f,3.4f+k*.45f);Prim*e=ell(c,v3(3.4f-k*.12f,2.9f,3.2f-k*.1f),mm(r->Rh,rotz(s*(k%2?.4f:-.4f))),k%2?m.hair2:m.hair);pat(e,6,2,.8f,0,0);}torus(HD(s*11.0f,-32,6.8f),2.6f,.9f,r->Rh,m.trim);flower(HD(s*12.0f,-3.0f,7.2f),mm(r->Rh,roty(s*.6f)),3.8f,pet,m.trim,6);}
  /* antlers and a stone brow */
  for(int s=-1;s<=1;s+=2){bez(HD(s*5.4f,9.0f,-1),HD(s*13.5f,13,-2),HD(s*13.0f,26,-2),1.9f,.7f,ant);bez(HD(s*10.8f,14.2f,-1.6f),HD(s*17.5f,15,-1),HD(s*19.5f,21.5f,0),1.3f,.4f,ant);bez(HD(s*13.0f,19.0f,-2),HD(s*8.0f,21.0f,-1),HD(s*7.4f,26.0f,0),1.1f,.4f,ant);for(int k=0;k<3;k++){V c=HD(s*(9+k*2.4f),12.5f+k*4,-.6f);leafp(c,add(c,mv(r->Rh,v3(s*(4.6f-k),-1.0f+k*1.5f,3))),mv(r->Rh,v3(0,.5f,1)),1.6f,k%2?lf:lf2,0);}}
  {V c=HD(0,5.6f,-.4f);torus(c,10.3f,1.5f,mm(r->Rh,rotx(-.18f)),stone);gem(add(c,mv(r->Rh,v3(0,1.8f,10.6f))),v3(2.3f,2.9f,1.3f),r->Rh,m.gemc);for(int s=-1;s<=1;s+=2)gem(add(c,mv(r->Rh,v3(s*5.0f,1.2f,9.2f))),v3(1.3f,1.7f,.9f),r->Rh,m.trim);}
  for(int k=1;k>=0;k--)for(int i=0;i<11;i++){float a=i*TAU/11+k*.28f;V d=v3(sinf(a),0,cosf(a)*.8f);V a0=CH(d.x*6.4f,24.0f-k*.6f,d.z*6.4f),b0=CH(d.x*(15.5f+k),13.4f-k*4.0f,d.z*(15.0f+k));leafp(a0,b0,mv(r->Rc,nrm(v3(d.x,.7f,d.z))),4.0f,(i+k)%2?lf:lf2,k?0:lf2);}
  for(int i=0;i<2;i++){float s=i?1:-1;group(1.6f);ell(CH(s*13.0f,22.0f,-.5f),v3(5.6f,4.4f,5.4f),mm(r->Rc,rotz(-s*.4f)),stone);ell(CH(s*15.4f,19.4f,1.5f),v3(3.8f,3.4f,4.0f),mm(r->Rc,rotz(-s*.6f)),stone);nogroup();ell(CH(s*12.6f,25.6f,-.4f),v3(4.6f,1.6f,4.2f),mm(r->Rc,rotz(-s*.3f)),lf);}flower(CH(0,20.6f,9.8f),r->Rc,4.0f,pet,m.trim,7);
  {V w=add(r->wr[1],v3(0,6.5f,3));group(1.4f);ell(w,v3(5.2f,3.6f,4.6f),ident(),stone);nogroup();bez(add(w,v3(0,2,0)),add(w,v3(1.5f,7,0)),add(w,v3(0,11,0)),1.0f,.6f,lf2);for(int s=-1;s<=1;s+=2)leafp(add(w,v3(0,8,0)),add(w,v3(s*6.4f,12.5f,1)),v3(0,.3f,1),2.4f,lf,lf2);ball(add(w,v3(0,12.0f,0)),1.8f,m.lit);}
}
static void pvox(const Pose*o){static PM m;static int horn;ONCE(pmat(&m,0xf4cfae,0x9ed45c,0xe4f79a,0x4f9a34,0x5f8a3a,0xfdf6da,0x3f7f5a,0xf0b84c,0xf0c457,0xb8f7a0,0xe9ffd6,0xf0a080);horn=metal(0xf2c65a);)Body b={29,21,7.8f,4.2f,11.4f,10.6f,10.4f,4.2f,1};Rig R,*r=&R;rigBuild(&b,o,r);
  Face*f=pbody(r,o,&m,7.4f,9.9f,0);f->browTilt=.30f;f->eh=.30f;f->open=.95f;f->mouthW=.19f;skull(r,&m,9.9f);
  group(1.2f);HAIRM(m.hair,-2.6f,5.8f,7,-6.4f,7.8f,10.8f,-9.4f,3.0f,8.0f,2.8f,.5f);HAIRM(m.hair2,-.6f,6,7.4f,-2.6f,8.0f,11.8f,-4.8f,1.8f,10.8f,2.5f,.5f);HAIRM(m.hair,1.6f,6,7.2f,3.0f,8.4f,11.8f,1.2f,2.2f,11.4f,2.5f,.5f);HAIRM(m.hair2,4,5.6f,6.4f,8.2f,7.0f,9.4f,8.6f,.6f,8.0f,2.7f,.5f);for(int s=-1;s<=1;s+=2)HAIRM(m.hair,s*9.0f,2.4f,1.4f,s*12.2f,-2,3.6f,s*10.4f,-7.6f,5.2f,2.8f,.5f);
  /* one swinging ponytail */
  for(int k=0;k<4;k++)HAIRM(k%2?m.hair2:m.hair,3+k*.8f,8,-7,16+k*1.5f,14-k*3,-9+k,20-k*2.0f,-8-k*4,-4+k*1.5f,4.2f,.6f);for(int i=0;i<3;i++)HAIRM(m.hair,-3+i*3.0f,9.4f,1,-5+i*4.6f,15.5f,0,-8+i*6.0f,16+i*1.5f,-2,2.4f,.4f);nogroup();torus(HD(6.6f,8.6f,-7.4f),4.2f,1.3f,mm(r->Rh,rotz(-.9f)),m.c);
  /* lyre horns that curl over the ears */
  for(int s=-1;s<=1;s+=2){cyl(HD(s*9.2f,-.6f,-.4f),HD(s*12.4f,-.6f,-.4f),4.4f,4.0f,.7f,horn);torus(HD(s*12.6f,-.6f,-.4f),3.2f,.7f,mm(r->Rh,rotz(PI/2)),m.gemc);ball(HD(s*12.8f,-.6f,-.4f),1.4f,m.lit);bez(HD(s*11.0f,2.8f,-.6f),HD(s*18.0f,11,-1),HD(s*9.6f,19.5f,-1),1.6f,.7f,horn);ball(HD(s*9.4f,19.8f,-1),1.6f,m.gemc);}bez(HD(-11.0f,2.8f,-1),HD(0,14.8f,-1.6f),HD(11.0f,2.8f,-1),1.3f,1.3f,horn);
  g_mantle(r,o,23.6f,8,4.8f,11.6f,m.b,m.trim,.5f);group(1.6f);torus(CH(0,23.0f,.6f),5.6f,2.4f,mm(r->Rc,rotx(.12f)),m.c);ell(CH(-2.4f,21.0f,6.0f),v3(3.0f,2.6f,1.9f),r->Rc,m.c);nogroup();sheet(CH(-3,20.6f,6.8f),add(CH(-5.0f,14,9),mul(o->cloth,.3f)),add(CH(-6.8f,6.5f,8.4f),mul(o->cloth,.8f)),mv(r->Rc,v3(1,0,.1f)),1.8f,2.8f,3.2f,.5f,.3f,2,.4f,o->phase,m.c);
  {V w=add(r->wr[1],v3(0,8,3));for(int i=0;i<3;i++){Prim*q=torus(w,3.2f+i*2.8f,.75f-.12f*i,rotx(PI/2),i%2?m.trim:m.lit);cut(q,v3(-1,0,0),1.2f+i*1.2f);}ball(w,1.7f,M_white);cap(add(w,v3(-7,-3,0)),add(w,v3(-7,5,0)),.5f,.5f,horn);ell(add(w,v3(-8.3f,-3.4f,0)),v3(1.9f,1.4f,1.2f),rotz(.4f),horn);}
}
