/* forge live — writes one character as triangles plus moving shapes, for dungeon-live.js.
 *
 * Every model is a list of shapes (core.h) whose order never changes while it moves.  Each shape is cut into
 * triangles once, in its own space; what moves is only the shape: where it is, how it is turned, how it bends.
 * The game blends those shapes between key poses, so a model turns and moves at whatever rate the screen can show.
 *
 *   live ID[+] OUT clip:keys:loop …      clip numbers as in rig.h; loop 1 = the last key leads back to the first
 *
 * Surfaces that melt into each other (group(k)) are pressed onto the shared surface in the rest pose, and every
 * corner also keeps how much light reaches it there.  "check" prints how far the triangles are from the real shape. */
#define main forge_main
#include "forge.c"
#undef main
#define NT 12
enum { DY=16, KMAX=140 };
typedef struct { float p[4],n[3],pc[3],ao; int prim; V w,wn; } Vert;
typedef struct { int clip; float t; int n; Prim*P; int*at; V tip; Face f[4]; } Key;
static Key key[KMAX]; static int nk;
static Vert*vt; static int nv,cv; static int*ix; static int ni,ci; static int*rq; static int nr,cr_q;   /* rq: thin edges, seen from both sides */
static Prim U[MAXP]; static int nu,uref[MAXP],uidx[MAXP];
static float (*dyn)[MAXP][DY];           /* dyn[key][shape] */
static M Rf[MAXP]; static int flipz[MAXP];
static float TOL=.17f,CELL=2.1f;   /* how far a flat triangle may stray, and how fine melting surfaces are cut (model units) */
static int SMAX=40;

static float tol=0;   /* things that glow show their outline most */
static int seg(float r){r=fmaxf(r,.05f);float c=1-(tol>0?tol:TOL)/r;int n=c<=-.2f?6:(int)ceilf(PI/acosf(c));return n<6?6:n>SMAX?SMAX:n;}
static int addv(int prim,float x,float y,float z,float w,V n){if(nv>=cv){cv=cv?cv*2:4096;vt=realloc(vt,cv*sizeof(Vert));}Vert*v=&vt[nv];memset(v,0,sizeof*v);v->p[0]=x;v->p[1]=y;v->p[2]=z;v->p[3]=w;v->n[0]=n.x;v->n[1]=n.y;v->n[2]=n.z;v->prim=prim;v->ao=1;return nv++;}
static void tri(int a,int b,int c){if(a==b||b==c||a==c)return;if(ni+3>ci){ci=ci?ci*2:16384;ix=realloc(ix,ci*sizeof(int));}ix[ni++]=a;ix[ni++]=b;ix[ni++]=c;}
static void quad(int a,int b,int c,int d){tri(a,b,c);tri(a,c,d);}
static void edge(int a,int b,int c,int d){if(nr+4>cr_q){cr_q=cr_q?cr_q*2:4096;rq=realloc(rq,cr_q*sizeof(int));}rq[nr++]=a;rq[nr++]=b;rq[nr++]=c;rq[nr++]=d;}

/* ---- shapes in motion ---- */
static void m2q(M m,float*q){float m00=m.x.x,m10=m.x.y,m20=m.x.z,m01=m.y.x,m11=m.y.y,m21=m.y.z,m02=m.z.x,m12=m.z.y,m22=m.z.z,tr=m00+m11+m22,s;
  if(tr>0){s=sqrtf(tr+1)*2;q[3]=.25f*s;q[0]=(m21-m12)/s;q[1]=(m02-m20)/s;q[2]=(m10-m01)/s;}
  else if(m00>m11&&m00>m22){s=sqrtf(1+m00-m11-m22)*2;q[3]=(m21-m12)/s;q[0]=.25f*s;q[1]=(m01+m10)/s;q[2]=(m02+m20)/s;}
  else if(m11>m22){s=sqrtf(1+m11-m00-m22)*2;q[3]=(m02-m20)/s;q[0]=(m01+m10)/s;q[1]=.25f*s;q[2]=(m12+m21)/s;}
  else{s=sqrtf(1+m22-m00-m11)*2;q[3]=(m10-m01)/s;q[0]=(m02+m20)/s;q[1]=(m12+m21)/s;q[2]=.25f*s;}
  float l=sqrtf(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]);for(int i=0;i<4;i++)q[i]/=l;}
static V qrot(const float*q,V v){V u=v3(q[0],q[1],q[2]);V t=add(cross(u,v),mul(v,q[3]));return add(v,mul(cross(u,t),2));}
static M frameFrom(V y,V x){M r;r.y=nrm(y);V p=sub(x,mul(r.y,dot(x,r.y)));if(len(p)<1e-3f){p=fabsf(r.y.y)<.9f?v3(0,1,0):v3(1,0,0);p=sub(p,mul(r.y,dot(p,r.y)));}r.x=nrm(p);r.z=cross(r.x,r.y);return r;}
static int round_(const Prim*q){return q->type==CAP||((q->type==CYL||q->type==TORUS)&&!q->ncut);}
/* the numbers that move; prev = the same shape one key earlier, so that a frame never spins about its own axis */
static void motion(const Prim*q,const float*prev,int flip,float*o){memset(o,0,sizeof(float)*DY);
  switch(q->type){
  case BEZ:{V h;V T=nrm(bezD(q->a,q->b,q->d,.5f));if(prev)h=v3(prev[12],prev[13],prev[14]);else{h=cross(sub(q->b,q->a),sub(q->d,q->b));if(len(h)<.05f*len(sub(q->d,q->a))+1e-4f)h=fabsf(T.z)<.8f?v3(0,0,1):v3(1,0,0);}
    h=sub(h,mul(T,dot(h,T)));h=nrm(h);float v[16]={q->a.x,q->a.y,q->a.z,q->p[0],q->b.x,q->b.y,q->b.z,q->p[1],q->d.x,q->d.y,q->d.z,q->p[2],h.x,h.y,h.z,0};memcpy(o,v,sizeof v);return;}
  case SKIRT:{float v[16]={q->a.x,q->a.y,q->a.z,q->p[0],q->b.x,q->b.y,q->b.z,q->p[1],q->d.x,q->d.y,q->d.z,q->p[2],q->p[3],q->p[6],q->p[7],q->p[9]};memcpy(o,v,sizeof v);return;}
  case SHEET:{float v[16]={q->a.x,q->a.y,q->a.z,q->p[0],q->b.x,q->b.y,q->b.z,q->p[1],q->d.x,q->d.y,q->d.z,q->p[2],q->R.x.x,q->R.x.y,q->R.x.z,q->p[7]};memcpy(o,v,sizeof v);return;}
  }
  V c=q->c,s=q->a;M R=q->R;
  switch(q->type){
  case CAP:{V d=sub(q->b,q->a);float L=len(d);c=q->a;R.y=L>1e-4f?mul(d,1/L):v3(0,1,0);R.x=v3(1,0,0);s=v3(q->p[0],fmaxf(L,.02f),q->p[0]);break;}
  case TORUS:s=v3(q->p[0],q->p[0],q->p[0]);break;
  case CYL:{float r=fmaxf(q->p[1],q->p[2])+q->p[3];s=v3(r,q->p[0],r);break;}
  case BLADE:s=v3(q->p[1],q->p[0],q->p[1]);break;
  case STAR:s=v3(q->p[0],q->p[0],q->p[0]);break;
  case BRIM:s=v3(q->p[0],1,q->p[1]);break;}
  if(round_(q)){V x=R.x;if(prev)x=qrot(prev+4,v3(1,0,0));R=frameFrom(R.y,x);}
  if(flip)R.z=mul(R.z,-1);
  float z[4];m2q(R,z);if(prev&&z[0]*prev[4]+z[1]*prev[5]+z[2]*prev[6]+z[3]*prev[7]<0)for(int i=0;i<4;i++)z[i]=-z[i];
  float v[16]={c.x,c.y,c.z,0,z[0],z[1],z[2],z[3],s.x,s.y,s.z,0,q->type==BRIM?q->p[5]:0,0,0,0};memcpy(o,v,sizeof v);}

