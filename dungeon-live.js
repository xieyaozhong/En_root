/* Word Relic — living models.
 *
 * Draws every hero, creature, guardian and traveller as real, lit, moving triangles instead of baked pictures, so a
 * model turns to any side, blends from one movement into the next and moves at the full rate of the screen.
 * dungeon-models.js asks for a character with paint(); all characters of a frame are drawn together at the start of
 * the next one, then copied into the game's canvas where they belong.  Where 3D drawing is missing, broken or too
 * slow, paint() returns nothing and the baked pictures are used as before.
 *
 * The triangles come from tools/forge (live.c, live.py): each shape of a model is cut into triangles once, and only
 * the few numbers that place, turn and bend the shapes change over time.
 */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DungeonLive = api;
})(typeof window !== 'undefined' ? window : null, function (root) {
  'use strict';
  const DATA = (root && root.DungeonLiveData) || (typeof require === 'function' ? (() => { try { return require('./dungeon-live-data.js'); } catch (e) { return null; } })() : null) || { v: '0', ids: [] };
  const BASE = 'assets/dungeon/live/', TAU = Math.PI * 2, PITCH = 17 * Math.PI / 180, ROWS = 24, ACROSS = 1024, CH = 16;
  const ELL = 0, CAP = 1, BOX = 2, SKIRT = 3, TORUS = 4, CYL = 5, BEZ = 6, BLADE = 7, SHEET = 8;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const known = new Set(DATA.ids);

  /* ---------------------------------------------------------------- *
   * Reading a model file
   * ---------------------------------------------------------------- */
  function unpack(buffer) {
    const bytes = new Uint8Array(buffer), jl = new DataView(buffer).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + jl)));
    let at = 4 + jl;
    const take = (Type, n) => { const s = Type.BYTES_PER_ELEMENT, out = new Uint8Array(n * s); for (let b = 0; b < s; b++) { const o = at + b * n; for (let i = 0; i < n; i++) out[i * s + b] = bytes[o + i]; } at += n * s; return new Type(out.buffer); };
    const nu = M.s, nv = M.v, N = nu * CH, head = [0, 1, 2, 3].map(() => take(Uint16Array, nu)), stat = take(Float32Array, nu * 19), low = take(Float32Array, N), mov = take(Uint16Array, M.m), rng = take(Float32Array, M.m), step = take(Uint16Array, M.k * M.m), di = take(Uint16Array, M.i), dp = take(Uint16Array, nv);
    const split = (Type, k) => { const all = take(Type, nv * k); return Array.from({ length: k }, (x, i) => all.subarray(i * nv, i * nv + nv)); }, pos = split(Uint16Array, 4), pc = split(Uint16Array, 3), nrm = split(Int8Array, 3), ao = take(Uint8Array, nv);
    for (let i = 1; i < di.length; i++) di[i] += di[i - 1];
    for (let i = 1; i < nv; i++) dp[i] += dp[i - 1];
    // corners, twenty bytes each
    const vb = new ArrayBuffer(nv * 20), u16 = new Uint16Array(vb), i8 = new Int8Array(vb);
    for (let i = 0; i < nv; i++) { const h = i * 10, b = i * 20; u16[h] = pos[0][i]; u16[h + 1] = pos[1][i]; u16[h + 2] = pos[2][i]; u16[h + 3] = pos[3][i]; u16[h + 4] = pc[0][i]; u16[h + 5] = pc[1][i]; u16[h + 6] = pc[2][i]; u16[h + 7] = dp[i]; i8[b + 16] = nrm[0][i]; i8[b + 17] = nrm[1][i]; i8[b + 18] = nrm[2][i]; i8[b + 19] = ao[i] - 128; }
    // key poses, with a spare before and two behind each movement so that blending never has to look for its neighbours
    const keys = new Float32Array(M.k * N), run = new Uint16Array(M.m);
    for (let k = 0; k < M.k; k++) { const o = k * N; keys.set(low, o); for (let j = 0; j < M.m; j++) { run[j] += step[k * M.m + j]; keys[o + mov[j]] = low[mov[j]] + run[j] / 65535 * rng[j]; } }
    const type = head[0], clips = {}; let total = 0; for (const n of Object.keys(M.clips)) total += M.clips[n][0] + 3;
    const K = new Float32Array(total * N); let from = 0, to = 0;
    const put = (src, ref) => { K.set(keys.subarray(src * N, src * N + N), to * N); if (ref >= 0) for (let i = 0; i < nu; i++) if (type[i] !== BEZ && type[i] !== SKIRT && type[i] !== SHEET) { const a = to * N + i * CH + 4, b = ref * N + i * CH + 4; if (K[a] * K[b] + K[a + 1] * K[b + 1] + K[a + 2] * K[b + 2] + K[a + 3] * K[b + 3] < 0) for (let e = 0; e < 4; e++) K[a + e] = -K[a + e]; } to++; };
    for (const name of Object.keys(M.clips)) {
      const [n, loop] = M.clips[name], start = to + 1; clips[name] = { at: start, n, loop: !!loop, key: from };
      to = start; put(from, -1); for (let i = 1; i < n; i++) put(from + i, to - 1);
      put(loop ? from : from + n - 1, to - 1); put(loop ? from + Math.min(1, n - 1) : from + n - 1, to - 1);
      const end = to; to = start - 1; put(loop ? from + n - 1 : from, start); to = end; from += n;
    }
    // what never moves about a shape, as a small picture the graphics chip can read
    const S = new Float32Array(nu * 4 * 5), reach = new Float32Array(nu);
    for (let i = 0; i < nu; i++) {
      const s = i * 19, row = r => (r * nu + i) * 4;
      S.set([head[0][i], head[1][i], head[2][i], head[3][i]], row(0)); for (let e = 0; e < 4; e++) { S[row(1) + e] = stat[s + e]; S[row(2) + e] = stat[s + 4 + e]; S[row(3) + e] = stat[s + 8 + e]; S[row(4) + e] = stat[s + 12 + e]; }
    }
    // how far a shape reaches beyond the points that place it
    const f16 = h => { const e = (h >> 10) & 31, m = h & 1023, v = e ? (1 + m / 1024) * Math.pow(2, e - 15) : m / 1024 * Math.pow(2, -14); return h & 32768 ? -v : v; };
    for (let i = 0; i < nv; i++) { const p = dp[i], t = type[p]; if (t === SKIRT || t === SHEET) continue; const x = f16(pos[0][i]), y = f16(pos[1][i]), z = f16(pos[2][i]), d = t === BEZ ? Math.hypot(x, y, z) : Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 0 ? 0 : Math.hypot(x, t === CAP || t === BLADE ? 0 : y, z); if (d > reach[p]) reach[p] = d; }
    const MT = new Float32Array(M.mats.length * 11 * 4);
    M.mats.forEach((m, i) => { for (let j = 0; j < 9; j++) for (let e = 0; e < 3; e++) MT[(i * 11 + j) * 4 + e] = m.c[j * 3 + e] / 255; const o = (i * 11 + 9) * 4; for (let e = 0; e < 8; e++) MT[o + e] = m.p[e]; });
    return { nu, nv, ni: M.i, N, type, stat, head, reach, clips, K, vb, ix: di, S, MT, mats: M.mats, faces: M.faces, tips: M.tip, scale: M.scale };
  }

  /* ---------------------------------------------------------------- *
   * Movement
   * ---------------------------------------------------------------- */
  /** Writes the pose at time t (0…1) of a movement, blended through its neighbouring key poses. */
  function sample(A, name, t, out, at) {
    const c = A.clips[name] || A.clips.idle, x = c.loop ? (((t % 1) + 1) % 1) * c.n : clamp(t, 0, 1) * (c.n - 1), i = Math.min(Math.floor(x), c.loop ? c.n - 1 : Math.max(0, c.n - 2)), f = x - i, f2 = f * f, f3 = f2 * f, N = A.N, K = A.K;
    const w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1, w2 = -1.5 * f3 + 2 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2;
    let a = (c.at + i - 1) * N, b = a + N, d = b + N, e = d + N;
    if (c.n === 1) { a = b = d = e = c.at * N; }
    for (let j = 0; j < N; j++) out[at + j] = K[a + j] * w0 + K[b + j] * w1 + K[d + j] * w2 + K[e + j] * w3;
    return c.key + Math.min(c.n - 1, Math.round(x) % (c.loop ? c.n : 1e9));
  }
  /** Moves the pose already in `out` towards another one. */
  function blend(A, out, at, from, w) {
    const T = A.type, v = 1 - w;
    for (let i = 0; i < A.nu; i++) {
      const o = at + i * CH, p = i * CH; let s = 1;
      if (T[i] !== BEZ && T[i] !== SKIRT && T[i] !== SHEET) s = out[o + 4] * from[p + 4] + out[o + 5] * from[p + 5] + out[o + 6] * from[p + 6] + out[o + 7] * from[p + 7] < 0 ? -1 : 1;
      for (let e = 0; e < CH; e++) out[o + e] = out[o + e] * v + from[p + e] * w * (s < 0 && e > 3 && e < 8 ? -1 : 1);
    }
  }
  /** Where a pose lies on the screen, in model units round the feet: [left, right, up, down]. */
  function bounds(A, d, at, cy, sy, cp, sp) {
    const T = A.type; let l = 0, r = 0, u = 0, b = 0;
    const dot = (x, y, z, q) => { const X = cy * x + sy * z, Z = -sy * x + cy * z, Y = y * cp - Z * sp; if (X - q < l) l = X - q; if (X + q > r) r = X + q; if (Y + q > u) u = Y + q; if (Y - q < b) b = Y - q; };
    for (let i = 0; i < A.nu; i++) {
      const o = at + i * CH, t = T[i];
      if (t === BEZ || t === SKIRT || t === SHEET) { const q = t === BEZ ? Math.max(d[o + 3], d[o + 7]) + Math.max(0, d[o + 11]) : t === SKIRT ? 0 : 0.6 + Math.abs(A.stat[i * 19 + 9]) + A.stat[i * 19 + 11] + A.stat[i * 19 + 8]; if (q < 0.02 && t !== SKIRT) continue;
        if (t === SHEET) { const n = 1 / (Math.hypot(d[o + 12], d[o + 13], d[o + 14]) || 1), X = d[o + 12] * n, Y = d[o + 13] * n, Z = d[o + 14] * n; for (let s = -1; s <= 1; s += 2) { const a = s * d[o + 3], b = s * d[o + 7], c = s * d[o + 11]; dot(d[o] + X * a, d[o + 1] + Y * a, d[o + 2] + Z * a, q); dot(d[o + 4] * 0.5 + (d[o] + d[o + 8]) * 0.25 + X * b, d[o + 5] * 0.5 + (d[o + 1] + d[o + 9]) * 0.25 + Y * b, d[o + 6] * 0.5 + (d[o + 2] + d[o + 10]) * 0.25 + Z * b, q); dot(d[o + 8] + X * c, d[o + 9] + Y * c, d[o + 10] + Z * c, q); } continue; }
        dot(d[o], d[o + 1], d[o + 2], t === SKIRT ? Math.max(d[o + 3], d[o + 7]) : q); if (t !== SKIRT) dot(d[o + 4] * 0.5 + d[o] * 0.25 + d[o + 8] * 0.25, d[o + 5] * 0.5 + d[o + 1] * 0.25 + d[o + 9] * 0.25, d[o + 6] * 0.5 + d[o + 2] * 0.25 + d[o + 10] * 0.25, q); dot(d[o + 8], d[o + 9], d[o + 10], t === SKIRT ? Math.max(d[o + 11], d[o + 12]) + d[o + 13] * 1.4 + 0.8 : q); }
      else if (t === CAP || t === BLADE) { const q = d[o + 8] * A.reach[i], x = d[o + 4], y = d[o + 5], z = d[o + 6], w = d[o + 7], n = 1 / (x * x + y * y + z * z + w * w || 1), L = d[o + 9], ux = 2 * (x * y - z * w) * n, uy = 1 - 2 * (x * x + z * z) * n, uz = 2 * (y * z + x * w) * n; if (d[o + 8] < 0.01) continue; dot(d[o], d[o + 1], d[o + 2], q); dot(d[o] + ux * L, d[o + 1] + uy * L, d[o + 2] + uz * L, q); }
      else { const q = Math.max(d[o + 8], t === 11 ? 2 : d[o + 9], d[o + 10]) * A.reach[i]; if (d[o + 8] < 0.01) continue; dot(d[o], d[o + 1], d[o + 2], Math.min(q, t === BOX ? Math.hypot(d[o + 8], d[o + 9], d[o + 10]) : q)); }
    }
    return [l, r, u, b];
  }

  /* ---------------------------------------------------------------- *
   * Shaders
   * ---------------------------------------------------------------- */
  const PLACE = `
layout(location=0) in vec4 aP;layout(location=1) in vec3 aC;layout(location=2) in vec4 aN;layout(location=3) in uint aI;
uniform sampler2D uDyn,uSta;uniform int uRow;uniform vec4 uTurn;
const float PI=3.14159265;vec4 H,G,D0,D1,D2,D3;
vec3 bz(float t){float u=1.-t;return D0.xyz*u*u+D1.xyz*2.*u*t+D2.xyz*t*t;}
vec3 bd(float t){return normalize(mix(D1.xyz-D0.xyz,D2.xyz-D1.xyz,t)+vec3(0.,1e-5,0.));}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 skirt(float u,float t,float du,float s){vec3 ax=bd(t);float w=D3.w>0.?D3.w*(.35+.65*t):0.,g=G.z+w+u*(2.*PI-2.*w)+du;vec3 rx=normalize(vec3(1.,0.,0.)-ax*ax.x),rz=cross(rx,ax);float r1=mix(D0.w,D2.w,t),r2=mix(D1.w,D3.x,t),sa=sin(g),ca=cos(g),f=D3.y*t*(sin(G.y*g+D3.z)+.45*sin((G.y*2.+1.)*g-D3.z*1.7)),R=1./sqrt(sa*sa/(r1*r1+1e-6)+ca*ca/(r2*r2+1e-6))+f+s*G.x;return bz(t)+rx*(R*sa)-rz*(R*ca);}
vec3 sheet(float u,float t,float s){vec3 ax=bd(t),sx=normalize(D3.xyz-ax*dot(D3.xyz,ax)),nn=cross(sx,ax);float w=t<.5?mix(D0.w,D1.w,t*2.):mix(D1.w,D2.w,t*2.-1.),o=G.y*u*u+G.w*(.25+.75*t)*sin(G.z*u*PI*.5+D3.w);return bz(t)+sx*(u*w)+nn*(o+s*G.x);}
float brim(vec2 p,out float r){r=length(p);float a=atan(p.x*D2.x,p.y*D2.z);return -G.x*r*r+G.z*r*r*sin(G.y*a+D3.x);}
void place(out vec3 P,out vec3 N){int i=int(aI),x=i*4;H=texelFetch(uSta,ivec2(i,0),0);G=texelFetch(uSta,ivec2(i,3),0);D0=texelFetch(uDyn,ivec2(x,uRow),0);D1=texelFetch(uDyn,ivec2(x+1,uRow),0);D2=texelFetch(uDyn,ivec2(x+2,uRow),0);D3=texelFetch(uDyn,ivec2(x+3,uRow),0);int ty=int(H.x);
if(ty==6){float t=aP.w;vec3 T=bd(t),X=normalize(cross(T,D3.xyz)),Z=cross(X,T);float r=mix(D0.w,D1.w,t)+D2.w*sin(PI*t);P=bz(t)+r*(X*aP.x+T*aP.y+Z*aP.z);N=X*aN.x+T*aN.y+Z*aN.z;}
else if(ty==3){float t=aP.w,h=t>.5?-.03:.03;P=skirt(aP.x,t,0.,aP.y*1.);vec3 e=skirt(aP.x,t,.03,aP.y)-P,f=(skirt(aP.x,t+h,0.,aP.y)-P)*sign(h);N=cross(f,e)*aP.y;}
else if(ty==8){float t=aP.w,h=t>.5?-.03:.03,g=aP.x>0.?-.03:.03;P=sheet(aP.x,t,aP.y);vec3 e=(sheet(aP.x+g,t,aP.y)-P)*sign(g),f=(sheet(aP.x,t+h,aP.y)-P)*sign(h);N=cross(e,f)*aP.y;}
else{vec4 q=normalize(D1);vec3 l=aP.xyz*D2.xyz,m=aN.xyz/max(D2.xyz,vec3(1e-3));if(ty==11){float r,r2,h=brim(aP.xz,r),hx=brim(aP.xz+vec2(.03,0.),r2),hz=brim(aP.xz+vec2(0.,.03),r2);l.y=h+aP.y*G.w*(1.15-.35*r);m=vec3(-(hx-h)/(.03*D2.x),1.,-(hz-h)/(.03*D2.z))*aP.y;}P=D0.xyz+qr(q,l);N=qr(q,m);}
N=normalize(N+vec3(0.,1e-6,0.));P=vec3(uTurn.x*P.x+uTurn.y*P.z,P.y,-uTurn.y*P.x+uTurn.x*P.z);N=vec3(uTurn.x*N.x+uTurn.y*N.z,N.y,-uTurn.y*N.x+uTurn.x*N.z);}`;
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
  // the lamp stands up and to the left of the viewer, whatever way the model faces
  const LAMP = (() => {
    const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, K = unit([-0.52, 0.70, 0.60]), X = unit([K[2], 0, -K[0]]), Y = [K[1] * X[2], K[2] * X[0] - K[0] * X[2], -K[1] * X[0]];
    return 'const vec3 ' + Object.entries({ LK: K, LR: unit([0.62, 0.42, -0.66]), LF: unit([0.55, 0.25, 0.75]), LX: X, LY: Y }).map(([n, v]) => `${n}=vec3(${v.map(x => x.toFixed(6)).join(',')})`).join(',') + ';\n';
  })();
  const VS = HEAD + LAMP + PLACE + `
uniform vec4 uCell;uniform vec4 uSun;out vec3 vN,vC,vS;out vec2 vD;flat out int vI;out float vA;
void main(){vec3 P,N;place(P,N);float cp=uTurn.z,sp=uTurn.w;gl_Position=vec4(uCell.x*P.x+uCell.z,uCell.y*(P.y*cp-P.z*sp)+uCell.w,(-P.y*sp-P.z*cp+texelFetch(uSta,ivec2(int(aI),4),0).w)/300.,1.);vN=N;vC=aC;vI=int(aI);vA=aN.w*.5+.5;vD=vec2(-P.y*sp-P.z*cp,P.y);
vec3 q=P+N*.7-vec3(0.,uSun.x,0.);vS=vec3(dot(q,LX),dot(q,LY),-dot(q,LK))*uSun.y;}`;
  const VSUN = HEAD + LAMP + PLACE + `
uniform vec4 uSun;void main(){vec3 P,N;place(P,N);vec3 q=P-vec3(0.,uSun.x,0.);gl_Position=vec4(dot(q,LX)*uSun.y,dot(q,LY)*uSun.y,-dot(q,LK)*uSun.y,1.);}`;
  const FSUN = HEAD + 'void main(){}';
  const FS = HEAD + LAMP + `
in vec3 vN,vC,vS;in vec2 vD;flat in int vI;in float vA;uniform sampler2D uSta,uMat,uDark;uniform vec4 uTurn,uSpot;uniform vec4 uF[16];uniform float uSun4;
out vec4 oC;const float TAU=6.2831853;
float h1(uint n){n=(n<<13)^n;return 1.-float((n*(n*n*15731u+789221u)+1376312589u)&0x7fffffffu)/1073741824.;}
float h3(ivec3 p){return h1(uint(p.x+p.y*57+p.z*131));}
float vn(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=p-vec3(i);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+ivec3(1,0,0)),f.x),mix(h3(i+ivec3(0,1,0)),h3(i+ivec3(1,1,0)),f.x),f.y),mix(mix(h3(i+ivec3(0,0,1)),h3(i+ivec3(1,0,1)),f.x),mix(h3(i+ivec3(0,1,1)),h3(i+ivec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return .5*vn(p)+.25*vn(p*2.03)+.125*vn(p*4.1209);}
float tone;bool lit;
int face(vec3 h,int base,int slot){vec4 a=uF[slot*4],b=uF[slot*4+1],c=uF[slot*4+2],d=uF[slot*4+3];int iris=int(b.x),white=int(b.y),lash=int(b.z),brow=int(b.w),mouth=int(c.x),blush=int(c.y);float mw=c.z,nose=c.w,style=d.x,look=d.y,tilt=d.z,open=d.w;float x=h.x,y=h.y;if(h.z<.05)return base;int m=base;float bl=abs(x);
if(blush>0){vec2 e=vec2((bl-(a.x+.10))/.17,(y-(a.y-a.w*1.25))/.085);float k=dot(e,e);if(k<1.)m=blush;}
if(nose>0.&&abs(x)<.05&&abs(y-(a.y-a.w*1.12))<.032)tone-=1.5;
if(mouth>0){float my=a.y-a.w*2.05,cv=.10*(x*x)/(mw*mw+.001);if(open>.05){float p=x/(mw*.8),q=(y-my)/(.10*open+.02);if(p*p+q*q<1.){tone=q<-.35?5.2:2.6;lit=true;return mouth;}}else if(bl<mw&&abs(y-my-cv)<.026*(1.15-.6*bl/mw)){lit=true;tone=3.;return mouth;}}
float s=x<0.?-1.:1.,u=(x*s-a.x)/a.z,v=(y-a.y)/a.w,bv=(y-a.y-a.w*1.42)-tilt*u*.12+u*u*.035;if(brow>0&&abs(u)<1.12&&abs(bv)<.034*(1.25-.45*u)){lit=true;tone=3.6;return brow;}
if(style>.5&&style<1.5){float q=v+.10+.5*u*u-.25;if(abs(u)<1.05&&abs(q)<.15){lit=true;tone=3.;return lash;}return m;}
if(style>3.5){float q=abs(v)*.9-(.55+u*.6);if(abs(u)<1.&&abs(v)<.62&&abs(q)<.24){lit=true;tone=3.;return lash;}return m;}
if(style>1.5&&style<2.5){float up=.46+.44*u-.30*u*u,lo=-.74+.42*u*u;if(abs(u)<1.1&&v<up+.32&&v>up){lit=true;tone=1.4;return lash;}if(abs(u)<1.&&v<=up&&v>lo){lit=true;float e=u*u*.7+(v+.12)*(v+.12)*1.6;tone=e<.09?7.:6.3-2.7*e;return iris;}if(abs(u)<.92&&v<=lo&&v>lo-.13){lit=true;tone=2.2;return lash;}return m;}
if(style>2.5){float e=u*u+v*v;if(e<1.){lit=true;vec2 g=vec2(u*s+.35,v-.38),g2=vec2(u*s-.32,v+.42);if(dot(g,g)<.11||dot(g2,g2)<.03){tone=7.;return white;}tone=3.4-1.6*v;return iris;}if(e<1.35){lit=true;tone=2.;return lash;}return m;}
float top=1.-.42*u*u-.10*u,bot=-1.+.55*u*u;
if(abs(u)<1.12&&v>top-.26&&v<top+.14+(u>.5?.16*(u-.3):0.)){lit=true;tone=3.;return lash;}
if(abs(u)<.98&&v<=top-.26&&v>bot){lit=true;vec2 i=vec2((u*s-look*.9)/.68,(v+.08)/.95);float r=dot(i,i);vec2 g=vec2((i.x+.36)/.30,(i.y-.40)/.33),g2=vec2((i.x-.34)/.17,(i.y+.42)/.17);
if(dot(g,g)<1.||dot(g2,g2)<1.){tone=7.;return white;}if(r<.17){tone=.8;return iris;}if(r<1.){float rim=smoothstep(.78,1.,r);tone=mix(mix(2.,7.,smoothstep(.45,-.85,i.y)),1.1,rim);float ray=sin(atan(i.x,i.y)*9.);tone+=ray*.35*(1.-rim);return iris;}
tone=v>top-.62?3.9:6.4;return white;}
if(abs(u)<.74&&abs(v-bot)<.085){tone-=1.3;}return m;}
int surf(int pat,int ty,vec4 A,vec4 B,vec3 Q,vec3 c,vec3 n,int mat){float len=Q.x;int base=mat;
if(pat==1){float t=c.x;if(t>A.x&&t<A.y)mat=int(A.z);if(A.w>0.&&abs(t-A.w)<.012)mat=int(A.z);if(A.w<0.&&c.z<0.&&t>.10&&t<A.x-.02&&abs(abs(c.y)+A.w)<.42)mat=int(A.z);if(mat!=base&&t>A.x&&t<A.y){float e=min(t-A.x,A.y-t)*len;if(e<.45)tone-=1.;}
if(B.x>0.&&t>B.x&&t<A.x-.03){float a=ty==8?c.z*B.y*.5:atan(c.y,c.z)*B.y/TAU;a-=floor(a);float tt=(t-B.x)/(A.x-.03-B.x),k=abs(a-.5)*2.+abs(tt-.5)*2.;if(k<.62){mat=int(A.z);if(k<.22)tone+=1.4;}}
if(B.z>0.&&mat==base){float v=t*len,cs=B.w>0.?B.w:6.,row=floor(v/cs),u=c.y/cs;if(ty!=8){float R=mix(Q.y,Q.z,clamp((row+.5)*cs/len,0.,1.)),k=max(3.,floor(TAU*R/cs+.5));u=(atan(c.y,c.z)/TAU+.5)*k;cs=mix(cs,TAU*R/k,.5);}vec2 g=vec2(u,v/(B.w>0.?B.w:6.));ivec2 i=ivec2(floor(g));vec2 j=vec2(h3(ivec3(i,1)),h3(ivec3(i,2)))*.28+.5,d=abs(g-vec2(i)-j)*cs;float z=.75+.55*h3(ivec3(i,5));if(h3(ivec3(i,7))>-.35&&(d.x+d.y<z*1.05||(d.x<.26&&d.y<z*2.)||(d.y<.26&&d.x<z*2.)))mat=int(B.z);}}
else if(pat==2)mat=face(c,mat,int(A.x));
else if(pat==3){float fy=c.y*A.x,row=floor(fy),a=atan(c.x,c.z)*A.y+mod(row,2.)*.5;a-=floor(a);float b=fy-row,r=(a-.5)*(a-.5)*3.2+(1.-b)*(1.-b);tone+=r>1.?-1.6*A.z:(r<.4?.7*A.z:0.);}
else if(pat==4){float a=fract(c.y*A.x+A.w);if(a<A.y)mat=int(A.z);}
else if(pat==5)tone+=fbm(vec3(c.x*A.x,c.y*A.y,c.z*A.x))*A.z*1.15;
else if(pat==6){float a=(ty==6||ty==1)?atan(c.x,c.y)*A.x:atan(c.x,c.z)*A.x+c.y*.05;tone+=sin(a*3.+sin(a*1.7)*1.4)*A.y+sin(a*9.+sin(a*4.1)*2.)*A.y*.45;}
else if(pat==7){vec3 u=normalize(c)*A.x;ivec3 i=ivec3(floor(u));float best=9.;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int d=-1;d<2;d++){ivec3 q=i+ivec3(a,b,d);if(h3(q+ivec3(3,5,0))>-.25){vec3 o=vec3(q)+.5+.38*vec3(h3(q),h3(q+ivec3(7,0,0)),h3(q+ivec3(0,7,0)));best=min(best,length(u-o));}}if(best<A.y){mat=int(A.z);if(best>A.y-.06)tone-=.8;}else if(best<A.y+.09)tone-=1.1;}
else if(pat==8){float a=fract(atan(c.x,c.z)*A.x/TAU);if(a<A.y)mat=int(A.z);}
else if(pat==10){if(c.x*A.x>A.y)mat=int(A.z);}
else if(pat==11){float a=fract(length(vec2(c.x,A.w>0.?c.z:c.y))*A.x);if(a<A.y)mat=int(A.z);}
else if(pat==12){if(fbm(c*A.x+vec3(3.,7.,1.))>A.y)mat=int(A.z);}
else if(pat==13){vec2 q=c.xy/A.x;float a=abs(q.x)+abs(q.y);if(c.z>0.&&((a>.82&&a<1.)||(abs(q.x)<.10&&abs(q.y)<1.25&&abs(q.y)>.3)||(abs(q.x-q.y*.5)<.1&&a<.6)))mat=int(A.y);}
else if(pat==14){float a=fract(c.y*A.x+c.x*A.y);if(a<.14||abs(abs(c.y)-1.)<.08||c.x>.955)mat=int(A.z);}
else if(pat==15){float a=fract(c.x*A.x+abs(c.y)*.8);if(a<.14)tone-=1.6;else if(a<.3)tone+=.5;if(abs(c.y)<.08)tone+=1.3;}
return mat;}
vec3 ramp(int m,float t){t=clamp(t,0.,7.);float i=floor(t),f=smoothstep(.12,.88,t-i);return mix(texelFetch(uMat,ivec2(int(i),m),0).rgb,texelFetch(uMat,ivec2(int(min(i+1.,7.)),m),0).rgb,f);}
void main(){if(vD.y<-.4)discard;vec4 H=texelFetch(uSta,ivec2(vI,0),0),A=texelFetch(uSta,ivec2(vI,1),0),B=texelFetch(uSta,ivec2(vI,2),0);vec3 Q=texelFetch(uSta,ivec2(vI,4),0).xyz;int base=int(H.y);vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;tone=0.;lit=false;
int m=surf(int(H.w),int(H.x),A,B,Q,vC,N,base);float add=tone;vec4 q=texelFetch(uMat,ivec2(9,m),0),w=texelFetch(uMat,ivec2(10,m),0);
float ao=vA,ndl=dot(N,LK),sh=uSun4<0.?.9*smoothstep(-.25,.05,ndl):0.;
if(uSun4>=0.&&ndl>-.25){vec3 L=vS*.5+.5;vec2 T=(L.xy*uSpot.zw+uSpot.xy)*vec2(textureSize(uDark,0)),f=fract(T);ivec2 b=ivec2(T)-1;L.z-=uSun4;for(int j=0;j<9;j++){ivec2 o=ivec2(j%3,j/3);if(texelFetch(uDark,b+o,0).r>=L.z)sh+=(o.x==0?1.-f.x:o.x==1?1.:f.x)*(o.y==0?1.-f.y:o.y==1?1.:f.y);}sh*=.25*smoothstep(-.25,.05,ndl);}
if(w.z>0.){sh=w.z+(1.-w.z)*sh;ao=.45+.55*ao;}float k=clamp((ndl+w.x)/(1.+w.x),0.,1.),fl=max(dot(N,LF),0.),sky=.5+.5*N.y;vec3 V=vec3(0.,uTurn.w,uTurn.z),hv=normalize(LK+V);float sp=q.x>0.?pow(max(dot(N,hv),0.),q.y)*q.x*(.25+.75*sh):0.;
float l=.30*(.55+.75*sky)*ao+.78*k*(.18+.82*sh)*(.55+.45*ao)+.16*fl*ao+w.y,t=l*6.4-.35+sp*3.2;if(lit)t=add;else t+=add;if(q.w>0.&&!lit)t=mix(t,4.6+1.8*max(dot(N,V),0.),min(q.w,1.));
if(!lit){int kind=int(w.w+.5);float up=dot(N,normalize(vec3(-.12,1.,.18)));if(kind==3)t+=1.5*(smoothstep(.30,.42,up)-smoothstep(.52,.70,up))*(.35+.65*sh)-1.1*smoothstep(.02,-.38,up)+.5*smoothstep(-.55,-.8,up);else if(kind==5)t+=1.25*(smoothstep(.36,.46,up)-smoothstep(.56,.68,up))*(.3+.7*sh);}
vec3 col=ramp(m,t);if(w.w>3.5&&w.w<4.5&&!lit){float e=smoothstep(.12,.42,k*sh)*(1.-smoothstep(.45,.85,k*sh));col*=mix(vec3(1.),vec3(1.05,.93,.90),e);}float fr=1.-max(dot(N,V),0.),rim=pow(fr,1.7)*clamp(dot(N,LR)*1.5+.1,0.,1.)*q.z*(.35+.65*ao);col=mix(col,vec3(.77,.91,1.),lit?0.:.46*smoothstep(.20,.52,rim));
oC=vec4(col,(mod(H.z,126.)+1.+(q.w>.5?128.:0.))/255.);}`;
  const VFLAT = HEAD + 'uniform vec4 uRect;void main(){vec2 p=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));gl_Position=vec4(uRect.xy+p*uRect.zw,0.,1.);}';
  // Four samples make one point of the picture; ink runs where one part stands well in front of another.
  const FOUT = HEAD + `uniform sampler2D uCol,uAux;uniform vec4 uLine,uTint,uFlash,uSpec;uniform int uFine;out vec4 o;
float dep(ivec2 p){return texelFetch(uAux,p,0).r*600.;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy)*uFine,sz=textureSize(uAux,0);vec3 c=vec3(0.);float a=0.,far=0.;int n=uFine*uFine,R=uFine;
for(int i=0;i<n;i++){ivec2 s=p+ivec2(i%uFine,i/uFine);float d=dep(s),e=0.;bool on=d<599.9;vec4 k0=on?texelFetch(uCol,s,0):vec4(0.);float who=floor(k0.a*255.+.5);ivec2 nb=ivec2(0);float nd=1e9;
for(int j=0;j<4;j++){ivec2 q=s+ivec2(j==0?R:j==1?-R:0,j==2?R:j==3?-R:0);q=clamp(q,ivec2(0),sz-1);float dy=dep(q);if(dy>599.9)continue;if(on){float dd=d-dy;if(dd>4.||(dd>1.1&&floor(texelFetch(uCol,q,0).a*255.+.5)!=who))e=max(e,dd);}else if(dy<nd){nd=dy;nb=q;}}
if(on){vec3 k=k0.rgb;if(e>1.1&&who<128.){float z=smoothstep(1.1,3.8,e);k=mix(k,k*k*.42+vec3(.028,.018,.05),.42+.5*z);}c+=k;a+=1.;}
else if(nd<1e8){vec4 k1=texelFetch(uCol,nb,0);vec3 k=k1.rgb;c+=k1.a>.5?k*.62:k*k*.34+vec3(.03,.02,.055);a+=1.;}}
float f=float(n);c/=f;a/=f;
if(uFlash.a>0.)c=mix(c,uFlash.rgb*a,uFlash.a);if(uTint.a>0.)c=mix(c,uTint.rgb*a,uTint.a);
if(uLine.a>0.&&a<1.){float g=0.;for(int j=0;j<12;j++){float w=float(j)*.5235988;vec2 q=vec2(gl_FragCoord.xy)*float(uFine)+vec2(cos(w),sin(w))*uSpec.y*float(uFine);g=max(g,step(dep(clamp(ivec2(q),ivec2(0),sz-1)),599.9)*.85);q=vec2(gl_FragCoord.xy)*float(uFine)+vec2(cos(w+.26),sin(w+.26))*uSpec.y*.62*float(uFine);g=max(g,step(dep(clamp(ivec2(q),ivec2(0),sz-1)),599.9));}g*=uLine.a*(1.-a);c+=uLine.rgb*g;a+=g;}
if(uSpec.x>0.){vec2 q=floor(gl_FragCoord.xy/2.);float r=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);r=mix(r,fract(sin(dot(floor(q/3.),vec2(39.3,11.1)))*24634.63),.55);float e=r-uSpec.x*1.02;if(e<0.){o=vec4(0.);return;}if(e<.10)c=mix(c,vec3(1.,.92,.72)*a,.75*(1.-e/.10));}
o=vec4(c,a);}`;

  /* ---------------------------------------------------------------- *
   * The graphics side
   * ---------------------------------------------------------------- */
  let G = null, why = 'not started';
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error((t === gl.VERTEX_SHADER ? 'vertex: ' : 'fragment: ') + gl.getShaderInfoLog(h)); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  const texture = (gl, w, h, inner, format, type, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data || null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
  const SHADE = 256, SHX = 6, SHY = 4;   // shadow sheet: one square cell for each character. Compared by hand: a comparing sampler answers "all dark" on Apple's simulated chip.
  function build(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !soft });
    if (!gl) throw new Error('no 3D drawing here');
    // A processor pretending to be a graphics chip manages a few pictures a second; the baked ones suit it better.
    const info = gl.getExtension('WEBGL_debug_renderer_info'), chip = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); if (!soft && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(chip)) throw new Error('drawn without a graphics chip: ' + chip);
    const g = { gl, canvas, main: program(gl, VS, FS), sun: program(gl, VSUN, FSUN), out: program(gl, VFLAT, FOUT), models: new Map(), w: 0, h: 0, fine: 2, dyn: new Float32Array(ACROSS * 4 * ROWS), dynT: null, empty: gl.createVertexArray() };
    g.dynT = texture(gl, ACROSS, ROWS, gl.RGBA32F, gl.RGBA, gl.FLOAT);
    g.dark = texture(gl, SHADE * SHX, SHADE * SHY, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    g.sunF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, g.sunF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, g.dark, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no shadow sheet');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return g;
  }
  function sheet(g, w, h, fine) {
    const gl = g.gl; if (g.w === w && g.h === h && g.fine === fine && g.F) return;
    g.w = w; g.h = h; g.fine = fine; if (g.canvas.width !== w) g.canvas.width = w; if (g.canvas.height !== h) g.canvas.height = h;
    for (const t of [g.col, g.aux]) if (t) gl.deleteTexture(t); if (!g.F) g.F = gl.createFramebuffer();
    g.col = texture(gl, w * fine, h * fine, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE); g.aux = texture(gl, w * fine, h * fine, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.F); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.col, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, g.aux, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no drawing sheet');
  }
  function hold(g, A) {
    let m = g.models.get(A); if (m) return m;
    const gl = g.gl; m = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer() };
    gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, A.vb, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, A.ix, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.HALF_FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.HALF_FLOAT, false, 20, 8); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_SHORT, 20, 14); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 20, 16);
    gl.bindVertexArray(null); m.sta = texture(gl, A.nu, 5, gl.RGBA32F, gl.RGBA, gl.FLOAT, A.S); m.mat = texture(gl, 11, A.mats.length, gl.RGBA32F, gl.RGBA, gl.FLOAT, A.MT); g.models.set(A, m); return m;
  }
  const bind = (gl, unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, unit); };

  /* ---------------------------------------------------------------- *
   * Models on hand
   * ---------------------------------------------------------------- */
  const store = new Map(); let tick = 0, soft = false;
  // Opened from a folder on disk, a page may not fetch files; the download edition carries them as scripts that call put().
  const given = new Map(), put = (id, text) => given.set(id, text);
  async function read(id) {
    let body;
    if (root.location.protocol === 'file:') { await new Promise((done, no) => { const s = document.createElement('script'); s.src = BASE + id + '.js'; s.onload = done; s.onerror = () => no(new Error('no file')); document.head.append(s); }); const t = atob(given.get(id)), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); given.delete(id); body = new Blob([b]).stream(); }
    else { const r = await fetch(BASE + id + '.bin?v=' + DATA.v); if (!r.ok) throw new Error(String(r.status)); body = r.body; }
    return unpack(await new Response(body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  }
  function load(id) {
    let e = store.get(id); if (e && (e.state !== 'idle')) { e.used = ++tick; return e; }
    if (!known.has(id)) return null;
    if (!e) { e = { id, state: 'idle', model: null, used: 0, tries: 0, wait: [] }; store.set(id, e); }
    e.state = 'loading'; e.tries++; e.used = ++tick;
    read(id).then(m => { e.model = m; e.state = 'ready'; }, () => { e.state = e.tries < 3 ? 'idle' : 'error'; if (e.tries < 3) setTimeout(() => load(id), 700 * e.tries); }).then(() => { const w = e.wait; e.wait = []; for (const f of w) f(e.state === 'ready'); });
    return e;
  }

  /* ---------------------------------------------------------------- *
   * One frame
   * ---------------------------------------------------------------- */
  let queue = [], stamp = 0; const stats = { ms: 0, n: 0, drawn: 0 };
  const rgb = (() => { const seen = new Map(); return c => { let v = seen.get(c); if (!v) { const h = /^#([0-9a-f]{3,6})$/i.exec(String(c || '')); let s = h ? h[1] : 'ffffff'; if (s.length === 3) s = s.replace(/./g, '$&$&'); v = [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) / 255); seen.set(c, v); } return v; }; })();
  /** Draws everything that was asked for since the last call.  Call it once, before the frame uses any of it. */
  function flush(only) {
    if (!only && !checked) check();
    const list = only || queue; if (!only) queue = []; if (!G || !list.length) return;
    const gl = G.gl, t0 = root.performance ? root.performance.now() : 0; if (gl.isContextLost()) { fail('lost'); return; }
    const n = Math.min(list.length, ROWS), dyn = G.dyn, cells = []; let x = 0, y = 0, high = 0; const W = 1024;
    for (let i = 0; i < n; i++) {
      const q = list[i], A = q.A, L = q.look, at = i * ACROSS * 4, E = q.mem;
      // A new movement grows out of whatever the body was doing when it began.
      if (E.id !== q.id) { E.id = q.id; E.pose = E.snap = null; } if (L.fresh && E.pose) { const s = E.snap || new Float32Array(A.N); E.snap = E.pose; E.pose = s; }
      q.key = sample(A, L.clip, L.t, dyn, at); if (L.mix > 0.004 && E.snap) blend(A, dyn, at, E.snap, L.mix);
      if (!E.pose) E.pose = new Float32Array(A.N); E.pose.set(dyn.subarray(at, at + A.N));
      if (L.sway) sway(A, dyn, at, L.sway, L.spin || 0);
      const cy = Math.cos(L.yaw), sy = Math.sin(L.yaw), tilt = L.pitch === undefined ? PITCH : L.pitch; q.cp = Math.cos(tilt); q.sp = Math.sin(tilt); const b = bounds(A, dyn, at, cy, sy, q.cp, q.sp), pad = 3 + (q.line ? q.lineW : 0), k = q.k;
      q.cy = cy; q.sy = sy; q.ox = Math.ceil(-b[0] * k) + pad; q.oy = Math.ceil(b[2] * k) + pad; q.w = q.ox + Math.ceil(b[1] * k) + pad; q.h = q.oy + Math.ceil(Math.max(-b[3], 1) * k) + pad; if (L.frame) { const [l, u, r, d] = L.frame; q.ox = Math.min(q.ox, l); q.oy = Math.min(q.oy, u); q.w = Math.max(8, Math.min(q.w, q.ox + r)); q.h = Math.max(8, Math.min(q.h, q.oy + d)); }
      q.w = Math.min(q.w, 2040); q.h = Math.min(q.h, 2040); q.row = i; q.high = Math.max(b[2] + 6, 30); cells.push(q);
    }
    // place the cells on the sheet, tall ones first
    const need = Math.max(W, ...cells.map(q => q.w)); for (const q of cells.slice().sort((a, b) => b.h - a.h)) { if (x + q.w > need) { x = 0; y += high; high = 0; } q.x = x; q.y = y; x += q.w; high = Math.max(high, q.h); }
    const sw = Math.max(G.w, Math.ceil(need / 256) * 256), sh = Math.max(Math.min(G.h, 4096), Math.ceil((y + high) / 256) * 256); if (!only || !G.w || sw > G.w || sh > G.h) sheet(G, Math.min(sw, 2048), Math.min(sh, 2048), quality.fine);
    for (const q of cells) q.m = hold(G, q.A); const fine = G.fine; gl.disable(gl.BLEND); gl.bindVertexArray(null); bind(gl, 0, G.dynT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ACROSS, n, gl.RGBA, gl.FLOAT, dyn.subarray(0, n * ACROSS * 4));
    // what the lamp sees
    const cs = SHADE; gl.bindFramebuffer(gl.FRAMEBUFFER, G.sunF); gl.viewport(0, 0, cs * SHX, cs * SHY); gl.disable(gl.SCISSOR_TEST); gl.colorMask(false, false, false, false); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.useProgram(G.sun.p); let u = G.sun.u; gl.uniform1i(u.uDyn, 0);
    for (const q of cells) { const m = q.m, R = q.high * 0.5 + 34; q.sunR = 1 / R; q.sunY = q.high * 0.5; q.sx = (q.row % SHX) * cs; q.sy0 = Math.floor(q.row / SHX) * cs; gl.viewport(q.sx, q.sy0, cs, cs); bind(gl, 1, m.sta, u.uSta); gl.uniform1i(u.uRow, q.row); gl.uniform4f(u.uTurn, q.cy, q.sy, 1, 0); gl.uniform4f(u.uSun, q.sunY, q.sunR, 0, 0); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, q.A.ni, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
    // the models themselves, finer than they are shown
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.F); gl.viewport(0, 0, G.w * fine, G.h * fine); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(G.main.p); u = G.main.u; gl.uniform1i(u.uDyn, 0); bind(gl, 3, G.dark, u.uDark);
    for (const q of cells) {
      const m = q.m, k = q.k; gl.viewport(q.x * fine, (G.h - q.y - q.h) * fine, q.w * fine, q.h * fine); bind(gl, 1, m.sta, u.uSta); bind(gl, 2, m.mat, u.uMat); gl.uniform1i(u.uRow, q.row); gl.uniform4f(u.uTurn, q.cy, q.sy, q.cp, q.sp);
      gl.uniform4f(u.uCell, 2 * k / q.w, 2 * k / q.h, 2 * q.ox / q.w - 1, 1 - 2 * q.oy / q.h); gl.uniform4f(u.uSun, q.sunY, q.sunR, 0, 0); gl.uniform1f(u.uSun4, quality.dark ? 0.9 * q.sunR * 0.5 : -1); gl.uniform4f(u.uSpot, (q.row % SHX) / SHX, Math.floor(q.row / SHX) / SHY, 1 / SHX, 1 / SHY); gl.uniform4fv(u.uF, faces(q)); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, q.A.ni, gl.UNSIGNED_SHORT, 0);
    }
    // down to the size shown, with ink lines
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, G.w, G.h); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(G.out.p); u = G.out.u; bind(gl, 4, G.col, u.uCol); bind(gl, 5, G.aux, u.uAux); gl.uniform1i(u.uFine, fine); gl.bindVertexArray(G.empty);
    for (const q of cells) {
      gl.uniform4f(u.uRect, q.x / G.w * 2 - 1, 1 - (q.y + q.h) / G.h * 2, q.w / G.w * 2, q.h / G.h * 2); const L = q.line ? rgb(q.line) : [0, 0, 0], T = q.tint ? rgb(q.tint) : [0, 0, 0], B = q.flash > 0.02 ? rgb(q.flashColor || '#fffaf0') : [0, 0, 0];
      gl.uniform4f(u.uLine, L[0], L[1], L[2], q.line ? q.lineA : 0); gl.uniform4f(u.uTint, T[0], T[1], T[2], q.tint ? q.tintA : 0); gl.uniform4f(u.uFlash, B[0], B[1], B[2], q.flash > 0.02 ? clamp(q.flash, 0, 1) : 0); gl.uniform4f(u.uSpec, q.dissolve || 0, q.lineW || 0, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      q.mem.cell = { x: q.x, y: q.y, w: q.w, h: q.h, ox: q.ox, oy: q.oy, k: q.k, stamp: stamp + 1, id: q.id };
    }
    gl.bindVertexArray(null); stamp++; stats.n = n; stats.drawn++; if (t0) stats.ms += (root.performance.now() - t0 - stats.ms) * 0.1;
  }
  const FB = new Float32Array(64);
  function faces(q) {
    const A = q.A, L = q.look; FB.fill(0);
    A.faces.forEach((f, i) => { const o = i * 16, k = f.k[Math.min(q.key, f.k.length - 1)]; FB.set(f.a, o); FB.set(f.m, o + 4); FB[o + 10] = f.w; FB[o + 11] = f.n; FB[o + 12] = L.blink && k[0] === 0 ? 1 : k[0]; FB[o + 13] = k[1]; FB[o + 14] = k[2]; FB[o + 15] = L.talk ? Math.max(k[3], L.talk) : k[3]; });
    return FB;
  }
  /** Lets coats, capes and hair trail behind: s = push in model space, spin = how fast the body turns. */
  function sway(A, d, at, s, spin) {
    const T = A.type, F = A.stat;
    for (let i = 0; i < A.nu; i++) {
      const a = F[i * 19 + 16], b = F[i * 19 + 17], c = F[i * 19 + 18]; if (!a && !b && !c) continue;
      const o = at + i * CH, bent = T[i] === BEZ || T[i] === SKIRT || T[i] === SHEET, x = d[o + (bent ? 8 : 0)], z = d[o + (bent ? 10 : 2)], px = s[0] - spin * z, pz = s[2] + spin * x;
      d[o] += px * a; d[o + 1] += s[1] * a; d[o + 2] += pz * a; if (bent) { d[o + 4] += px * b; d[o + 5] += s[1] * b; d[o + 6] += pz * b; d[o + 8] += px * c; d[o + 9] += s[1] * c; d[o + 10] += pz * c; }
    }
  }
  /** The weapon's tip at some moment of a movement, in model units. */
  function tip(A, name, t) { const c = A.clips[name] || A.clips.idle, x = c.loop ? (((t % 1) + 1) % 1) * c.n : clamp(t, 0, 1) * (c.n - 1), i = Math.floor(x), f = x - i, a = A.tips[c.key + Math.min(i, c.n - 1)], b = A.tips[c.key + (c.loop ? (i + 1) % c.n : Math.min(i + 1, c.n - 1))]; return [0, 1, 2].map(e => a[e] + (b[e] - a[e]) * f); }

  /** Asks for a character.  Returns the picture from the last frame, or null while there is none. */
  function paint(mem, id, look, k, o) {
    if (!G) return null; const e = store.get(id) || load(id); if (!e || e.state !== 'ready') { if (e && e.state === 'idle') load(id); return null; }
    e.used = ++tick; const q = { mem, id, A: e.model, look, k: k * e.model.scale, line: o && o.outline, lineA: o && o.outlineAlpha === undefined ? 1 : o && o.outlineAlpha, lineW: Math.max(2, 1.15 * k), tint: o && o.tint, tintA: o && o.tintAlpha === undefined ? 0.5 : o && o.tintAlpha, flash: o && o.flash, flashColor: o && o.flashColor, dissolve: o && o.dissolve };
    if (queue.length > 60) queue.shift(); queue.push(q); const c = mem.cell; return c && c.id === id && c.stamp === stamp ? c : null;
  }
  /** One figure in a fixed pose, boiled down to a grid of five by eight average colours. */
  function likeness(id) {
    const e = store.get(id), mem = {}, was = quality.fine; if (!G || !e || !e.model) return null; quality.fine = 2;
    flush([{ mem, id, A: e.model, look: { clip: 'idle', t: 0, yaw: 0.6, mix: 0 }, k: 1.5, line: null, lineA: 0, lineW: 0, tint: null, tintA: 0, flash: 0, dissolve: 0 }]); quality.fine = was; if (!G || !mem.cell) return null;
    const c = mem.cell, gl = G.gl, px = new Uint8Array(c.w * c.h * 4), sum = new Array(160).fill(0), n = new Array(40).fill(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(c.x, G.h - c.y - c.h, c.w, c.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const g = Math.floor(y / c.h * 8) * 5 + Math.floor(x / c.w * 5), o = (y * c.w + x) * 4; n[g]++; for (let i = 0; i < 4; i++) sum[g * 4 + i] += px[o + i]; }
    return sum.map((v, i) => Math.round(v / n[i >> 2]));
  }
  /** For the rehearsal: the middle of the hero as each step leaves it (colour sheet, finished picture). */
  function inspect(id) {
    const e = store.get(id), mem = {}; if (!G || !e || !e.model) return null; flush([{ mem, id, A: e.model, look: { clip: 'idle', t: 0, yaw: 0.6, mix: 0 }, k: 1.5, line: null, lineA: 0, lineW: 0, tint: null, tintA: 0, flash: 0, dissolve: 0 }]);
    const gl = G.gl, c = mem.cell, out = {}, px = new Uint8Array(4), at = [[0.5, 0.18], [0.45, 0.5], [0.45, 0.75]], read = (x, y) => { gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px]; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); out.shown = at.map(([x, y]) => read(Math.floor(c.x + c.w * x), Math.floor(G.h - c.y - c.h * y)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.F); out.colour = at.map(([x, y]) => read(Math.floor((c.x + c.w * x) * G.fine), Math.floor((G.h - c.y - c.h * y) * G.fine))); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return out;
  }
  let checked = false;
  /** Some phones accept every instruction and still paint nonsense.  Draws one known figure, once, and compares it with how it should look;
   *  if it is off, tries again without the shadows figures cast on themselves, and gives up only when that is wrong too. */
  function check() {
    const p = DATA.probe, e = p && store.get(p.id); if (checked || !G || !e || e.state !== 'ready') return; checked = true;
    for (;;) {
      const got = likeness(p.id); if (!got) return; const off = got.reduce((n, v, i) => n + Math.abs(v - p.grid[i]), 0) / got.length; stats.off = off; if (off < 7) return;
      if (!quality.dark) return fail('painted wrong by ' + off.toFixed(1)); quality.dark = false;
    }
  }
  /** One character on its own, straight away: for a page of the book rather than for the room. k = points to one model unit. */
  function solo(mem, id, look, k, fine) {
    const e = store.get(id); if (!G || !e || !e.model) return null; const was = quality.fine; quality.fine = fine || was; flush([{ mem, id, A: e.model, look, k, line: null, lineA: 0, lineW: 0, tint: null, tintA: 0, flash: 0, dissolve: 0 }]); quality.fine = was; return G ? mem.cell : null;
  }
  const quality = { fine: 2, dark: true };
  let again = 0;
  function fail(reason) {
    const was = G; why = reason; G = null; queue = []; if (!was) return;
    if (reason === 'lost') { if (again++ < 4) setTimeout(() => { if (!G && why === 'lost') start(); }, 1200); return; }   // a phone may take the chip away while the game sleeps
    try { const x = was.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {}
  }
  /** Starts 3D drawing.  Safe to call anywhere; returns whether it is on. */
  function start(options) {
    if (G) return true; if (options) soft = !!options.soft;
    if (!root || typeof document === 'undefined' || typeof DecompressionStream === 'undefined' || typeof WebGL2RenderingContext === 'undefined' || !DATA.ids.length) { why = 'not possible here'; return false; }
    try { const cv = document.createElement('canvas'); cv.width = cv.height = 64; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (G && G.canvas === cv) fail('lost'); }); G = build(cv); sheet(G, 1024, 512, quality.fine); why = ''; return true; } catch (e) { fail(e.message); return false; }
  }
  return Object.freeze({
    data: DATA, PITCH, put, start, likeness, inspect, stop: () => fail('off'), load, paint, solo, flush, unpack, sample, blend, bounds, tip, quality, stats,
    has: id => known.has(id), failed: id => { const e = store.get(id); return !!e && e.state === 'error'; }, used: () => [...store.values()].filter(e => e.state === 'ready').sort((a, b) => b.used - a.used).slice(0, 12).map(e => e.id), ready: id => { const e = store.get(id); return !!(G && e && e.state === 'ready'); }, model: id => { const e = store.get(id); return e && e.model; },
    whenReady: ids => Promise.all(ids.map(id => new Promise(done => { const e = load(id); if (!e || e.state === 'ready' || e.state === 'error') done(!!e && e.state === 'ready'); else e.wait.push(done); }))),
    get on() { return !!G; }, get why() { return why; }, get canvas() { return G && G.canvas; }, get gl() { return G && G.gl; }, get stamp() { return stamp; }
  });
});
