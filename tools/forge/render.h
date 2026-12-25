/* Ray marcher, lighting and the pixel-art resolve pass. */
typedef struct { int w,h; float ax,ay; float yaw,pitch; int env; float ppu; int ss; } Cam;
typedef struct { float ex,ey,ew,eh; int iris,white,lash,brow,mouth,blush; int style; float look; float browTilt; float mouthW; float open; int nose; V c; M R; float r; int beard; } Face;
static Face faces[4];
static M GR; static V GT;             /* extra whole-model transform (falls, floats) */
static V keyDir={-.52f,.70f,.60f}, rimDir={.62f,.42f,-.66f}, fillDir={.55f,.25f,.75f};
static float rimCol[3]={196,232,255}; static float rimAmt=.42f, ambient=.30f, keyAmt=.78f, fillAmt=.16f, ditherAmt=.34f;
static float groundY=-.4f;
typedef struct { float tone,depth; int mat,grp,prim; float rim; uint8_t on,emis; V n,p; } Px;

/* tone/material override by pattern */
static int texture(const Prim*q,V p,V n,int mat,float*tone){
  V l=mtv(q->R,sub(p,q->c));
  switch(q->pat){
  case 1:{ /* HEM: band [a,b] of length parameter becomes alt material c; thin line at d */
    float d2,t=bezT(p,q->a,q->b,q->d,&d2);if(t>q->pp[0]&&t<q->pp[1])mat=(int)q->pp[2];if(q->pp[3]<0&&t>.10f&&t<q->pp[0]-.02f){V e=sub(p,bezP(q->a,q->b,q->d,t));if(e.z<0&&fabsf(fabsf(e.x)+q->pp[3])<.42f)mat=(int)q->pp[2];}if(q->pp[3]>0&&fabsf(t-q->pp[3])<.012f)mat=(int)q->pp[2];
    if(q->pp[4]>0&&t>q->pp[4]&&t<q->pp[0]-.03f){V e=sub(p,bezP(q->a,q->b,q->d,t));float a=atan2f(e.x,e.z)*q->pp[5]/TAU;a-=floorf(a);float tt=(t-q->pp[4])/(q->pp[0]-.03f-q->pp[4]);if(fabsf(a-.5f)*2+fabsf(tt-.5f)*2<.62f)mat=(int)q->pp[2];}
    if(q->pp[6]>0&&mat==q->mat){ /* scattered embroidered stars */ V c=bezP(q->a,q->b,q->d,t);V e=sub(p,c);float u;if(q->type==SHEET){V ax=nrm(bezD(q->a,q->b,q->d,t));V sx=nrm(sub(q->R.x,mul(ax,dot(q->R.x,ax))));u=dot(e,sx);}else{float rr=sqrtf(e.x*e.x+e.z*e.z);u=atan2f(e.x,e.z)*rr;}float v=t*len(sub(q->d,q->a));float cs=q->pp[7]>0?q->pp[7]:6;float gx=u/cs,gy=v/cs;int ix=(int)floorf(gx),iy=(int)floorf(gy);float jx=hash3(ix,iy,1)*.28f+.5f,jy=hash3(ix,iy,2)*.28f+.5f;float dx=fabsf(gx-ix-jx)*cs,dy=fabsf(gy-iy-jy)*cs;float sz=.75f+.55f*hash3(ix,iy,5);if(hash3(ix,iy,7)>-.35f&&(dx+dy<sz*1.25f||(dx<.32f&&dy<sz*2.0f)||(dy<.32f&&dx<sz*2.0f)))mat=(int)q->pp[6];}
    break;}
  case 2:{ /* FACE */
    const Face*f=&faces[(int)q->pp[0]];V h=mtv(f->R,sub(p,f->c));float x=h.x/f->r,y=h.y/f->r,z=h.z/f->r;if(z<.05f)break;
    float bl=fabsf(x);if(f->blush&&fabsf(y-(f->ey-f->eh*1.25f))<.085f&&fabsf(bl-(f->ex+.10f))<.15f)*tone+=.0f,mat=(fabsf(y-(f->ey-f->eh*1.25f))<.06f)?f->blush:mat;
    if(f->nose&&fabsf(x)<.045f&&fabsf(y-(f->ey-f->eh*1.12f))<.045f){*tone-=1.6f;}
    /* mouth */
    if(f->mouth){float my=f->ey-f->eh*2.05f+f->open*.0f;float mx=x;float curve=.10f*(mx*mx)/(f->mouthW*f->mouthW+.001f);if(f->open>.05f){float a=mx/(f->mouthW*.8f),b=(y-my)/(.10f*f->open+.02f);if(a*a+b*b<1)return f->mouth;}else if(fabsf(mx)<f->mouthW&&fabsf(y-my-curve)<.036f)return f->mouth;}
    for(int s=-1;s<=1;s+=2){float u=(x*s-f->ex)/f->ew,v=(y-f->ey)/f->eh; /* u>0 outward */
      /* brow */ float bv=(y-f->ey-f->eh*1.42f)-f->browTilt*u*.12f+u*u*.035f;if(f->brow&&fabsf(u)<1.12f&&fabsf(bv)<.040f)return f->brow;
      if(f->style==1){ /* closed */ float c=v+.10f+ .5f*u*u-.25f;if(fabsf(u)<1.05f&&fabsf(c)<.17f)return f->lash;continue;}
      if(f->style==4){ /* hurt > < */ float c=fabsf(v)*.9f-(.55f+u*.6f);if(fabsf(u)<1&&fabsf(v)<.62f&&fabsf(c)<.26f)return f->lash;continue;}
      if(f->style==2){ /* glowing slit */ float e=u*u+powf(fabsf(v+ (f->browTilt*.35f)*u)*1.35f,2);if(e<1)return f->iris;if(e<1.7f)return f->lash;continue;}
      if(f->style==3){ /* round beads */ float e=u*u+v*v;if(e<1){if((u*s+.35f)*(u*s+.35f)+(v-.38f)*(v-.38f)<.11f)return f->white;return f->iris;}if(e<1.45f)return f->lash;continue;}
      float top=1.f-.42f*u*u-.10f*u, bot=-1.f+.55f*u*u;  /* almond eye */
      if(fabsf(u)<1.1f&&v>top-.30f&&v<top+.16f+(u>.55f?.12f:0))return f->lash;
      if(fabsf(u)<.98f&&v<=top-.30f&&v>bot){float iu=(u*s-f->look*.9f)/.66f,iv=(v+.08f)/.95f;float r=iu*iu+iv*iv;
        if((iu+.38f)*(iu+.38f)/.085f+(iv-.40f)*(iv-.40f)/.10f<1)return f->white;
        if(r<.20f&&iv<.45f){*tone=0.8f;return f->lash;}
        if(r<1){*tone=iv>.25f?2.2f:iv>-.35f?4.2f:6.2f;return f->iris;}
        *tone=v>top-.62f?4.2f:6.4f;return f->white;}
      if(fabsf(u)<.72f&&fabsf(v-bot)<.11f){*tone-=1.2f;}
    }break;}
  case 3:{ /* SCALES: overlapping rows */ float fy=l.y*q->pp[0];int row=(int)floorf(fy);float a=atan2f(l.x,l.z)*q->pp[1]+(row&1)*.5f;a-=floorf(a);float b=fy-row;float r=(a-.5f)*(a-.5f)*3.2f+(1-b)*(1-b);*tone+=(r>1?-1.5f*q->pp[2]:(r<.35f?.6f*q->pp[2]:0));break;}
  case 4:{ /* STRIPE */ float a=l.y*q->pp[0]+q->pp[3];a-=floorf(a);if(a<q->pp[1])mat=(int)q->pp[2];break;}
  case 5:{ /* GRAIN / bark */ V s=v3(l.x*q->pp[0],l.y*q->pp[1],l.z*q->pp[0]);*tone+=fbm(s,3)*q->pp[2];break;}
  case 6:{ /* HAIR strands along bezier or ellipsoid meridians */ float a;if(q->type==BEZ||q->type==CAP){V ax=nrm(q->type==BEZ?sub(q->d,q->a):sub(q->b,q->a));V e=sub(p,q->a);V r=sub(e,mul(ax,dot(e,ax)));a=atan2f(r.x,r.z)*q->pp[0];}else a=atan2f(l.x,l.z)*q->pp[0]+l.y*.05f;*tone+=sinf(a*3+sinf(a*1.7f)*1.4f)*q->pp[1];break;}
  case 7:{ /* SPOTS */ V u=mul(nrm(l),q->pp[0]);int ix=(int)floorf(u.x),iy=(int)floorf(u.y),iz=(int)floorf(u.z);float best=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int X=ix+a,Y=iy+b,Z=iz+c;V o=v3(X+.5f+.38f*hash3(X,Y,Z),Y+.5f+.38f*hash3(X+7,Y,Z),Z+.5f+.38f*hash3(X,Y+7,Z));float d=len(sub(u,o));if(hash3(X+3,Y+5,Z)>-.25f&&d<best)best=d;}if(best<q->pp[1]){mat=(int)q->pp[2];}else if(best<q->pp[1]+.09f)*tone-=1.1f;break;}
  case 8:{ /* CHECK trim marks around y axis */ float a=atan2f(l.x,l.z)*q->pp[0]/TAU;a-=floorf(a);if(a<q->pp[1])mat=(int)q->pp[2];break;}
  case 9:{ /* STONE blocks: running bond on xz/xy faces */ float hx=q->pp[0],hy=q->pp[1];float X=fabsf(n.x)>.6f?p.z:p.x,Y=fabsf(n.y)>.6f?p.z:p.y;int row=(int)floorf(Y/hy);X+=(row&1)*hx*.5f+hash1(row*7)*hx*.12f;float a=X/hx-floorf(X/hx),b=Y/hy-floorf(Y/hy);int col=(int)floorf(X/hx);float e=fminf(fminf(a,1-a)*hx,fminf(b,1-b)*hy);if(e<.55f)*tone-=2.3f;else if(b>1-1.6f/hy)*tone+=.8f;*tone+=hash3(col,row,3)*q->pp[2]+fbm(v3(p.x*.3f,p.y*.3f,p.z*.3f),3)*q->pp[3];break;}
  case 10:{ /* two-tone split by local x */ if(l.x*q->pp[0]>q->pp[1])mat=(int)q->pp[2];break;}
  case 11:{ /* radial rings (iris, shield) */ float r=sqrtf(l.x*l.x+(q->pp[3]>0?l.z*l.z:l.y*l.y));float a=r*q->pp[0];a-=floorf(a);if(a<q->pp[1])mat=(int)q->pp[2];break;}
  case 12:{ /* noise patches */ if(fbm(add(mul(p,q->pp[0]),v3(3,7,1)),3)>q->pp[1])mat=(int)q->pp[2];break;}
  case 13:{ /* runes: engraved glowing glyph strokes on local front */ float X=l.x/q->pp[0],Y=l.y/q->pp[0];float a=fabsf(X)+fabsf(Y);if(l.z>0){if((a>.82f&&a<1.f)||(fabsf(X)<.10f&&fabsf(Y)<1.25f&&fabsf(Y)>.3f)||(fabsf(X-Y*.5f)<.1f&&a<.6f))mat=(int)q->pp[1];}break;}
  case 14:{ /* wing veins on a sheet: u,v */ float d2,t=bezT(p,q->a,q->b,q->d,&d2);V c=bezP(q->a,q->b,q->d,t);V ax=nrm(bezD(q->a,q->b,q->d,t));V sx=nrm(sub(q->R.x,mul(ax,dot(q->R.x,ax))));float w=t<.5f?mixf(q->p[0],q->p[1],t*2):mixf(q->p[1],q->p[2],t*2-1);float u=dot(sub(p,c),sx)/(w+.01f);float a=u*q->pp[0]+t*q->pp[1];a-=floorf(a);if(a<.14f||fabsf(fabsf(u)-1)<.08f||t>.955f)mat=(int)q->pp[2];break;}
  case 15:{ /* feather rows on sheet/blade */ float yy=(q->type==BLADE)?l.y/q->p[0]:0;float x=(q->type==BLADE)?l.x/q->p[1]:l.x*.2f;float a=yy*q->pp[0]+fabsf(x)*.8f;a-=floorf(a);if(a<.16f)*tone-=1.6f;if(fabsf(x)<.10f)*tone+=1.2f;break;}
  }
  return mat;}