/* the same sums as the vertex shader */
static float brimH(const Prim*q,const float*d,float x,float z,float*r_){float r=sqrtf(x*x+z*z),a=atan2f(x*d[8],z*d[10]);*r_=r;return -q->p[2]*r*r+q->p[4]*r*r*sinf(q->p[3]*a+d[12]);}
static V place(const Prim*q,const float*d,const float*p,const float*n,V*N){V A=v3(d[0],d[1],d[2]),B=v3(d[4],d[5],d[6]),D=v3(d[8],d[9],d[10]);
  if(q->type==BEZ){float t=p[3];V C=bezP(A,B,D,t),T=nrm(bezD(A,B,D,t)),X=nrm(cross(T,v3(d[12],d[13],d[14]))),Z=cross(X,T);float r=mixf(d[3],d[7],t)+d[11]*sinf(PI*t);if(N)*N=nrm(add(add(mul(X,n[0]),mul(T,n[1])),mul(Z,n[2])));return add(C,mul(add(add(mul(X,p[0]),mul(T,p[1])),mul(Z,p[2])),r));}
  if(q->type==SKIRT||q->type==SHEET){V o[3];for(int i=0;i<(N?3:1);i++){float u=p[0],t=p[3],du=0,dt=0;if(i==1)du=.03f;if(i==2)dt=t>.5f?-.03f:.03f;t+=dt;V C=bezP(A,B,D,t),ax=nrm(bezD(A,B,D,t));
      if(q->type==SKIRT){float w=d[15]>0?d[15]*(.35f+.65f*t):0,ang=q->p[8]+w+u*(TAU-2*w)+du;V rx=nrm(sub(v3(1,0,0),mul(ax,ax.x))),rz=cross(rx,ax);float r1=mixf(d[3],d[11],t),r2=mixf(d[7],d[12],t),f=d[13]*t*(sinf(q->p[5]*ang+d[14])+.45f*sinf((q->p[5]*2+1)*ang-d[14]*1.7f)),sa=sinf(ang),ca=cosf(ang),R=1/sqrtf(sa*sa/(r1*r1+1e-6f)+ca*ca/(r2*r2+1e-6f))+f+p[1]*q->p[4];o[i]=add(C,sub(mul(rx,R*sa),mul(rz,R*ca)));}
      else{u+=du*(u>0?-1:1);V S=v3(d[12],d[13],d[14]);V sx=nrm(sub(S,mul(ax,dot(S,ax)))),nn=cross(sx,ax);float w=t<.5f?mixf(d[3],d[7],t*2):mixf(d[7],d[11],t*2-1),off=q->p[4]*u*u+q->p[6]*(.25f+.75f*t)*sinf(q->p[5]*u*PI*.5f+d[15]);o[i]=add(C,add(mul(sx,u*w),mul(nn,off+p[1]*q->p[3])));}}
    if(N){V e=sub(o[1],o[0]),f=sub(o[2],o[0]);if(p[3]>.5f)f=mul(f,-1);if(q->type==SHEET&&p[0]>0)e=mul(e,-1);*N=mul(nrm(q->type==SKIRT?cross(f,e):cross(e,f)),p[1]);}return o[0];}
  V s=D;V l=v3(p[0]*s.x,p[1]*s.y,p[2]*s.z),m=v3(n[0]/fmaxf(s.x,1e-3f),n[1]/fmaxf(s.y,1e-3f),n[2]/fmaxf(s.z,1e-3f));
  if(q->type==BRIM){float r,h=brimH(q,d,p[0],p[2],&r),r2,hx=brimH(q,d,p[0]+.03f,p[2],&r2),hz=brimH(q,d,p[0],p[2]+.03f,&r2);l.y=h+p[1]*q->p[6]*(1.15f-.35f*r);m=v3(-(hx-h)/(.03f*s.x)*p[1],p[1],-(hz-h)/(.03f*s.z)*p[1]);}
  if(N)*N=nrm(qrot(d+4,m));return add(A,qrot(d+4,l));}

/* ---- cutting a shape into triangles, in its own space ---- */
/* rings of a profile (radius,height with its slope) round an axis system; space = the shape's stretched space */
static int lathe(int id,V ax,V ex,V ez,int n,const float(*pr)[4],int m,int*first){int base=nv;for(int j=0;j<m;j++)for(int i=0;i<=n;i++){float a=i*TAU/n,sa=sinf(a),ca=cosf(a);V rd=add(mul(ex,sa),mul(ez,ca));V p=add(mul(rd,pr[j][0]),mul(ax,pr[j][1])),nn=add(mul(rd,pr[j][2]),mul(ax,pr[j][3]));addv(id,p.x,p.y,p.z,0,nn);}
  for(int j=0;j+1<m;j++)for(int i=0;i<n;i++){int a=base+j*(n+1)+i,b=a+1,c=b+n+1,d=a+n+1;if(pr[j][0]<1e-5f)tri(a,c,d);else if(pr[j+1][0]<1e-5f)tri(a,b,d);else quad(a,b,c,d);}
  if(first)*first=base;return m;}
