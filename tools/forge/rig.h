/* Humanoid rig: joints from a pose, two-bone IK, shared body-part builders and motion clips. */
typedef struct { float leg,torso,shW,hipW,ua,fa,hr,neckL,bulk; } Body;
typedef struct { V pel; float lean,twist,roll,hy,hp,hr; V hand[2],pole[2]; V foot[2]; float fp[2]; V wdir,wflat; V cloth; float phase,eyes,mouth,glow,fall,puff; int back; } Pose;
typedef struct { V pel,chest,neck,head; M Rp,Rc,Rh; V sh[2],el[2],wr[2],hp[2],kn[2],an[2]; float fp[2]; V tip; float s; } Rig;
static V tipOut;                       /* exported anchor: staff tip / weapon tip in model space */
static Body BODY={33,23,8.6f,4.3f,11.5f,11,10.6f,4.6f,1};
static V ik(V s,V*t,float a,float b,V pole){V d=sub(*t,s);float L=len(d);float mx=(a+b)*.995f;if(L>mx){d=mul(d,mx/L);*t=add(s,d);L=mx;}if(L<fabsf(a-b)+.5f)L=fabsf(a-b)+.5f;V n=nrm(d);float x=(a*a-b*b+L*L)/(2*L);float h=sqrtf(fmaxf(a*a-x*x,0));V pp=nrm(sub(pole,mul(n,dot(pole,n))));return add(add(s,mul(n,x)),mul(pp,h));}
static void pose0(Pose*o){memset(o,0,sizeof*o);o->hand[0]=v3(-6.5f,-20,3);o->hand[1]=v3(12.6f,-15,8);o->pole[0]=v3(-.9f,-.2f,-.8f);o->pole[1]=v3(.9f,-.3f,-.7f);o->wdir=nrm(v3(.10f,1,.05f));o->wflat=v3(0,0,1);}
static void rigBuild(const Body*b,const Pose*o,Rig*r){
  r->s=b->bulk;{V pl=o->pel;if(pl.y<0)pl.y*=fminf(1.12f,b->leg/33.f);r->pel=add(v3(0,b->leg+3,0),pl);}r->Rp=euler(o->lean*.25f,o->twist*-.35f,0);r->Rc=euler(o->lean,o->twist,o->roll);
  r->chest=add(r->pel,mv(r->Rc,v3(0,b->torso*.62f,0)));r->neck=add(r->pel,mv(r->Rc,v3(0,b->torso,0)));
  r->Rh=mm(euler(o->lean*.35f,o->twist*.3f,o->roll*.4f),euler(o->hp,o->hy,o->hr));r->head=add(r->neck,add(mv(r->Rc,v3(0,b->neckL,.4f)),mv(r->Rh,v3(0,b->hr*.62f,.6f))));
  for(int i=0;i<2;i++){float s=i?1:-1;r->sh[i]=add(r->pel,mv(r->Rc,v3(s*b->shW,b->torso*.90f,-.3f)));V h=add(r->neck,mv(r->Rc,o->hand[i]));r->el[i]=ik(r->sh[i],&h,b->ua,b->fa,mv(r->Rc,o->pole[i]));r->wr[i]=h;
    r->hp[i]=add(r->pel,mv(r->Rp,v3(s*b->hipW,-1.5f,0)));V a=add(v3(s*(b->hipW+.9f),3.6f,0),o->foot[i]);r->kn[i]=ik(r->hp[i],&a,b->leg*.5f,b->leg*.52f,v3(s*.18f,0,1));r->an[i]=a;r->fp[i]=o->fp[i];}
}
static M headM(const Rig*r){return r->Rh;}
/* ---- shared parts ---- */
static void boot(const Rig*r,int i,float w,int upper,int sole,int trim){V a=r->an[i],k=r->kn[i];V d=nrm(sub(k,a));float s=i?1:-1;M R=mm(roty(s*.22f),rotx(r->fp[i]));
  group(1.6f);cap(add(a,mul(d,9)),add(a,mul(d,-.5f)),w*1.02f,w*.86f,upper);ell(add(a,mv(R,v3(0,-1.1f,2.6f))),v3(w*.92f,w*.78f,w*1.65f),R,upper);nogroup();
  box(add(a,mv(R,v3(0,-3.0f,2.4f))),v3(w*.95f,.75f,w*1.75f),R,.6f,sole);torus(add(a,mul(d,9.2f)),w*1.02f,.8f,alongY(d,v3(0,0,1)),trim);}