static List tileL,aoL,allL; static float*smap; static int smW,smH; static V smU,smR,smL; static float smMinU,smMinR,smS=1.25f; static int smCap=0;
static void buildShadow(V Lm){ /* depth map seen from the light, in model space */
  smL=nrm(Lm);smR=nrm(cross(v3(0,1,0.02f),smL));smU=cross(smL,smR);float a0=1e9f,a1=-1e9f,b0=1e9f,b1=-1e9f;
  for(int i=0;i<np;i++){float a=dot(P[i].bc,smR),b=dot(P[i].bc,smU),r=P[i].br;a0=fminf(a0,a-r);a1=fmaxf(a1,a+r);b0=fminf(b0,b-r);b1=fmaxf(b1,b+r);}
  smMinR=a0-2;smMinU=b0-2;smW=(int)((a1-a0+4)*smS)+1;smH=(int)((b1-b0+4)*smS)+1;if(smW*smH>smCap){free(smap);smCap=smW*smH;smap=malloc(sizeof(float)*smCap);}
  int T=8;for(int ty=0;ty<smH;ty+=T)for(int tx=0;tx<smW;tx+=T){float ca=smMinR+(tx+T*.5f)/smS,cb=smMinU+(ty+T*.5f)/smS,hw=T*.5f/smS;tileL.n=0;float tmin=1e9f,tmax=-1e9f;
    for(int i=0;i<np;i++){float a=dot(P[i].bc,smR)-ca,b=dot(P[i].bc,smU)-cb,r=P[i].br+P[i].k+.5f;float dx=fmaxf(fabsf(a)-hw,0),dy=fmaxf(fabsf(b)-hw,0);if(dx*dx+dy*dy<r*r){tileL.id[tileL.n++]=i;float t=-dot(P[i].bc,smL);tmin=fminf(tmin,t-r);tmax=fmaxf(tmax,t+r);}}
    for(int y=ty;y<ty+T&&y<smH;y++)for(int x=tx;x<tx+T&&x<smW;x++){float res=1e9f;if(tileL.n){V o=add(mul(smR,smMinR+(x+.5f)/smS),mul(smU,smMinU+(y+.5f)/smS));float t=tmin;for(int i=0;i<48&&t<tmax;i++){V p=add(o,mul(smL,-t));float d=field(&tileL,p,0);if(d<.12f){res=t;break;}t+=fmaxf(d,.12f);}}smap[y*smW+x]=res;}}}