static void cutUp(int id,const Prim*q,int fine){tol=mats[q->mat].emis>.4f?.05f:q->type==ELL&&q->a.x<6.5f&&q->a.x>1.4f?.09f:0;if(tol>TOL)tol=TOL;float pr[64][4];int m=0;V X=v3(1,0,0),Y=v3(0,1,0),Z=v3(0,0,1);
  #define PR(r,h,nr,nh) (pr[m][0]=r,pr[m][1]=h,pr[m][2]=nr,pr[m][3]=nh,m++)
  switch(q->type){
  case ELL:{float R=fmaxf(q->a.x,fmaxf(q->a.y,q->a.z));int n=seg(R);if(fine){int f=(int)ceilf(TAU*R/(q->na>0?fminf(1.5f,.8f/q->nf):CELL));if(f>n)n=f>64?64:f;}int h=n/2<4?4:n/2;
    if(!q->ncut){for(int j=0;j<=h;j++){float a=-PI/2+PI*j/h;float c=j==0||j==h?0:cosf(a);PR(c,sinf(a),c,sinf(a));}lathe(id,Y,X,Z,n,pr,m,0);break;}
    /* a slice taken off: turn the grid so that one ring lies on the cut */
    V cn=had(q->cn[0],q->a);float cl_=len(cn),e=cl(q->cd[0]/cl_,-.98f,.98f);V ax=mul(cn,1/cl_);M F=frameFrom(ax,fabsf(ax.y)<.8f?Y:Z);float a1=asinf(e);int hh=(int)ceilf(h*(a1+PI/2)/PI);if(hh<2)hh=2;
    for(int j=0;j<=hh;j++){float a=-PI/2+(a1+PI/2)*j/hh;float c=j==0?0:cosf(a);PR(c,sinf(a),c,sinf(a));}lathe(id,F.y,F.x,F.z,n,pr,m,0);
    V k=nrm(v3(q->cn[0].x*q->a.x,q->cn[0].y*q->a.y,q->cn[0].z*q->a.z));(void)k;float rr=sqrtf(1-e*e);
    if(q->shell>0){/* open bowl: rim and inside */float in=1-2*q->shell/fminf(q->a.x,fminf(q->a.y,q->a.z));float ri=sqrtf(fmaxf(in*in-e*e,.0004f));m=0;PR(rr,e,0,1);PR(ri,e,0,1);lathe(id,F.y,F.x,F.z,n,pr,m,0);m=0;float a2=asinf(cl(e/in,-1,1));for(int j=0;j<=hh;j++){float a=a2+(-PI/2-a2)*j/hh;float c=j==hh?0:cosf(a);PR(c*in,sinf(a)*in,-c,-sinf(a));}lathe(id,F.y,F.x,F.z,n,pr,m,0);}
    else{m=0;PR(rr,e,0,1);PR(rr*.5f,e,0,1);PR(0,e,0,1);lathe(id,F.y,F.x,F.z,n,pr,m,0);}break;}
  case CAP:{float ra=q->p[0],rb=q->p[1],L=len(sub(q->b,q->a));if(L<.02f)L=.02f;float sn=cl((ra-rb)/L,-.999f,.999f),ph=asinf(sn);int n=seg(fmaxf(ra,rb)),e=n/4<2?2:n/4;if(fine){int f=(int)ceilf(TAU*fmaxf(ra,rb)/CELL);if(f>n)n=f>48?48:f;e=n/4;}int mid=fine?(int)ceilf(L/CELL):(int)ceilf(L/9);if(mid>22)mid=22;if(mid<1)mid=1;
    for(int j=0;j<=e;j++){float a=-PI/2+(ph+PI/2)*j/e;float c=j==0?0:cosf(a);PR(c,sinf(a)*ra/L,c,sinf(a));}
    for(int j=1;j<mid;j++){float t=j/(float)mid;float r=mixf(ra,rb,t);PR(r*cosf(ph)/ra,t+r*sinf(ph)/L,cosf(ph),sinf(ph));}
    for(int j=0;j<=e;j++){float a=ph+(PI/2-ph)*j/e;float c=j==e?0:cosf(a);PR(c*rb/ra,1+sinf(a)*rb/L,c,sinf(a));}
    int b=nv;lathe(id,Y,X,Z,n,pr,m,0);for(int i=b;i<nv;i++){vt[i].n[1]*=L/ra;}break;}
  case CYL:{float h=q->p[0],r=q->p[3],R=fmaxf(q->p[1],q->p[2])+r,r1=q->p[1],r2=q->p[2];int n=seg(R);float sl=(r1-r2)/(2*h),nl=1/sqrtf(1+sl*sl),b=r*.70711f;int mid=fine?(int)ceilf(2*h/CELL):(int)ceilf(2*h/7);
    PR(0,-1-r/h,0,-1);PR(r1/R,-1-r/h,0,-1);if(r>.05f)PR((r1+b)/R,-1-b/h,.70711f,-.70711f);for(int j=0;j<=mid;j++){float t=j/(float)mid;PR((mixf(r1,r2,t)+r)/R,-1+2*t,nl,sl*nl);}if(r>.05f)PR((r2+b)/R,1+b/h,.70711f,.70711f);PR(r2/R,1+r/h,0,1);PR(0,1+r/h,0,1);
    int k=nv;lathe(id,Y,X,Z,n,pr,m,0);for(int i=k;i<nv;i++){vt[i].n[1]*=h/R;}break;}
  case TORUS:{float R=q->p[0],r=q->p[1],sq=q->p[2]>0?1/sqrtf(q->p[2]):1;int n=seg(R+r),k=seg(r*fmaxf(1,sq));if(n<10)n=10;if(k>12)k=12;float a0=0,a1=TAU;int open=0;if(q->ncut){int g=-1,N=240,on[240],any=0;for(int i=0;i<N;i++){float a=(i+.5f)*TAU/N;on[i]=q->cn[0].x*R*sinf(a)+q->cn[0].z*R*cosf(a)<q->cd[0];any+=on[i];}for(int i=0;i<N;i++)if(on[i]&&!on[(i+N-1)%N])g=i;if(g>=0){a0=g*TAU/N;a1=a0+any*TAU/N;open=1;n=(int)ceilf(n*any/(float)N)+1;}}
    int b=nv;for(int i=0;i<=n;i++){float a=a0+(a1-a0)*i/n,sa=sinf(a),ca=cosf(a);for(int j=0;j<=k;j++){float c=j*TAU/k,cr=cosf(c),cy=sinf(c);V nn=nrm(v3(cr,cy/sq,0));addv(id,sa*(R+r*cr)/R,r*sq*cy/R,ca*(R+r*cr)/R,0,v3(sa*nn.x,nn.y,ca*nn.x));}}
    for(int i=0;i<n;i++)for(int j=0;j<k;j++){int a=b+i*(k+1)+j;quad(a,a+1,a+k+2,a+k+1);}
    if(open)for(int s=0;s<2;s++){float a=s?a1:a0,sa=sinf(a),ca=cosf(a),dr=s?1:-1;V nn=v3(ca*dr,0,-sa*dr);int c0=addv(id,sa,0,ca,0,nn),c1=nv;for(int j=0;j<=k;j++){float c=j*TAU/k;addv(id,sa*(R+r*cosf(c))/R,r*sq*sinf(c)/R,ca*(R+r*cosf(c))/R,0,nn);}for(int j=0;j<k;j++)tri(c0,c1+j,c1+j+1);}break;}
  case BOX:{V h=q->a;float r=fminf(q->p[0],fminf(h.x,fminf(h.y,h.z))*.98f);int tap=q->p[1]>0||q->p[2]>0;
    for(int f=0;f<6;f++){int A=f/2,B=(A+1)%3,C=(A+2)%3;float sg=f&1?1:-1;float H[3]={h.x,h.y,h.z};float gb[40],gc[40];int nb=0,nc=0;float cell=q->na>0?fminf(1.7f,.75f/q->nf):fine?CELL:4.6f;
      for(int w=0;w<2;w++){int D=w?C:B;float*g=w?gc:gb;int k=0;float in=H[D]-r;g[k++]=-H[D];int s=(int)ceilf(2*in/cell);if(s<1)s=1;if(s>36)s=36;if(in>1e-3f)for(int i=0;i<=s;i++)g[k++]=-in+2*in*i/s;else g[k++]=0;g[k++]=H[D];if(w)nc=k;else nb=k;}
      int b=nv;for(int i=0;i<nb;i++)for(int j=0;j<nc;j++){float c[3];c[A]=sg*H[A];c[B]=gb[i];c[C]=gc[j];float in[3],d[3],L=0;for(int e=0;e<3;e++){in[e]=cl(c[e],-(H[e]-r),H[e]-r);d[e]=c[e]-in[e];L+=d[e]*d[e];}L=sqrtf(L);if(L<1e-6f){d[A]=sg;L=1;}for(int e=0;e<3;e++){d[e]/=L;c[e]=in[e]+d[e]*r;}
        float sx=1,sz=1;if(tap){float t=sat((c[1]/h.y+1)*.5f),s=mixf(q->p[2],q->p[1],t);sx=s;sz=mixf(1,s,.6f);}/* rounding stays round when the box is tapered */float px=(in[0]*0+(tap?cl(c[0]/h.x*(h.x*sx),-h.x*sx,h.x*sx):c[0])),pz=tap?cl(c[2]/h.z*(h.z*sz),-h.z*sz,h.z*sz):c[2];
        V nn=v3(d[0],d[1],d[2]);if(tap){float ds=(q->p[1]-q->p[2])/(2*h.y);nn.y-=(fabsf(d[0])*h.x*ds+fabsf(d[2])*h.z*ds*.6f);nn=nrm(nn);}
        addv(id,px/h.x,c[1]/h.y,pz/h.z,0,had(nn,h));}
      for(int i=0;i+1<nb;i++)for(int j=0;j+1<nc;j++){int a=b+i*nc+j;quad(a,a+nc,a+nc+1,a+1);}}break;}
  case GEM:{V r=q->a;for(int o=0;o<8;o++){float sx=o&1?1:-1,sy=o&2?1:-1,sz=o&4?1:-1;V n=v3(sx,sy,sz);if(!fine){int a=addv(id,sx,0,0,0,n),b=addv(id,0,sy,0,0,n),c=addv(id,0,0,sz,0,n);tri(a,b,c);}
      else{int k=(int)ceilf(fmaxf(r.x,fmaxf(r.y,r.z))/1.6f);if(k<2)k=2;if(k>9)k=9;int id2[12][12];for(int i=0;i<=k;i++)for(int j=0;j<=k-i;j++){float u=i/(float)k,v=j/(float)k;id2[i][j]=addv(id,sx*u,sy*v,sz*(1-u-v),0,n);}for(int i=0;i<k;i++)for(int j=0;j<k-i;j++){tri(id2[i][j],id2[i+1][j],id2[i][j+1]);if(j<k-i-1)tri(id2[i+1][j],id2[i+1][j+1],id2[i][j+1]);}}}break;}
  case BLADE:{float h=q->p[0],w=q->p[1],t=q->p[2],tip=q->p[3]*h;float y[24];int k=0;int nb=q->p[5]>0?4:1;for(int i=0;i<=nb;i++)y[k++]=(h-tip)*i/nb;int nt_=q->p[5]>0?5:4;for(int i=1;i<=nt_;i++){float u=i/(float)nt_;y[k++]=h-tip+tip*(1-(1-u)*(1-u)*(1-u*.35f));}
    for(int f=0;f<4;f++){float sx=f&1?1:-1,sz=f&2?1:-1;int b=nv;for(int i=0;i<k;i++){float s=y[i]>h-tip?cl((h-y[i])/fmaxf(tip,1e-4f),0,1):1;float s0=s;if(q->p[5]>0)s*=1+q->p[5]*sinf(sat(y[i]/h)*PI);float ww=w*s+.01f,tt=t*sqrtf(s)+.01f;
        /* slope towards the point */float e=.02f*h,y2=fminf(h,y[i]+e),y1=fmaxf(0,y[i]-e);float S[2];for(int g=0;g<2;g++){float yy=g?y2:y1,z=yy>h-tip?cl((h-yy)/fmaxf(tip,1e-4f),0,1):1;if(q->p[5]>0)z*=1+q->p[5]*sinf(sat(yy/h)*PI);S[g]=w*z;}(void)s0;float dy=-(S[1]-S[0])/(y2-y1);
        V n=nrm(v3(sx/ww,dy/ww*.8f,sz/tt));V ns=v3(n.x*w,n.y*h,n.z*w);addv(id,sx*ww/w,y[i]/h,0,0,ns);addv(id,0,y[i]/h,sz*tt/w,0,ns);}
      for(int i=0;i+1<k;i++){int a=b+i*2;quad(a,a+1,a+3,a+2);}}
    {int c=addv(id,0,0,0,0,v3(0,-1,0));int b=nv;float s=q->p[3]>=1?1:1;V c4[4]={{(w*s)/w,0,0},{0,0,t/w},{-(w*s)/w,0,0},{0,0,-t/w}};for(int i=0;i<4;i++)addv(id,c4[i].x,0,c4[i].z,0,v3(0,-1,0));for(int i=0;i<4;i++)tri(c,b+i,b+(i+1)%4);}break;}
  case STAR:{int n=(int)q->p[2];float R0=q->p[0],r0=q->p[1],t=q->p[3];for(int s=-1;s<=1;s+=2)for(int i=0;i<2*n;i++){float a=i*PI/n,b=(i+1)*PI/n,ra=i&1?r0:R0,rb=i&1?R0:r0;V A=v3(sinf(a)*ra,cosf(a)*ra,s*t*(1-.75f*sat(ra/R0))),B=v3(sinf(b)*rb,cosf(b)*rb,s*t*(1-.75f*sat(rb/R0))),C=v3(0,0,s*t);V nn=nrm(cross(sub(A,C),sub(B,C)));if(nn.z*s<0)nn=mul(nn,-1);int x=addv(id,C.x/R0,C.y/R0,C.z/R0,0,nn),y=addv(id,A.x/R0,A.y/R0,A.z/R0,0,nn),z=addv(id,B.x/R0,B.y/R0,B.z/R0,0,nn);tri(x,y,z);
      if(s>0){V e=nrm(v3(B.y-A.y,-(B.x-A.x),0));if(dot(e,A)<0)e=mul(e,-1);int p=addv(id,A.x/R0,A.y/R0,A.z/R0,0,e),q1=addv(id,B.x/R0,B.y/R0,B.z/R0,0,e),q2=addv(id,B.x/R0,B.y/R0,-B.z/R0,0,e),q3=addv(id,A.x/R0,A.y/R0,-A.z/R0,0,e);quad(p,q1,q2,q3);}}break;}
  case BRIM:{int n=seg(fmaxf(q->p[0],q->p[1]));if(n<12)n=12;int wv=(int)fabsf(q->p[3])*8;if(q->p[4]!=0&&n<wv)n=wv;if(n>48)n=48;int rr=fabsf(q->p[2])+fabsf(q->p[4])>.3f?5:2;int b[2];for(int s=0;s<2;s++){b[s]=nv;for(int j=0;j<=rr;j++)for(int i=0;i<=n;i++){float a=i*TAU/n,r=j/(float)rr;addv(id,sinf(a)*r,s?1:-1,cosf(a)*r,0,v3(0,s?1:-1,0));}
      for(int j=0;j<rr;j++)for(int i=0;i<n;i++){int a=b[s]+j*(n+1)+i;if(j)quad(a,a+1,a+n+2,a+n+1);else tri(a,a+n+1,a+n+2);}}
    for(int i=0;i<n;i++){int a=b[0]+rr*(n+1)+i,c=b[1]+rr*(n+1)+i;edge(a,a+1,c+1,c);}break;}
  case BEZ:{float L=0;V o=q->a;float bend=0;for(int i=1;i<=8;i++){V e=bezP(q->a,q->b,q->d,i/8.f);L+=len(sub(e,o));o=e;}{V d0=nrm(sub(q->b,q->a)),d1=nrm(sub(q->d,q->b));bend=acosf(cl(dot(d0,d1),-1,1));}
    float ra=q->p[0],rb=q->p[1],rm=fmaxf(ra,rb)+q->p[2]*.5f;int n=seg(rm),e=n/4<1?1:n/4;if(e>4)e=4;int k=(int)ceilf(bend/.24f);if(k<2)k=2;if(k>12)k=12;if(q->p[2]>0&&k<6)k=6;if(fine){int f=(int)ceilf(L/2.0f);if(f>k)k=f>20?20:f;f=(int)ceilf(TAU*rm/CELL);if(f>n)n=f>40?40:f;}
    int b=nv,rings=0;for(int j=0;j<e;j++){float a=-PI/2+PI/2*j/e;for(int i=0;i<=n;i++){float g=i*TAU/n,c=j?cosf(a):0;addv(id,sinf(g)*c,sinf(a),cosf(g)*c,0,v3(sinf(g)*c,sinf(a),cosf(g)*c));}rings++;}
    for(int j=0;j<=k;j++){float t=j/(float)k;float sl=-(rb-ra+q->p[2]*PI*cosf(PI*t))/fmaxf(L,.1f);V nn=nrm(v3(1,sl,0));for(int i=0;i<=n;i++){float g=i*TAU/n;addv(id,sinf(g),0,cosf(g),t,v3(sinf(g)*nn.x,nn.y,cosf(g)*nn.x));}rings++;}
    for(int j=1;j<=e;j++){float a=PI/2*j/e;for(int i=0;i<=n;i++){float g=i*TAU/n,c=j<e?cosf(a):0;addv(id,sinf(g)*c,sinf(a),cosf(g)*c,1,v3(sinf(g)*c,sinf(a),cosf(g)*c));}rings++;}
    for(int j=0;j+1<rings;j++)for(int i=0;i<n;i++){int a=b+j*(n+1)+i;if(j==0)tri(a,a+n+1,a+n+2);else if(j==rings-2)tri(a,a+1,a+n+1);else quad(a,a+1,a+n+2,a+n+1);}break;}
  case SKIRT:{float R=fmaxf(q->p[2],q->p[3]);int n=seg(R);int f=(int)((q->p[5]*2+1)*(q->p[6]>.9f?4.0f:q->p[6]>.4f?3.0f:q->p[6]>.05f?2.3f:0));if(f>n)n=f;if(n>72)n=72;V d0=nrm(sub(q->b,q->a)),d1=nrm(sub(q->d,q->b));int k=2+(int)ceilf(acosf(cl(dot(d0,d1),-1,1))/.3f)+(q->p[6]>.3f?2:0)+(int)(len(sub(q->d,q->a))/12);if(k>10)k=10;int two=q->p[9]>=0,b[2]={0,0};
    for(int s=0;s<(two?2:1);s++){b[s]=nv;for(int j=0;j<=k;j++)for(int i=0;i<=n;i++)addv(id,i/(float)n,s?-1:1,0,j/(float)k,v3(0,0,0));for(int j=0;j<k;j++)for(int i=0;i<n;i++){int a=b[s]+j*(n+1)+i;quad(a,a+1,a+n+2,a+n+1);}}
    if(two){for(int i=0;i<n;i++){int a=b[0]+k*(n+1)+i,c=b[1]+k*(n+1)+i;edge(a,a+1,c+1,c);}if(q->p[9]>0)for(int s=0;s<2;s++)for(int j=0;j<k;j++){int a=b[0]+j*(n+1)+(s?n:0),c=b[1]+j*(n+1)+(s?n:0);edge(a,a+n+1,c+n+1,c);}}break;}
  case SHEET:{float w=fmaxf(q->p[0],fmaxf(q->p[1],q->p[2]));int n=2;if(fabsf(q->p[4])>.2f)n=6;if(q->p[6]>.1f&&q->p[5]*3>n)n=(int)q->p[5]*3;if(n>18)n=18;V d0=nrm(sub(q->b,q->a)),d1=nrm(sub(q->d,q->b));int k=2+(int)ceilf(acosf(cl(dot(d0,d1),-1,1))/.25f)+(q->p[6]>.3f?2:0);if(k&1)k++;if(k>10)k=10;(void)w;int b[2];
    for(int s=0;s<2;s++){b[s]=nv;for(int j=0;j<=k;j++)for(int i=0;i<=n;i++)addv(id,-1+2*i/(float)n,s?-1:1,0,j/(float)k,v3(0,0,0));for(int j=0;j<k;j++)for(int i=0;i<n;i++){int a=b[s]+j*(n+1)+i;quad(a,a+1,a+n+2,a+n+1);}}
    for(int i=0;i<n;i++)for(int s=0;s<2;s++){int o=(s?k:0)*(n+1)+i,a=b[0]+o,c=b[1]+o;edge(a,a+1,c+1,c);}for(int j=0;j<k;j++)for(int s=0;s<2;s++){int o=j*(n+1)+(s?n:0),a=b[0]+o,c=b[1]+o;edge(a,a+n+1,c+n+1,c);}break;}
  }}