static void handp(V w,V dir,float s,int m){V d=nrm(dir);group(1.2f);ball(w,2.25f*s,m);ball(add(w,mul(d,1.5f*s)),1.85f*s,m);nogroup();}
static float K(float t,int n,const float*k){t=sat(t)*(n-1);int i=(int)t;if(i>n-2)i=n-2;return mixf(k[i],k[i+1],ease(t-i));}
/* clip ids */
enum { C_IDLE,C_WALK,C_CHANT,C_CAST,C_DASH,C_HURT,C_FALL,C_ATK,C_RUN };
enum { S_STAFF,S_OVER,S_SWEEP,S_THRUST,S_CLAW,S_SPELL };
static V vk(float t,int n,const V*k){t=sat(t)*(n-1);int i=(int)t;if(i>n-2)i=n-2;return lerp3(k[i],k[i+1],ease(t-i));}
static void humanPose(int clip,float t,int style,float amp,Pose*o){
  pose0(o);float a=t*TAU;
  if(clip==C_IDLE){float b=sinf(a);o->pel=v3(0,-.7f-.7f*b*amp,0);o->lean=.02f+.012f*b;o->hp=.02f-.02f*b;o->hy=.05f*sinf(a+.6f);o->cloth=v3(1.1f*sinf(a+.9f),0,.8f*cosf(a+.4f));o->phase=.35f*sinf(a);for(int i=0;i<2;i++)o->hand[i].y+=-.6f*b;o->foot[0].z=-1.2f;o->foot[1].z=1.4f;o->eyes=0;o->wdir=nrm(v3(.10f+.012f*b,1,.05f));}
  if(clip==C_WALK||clip==C_RUN){float run=clip==C_RUN?1.35f:1;float st=9.6f*run,lf=5.4f*run;for(int i=0;i<2;i++){float p=a+(i?0:PI);float c=cosf(p),s=sinf(p);o->foot[i]=v3((i?-1:1)*.9f,fmaxf(0,s)*lf,c*st);o->fp[i]=s>0?.75f*sinf(p*1.f+.9f)*run*.7f:(c>.6f?-.35f:0);o->hand[i].z+=(i?-2.4f:-6.8f)*c*run;o->hand[i].y+=fabsf(c)*1.6f;o->hand[i].x+=0;}
    o->pel=v3(-.7f*sinf(a),-1.6f+1.5f*cosf(2*a+.5f)*run,1.2f*run);o->lean=.13f*run;o->twist=.20f*cosf(a);o->hy=-.12f*cosf(a);o->hp=-.05f*run;o->roll=.035f*sinf(a);o->cloth=v3(1.5f*sinf(a),0,-5.8f*run+1.6f*sinf(2*a));o->phase=a*.5f*0+.8f*sinf(a);o->wdir=nrm(v3(.12f,1,.22f+.06f*cosf(a)));}
  if(clip==C_DASH){static const float ln[4]={.5f,.72f,.62f,.3f};o->lean=K(t,4,ln);o->pel=v3(0,-6.5f+t*2,5);o->foot[0]=v3(0,5.5f,-17+t*4);o->foot[1]=v3(0,.5f+2*t,12-t*3);o->fp[0]=1.0f;o->fp[1]=-.25f;o->hand[0]=v3(-9,-11,-9);o->hand[1]=v3(11,-13,3);o->cloth=v3(0,4,-15+t*3);o->hp=-.42f;o->wdir=nrm(v3(.18f,.62f,-.80f));o->phase=t*2;}
  if(clip==C_HURT){static const float k[4]={.6f,1,.7f,.15f};float q=K(t,4,k);o->lean=-.30f*q;o->pel=v3(0,-2.6f*q,-3.2f*q);o->hp=.24f*q;o->hr=.16f*q;o->roll=.10f*q;o->hand[0]=v3(-11,-9,8);o->hand[1]=v3(12,-10,7);o->foot[0]=v3(-1.6f*q,0,-5*q);o->foot[1]=v3(1.8f*q,1.6f*q,4*q);o->cloth=v3(-1.6f*q,0,6*q);o->eyes=4;o->mouth=q;o->wdir=nrm(v3(.45f,1,.1f));}
  if(clip==C_CHANT){float b=sinf(a);o->pel=v3(0,-1.6f-.6f*b,0);o->lean=.06f;o->twist=-.12f;o->foot[0]=v3(-1.6f,0,-3);o->foot[1]=v3(1.4f,0,3.4f);o->hand[1]=v3(8.6f,-3.5f+.7f*b,12.5f);o->hand[0]=v3(-5.6f,-4.4f-.7f*b,13);o->pole[0]=v3(-1,-.6f,-.2f);o->pole[1]=v3(1,-.7f,-.2f);o->hp=.10f;o->eyes=1;o->cloth=v3(2.2f*sinf(a+.8f),1.6f+1.1f*sinf(a),2.4f*cosf(a));o->phase=1.2f*sinf(a);o->glow=.6f+.25f*b;o->wdir=nrm(v3(.05f,1,.10f));o->puff=1.3f;}
  if(clip==C_CAST){ /* 0-.28 coil, .28-.5 release, rest settle */
    static const float ln[7]={.02f,-.10f,-.16f,.22f,.26f,.14f,.04f},tw[7]={0,.24f,.36f,-.30f,-.34f,-.16f,0},py[7]={-1,-3,-3.4f,-1,-1.2f,-1,-1};
    V h1[7]={{9.5f,-13,9},{12,-3,-2},{11,3,-6},{6,-1,21},{5.5f,-3,22},{7.5f,-9,16},{9.5f,-15,9}},h0[7]={{-6.5f,-19,4},{-3,-7,12},{-3,-5,13},{-10,-8,1},{-11,-9,-1},{-9,-14,0},{-6.5f,-20,3}},wd[7]={{.1f,1,.05f},{.2f,1,-.3f},{.2f,1,-.5f},{.02f,.62f,.85f},{0,.5f,.95f},{.05f,.85f,.55f},{.1f,1,.05f}};
    o->lean=K(t,7,ln);o->twist=K(t,7,tw);o->pel=v3(0,K(t,7,py),t<.45f?-1.5f:1.8f);o->hand[1]=vk(t,7,h1);o->hand[0]=vk(t,7,h0);o->wdir=nrm(vk(t,7,wd));o->pole[1]=v3(1,-.4f,-.5f);o->foot[0]=v3(-1.5f,0,-4.5f);o->foot[1]=v3(1.2f,0,t>.35f?6.f:2.5f);o->hy=-o->twist*.6f;o->cloth=t<.4f?v3(0,.5f,3):v3(0,1,-7*(1-t));o->phase=t*3;o->glow=t<.35f?t*2.4f:fmaxf(0,1.1f-(t-.4f)*2);o->mouth=t>.28f&&t<.75f?.7f:0;}
  if(clip==C_FALL){static const float f_[6]={0,.18f,.45f,.72f,.93f,1};float q=K(t,6,f_);o->fall=q;o->pel=v3(0,-27*q*q-3*q*(1-q)*4*.3f,-3.5f*q);o->lean=mixf(-.18f,.55f,q);o->hp=.35f*q;o->hr=.30f*q;o->roll=.22f*q;o->foot[0]=v3(-3*q,0,-10*q);o->foot[1]=v3(4*q,0,9*q);o->fp[0]=1.2f*q;o->fp[1]=-.6f*q;o->hand[0]=v3(-9,-16-3*q,8+4*q);o->hand[1]=v3(11,-15-4*q,7);o->eyes=q>.3f?1:4;o->cloth=v3(3*q,7*q,2*q);o->wdir=nrm(v3(.2f+1.6f*q,1.02f-.86f*q,.1f+.3f*q));}
  if(clip==C_ATK){ /* 0-.42 windup & hold, .42-.62 strike, .62-1 recover */
    float w=ease(cl(t/.36f,0,1)),s=ease(cl((t-.42f)/.16f,0,1)),r=ease(cl((t-.68f)/.32f,0,1));
    V i1=o->hand[1],i0=o->hand[0],id=o->wdir,c1,c0,cd,e1,e0,ed;float cl_=0,el_=0,ct=0,et=0;
    switch(style){
    case S_OVER:c1=v3(9,11,-7);c0=v3(-4,8,2);cd=nrm(v3(.05f,.55f,-1));e1=v3(5,-15,17);e0=v3(-3,-14,14);ed=nrm(v3(0,-.35f,1));cl_=-.30f;el_=.55f;ct=.12f;et=-.1f;break;
    case S_SWEEP:c1=v3(13,-3,-11);c0=v3(-6,-10,9);cd=nrm(v3(1,.45f,-.8f));e1=v3(-7,-9,17);e0=v3(-9,-12,-4);ed=nrm(v3(-1,.12f,.65f));cl_=-.06f;el_=.26f;ct=.62f;et=-.62f;break;
    case S_THRUST:c1=v3(11,-9,-9);c0=v3(-7,-9,10);cd=nrm(v3(-.05f,.12f,1));e1=v3(4,-6,22);e0=v3(-9,-12,-5);ed=nrm(v3(-.05f,.04f,1));cl_=-.10f;el_=.40f;ct=.46f;et=-.42f;break;
    case S_CLAW:c1=v3(14,5,-4);c0=v3(-14,3,-4);cd=nrm(v3(.6f,.8f,-.2f));e1=v3(3,-13,20);e0=v3(-4,-11,18);ed=nrm(v3(-.3f,-.3f,1));cl_=-.26f;el_=.50f;break;
    default:c1=v3(12,6,2);c0=v3(-11,4,5);cd=nrm(v3(.18f,1,-.28f));e1=v3(7,-2,20);e0=v3(-8,-4,17);ed=nrm(v3(.02f,.55f,.9f));cl_=-.16f;el_=.24f;ct=.15f;et=-.2f;break;}
    #define MIX3(I,C,E) lerp3(lerp3(lerp3(I,C,w),E,s),I,r)
    o->hand[1]=MIX3(i1,c1,e1);o->hand[0]=MIX3(i0,c0,e0);o->wdir=nrm(MIX3(id,cd,ed));o->lean=mixf(mixf(.02f+(cl_)*w,el_,s),.03f,r);o->twist=mixf(mixf(ct*w,et,s),0,r);
    o->pel=v3(0,mixf(mixf(-1-2.6f*w,-5.5f,s),-1,r),mixf(mixf(-3.2f*w,5.2f,s),0,r));o->foot[0]=v3(-1.8f*w,0,mixf(mixf(-4*w,-8,s),-1.2f,r));o->foot[1]=v3(1.6f*w,s>0&&s<1?3:0,mixf(mixf(2*w,11,s),1.4f,r));o->fp[0]=s*(1-r)*.6f;
    o->hy=-o->twist*.7f;o->hp=mixf(mixf(-.06f*w,.12f,s),0,r);o->cloth=lerp3(lerp3(v3(0,.5f,3.5f*w),v3(0,2.5f,-9),s),v3(0,0,0),r);o->phase=t*2.5f;o->glow=mixf(w,1.1f,s)*(1-r);o->mouth=s*(1-r);o->pole[1]=v3(1,-.35f,-.6f);}
}
