/* Word Relic sprite forge — core.
 * Signed-distance modelling + orthographic ray marching + pixel-art resolve.
 * Units: 1 unit = 1 logical game pixel. Output density: 2 art pixels per unit.
 * Axes: +X right, +Y up, +Z towards the viewer. A model faces +Z at yaw 0. */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef struct { float x, y, z; } V;
typedef struct { V x, y, z; } M;               /* columns = local axes in world space */
#define PI 3.14159265f
#define TAU 6.2831853f
#define DEG (PI/180.f)
static inline V v3(float x,float y,float z){V r={x,y,z};return r;}
static inline V add(V a,V b){return v3(a.x+b.x,a.y+b.y,a.z+b.z);}
static inline V sub(V a,V b){return v3(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline V mul(V a,float s){return v3(a.x*s,a.y*s,a.z*s);}
static inline V had(V a,V b){return v3(a.x*b.x,a.y*b.y,a.z*b.z);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return v3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static inline float len(V a){return sqrtf(dot(a,a));}
static inline V nrm(V a){float l=len(a);return l>1e-6f?mul(a,1.f/l):v3(0,1,0);}
static inline V lerp3(V a,V b,float t){return add(a,mul(sub(b,a),t));}
static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float sat(float x){return cl(x,0,1);}
static inline float sm(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
static inline float ease(float t){t=sat(t);return t*t*(3-2*t);}
static inline V mv(M m,V p){return v3(m.x.x*p.x+m.y.x*p.y+m.z.x*p.z,m.x.y*p.x+m.y.y*p.y+m.z.y*p.z,m.x.z*p.x+m.y.z*p.y+m.z.z*p.z);}
static inline V mtv(M m,V p){return v3(dot(m.x,p),dot(m.y,p),dot(m.z,p));}
static M mm(M a,M b){M r;r.x=mv(a,b.x);r.y=mv(a,b.y);r.z=mv(a,b.z);return r;}
static M ident(void){M r={{1,0,0},{0,1,0},{0,0,1}};return r;}
static M rotx(float a){float c=cosf(a),s=sinf(a);M r={{1,0,0},{0,c,s},{0,-s,c}};return r;}
static M roty(float a){float c=cosf(a),s=sinf(a);M r={{c,0,-s},{0,1,0},{s,0,c}};return r;}
static M rotz(float a){float c=cosf(a),s=sinf(a);M r={{c,s,0},{-s,c,0},{0,0,1}};return r;}
static M euler(float rx,float ry,float rz){return mm(roty(ry),mm(rotx(rx),rotz(rz)));}
/* frame whose +Y runs along d; +Z stays as close to hint as possible */
static M alongY(V d,V hint){M r;r.y=nrm(d);r.x=nrm(cross(r.y,hint));if(len(cross(r.y,hint))<1e-3f)r.x=nrm(cross(r.y,v3(1,0,0.01f)));r.z=cross(r.x,r.y);return r;}

/* ---------- noise ---------- */
static float hash1(int n){n=(n<<13)^n;return 1.f-((n*(n*n*15731+789221)+1376312589)&0x7fffffff)/1073741824.f;}
static float hash3(int x,int y,int z){return hash1(x+y*57+z*131);}
static float vnoise(V p){int ix=(int)floorf(p.x),iy=(int)floorf(p.y),iz=(int)floorf(p.z);float fx=p.x-ix,fy=p.y-iy,fz=p.z-iz;
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);
  #define HH(a,b,c) hash3(ix+a,iy+b,iz+c)
  float x00=mixf(HH(0,0,0),HH(1,0,0),fx),x10=mixf(HH(0,1,0),HH(1,1,0),fx),x01=mixf(HH(0,0,1),HH(1,0,1),fx),x11=mixf(HH(0,1,1),HH(1,1,1),fx);
  return mixf(mixf(x00,x10,fy),mixf(x01,x11,fy),fz);}
static float fbm(V p,int o){float s=0,a=.5f;for(int i=0;i<o;i++){s+=a*vnoise(p);p=mul(p,2.03f);a*=.5f;}return s;}

/* ---------- materials ---------- */
enum { TONES=8 };
typedef struct { uint8_t c[TONES][3]; uint8_t ink[3]; float spec,shin,rim,emis,wrap,lift; int tex; float shf; int alt; } Mat;
#define MAXMAT 160
static Mat mats[MAXMAT]; static int nmat=1;
static void rgb2lab(const float*c,float*o){float l[3];for(int i=0;i<3;i++){float v=c[i];l[i]=v<=.04045f?v/12.92f:powf((v+.055f)/1.055f,2.4f);}
  float L=cbrtf(.4122214708f*l[0]+.5363325363f*l[1]+.0514459929f*l[2]),m=cbrtf(.2119034982f*l[0]+.6806995451f*l[1]+.1073969566f*l[2]),s=cbrtf(.0883024619f*l[0]+.2817188376f*l[1]+.6299787005f*l[2]);
  o[0]=.2104542553f*L+.7936177850f*m-.0040720468f*s;o[1]=1.9779984951f*L-2.4285922050f*m+.4505937099f*s;o[2]=.0259040371f*L+.7827717662f*m-.8086757660f*s;}
static void lab2rgb(const float*c,float*o){float L=c[0]+.3963377774f*c[1]+.2158037573f*c[2],m=c[0]-.1055613458f*c[1]-.0638541728f*c[2],s=c[0]-.0894841775f*c[1]-1.2914855480f*c[2];
  L=L*L*L;m=m*m*m;s=s*s*s;float l[3]={4.0767416621f*L-3.3077115913f*m+.2309699292f*s,-1.2684380046f*L+2.6097574011f*m-.3413193965f*s,-.0041960863f*L-.7034186147f*m+1.7076147010f*s};
  for(int i=0;i<3;i++){float v=cl(l[i],0,1);o[i]=v<=.0031308f?v*12.92f:1.055f*powf(v,1/2.4f)-.055f;}}
/* Hue-shifted ramp: shadows drift to cool violet, lights to warm. base sits at tone 4. */
static int material(uint32_t hex,float spec,float shin,float contrast,float warm){
  Mat*m=&mats[nmat];memset(m,0,sizeof*m);float c[3]={((hex>>16)&255)/255.f,((hex>>8)&255)/255.f,(hex&255)/255.f},lab[3];rgb2lab(c,lab);
  static const float dl[TONES]={-.36f,-.27f,-.18f,-.09f,0,.075f,.15f,.23f};
  for(int i=0;i<TONES;i++){float t=dl[i]*contrast,q[3],o[3];q[0]=lab[0]*(t<0?(1+t*1.75f):1)+(t>0?t*(1.12f-lab[0]*.55f):0);q[0]=cl(q[0],.045f,.985f);
    float sat_=t<0?1+t*.55f:1-t*1.15f;q[1]=lab[1]*sat_;q[2]=lab[2]*sat_;
    if(t<0){q[1]+=(.012f)*(-t)*2.2f;q[2]+=-.055f*(-t)*2.0f;}else{q[1]+=.010f*t*warm;q[2]+=.075f*t*warm;}
    lab2rgb(q,o);for(int k=0;k<3;k++)m->c[i][k]=(uint8_t)(o[k]*255+.5f);}
  {float q[3]={cl(lab[0]*.30f,.09f,.2f),lab[1]*.4f+.006f,lab[2]*.35f-.028f},o[3];lab2rgb(q,o);for(int k=0;k<3;k++)m->ink[k]=(uint8_t)(o[k]*255+.5f);}
  m->spec=spec;m->shin=shin;m->rim=1;m->wrap=.25f;return nmat++;}
enum { K_CLOTH=1,K_LEATHER,K_METAL,K_SKIN,K_HAIR,K_GEM,K_GLOW };   /* Mat.tex */
static int cloth(uint32_t h){int m=material(h,.05f,8,1.f,1.f);mats[m].tex=K_CLOTH;return m;}
static int leather(uint32_t h){int m=material(h,.28f,18,1.05f,1.f);mats[m].tex=K_LEATHER;return m;}
static int metal(uint32_t h){int m=material(h,.95f,34,1.35f,1.f);mats[m].wrap=.1f;mats[m].tex=K_METAL;return m;}
static int skin(uint32_t h){int m=material(h,.06f,10,.62f,.7f);mats[m].wrap=.6f;mats[m].lift=.13f;mats[m].shf=.62f;mats[m].tex=K_SKIN;return m;}
static int hairm(uint32_t h){int m=material(h,.42f,14,.95f,.8f);mats[m].wrap=.35f;mats[m].tex=K_HAIR;return m;}
static int gemm(uint32_t h,float e){int m=material(h,1.2f,40,1.2f,.6f);mats[m].emis=e;mats[m].wrap=.6f;mats[m].tex=K_GEM;return m;}
static int glow(uint32_t h,float e){int m=material(h,0,1,.7f,.8f);mats[m].emis=e;mats[m].wrap=1;mats[m].rim=.3f;mats[m].tex=K_GLOW;return m;}

/* ---------- primitives ---------- */
enum { ELL,CAP,BOX,SKIRT,TORUS,CYL,BEZ,BLADE,SHEET,STAR,GEM,BRIM };
typedef struct { int type,mat,grp; float k; V c; M R; V a,b,d; float p[10]; V bc; float br; int ncut; V cn[3]; float cd[3]; float shell; float na,nf; int pat; float pp[8]; float safe; float back; } Prim;
#ifndef MAXP
#define MAXP 9000
#endif
static Prim P[MAXP]; static int np; static int curgrp=0; static float curk=0;
static M XR; static V XT; static float XS=1;     /* global model transform */
static void reset(void){np=0;curgrp=0;curk=0;XR=ident();XT=v3(0,0,0);XS=1;}
static int group(float k){curk=k;return ++curgrp;}
static void nogroup(void){curk=0;++curgrp;}
static Prim* newp(int type,int mat){if(np>=MAXP){fprintf(stderr,"too many prims\n");exit(1);}Prim*q=&P[np++];memset(q,0,sizeof*q);q->type=type;q->mat=mat;q->grp=curk>0?curgrp:++curgrp;q->k=curk;q->R=ident();q->safe=1;return q;}
static Prim* ell(V c,V r,M R,int mat){Prim*q=newp(ELL,mat);q->c=c;q->a=r;q->R=R;q->bc=c;q->br=fmaxf(r.x,fmaxf(r.y,r.z));q->safe=.82f;return q;}
static Prim* ball(V c,float r,int mat){return ell(c,v3(r,r,r),ident(),mat);}
static Prim* cap(V a,V b,float ra,float rb,int mat){Prim*q=newp(CAP,mat);q->a=a;q->b=b;q->p[0]=ra;q->p[1]=rb;q->bc=mul(add(a,b),.5f);q->br=len(sub(a,b))*.5f+fmaxf(ra,rb);return q;}
static Prim* box(V c,V h,M R,float r,int mat){Prim*q=newp(BOX,mat);q->c=c;q->a=h;q->R=R;q->p[0]=r;q->bc=c;q->br=len(h);return q;}
/* wedge box: top half-width scale p1 at +Y, p2 at -Y */
static Prim* wbox(V c,V h,M R,float r,float top,float bot,int mat){Prim*q=box(c,h,R,r,mat);q->p[1]=top;q->p[2]=bot;q->safe=.8f;q->br=len(v3(h.x*fmaxf(1,fmaxf(top,bot)),h.y,h.z*fmaxf(1,fmaxf(top,bot))));return q;}
static Prim* torus(V c,float R0,float r,M R,int mat){Prim*q=newp(TORUS,mat);q->c=c;q->R=R;q->p[0]=R0;q->p[1]=r;q->p[2]=1;q->bc=c;q->br=R0+r;return q;}
static Prim* cyl(V a,V b,float ra,float rb,float r,int mat){Prim*q=newp(CYL,mat);V d=sub(b,a);float h=len(d);q->c=mul(add(a,b),.5f);q->R=alongY(d,v3(0,0,1));q->p[0]=h*.5f;q->p[1]=ra;q->p[2]=rb;q->p[3]=r;q->bc=q->c;q->br=sqrtf(h*h*.25f+fmaxf(ra,rb)*fmaxf(ra,rb))+r;q->safe=.9f;return q;}
static Prim* bez(V a,V b,V c,float ra,float rb,int mat){Prim*q=newp(BEZ,mat);q->a=a;q->b=b;q->d=c;q->p[0]=ra;q->p[1]=rb;q->p[2]=0;V m=mul(add(add(a,b),c),1/3.f);q->bc=m;q->br=fmaxf(len(sub(a,m)),fmaxf(len(sub(b,m))*.8f,len(sub(c,m))))+fmaxf(ra,rb)+2;q->safe=.85f;return q;}
/* flat blade from a to b; w half width, t half thickness, tipfrac pointed part */
static Prim* blade(V a,V b,V flat,float w,float t,float tip,int mat){Prim*q=newp(BLADE,mat);V d=sub(b,a);float h=len(d);q->c=a;q->R=alongY(d,flat);q->p[0]=h;q->p[1]=w;q->p[2]=t;q->p[3]=tip;q->p[4]=1;q->bc=mul(add(a,b),.5f);q->br=h*.5f+w;q->safe=.7f;return q;}
static Prim* star(V c,float R0,float r0,int n,float t,M R,int mat){Prim*q=newp(STAR,mat);q->c=c;q->R=R;q->p[0]=R0;q->p[1]=r0;q->p[2]=n;q->p[3]=t;q->bc=c;q->br=R0+t;q->safe=.85f;return q;}
static Prim* gem(V c,V r,M R,int mat){Prim*q=newp(GEM,mat);q->c=c;q->a=r;q->R=R;q->bc=c;q->br=fmaxf(r.x,fmaxf(r.y,r.z));q->safe=.75f;return q;}
/* cloth cone: axis curve A->Bz (quadratic, ctl = C), radii (x,z) top/bottom, thickness, folds, opening */
static Prim* skirt(V top,V ctl,V bot,float rx0,float rz0,float rx1,float rz1,float th,int folds,float amp,float phase,float openAng,float openW,int mat){
  Prim*q=newp(SKIRT,mat);q->a=top;q->b=ctl;q->d=bot;q->p[0]=rx0;q->p[1]=rz0;q->p[2]=rx1;q->p[3]=rz1;q->p[4]=th;q->p[5]=folds;q->p[6]=amp;q->p[7]=phase;q->p[8]=openAng;q->p[9]=openW;
  V m=mul(add(top,bot),.5f);q->bc=m;q->br=len(sub(top,bot))*.5f+fmaxf(fmaxf(rx0,rz0),fmaxf(rx1,rz1))+amp+len(sub(ctl,m))*.5f;q->safe=.55f;return q;}
/* hanging sheet: centre curve a->b->d, half widths w0,w1,w2 (mid), curl, folds */
static Prim* sheet(V a,V ctl,V b,V side,float w0,float wm,float w1,float th,float curl,int folds,float amp,float phase,int mat){
  Prim*q=newp(SHEET,mat);q->a=a;q->b=ctl;q->d=b;V dir=nrm(sub(b,a));V s=nrm(sub(side,mul(dir,dot(side,dir))));q->R.x=s;q->R.y=dir;q->R.z=cross(s,dir);
  q->p[0]=w0;q->p[1]=wm;q->p[2]=w1;q->p[3]=th;q->p[4]=curl;q->p[5]=folds;q->p[6]=amp;q->p[7]=phase;V m=mul(add(a,b),.5f);q->bc=m;q->br=len(sub(a,b))*.5f+fmaxf(w0,fmaxf(wm,w1))+fabsf(curl)+amp+len(sub(ctl,m))*.6f;q->safe=.6f;return q;}
/* wavy disc: outer radius R0 (x) R1 (z), centre height lift, edge drop, wave count/amp, thickness */
static Prim* brim(V c,float Rx,float Rz,float drop,int waves,float amp,float phase,float th,M R,int mat){Prim*q=newp(BRIM,mat);q->c=c;q->R=R;q->p[0]=Rx;q->p[1]=Rz;q->p[2]=drop;q->p[3]=waves;q->p[4]=amp;q->p[5]=phase;q->p[6]=th;q->bc=c;q->br=fmaxf(Rx,Rz)+fabsf(drop)+amp+th;q->safe=.6f;return q;}
/* thin elliptical plate lying in the local x/y plane */
static Prim* disc_(V c,M F,float rx,float ry,float th,int mat){Prim*q=newp(BRIM,mat);M R;R.x=F.x;R.y=F.z;R.z=F.y;q->c=c;q->R=R;q->p[0]=rx;q->p[1]=ry;q->p[2]=0;q->p[6]=th;q->bc=c;q->br=fmaxf(rx,ry)+th;q->safe=.8f;return q;}
static Prim* cut(Prim*q,V n,float d){q->cn[q->ncut]=nrm(n);q->cd[q->ncut++]=d;return q;}  /* keeps dot(local,n)<d */
static Prim* hollow(Prim*q,float t){q->shell=t;return q;}
static Prim* noisy(Prim*q,float a,float f){q->na=a;q->nf=f;q->br+=a;q->safe*=.62f;return q;}
static Prim* pat(Prim*q,int id,float a,float b,float c,float d){q->pat=id;q->pp[0]=a;q->pp[1]=b;q->pp[2]=c;q->pp[3]=d;return q;}
static Prim* smooth(Prim*q,float k){q->k=k;return q;}
static Prim* tuck(Prim*q,float d){q->back=d;return q;}   /* living models only: this part stays behind cloth it pokes through by less than d (or in front, if d<0) */

static inline float smin(float a,float b,float k){float h=fmaxf(k-fabsf(a-b),0.f)/k;return fminf(a,b)-h*h*k*.25f;}
static float sdRoundCone(V p,V a,V b,float r1,float r2){V ba=sub(b,a);float l2=dot(ba,ba);if(l2<1e-6f)return len(sub(p,a))-r1;float rr=r1-r2,a2=l2-rr*rr;if(a2<=0){return fminf(len(sub(p,a))-r1,len(sub(p,b))-r2);}float il2=1.f/l2;V pa=sub(p,a);float y=dot(pa,ba),z=y-l2;V t=sub(mul(pa,l2),mul(ba,y));float x2=dot(t,t),y2=y*y*l2,z2=z*z*l2;
  float k=(rr>0?1:rr<0?-1:0)*rr*rr*x2;if((z>0?1:-1)*a2*z2>k)return sqrtf(x2+z2)*il2-r2;if((y>0?1:-1)*a2*y2<k)return sqrtf(x2+y2)*il2-r1;return (sqrtf(x2*a2*il2)+y*rr)*il2-r1;}
/* closest parameter on quadratic bezier (Newton from sampled start) */
static float bezT(V p,V A,V B,V C,float*dist2){float best=1e9f,bt=0;for(int i=0;i<=6;i++){float t=i/6.f,u=1-t;V q=add(add(mul(A,u*u),mul(B,2*u*t)),mul(C,t*t));V e=sub(q,p);float d=dot(e,e);if(d<best){best=d;bt=t;}}
  V a=sub(B,A),b=add(sub(A,mul(B,2)),C);for(int i=0;i<3;i++){V q=add(A,add(mul(a,2*bt),mul(b,bt*bt)));V d1=add(mul(a,2),mul(b,2*bt));V e=sub(q,p);float f=dot(e,d1),g=dot(d1,d1)+2*dot(e,b);if(fabsf(g)<1e-6f)break;bt=sat(bt-f/g);}
  float u=1-bt;V q=add(add(mul(A,u*u),mul(B,2*u*bt)),mul(C,bt*bt));V e=sub(q,p);*dist2=dot(e,e);return bt;}
static V bezP(V A,V B,V C,float t){float u=1-t;return add(add(mul(A,u*u),mul(B,2*u*t)),mul(C,t*t));}
static V bezD(V A,V B,V C,float t){return add(mul(sub(B,A),2*(1-t)),mul(sub(C,B),2*t));}

static float sdPrim(const Prim*q,V p){float d;
  switch(q->type){
  case ELL:{V l=mtv(q->R,sub(p,q->c));V r=q->a;V a=v3(l.x/r.x,l.y/r.y,l.z/r.z);float k0=len(a);V b=v3(a.x/r.x,a.y/r.y,a.z/r.z);float k1=len(b);d=k1<1e-6f?-fminf(r.x,fminf(r.y,r.z)):k0*(k0-1)/k1;break;}
  case CAP:d=sdRoundCone(p,q->a,q->b,q->p[0],q->p[1]);break;
  case BOX:{V l=mtv(q->R,sub(p,q->c));V h=q->a;float r=q->p[0];if(q->p[1]>0||q->p[2]>0){float t=sat((l.y/h.y+1)*.5f),s=mixf(q->p[2],q->p[1],t);h.x*=s;h.z*=mixf(1,s,.6f);}
    V a=v3(fabsf(l.x)-h.x+r,fabsf(l.y)-h.y+r,fabsf(l.z)-h.z+r);d=len(v3(fmaxf(a.x,0),fmaxf(a.y,0),fmaxf(a.z,0)))+fminf(fmaxf(a.x,fmaxf(a.y,a.z)),0)-r;break;}
  case TORUS:{V l=mtv(q->R,sub(p,q->c));float x=sqrtf(l.x*l.x+l.z*l.z)-q->p[0];d=sqrtf(x*x+l.y*l.y*q->p[2])-q->p[1];break;}
  case CYL:{V l=mtv(q->R,sub(p,q->c));float h=q->p[0],r1=q->p[1],r2=q->p[2];float qx=sqrtf(l.x*l.x+l.z*l.z),qy=l.y;float k1x=r2,k1y=h,k2x=r2-r1,k2y=2*h;float cax=qx-fminf(qx,qy<0?r1:r2),cay=fabsf(qy)-h;
    float t=sat(((k1x-qx)*k2x+(k1y-qy)*k2y)/(k2x*k2x+k2y*k2y));float cbx=qx-k1x+k2x*t,cby=qy-k1y+k2y*t;float s=(cbx<0&&cay<0)?-1:1;d=s*sqrtf(fminf(cax*cax+cay*cay,cbx*cbx+cby*cby))-q->p[3];break;}
  case BEZ:{float d2;float t=bezT(p,q->a,q->b,q->d,&d2);float r=mixf(q->p[0],q->p[1],t);if(q->p[2]>0)r+=q->p[2]*sinf(PI*t);d=sqrtf(d2)-r;break;}
  case BLADE:{V l=mtv(q->R,sub(p,q->c));float h=q->p[0],w=q->p[1],t=q->p[2],tip=q->p[3]*h;float y=l.y;float s=y>h-tip?cl((h-y)/tip,0.f,1.f):1;if(q->p[5]>0)s*=1+q->p[5]*sinf(sat(y/h)*PI);
    float x=fabsf(l.x),z=fabsf(l.z);float ww=w*s+.01f,tt=t*sqrtf(s)+.01f;float e=(x/ww+z/tt-1)/sqrtf(1/(ww*ww)+1/(tt*tt));float ey=fmaxf(-y,y-h);d=ey>0&&e>0?sqrtf(e*e+ey*ey):fmaxf(e,ey);break;}
  case STAR:{V l=mtv(q->R,sub(p,q->c));float n=q->p[2],R0=q->p[0],r0=q->p[1];float a=atan2f(l.x,l.y),rr=sqrtf(l.x*l.x+l.y*l.y);float s=TAU/n;a=fabsf(a-s*floorf(a/s+.5f));float x=rr*cosf(a),y=rr*sinf(a);
    /* edge from outer tip (R0,0) to inner (r0 cos, r0 sin) */ float ix=r0*cosf(s*.5f),iy=r0*sinf(s*.5f);float ex=ix-R0,ey=iy;float L=sqrtf(ex*ex+ey*ey);float nx=-ey/L,ny=ex/L; float dd=-((x-R0)*nx+(y)*ny);
    float zt=q->p[3]*(1-.75f*sat(rr/R0));float dz=fabsf(l.z)-zt;d=fmaxf(dd,dz*.8f);if(dd>0&&dz>0)d=sqrtf(dd*dd+dz*dz);break;}
  case GEM:{V l=mtv(q->R,sub(p,q->c));V r=q->a;float a=fabsf(l.x)/r.x+fabsf(l.y)/r.y+fabsf(l.z)/r.z-1;d=a/sqrtf(1/(r.x*r.x)+1/(r.y*r.y)+1/(r.z*r.z));break;}
  case SKIRT:{float d2;float t=bezT(p,q->a,q->b,q->d,&d2);V c=bezP(q->a,q->b,q->d,t);V ax=nrm(bezD(q->a,q->b,q->d,t));V e=sub(p,c);float along=dot(e,ax);
    /* radial frame using world x/z projected */ V rx=nrm(sub(v3(1,0,0),mul(ax,ax.x)));V rz=cross(rx,ax);float X=dot(e,rx),Z=-dot(e,rz);
    /* use model yaw frame */ float ang=atan2f(X,Z);float r1=mixf(q->p[0],q->p[2],t),r2=mixf(q->p[1],q->p[3],t);float f=q->p[6]*t*(sinf(q->p[5]*ang+q->p[7])+.45f*sinf((q->p[5]*2+1)*ang-q->p[7]*1.7f));
    float ca=cosf(ang),sa=sinf(ang);float R0=1/sqrtf(sa*sa/(r1*r1+1e-6f)+ca*ca/(r2*r2+1e-6f))+f;float rr=sqrtf(X*X+Z*Z);float dr=rr-R0;float ds=fabsf(dr)-q->p[4];
    if(q->p[9]<0)ds=dr; /* solid */
    if(q->p[9]>0){float da=ang-q->p[8];da=atan2f(sinf(da),cosf(da));float w=q->p[9]*(.35f+.65f*t);ds=fmaxf(ds,(w-fabsf(da))*rr);}
    float da2=fabsf(along);d=da2>.01f?sqrtf(fmaxf(ds,0)*fmaxf(ds,0)+along*along)+fminf(ds,0)*0:ds;if(da2>.01f&&ds<0)d=da2;break;}
  case SHEET:{float d2;float t=bezT(p,q->a,q->b,q->d,&d2);V c=bezP(q->a,q->b,q->d,t);V ax=nrm(bezD(q->a,q->b,q->d,t));V sx=nrm(sub(q->R.x,mul(ax,dot(q->R.x,ax))));V nn=cross(sx,ax);V e=sub(p,c);float X=dot(e,sx),N=dot(e,nn),A=dot(e,ax);
    float w=t<.5f?mixf(q->p[0],q->p[1],t*2):mixf(q->p[1],q->p[2],t*2-1);float u=X/(w+.01f);float off=q->p[4]*u*u+q->p[6]*(.25f+.75f*t)*sinf(q->p[5]*u*PI*.5f+q->p[7]);float dz=fabsf(N-off)-q->p[3];float dx=fabsf(X)-w;float da=fabsf(A);
    float a=fmaxf(dz,0),b=fmaxf(dx,0);d=sqrtf(a*a+b*b+(da>.01f?da*da:0));if(d<=0)d=fmaxf(dz,dx);break;}
  case BRIM:{V l=mtv(q->R,sub(p,q->c));float x=l.x/q->p[0],z=l.z/q->p[1];float r=sqrtf(x*x+z*z);float a=atan2f(l.x,l.z);float h=-q->p[2]*r*r+q->p[4]*r*r*sinf(q->p[3]*a+q->p[5]);float dy=fabsf(l.y-h)-q->p[6]*(1.15f-.35f*r);float dr=(r-1)*fminf(q->p[0],q->p[1]);d=(dy>0&&dr>0)?sqrtf(dy*dy+dr*dr):fmaxf(dy,dr);break;}
  default:d=1e9f;}
  if(q->na>0){V n=mul(sub(p,q->bc),q->nf);d+=q->na*fbm(add(n,v3(q->grp*3.1f,q->grp*1.7f,0)),3);}
  if(q->shell>0)d=fabsf(d+q->shell)-q->shell;
  if(q->ncut){V l=mtv(q->R,sub(p,q->type==CAP||q->type==BEZ||q->type==SKIRT||q->type==SHEET?q->bc:q->c));for(int i=0;i<q->ncut;i++)d=fmaxf(d,dot(l,q->cn[i])-q->cd[i]);}
  return d;}
typedef struct { int n; int id[MAXP]; } List;
static float field(const List*L,V p,int*hit){float d=1e9f;int hi=-1;int g=-1;float gd=1e9f;int gi=-1;float gb=1e9f;
  for(int i=0;i<L->n;i++){const Prim*q=&P[L->id[i]];
    if(q->grp!=g){if(gd<d){d=gd;hi=gi;}g=q->grp;gd=1e9f;gb=1e9f;gi=-1;}
    V e=sub(p,q->bc);float far=len(e)-q->br;if(far-q->k>=d||(q->k<=0&&far>=gd))continue;float dd;if(far>9)dd=far*.98f;else{dd=sdPrim(q,p);if(q->safe<1)dd*=q->safe;}
    if(dd<gb){gb=dd;gi=L->id[i];}
    gd=(q->k>0&&gd<1e8f)?smin(gd,dd,q->k):fminf(gd,dd);}
  if(gd<d){d=gd;hi=gi;}
  if(hit)*hit=hi;return d;}