/* ---- one list of shapes for all poses ---- */
static uint32_t sig(const Prim*q){return q->type|((uint32_t)q->mat<<4)|((uint32_t)q->pat<<14)|((uint32_t)(q->k>0)<<20)|((uint32_t)q->ncut<<21);}
static void takeKey(const char*nm,int clip,float t){tipOut=v3(0,40,0);build(nm,clip,t);Key*k=&key[nk++];k->clip=clip;k->t=t;k->n=np;k->P=malloc(np*sizeof(Prim));memcpy(k->P,P,np*sizeof(Prim));k->at=malloc(np*sizeof(int));k->tip=tipOut;memcpy(k->f,faces,sizeof faces);}
static void unite(void){nu=0;for(int k=0;k<nk;k++){Key*K=&key[k];if(k==0){for(int i=0;i<K->n;i++){U[nu]=K->P[i];uref[nu]=0;uidx[nu]=i;K->at[i]=nu++;}continue;}
    int same=K->n==nu;for(int i=0;same&&i<nu;i++)same=sig(&K->P[i])==sig(&U[i]);if(same){for(int i=0;i<nu;i++)K->at[i]=i;continue;}
    /* longest common run of shapes; what is new is slipped in where it stands */
    int n=nu,m=K->n;short*T=calloc((n+1)*(m+1),2);for(int i=n-1;i>=0;i--)for(int j=m-1;j>=0;j--)T[i*(m+1)+j]=sig(&U[i])==sig(&K->P[j])?1+T[(i+1)*(m+1)+j+1]:(T[(i+1)*(m+1)+j]>T[i*(m+1)+j+1]?T[(i+1)*(m+1)+j]:T[i*(m+1)+j+1]);
    static Prim nU[MAXP];static int nr[MAXP],nx[MAXP],mv_[MAXP];int o=0,i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&sig(&U[i])==sig(&K->P[j])){nU[o]=U[i];nr[o]=uref[i];nx[o]=uidx[i];mv_[i++]=o;K->at[j++]=o++;}else if(j>=m||(i<n&&T[(i+1)*(m+1)+j]>=T[i*(m+1)+j+1])){nU[o]=U[i];nr[o]=uref[i];nx[o]=uidx[i];mv_[i++]=o++;}else{nU[o]=K->P[j];nr[o]=k;nx[o]=j;K->at[j++]=o++;}}
    for(int a=0;a<k;a++)for(int b=0;b<key[a].n;b++)key[a].at[b]=mv_[key[a].at[b]];nu=o;memcpy(U,nU,o*sizeof(Prim));memcpy(uref,nr,o*sizeof(int));memcpy(uidx,nx,o*sizeof(int));free(T);}}