static float shadowAt(V p){float a=(dot(p,smR)-smMinR)*smS,b=(dot(p,smU)-smMinU)*smS,t=-dot(p,smL);float s=0;int n=0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){int x=(int)(a+i*.9f),y=(int)(b+j*.9f);if(x<0||y<0||x>=smW||y>=smH)continue;n++;if(smap[y*smW+x]<t-1.5f)s+=1;}return n?1-s/n:1;}

static const float bayer[16]={0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5};
static void render(const Cam*cm,uint8_t*out,Px*px){
  float cp=cosf(cm->pitch),sp=sinf(cm->pitch);V f=cm->env?nrm(v3(0,-1,-1)):v3(0,-sp,-cp),u=v3(0,cp,-sp);M W=mm(roty(cm->yaw),GR);V T=mv(roty(cm->yaw),GT);
  V fm=mtv(W,f);V Lk=mtv(W,nrm(keyDir)),Lr=mtv(W,nrm(rimDir)),Lf=mtv(W,nrm(fillDir)),up=mtv(W,v3(0,1,0));buildShadow(Lk);
  int SS=cm->ss,w=cm->w,h=cm->h;float inv=1/cm->ppu;int N=SS*SS;static float*sx_,*sy_,*sd_;static int cap_=0;if(np>cap_){cap_=np+64;sx_=realloc(sx_,cap_*4);sy_=realloc(sy_,cap_*4);sd_=realloc(sd_,cap_*4);}
  for(int i=0;i<np;i++){V c=add(mv(W,P[i].bc),T);sx_[i]=c.x;sy_[i]=cm->env?c.z-c.y:-dot(c,u);sd_[i]=dot(c,f);}
  memset(px,0,sizeof(Px)*w*h);const int TS=8;
  for(int ty=0;ty<h;ty+=TS)for(int tx=0;tx<w;tx+=TS){
    float cx=(tx+TS*.5f-cm->ax)*inv,cy=(ty+TS*.5f-cm->ay)*inv,hw=TS*.5f*inv;tileL.n=0;aoL.n=0;float tmin=1e9f,tmax=-1e9f;float ey=cm->env?1.42f:1;
    for(int i=0;i<np;i++){float r=P[i].br+P[i].k*.5f+.6f;float dx=fmaxf(fabsf(sx_[i]-cx)-hw,0),dy=fmaxf(fabsf(sy_[i]-cy)-hw,0)/ey;float d2=dx*dx+dy*dy;if(d2<r*r){tileL.id[tileL.n++]=i;tmin=fminf(tmin,sd_[i]-r);tmax=fmaxf(tmax,sd_[i]+r);}if(d2<(r+9)*(r+9))aoL.id[aoL.n++]=i;}
    if(!tileL.n)continue;
    for(int y=ty;y<ty+TS&&y<h;y++)for(int x=tx;x<tx+TS&&x<w;x++){Px S[16];int hits=0;
      for(int s=0;s<N;s++){float sx=(x+(s%SS+.5f)/SS-cm->ax)*inv,sy=(y+(s/SS+.5f)/SS-cm->ay)*inv;V o;if(cm->env)o=v3(sx,0,sy);else o=add(v3(sx,0,0),mul(u,-sy));
        /* o is on the plane through the origin perpendicular-ish to f; world->model */
        V om=mtv(GR,sub(mtv(roty(cm->yaw),o),GT));float base=cm->env?dot(o,f):0;float t=tmin-base-1;float te=tmax-base+1;if(!cm->env&&sp>.01f&&groundY>-1e8f){float tg=(o.y-groundY)/sp;if(tg<te)te=tg;}int hit=-1;S[s].on=0;float d=0;
        for(int i=0;i<96&&t<te;i++){V p=add(om,mul(fm,t));d=field(&tileL,p,&hit);if(d<.045f)break;t+=fmaxf(d,.05f);}
        if(d<.09f&&hit>=0&&t<te){V p=add(om,mul(fm,t));const float e=.11f;
          float d1=field(&tileL,add(p,v3(e,-e,-e)),0),d2=field(&tileL,add(p,v3(-e,-e,e)),0),d3=field(&tileL,add(p,v3(-e,e,-e)),0),d4=field(&tileL,add(p,v3(e,e,e)),0);
          V n=nrm(v3(d1-d2-d3+d4,-d1-d2+d3+d4,-d1+d2-d3+d4));const Prim*q=&P[hit];float tadd=0;int mt=texture(q,p,n,q->mat,&tadd);const Mat*m=&mats[mt];
          float ao=0,sc=1;for(int i=0;i<5;i++){float hh=.9f+i*2.0f;float dd=field(&aoL,add(p,mul(n,hh)),0);ao+=fmaxf(hh-dd,0)*sc;sc*=.62f;}ao=cl(1-ao*.16f,0.12f,1);
          float ndl=dot(n,Lk);float sh=ndl>-.2f?shadowAt(add(p,mul(n,.6f))):0;if(m->shf>0){sh=m->shf+(1-m->shf)*sh;ao=.45f+.55f*ao;}float k=sat((ndl+m->wrap)/(1+m->wrap));float fl=sat(dot(n,Lf));float sky=.5f+.5f*dot(n,up);
          V hv=nrm(sub(Lk,fm));float spec=m->spec>0?powf(sat(dot(n,hv)),m->shin)*m->spec*(.25f+.75f*sh):0;
          float L=ambient*(.55f+.75f*sky)*ao+keyAmt*k*(.18f+.82f*sh)*(.55f+.45f*ao)+fillAmt*fl*ao+m->lift;
          float tone=L*6.4f-.35f+spec*3.2f;if(q->pat==2&&(mt!=q->mat))tone=tadd!=0?tadd:4;else tone+=tadd;
          if(m->emis>0)tone=mixf(tone,4.6f+1.8f*sat(dot(n,mul(fm,-1)))*1.0f,sat(m->emis));
          float fres=1-sat(-dot(n,fm));float rim=powf(fres,1.7f)*sat(dot(n,Lr)*1.5f+.1f)*m->rim*(.35f+.65f*ao);
          S[s].on=1;S[s].tone=tone;S[s].mat=mt;S[s].grp=q->grp;S[s].prim=hit;S[s].depth=t+base;S[s].rim=rim;S[s].emis=m->emis>.5f;S[s].n=n;S[s].p=p;hits++;}
      }
      if(hits*2<N)continue; /* majority material, then average its tone */
      int bm=-1,bc=0;for(int s=0;s<N;s++)if(S[s].on){int c=0;for(int r=0;r<N;r++)if(S[r].on&&S[r].mat==S[s].mat)c++;if(c>bc){bc=c;bm=S[s].mat;}}
      Px*o=&px[y*w+x];float tn=0,rm=0,dp=1e9f;for(int s=0;s<N;s++)if(S[s].on&&S[s].mat==bm){tn+=S[s].tone;rm+=S[s].rim;if(S[s].depth<dp){dp=S[s].depth;o->n=S[s].n;o->p=S[s].p;o->grp=S[s].grp;o->prim=S[s].prim;o->emis=S[s].emis;}}
      o->on=1;o->mat=bm;o->tone=tn/bc;o->rim=rm/bc;o->depth=dp;
    }}
  /* resolve */
  memset(out,0,w*h*4);
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){Px*o=&px[y*w+x];uint8_t*c=&out[(y*w+x)*4];static const int nx[4]={1,-1,0,0},ny[4]={0,0,1,-1};
    if(!o->on){int best=-1;float bd=1e9f;int lit=0;for(int i=0;i<4;i++){int X=x+nx[i],Y=y+ny[i];if(X<0||Y<0||X>=w||Y>=h)continue;Px*q=&px[Y*w+X];if(q->on&&q->depth<bd){bd=q->depth;best=q->mat;lit=q->emis;}}
      if(best>=0&&!cm->env){const Mat*m=&mats[best];if(lit){for(int k=0;k<3;k++)c[k]=(uint8_t)(m->c[1][k]);c[3]=255;}else{for(int k=0;k<3;k++)c[k]=m->ink[k];c[3]=255;}}continue;}
    const Mat*m=&mats[o->mat];float edge=0;for(int i=0;i<4;i++){int X=x+nx[i],Y=y+ny[i];if(X<0||Y<0||X>=w||Y>=h)continue;Px*q=&px[Y*w+X];if(q->on){float dd=o->depth-q->depth;if(q->grp!=o->grp||dd>4)edge=fmaxf(edge,dd);}}
    float th=(bayer[(y&3)*4+(x&3)]+.5f)/16.f-.5f;float tn=o->tone;if(edge>1.1f&&!o->emis)tn-=edge>3.6f?9:1.9f;
    int ti=(int)floorf(tn+.5f+th*ditherAmt);int ink=0;if(tn<-3){ink=1;}ti=ti<0?0:ti>TONES-1?TONES-1:ti;
    float r=o->rim;float ra=r>.46f?rimAmt:r>.26f?rimAmt*.5f:0;if(ink)ra=0;
    for(int k=0;k<3;k++){float v=ink?m->ink[k]:m->c[ti][k];v=mixf(v,rimCol[k],ra);c[k]=(uint8_t)cl(v,0,255);}c[3]=255;}
}