static List gl;
static float others(V p,int self){float d=1e9f;for(int i=0;i<np;i++){if(i==self)continue;const Prim*q=&P[i];float far=len(sub(p,q->bc))-q->br;if(far>1.f)continue;float e=sdPrim(q,p);if(q->safe<1&&e>0)e*=q->safe;if(e<d)d=e;}return d;}
static V grad(const List*L,V p){const float e=.09f;float a=field(L,add(p,v3(e,-e,-e)),0),b=field(L,add(p,v3(-e,-e,e)),0),c=field(L,add(p,v3(-e,e,-e)),0),d=field(L,add(p,v3(e,e,e)),0);V n=v3(a-b-c+d,-a-b+c+d,-a+b-c+d);return len(n)>1e-6f?nrm(n):v3(0,1,0);}

/* drop what nobody can ever see: photograph every pose from all round and keep the triangles that show, and their neighbours */
static void onlySeen(int nkeys){enum{W=640,H=640};const float S=2.2f;static float zb[W*H];static int id[W*H];char*vis=calloc(ni/3,1);V*w=malloc(nv*sizeof(V));float cp=cosf(17*DEG),sp=sinf(17*DEG);
  for(int k=0;k<nkeys;k++){for(int v=0;v<nv;v++)w[v]=place(&U[vt[v].prim],dyn[k][vt[v].prim],vt[v].p,vt[v].n,0);
    for(int y=0;y<12;y++){float a=(y*30+(k*7)%30)*DEG,ca=cosf(a),sa=sinf(a);for(int i=0;i<W*H;i++)zb[i]=1e9f,id[i]=-1;
      for(int t=0;t<ni;t+=3){float X[3],Y[3],Z[3];for(int e=0;e<3;e++){V p=w[ix[t+e]];float x=ca*p.x+sa*p.z,z=-sa*p.x+ca*p.z;X[e]=W*.5f+x*S;Y[e]=H*.72f-(p.y*cp-z*sp)*S;Z[e]=-p.y*sp-z*cp;}
        float ar=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]);if(ar>=-1e-5f)continue;/* turned away */float ia=1/ar;int x0=fmaxf(0,ceilf(fminf(X[0],fminf(X[1],X[2]))-.5f)),x1=fminf(W-1,floorf(fmaxf(X[0],fmaxf(X[1],X[2]))-.5f)),y0=fmaxf(0,ceilf(fminf(Y[0],fminf(Y[1],Y[2]))-.5f)),y1=fminf(H-1,floorf(fmaxf(Y[0],fmaxf(Y[1],Y[2]))-.5f));
        for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){float px=i+.5f,py=j+.5f;float b=((px-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(py-Y[0]))*ia,c=((X[1]-X[0])*(py-Y[0])-(px-X[0])*(Y[1]-Y[0]))*ia;if(b<0||c<0||b+c>1)continue;float z=Z[0]+(Z[1]-Z[0])*b+(Z[2]-Z[0])*c;if(z<zb[j*W+i]){zb[j*W+i]=z;id[j*W+i]=t/3;}}}
      for(int i=0;i<W*H;i++)if(id[i]>=0)vis[id[i]]=1;}}
  char*near_=calloc(nv,1);for(int t=0;t<ni;t++)if(vis[t/3])near_[ix[t]]=1;int o=0;for(int t=0;t<ni;t+=3)if(vis[t/3]||near_[ix[t]]||near_[ix[t+1]]||near_[ix[t+2]]){ix[o]=ix[t];ix[o+1]=ix[t+1];ix[o+2]=ix[t+2];o+=3;}ni=o;free(vis);free(near_);free(w);}

static void w32(FILE*f,int v){fwrite(&v,4,1,f);} static void wf(FILE*f,const float*v,int n){fwrite(v,4,n,f);}
int main(int argc,char**argv){
  if(argc<4){fprintf(stderr,"live ID OUT clip:keys:loop …\n");return 1;}
  if(getenv("LIVE_FINE")){float f=atof(getenv("LIVE_FINE"));TOL*=f*f;CELL*=f;SMAX=72;}  /* for posters: smaller triangles */
  commonMats();heroMats();char nm[64];strcpy(nm,argv[1]);char*pl=strchr(nm,'+');if(pl){*pl=0;curBoss=1;}int check=0;
  build(nm,0,0);build(nm,0,.5f);  /* warm up: some materials are made on first use */
  int nc=0,cid[16],cn_[16],cl__[16];
  for(int a=3;a<argc;a++){if(!strcmp(argv[a],"check")){check=1;continue;}int c,k,l;sscanf(argv[a],"%d:%d:%d",&c,&k,&l);cid[nc]=c;cn_[nc]=k;cl__[nc]=l;nc++;for(int i=0;i<k;i++)takeKey(nm,c,l?i/(float)k:k>1?i/(float)(k-1):.5f);}
  unite();dyn=malloc(sizeof(float)*(size_t)nk*MAXP*DY);
  for(int i=0;i<nu;i++){M R=U[i].R;flipz[i]=dot(cross(R.x,R.y),R.z)<0&&U[i].type!=SHEET;}
  /* the moving numbers; a shape missing from a pose waits, shrunk to nothing, where it was last seen */
  static char here[KMAX][MAXP];for(int k=0;k<nk;k++)for(int j=0;j<key[k].n;j++)here[k][key[k].at[j]]=1;
  int first=0;for(int c=0,k0=0;c<nc;c++){for(int s=0;s<cn_[c];s++){int k=k0+s;for(int i=0;i<nu;i++){const float*prev=s?dyn[k-1][i]:c?dyn[0][i]:0;int src=-1;if(here[k][i]){for(int j=0;j<key[k].n;j++)if(key[k].at[j]==i){src=j;break;}motion(&key[k].P[src],prev,flipz[i],dyn[k][i]);}
        else{int best=-1;for(int d=1;d<nk&&best<0;d++){if(k-d>=k0&&here[k-d][i])best=k-d;else if(k+d<k0+cn_[c]&&here[k+d][i])best=k+d;}if(best<0)best=uref[i];int j=0;while(key[best].at[j]!=i)j++;motion(&key[best].P[j],prev,flipz[i],dyn[k][i]);float*d=dyn[k][i];if(U[i].type==BEZ||U[i].type==SKIRT||U[i].type==SHEET){V m=v3(d[4],d[5],d[6]);for(int e=0;e<3;e++){d[e*4]=m.x+(e-1)*.01f;d[e*4+1]=m.y;d[e*4+2]=m.z;d[e*4+3]=0;}}else d[8]=d[9]=d[10]=.001f;}}}k0+=cn_[c];}
  /* triangles: every shape in the pose that first shows it */
  int start[MAXP+1];for(int i=0;i<nu;i++){start[i]=nv;Key*K=&key[uref[i]];np=K->n;memcpy(P,K->P,np*sizeof(Prim));Prim*q=&P[uidx[i]];int mates=0;for(int j=0;j<np;j++)mates+=P[j].grp==q->grp;int melt=q->k>0&&mates>1&&(q->type==ELL||q->type==CAP||q->type==BEZ||q->type==BOX||q->type==CYL||q->type==TORUS),fine=melt||(q->na>0&&q->type!=GEM);int i0=ni;nr=0;
    cutUp(i,q,fine);float*d=dyn[uref[i]][i];gl.n=0;if(melt)for(int j=0;j<np;j++)if(P[j].grp==q->grp)gl.id[gl.n++]=j;if(!melt)gl.id[gl.n++]=uidx[i];
    memcpy(faces,K->f,sizeof faces);float *pd=d;V ez=v3(0,0,flipz[i]?-1:1);
    if(flipz[i])for(int v=start[i];v<nv;v++){vt[v].p[2]*=-1;vt[v].n[2]*=-1;if(q->type==BRIM){vt[v].p[2]*=-1;vt[v].n[2]*=-1;}}
    float sh=q->shell;for(int v=start[i];v<nv;v++){Vert*o=&vt[v];o->w=place(q,pd,o->p,o->n,&o->wn);
      if(fine&&!(q->ncut&&0)){/* press onto the shared, blended, rough surface */float mx=q->k*.5f+q->na*1.2f+.3f;float f0=field(&gl,o->w,0);V n=o->wn;float t=0;int in=0;for(int it=0;it<14;it++){float f=field(&gl,add(o->w,mul(n,t)),0);if(fabsf(f)<.004f)break;t-=f;if(t>mx){t=mx;in=1;break;}if(t<-mx){t=-mx;break;}}(void)f0;
        V p2=add(o->w,mul(n,in?q->k*.25f:t));V g=in?n:grad(&gl,p2);if(melt&&!in){/* where another part of the same body is nearer, this one dives under it: one clean seam */float self=sdPrim(q,p2),o_=1e9f;for(int j=0;j<gl.n;j++)if(gl.id[j]!=uidx[i]){float e=sdPrim(&P[gl.id[j]],p2);if(e<o_)o_=e;}if(o_<self)p2=sub(p2,mul(n,fminf((self-o_)*.55f+.04f,.9f)));}
        if(q->ncut){/* flat faces of a slice stay flat */V l=mtv(q->R,o->wn);if(dot(l,q->cn[0])>.97f){p2=o->w;g=o->wn;}}
        o->w=p2;o->wn=g;V A=v3(pd[0],pd[1],pd[2]);
        if(q->type==BEZ){float tt=o->p[3];V a=v3(pd[0],pd[1],pd[2]),b=v3(pd[4],pd[5],pd[6]),c=v3(pd[8],pd[9],pd[10]);V T=nrm(bezD(a,b,c,tt)),X=nrm(cross(T,v3(pd[12],pd[13],pd[14]))),Z=cross(X,T);float r=mixf(pd[3],pd[7],tt)+pd[11]*sinf(PI*tt);V e=mul(sub(p2,bezP(a,b,c,tt)),1/fmaxf(r,.02f));o->p[0]=dot(e,X);o->p[1]=dot(e,T);o->p[2]=dot(e,Z);o->n[0]=dot(g,X);o->n[1]=dot(g,T);o->n[2]=dot(g,Z);}
        else{float iq[4]={-pd[4],-pd[5],-pd[6],pd[7]};V l=qrot(iq,sub(p2,A)),m=qrot(iq,g);o->p[0]=l.x/pd[8];o->p[1]=l.y/pd[9];o->p[2]=l.z/pd[10];o->n[0]=m.x*pd[8];o->n[1]=m.y*pd[9];o->n[2]=m.z*pd[10];}}
      /* where a pattern reads its place on the shape */V l=mtv(q->R,sub(o->w,q->type==CAP||q->type==BEZ?q->bc:q->c));float*c=o->pc;
      if(q->pat==2){Face*f=&K->f[(int)q->pp[0]];V h=mul(mtv(f->R,sub(o->w,f->c)),1/f->r);c[0]=h.x;c[1]=h.y;c[2]=h.z;}
      else if(q->type==SKIRT){float tt=o->p[3],w=q->p[9]>0?q->p[9]*(.35f+.65f*tt):0,an=q->p[8]+w+o->p[0]*(TAU-2*w),ra=(mixf(q->p[0],q->p[2],tt)+mixf(q->p[1],q->p[3],tt))*.5f;c[0]=tt;c[1]=sinf(an)*ra;c[2]=cosf(an)*ra;}
      else if(q->type==SHEET){float tt=o->p[3],w=tt<.5f?mixf(q->p[0],q->p[1],tt*2):mixf(q->p[1],q->p[2],tt*2-1);if(q->pat==12){c[0]=o->w.x;c[1]=o->w.y;c[2]=o->w.z;}else{c[0]=tt;c[1]=q->pat==14?o->p[0]:o->p[0]*w;c[2]=o->p[0];}}
      else if(q->type==BEZ||(q->type==CAP&&q->pat==6)){V ax=nrm(q->type==BEZ?sub(q->d,q->a):sub(q->b,q->a));V e=sub(o->w,q->a);V r=sub(e,mul(ax,dot(e,ax)));if(q->type==BEZ&&q->pat!=6){c[0]=o->p[0];c[1]=o->p[3];c[2]=o->p[2];}else{c[0]=r.x;c[1]=r.z;c[2]=o->p[3];}}
      else if(q->type==BLADE&&q->pat==15){c[0]=l.y/q->p[0];c[1]=l.x/q->p[1];c[2]=0;}
      else{c[0]=l.x;c[1]=l.y;c[2]=l.z;}
      /* how open the spot is */aoL.n=0;for(int j=0;j<np;j++)if(len(sub(P[j].bc,o->w))<P[j].br+P[j].k*.5f+10)aoL.id[aoL.n++]=j;float ao=0,sc=1;for(int e=0;e<5;e++){float hh=.9f+e*2.f;float dd=field(&aoL,add(o->w,mul(o->wn,hh)),0);ao+=fmaxf(hh-dd,0)*sc;sc*=.62f;}o->ao=cl(1-ao*.16f,.12f,1);if(q->type==SHEET||q->type==SKIRT)o->ao=.34f+.66f*o->ao;   /* wide cloth has few corners: a deep shadow there would look like a stain */
      float m=fmaxf(fabsf(o->n[0]),fmaxf(fabsf(o->n[1]),fabsf(o->n[2])));if(m>1e-9f)for(int e=0;e<3;e++)o->n[e]/=m;}
    /* facing: corner order follows the outward normal */
    for(int t=i0;t<ni;t+=3){Vert*a=&vt[ix[t]],*b=&vt[ix[t+1]],*c=&vt[ix[t+2]];V g=cross(sub(b->w,a->w),sub(c->w,a->w));if(dot(g,add(a->wn,add(b->wn,c->wn)))<0){int s=ix[t+1];ix[t+1]=ix[t+2];ix[t+2]=s;}}
    for(int e=0;e<nr;e+=4){int a=rq[e],b=rq[e+1],c=rq[e+2],d2=rq[e+3];quad(a,b,c,d2);quad(d2,c,b,a);}
    (void)ez;(void)sh;}
  start[nu]=nv;
  /* drop what no pose ever shows: corners that stay buried inside other shapes */
  char*bur=malloc(nv);memset(bur,1,nv);int all=ni/3;double worst=0,sum=0;long cnt=0;
  for(int k=0;k<nk;k++){if(!(k==0||k%5==2||check))continue;np=key[k].n;memcpy(P,key[k].P,np*sizeof(Prim));int*back=malloc(nu*sizeof(int));for(int i=0;i<nu;i++)back[i]=-1;for(int j=0;j<np;j++)back[key[k].at[j]]=j;
    for(int v=0;v<nv;v++){if(!bur[v]&&!check)continue;int i=vt[v].prim,j=back[i];if(j<0)continue;V p=place(&U[i],dyn[k][i],vt[v].p,vt[v].n,0);float o=others(p,j);if(o>-.45f)bur[v]=0;
      if(check&&o>.05f){aoL.n=0;for(int e=0;e<np;e++)aoL.id[aoL.n++]=e;float d=fabsf(field(&aoL,p,0));sum+=d;cnt++;if(d>worst)worst=d;}}free(back);}
  int w=0;for(int t=0;t<ni;t+=3)if(!(bur[ix[t]]&&bur[ix[t+1]]&&bur[ix[t+2]])){ix[w]=ix[t];ix[w+1]=ix[t+1];ix[w+2]=ix[t+2];w+=3;}ni=w;onlySeen(nk);
  int*re=malloc(nv*sizeof(int));memset(re,255,nv*sizeof(int));int m=0;for(int t=0;t<ni;t++){if(re[ix[t]]<0){re[ix[t]]=m++;}ix[t]=re[ix[t]];}
  Vert*o=malloc(m*sizeof(Vert));for(int v=0;v<nv;v++)if(re[v]>=0)o[re[v]]=vt[v];
  /* how far the coat, cape and hair follow the wind: nudge the cloth and see what moves */
  float (*flex)[3]=calloc(nu,sizeof*flex);{Key*K=&key[0];const float W=2;for(int ax=0;ax<2;ax++){gust=ax?v3(0,0,W):v3(W,0,0);build(nm,K->clip,K->t);gust=v3(0,0,0);if(np!=K->n)break;
    #define GO(p,q) ((ax?(p).z-(q).z:(p).x-(q).x)/W*.5f)
    for(int j=0;j<np;j++){Prim*q=&P[j],*r=&K->P[j];float*f=flex[K->at[j]];if(q->type!=r->type)break;if(q->type==BEZ||q->type==SKIRT||q->type==SHEET){f[0]+=GO(q->a,r->a);f[1]+=GO(q->b,r->b);f[2]+=GO(q->d,r->d);}else if(q->type==CAP)f[0]+=(GO(q->a,r->a)+GO(q->b,r->b))*.5f;else f[0]+=GO(q->c,r->c);}}
    for(int i=0;i<nu;i++)for(int e=0;e<3;e++)if(fabsf(flex[i][e])<.02f)flex[i][e]=0;}
  fprintf(stderr,"%-16s shapes %3d keys %3d corners %5d triangles %5d of %5d",argv[1],nu,nk,m,ni/3,all);if(check)fprintf(stderr,"  off by %.3f on average, %.2f at worst",sum/fmax(cnt,1),worst);fputc('\n',stderr);
  FILE*f=fopen(argv[2],"wb");fwrite("WRL1",1,4,f);w32(f,nu);w32(f,m);w32(f,ni);w32(f,nmat);w32(f,nk);w32(f,nc);
  for(int c=0;c<nc;c++){w32(f,cid[c]);w32(f,cn_[c]);w32(f,cl__[c]);}
  for(int i=0;i<nmat;i++){Mat*a=&mats[i];fwrite(a->c,1,TONES*3,f);fwrite(a->ink,1,3,f);fputc(0,f);float v[8]={a->spec,a->shin,a->rim,a->emis,a->wrap,a->lift,a->shf,(float)a->tex};wf(f,v,8);}
  for(int i=0;i<nu;i++){Prim*q=&U[i];w32(f,q->type);w32(f,q->mat);w32(f,q->grp);w32(f,q->pat);wf(f,q->pp,8);float g[8]={0};
    if(q->type==SKIRT){g[0]=q->p[4];g[1]=q->p[5];g[2]=q->p[8];g[3]=0;}if(q->type==SHEET){g[0]=q->p[3];g[1]=q->p[4];g[2]=q->p[5];g[3]=q->p[6];}if(q->type==BRIM){g[0]=q->p[2];g[1]=q->p[3];g[2]=q->p[4];g[3]=q->p[6];}g[4]=q->type==SKIRT||q->type==SHEET||q->type==BEZ?len(sub(q->d,q->a)):0;g[5]=q->type==SKIRT?(q->p[0]+q->p[1])*.5f:q->p[0];g[6]=q->type==SKIRT?(q->p[2]+q->p[3])*.5f:q->k;g[7]=q->back;wf(f,g,8);wf(f,flex[i],3);}
  for(int k=0;k<nk;k++){for(int i=0;i<nu;i++)wf(f,dyn[k][i],DY);wf(f,&key[k].tip.x,3);for(int s=0;s<4;s++){Face*q=&key[k].f[s];float v[15]={q->ex,q->ey,q->ew,q->eh,q->iris,q->white,q->lash,q->brow,q->mouth,q->blush,q->style,q->look,q->browTilt,q->mouthW,q->open};wf(f,v,15);float n_=q->nose;wf(f,&n_,1);}}
  for(int v=0;v<m;v++){wf(f,o[v].p,4);wf(f,o[v].n,3);wf(f,o[v].pc,3);wf(f,&o[v].ao,1);w32(f,o[v].prim);}
  fwrite(ix,4,ni,f);fclose(f);return 0;}
