// GLSL for every edit. u is the photo, v runs 0..1 from the top left.
export const HEAD = `precision highp float; precision highp sampler3D;
in vec2 v; out vec4 o; uniform sampler2D u; uniform vec2 sz;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 sat(vec3 c,float s){return mix(vec3(L(c)),c,s);}
vec3 con(vec3 c,float k){vec3 q=clamp(c,0.,1.);return k>0.?mix(c,q*q*(3.-2.*q),k):mix(c,.5+(c-.5)*.45,-k);}
vec3 relum(vec3 c,float l,float n){return mix(c*((n+.02)/(l+.02)),c+(n-l),.4);}
float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
`;
const BASE = `uniform sampler2D b;float base(float l){vec2 k=texture(b,v).xy;return clamp(k.x*l+k.y,0.,1.);}`;
export const FS = {
  copy: `void main(){o=vec4(texture(u,v).rgb,1);}`,
  blur: `uniform vec2 d;void main(){vec4 s=vec4(0);float w=0.;for(int i=-10;i<=10;i++){float x=float(i)*.25;float g=exp(-.5*x*x);s+=g*texture(u,v+d*x);w+=g;}o=s/w;}`,
  mom: `void main(){float l=L(texture(u,v).rgb);o=vec4(l,l*l,0,1);}`,
  ab: `uniform float eps;void main(){vec2 m=texture(u,v).xy;float q=max(m.y-m.x*m.x,0.);float a=q/(q+eps);o=vec4(a,m.x*(1.-a),0,1);}`,
  lut: `uniform sampler3D l;uniform float n,a;void main(){vec3 c=texture(u,v).rgb;o=vec4(mix(c,texture(l,c*(n-1.)/n+.5/n).rgb,a),1);}`,
  tune: BASE + `uniform float br,ct,sa,am,hi,sd,wa;void main(){vec3 c=texture(u,v).rgb;float l=L(c),B=base(l);
    float e=sd*1.5*pow(1.-B,2.5)+hi*.75*B*B+am*.9*(.5-B);float n=l*exp2(e);if(e>0.)n=min(n,1.-(1.-l)*exp2(-e));
    n+=am*.35*(l-B);c=relum(c,l,n);c=pow(max(c,0.),vec3(exp2(-br*.95)));c=con(c,ct*.9);
    c*=vec3(1.+.16*wa,1.+.02*wa,1.-.18*wa);o=vec4(clamp(sat(c,1.+sa+am*.25),0.,1.),1);}`,
  loc: BASE + `uniform float cp,br,sa,dk,mx;uniform vec3 dt;void main(){vec3 c0=texture(u,v).rgb,c=c0;float l=L(c),B=base(l);
    float a=mix(B,.5+(B-.5)*.4,cp);a=mix(a,a*a*(1.6-.5*a),dk);
    vec3 w=vec3(1.-smoothstep(.15,.5,B),0,smoothstep(.5,.85,B));w.y=1.-w.x-w.z;float d=(l-B)*(1.+dot(w,dt));
    d=d/(1.+abs(d)*.8);c=relum(c,l,max(a+d,0.));c=sat(c,1.+sa);c=pow(max(c,0.),vec3(exp2(-br*.9)));o=vec4(clamp(mix(c0,c,mx),0.,1.),1);}`,
  sharp: `uniform float a;void main(){vec2 p=max(1.,max(sz.x,sz.y)/1600.)/sz;vec3 c=texture(u,v).rgb;
    vec3 s=(texture(u,v+vec2(p.x,0)).rgb+texture(u,v-vec2(p.x,0)).rgb+texture(u,v+vec2(0,p.y)).rgb+texture(u,v-vec2(0,p.y)).rgb)*.25;
    float d=L(c-s);o=vec4(clamp(c+d*a*2.4/(1.+abs(d)*6.),0.,1.),1);}`,
  curve: `uniform sampler2D k;void main(){vec3 c=texture(u,v).rgb*(255./256.)+.5/256.;o=vec4(texture(k,vec2(c.r,.5)).r,texture(k,vec2(c.g,.5)).g,texture(k,vec2(c.b,.5)).b,1);}`,
  wb: `uniform float te,ti;void main(){vec3 c=texture(u,v).rgb;float l=L(c);vec3 q=c*vec3(1.+.3*te+.1*ti,1.-.2*ti,1.-.35*te+.1*ti);q*=(l+.001)/(L(q)+.001);o=vec4(clamp(q,0.,1.),1);}`,
  crop: `uniform vec4 r;void main(){o=vec4(texture(u,r.xy+v*r.zw).rgb,1);}`,
  rot: `uniform float an,q,fh,fv;uniform vec2 os;void main(){vec2 p=(v-.5)*os;float m=max(os.x/os.y,os.y/os.x),s=1./(abs(cos(an))+abs(sin(an))*m);
    p*=s;p=mat2(cos(an),-sin(an),sin(an),cos(an))*p;if(fh>.5)p.x=-p.x;if(fv>.5)p.y=-p.y;
    for(int i=0;i<int(q);i++)p=vec2(p.y,-p.x);o=vec4(texture(u,p/sz+.5).rgb,1);}`,
  persp: `uniform float x,y,s;void main(){vec2 p=(v-.5)*2.;p*=vec2(exp2(min(-s,0.)*.6),exp2(min(s,0.)*.6));float k=1.-abs(x)-abs(y);p=p*k/(1.+x*p.x+y*p.y);o=vec4(texture(u,p*.5+.5).rgb,1);}`,
  expand: `uniform sampler2D b;uniform float n;uniform int m;void main(){vec2 p=(v-.5)*n+.5;vec2 e=max(-p,p-1.);float d=max(e.x,e.y);
    vec3 c=texture(u,p).rgb;if(d>0.){if(m==0)c=texture(u,1.-abs(1.-mod(p,2.))).rgb;else if(m==1)c=texture(b,v).rgb*.92;else c=vec3(m==2?1.:0.);}o=vec4(c,1);}`,
  heal: `uniform vec2 c,f;uniform float r;uniform vec3 d[8];void main(){vec3 a=texture(u,v).rgb;vec2 p=(v-c)*sz;float q=length(p)/r;if(q>=1.){o=vec4(a,1);return;}
    vec3 s=vec3(0);float w=0.;for(int i=0;i<8;i++){float t=float(i)*.785398;float k=length(p/r-vec2(cos(t),sin(t))*1.1);k=1./(k*k+.02);s+=d[i]*k;w+=k;}
    o=vec4(mix(clamp(texture(u,v+f).rgb+s/w,0.,1.),a,smoothstep(.72,1.,q)),1);}`,
  select: BASE + `uniform float n;uniform vec4 p[8],a[8];void main(){vec3 c=texture(u,v).rgb,z=c;float l=L(c),B=base(l),M=max(sz.x,sz.y);
    for(int i=0;i<8;i++){if(float(i)>=n)break;float d=length((v-p[i].xy)*sz)/M/p[i].z;vec3 k=textureLod(u,p[i].xy,3.).rgb-z;
    float m=exp(-d*d*1.6)*(1.-smoothstep(1.6,2.2,d))*exp(-dot(k,k)*5.);
    vec3 q=pow(max(c,0.),vec3(exp2(-a[i].x*1.2)));q=con(q,a[i].y);q=sat(q,1.+a[i].z);q+=(l-B)*a[i].w*1.6;c=mix(c,q,m);}o=vec4(clamp(c,0.,1.),1);}`,
  brush: `uniform sampler2D m0,m1,m2;void main(){vec3 c=texture(u,v).rgb;vec3 m=(vec3(texture(m0,v).r,texture(m1,v).r,texture(m2,v).r)-.50196)*2.;m*=step(.006,abs(m));
    c=pow(max(c,0.),vec3(exp2(-m.x*1.3)));c*=vec3(1.+.3*m.y,1.,1.-.35*m.y);o=vec4(clamp(sat(c,1.+m.z*1.2),0.,1.),1);}`,
  glow: `uniform sampler2D b;uniform float g,sa,wa;void main(){vec3 c=texture(u,v).rgb,k=texture(b,v).rgb;vec3 s=1.-(1.-c)*(1.-k*.75);s=mix(s,s*s,.45);
    c=mix(c,s,g);c*=vec3(1.+.12*wa,1.,1.-.14*wa);o=vec4(clamp(sat(c,1.+sa),0.,1.),1);}`,
  style: `uniform vec3 sh,hi,bf;uniform float bw,sa,fd,ct,br,gr,vg,lk,sc,tx,mx,sd;void main(){vec3 c0=texture(u,v).rgb,c=c0;if(bw>.5)c=vec3(clamp(dot(c,bf),0.,1.));if(bw>1.5)c0=c;
    c=con(c,ct);float l=L(c);c+=sh*(1.-l)*(1.-l)+hi*l*l;c=sat(c,1.+sa);c=c*(1.-fd)+fd*.55*(1.-c*.4);c=mix(c0,c,mx);
    c=pow(max(c,0.),vec3(exp2(-br*.9)));vec2 M=sz/max(sz.x,sz.y),p=v*M;
    if(tx>0.){float t=fbm(p*5.+sd*7.)*.6+fbm(p*28.+sd)*.4;c*=mix(1.,.35+t*1.35,tx);c=mix(c,c+smoothstep(.62,.8,fbm(p*9.+sd*3.))*.35,tx);}
    if(lk>0.){float s=floor(mod(sd,4.));vec2 q=s<1.?v:s<2.?vec2(1.-v.x,v.y):s<3.?v.yx:vec2(1.-v.y,v.x);float e=q.x+.25*(fbm(vec2(q.y*1.7+sd*3.,sd))-.5);
      vec3 w=vec3(1.,.42,.12)*exp(-e*4.2)+vec3(1.,.75,.35)*exp(-e*11.);c=1.-(1.-clamp(c,0.,1.))*(1.-clamp(w*lk,0.,1.));}
    if(sc>0.){float x=floor(p.x*700.),h=hs(vec2(x,sd));float k=step(1.-.012*sc,h)*smoothstep(.45,.6,ns(vec2(x,p.y*6.+sd*9.)));
      vec2 g=p*60.;float dd=step(1.-.05*sc,hs(floor(g)+sd))*(1.-smoothstep(.02,.16,length(fract(g)-.5+.3*(hs(floor(g))-.5))));c+=(k*.35+dd*.6)*sc;}
    if(gr>0.){vec2 g=p*1500.;float n=(ns(g+sd*50.)+ns(g*.55+9.)-1.)*gr;float w=L(clamp(c,0.,1.));c+=n*.42*(.35+w*(1.-w)*2.6);}
    float d=length((v-.5)*mix(vec2(1),M*1.1,.5))*1.35;c*=1.-vg*smoothstep(.35,1.05,d);o=vec4(clamp(c,0.,1.),1);}`,
  portrait: BASE + `uniform sampler2D k;uniform float sm,sp,wa,fx;void main(){vec3 c=texture(u,v).rgb;float l=L(c),B=base(l);
    vec3 s=texture(k,v).rgb;float y=L(s)+.001;vec2 q=vec2(s.r-s.g,s.g-s.b)/y;float m=smoothstep(.04,.16,q.x)*smoothstep(-.06,.05,q.y)*(1.-smoothstep(.75,1.1,q.x))*smoothstep(.1,.25,y);
    c+=(B-l)*sm*m*.85;c=pow(max(c,0.),vec3(exp2(-(sp*.55*m-sp*.3*(1.-m)))));c*=mix(vec3(1),vec3(1.+.1*wa,1.,1.-.12*wa),m);o=vec4(clamp(c,0.,1.),1);}`,
  lens: `uniform vec2 c;uniform float bl,rd,tr,vg,ln;void main(){float M=max(sz.x,sz.y);vec2 p=(v-c)*sz/M;float d=ln>.5?abs(p.y):length(p);
    float m=smoothstep(rd,rd+.02+tr*.45,d),R=bl*.022*m;vec3 s=texture(u,v).rgb;float W=1.;
    if(R*M>.6){float lod=max(0.,log2(R*M/5.));s=vec3(0);W=0.;for(int i=0;i<56;i++){float r=sqrt((float(i)+.5)/56.),a=float(i)*2.39996;vec3 t=textureLod(u,v+vec2(cos(a),sin(a))*r*R*M/sz,lod).rgb;float w=1.+4.*pow(L(t),6.);s+=t*w;W+=w;}}
    s/=W;o=vec4(s*(1.-vg*m*.7),1);}`,
  vig: `uniform vec2 c;uniform float ou,inn,si;void main(){vec3 s=texture(u,v).rgb;vec2 p=(v-c)*mix(vec2(1),sz/max(sz.x,sz.y),.5);float m=smoothstep(si*.45,si*.45+.62,length(p));
    float e=mix(inn,ou,m);s=e<0.?s*(1.+e*.92):1.-(1.-s)*(1.-e*.8);o=vec4(clamp(s,0.,1.),1);}`,
  dbl: `uniform sampler2D k;uniform float a;uniform int m;uniform vec2 ks;void main(){vec3 c=texture(u,v).rgb;float A=sz.x/sz.y,B=ks.x/ks.y;vec2 q=(v-.5)*(A>B?vec2(1,B/A):vec2(A/B,1))+.5;
    vec3 d=texture(k,q).rgb,r;if(m==0)r=1.-(1.-c)*(1.-d);else if(m==1)r=c*d;else if(m==2)r=max(c,d);else if(m==3)r=mix(2.*c*d,1.-2.*(1.-c)*(1.-d),step(.5,c));else r=d;
    o=vec4(clamp(mix(c,r,a),0.,1.),1);}`,
  over: `uniform sampler2D k;uniform float a;void main(){vec4 t=texture(k,v);o=vec4(mix(texture(u,v).rgb,t.rgb,t.a*a),1);}`,
  frame: `uniform vec4 i;uniform vec3 co;uniform float ra;uniform int ty;void main(){float M=min(sz.x,sz.y);vec2 a=i.xy*M,b=sz-i.zw*M,p=v*sz,z=b-a,q=(p-a)/z;
    if(ty==1){vec3 c=texture(u,v).rgb;vec2 e=min(p-a,b-p);float d=min(e.x,e.y),w=M*.0035;c=mix(c,co,smoothstep(w+1.,w,abs(d)));o=vec4(c,1);return;}
    float A=z.x/z.y,B=sz.x/sz.y;vec2 s=(q-.5)*(A>B?vec2(1,B/A):vec2(A/B,1))+.5;vec3 c=texture(u,s).rgb;
    vec2 k=abs(p-(a+b)*.5)-z*.5+ra*M;float d=length(max(k,0.))+min(max(k.x,k.y),0.)-ra*M;vec3 g=co;
    if(ty==2){vec2 h=vec2(p.x/M*13.,0);float e=min(p.y,sz.y-p.y)/M;vec2 f=vec2(fract(h.x)-.5,(e-i.y*.5)*13.);vec2 w=abs(f)-vec2(.2,.26)+.08;float r=length(max(w,0.))+min(max(w.x,w.y),0.)-.08;g=mix(vec3(.93),co,smoothstep(0.,.06,r));}
    o=vec4(mix(c,g,smoothstep(-.7,.7,d)),1);}`,
  fmt: `uniform sampler2D b;uniform vec2 os,of;uniform float zm;uniform int fit,bg;uniform vec3 co;void main(){float A=os.x/os.y,B=sz.x/sz.y;
    vec2 e=(fit==1)==(A>B)?vec2(A/B,1):vec2(1,B/A);vec2 q=(v-.5)*e/zm+.5+of;vec2 w=max(-q,q-1.);vec3 c=texture(u,q).rgb;
    if(max(w.x,w.y)>0.){vec2 k=(v-.5)*(A>B?vec2(1,B/A):vec2(A/B,1))*.9+.5;c=bg==1?texture(b,k).rgb*.9:co;}o=vec4(c,1);}`,
  // ── colour
  grade: `uniform vec3 c0,c1,c2;uniform float bl;void main(){vec3 c=texture(u,v).rgb;float l=clamp(L(c)-bl*.25,0.,1.);float a=(1.-l)*(1.-l),b=l*l,m=clamp(1.-a-b,0.,1.)*1.6;
    vec3 d=c0*a+c1*m+c2*b;vec3 q=c+d;q+=(L(c)-L(q))*.8;o=vec4(clamp(q,0.,1.),1);}`,
  mix8: `uniform float hh[8],ss[8],ll[8];
    vec3 h2(vec3 c){float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)),d=a-b,h=0.;if(d>1e-5){if(a==c.r)h=mod((c.g-c.b)/d,6.);else if(a==c.g)h=(c.b-c.r)/d+2.;else h=(c.r-c.g)/d+4.;}return vec3(h/6.,d,a);}
    vec3 rot(vec3 c,float t){const vec3 k=vec3(.57735);float s=sin(t),q=cos(t);return c*q+cross(k,c)*s+k*dot(k,c)*(1.-q);}
    void main(){vec3 c=texture(u,v).rgb,h=h2(c);float C[9]=float[9](0.,.075,.165,.33,.5,.62,.75,.875,1.);float dh=0.,ds=0.,dl=0.;
    for(int i=0;i<9;i++){float p=i==0?C[7]-1.:C[i-1],n=i==8?1.075:C[i+1],x=h.x;float w=x<C[i]?smoothstep(p,C[i],x):1.-smoothstep(C[i],n,x);int j=i==8?0:i;dh+=w*hh[j];ds+=w*ss[j];dl+=w*ll[j];}
    float k=smoothstep(.02,.18,h.y);float l0=L(c);vec3 q=rot(c,dh*k*.7);q+=l0-L(q);q=sat(q,1.+ds*k);q*=exp2(dl*k*1.1);o=vec4(clamp(q,0.,1.),1);}`,
  swap: `uniform vec3 a,b;uniform float tl,sf,am;vec2 ch(vec3 c){float l=L(c)+.06;return vec2(c.r-L(c),c.b-L(c))/l;}
    void main(){vec3 c=texture(u,v).rgb;vec2 p=ch(c),q=ch(a);float d=length(p-q)+abs(L(c)-L(a))*.1,t=.06+tl*.9;float m=(1.-smoothstep(t,t+.03+sf*.6,d))*am;
    float g=L(c)/(L(a)+.02);vec3 n=b*mix(1.,g,.92);n+=(L(c)-L(n))*.35*(1.-abs(L(b)-L(a)));o=vec4(clamp(mix(c,n,m),0.,1.),1);}`,
  // ── AI-assisted tools. k is a mask or depth map made on the device
  cut: `uniform sampler2D k,b;uniform float ed,sf,al;uniform int m;uniform vec3 co;uniform vec2 ks;void main(){vec3 c=texture(u,v).rgb;float q=texture(k,v).r,e=.5+ed*.4;q=smoothstep(e-.04-sf*.45,e+.04+sf*.45,q);
    vec3 d=co;float A=sz.x/sz.y,B=ks.x/ks.y;vec2 z=(v-.5)*(A>B?vec2(1,B/A):vec2(A/B,1))+.5;if(m==1)d=texture(b,v).rgb;else if(m==2)d=texture(b,z).rgb;o=al>.5?vec4(vec3(q),1):vec4(mix(d,c,q),1);}`,
  smart: BASE + `uniform sampler2D k;uniform float inv,br,ct,sa,wa,st,ta,show;uniform vec3 co;void main(){vec3 c=texture(u,v).rgb,z=c;float q=smoothstep(.3,.7,texture(k,v).r);q=mix(q,1.-q,inv);float l=L(c);
    c+=(l-base(l))*st*1.5;c=pow(max(c,0.),vec3(exp2(-br*1.1)));c=con(c,ct*.9);c*=vec3(1.+.18*wa,1.,1.-.2*wa);c=sat(c,1.+sa);vec3 t=co*(L(c)/(L(co)+.05));c=mix(c,mix(t,co,.15),ta);
    c=mix(z,clamp(c,0.,1.),q);if(show>.5)c=mix(c,vec3(.91,.2,.14),q*.5);o=vec4(c,1);}`,
  dblur: `uniform sampler2D k;uniform float f,bl,rg;float coc(float d){return smoothstep(rg*.35,rg*.35+.42,abs(d-f));}void main(){float M=max(sz.x,sz.y),d0=texture(k,v).r,R=bl*.03,c0=coc(d0);vec3 s=texture(u,v).rgb;float W=1.;
    if(R*M>.6){float lod=max(0.,log2(R*M/6.));for(int i=0;i<64;i++){float r=sqrt((float(i)+.5)/64.),a=float(i)*2.39996;vec2 p=v+vec2(cos(a),sin(a))*r*R*M/sz;float d=texture(k,p).r,q=coc(d);
      float w=d>d0+.04?q:min(q,c0);w=smoothstep(r-.12,r+.02,w);vec3 t=textureLod(u,p,lod*min(1.,q+.1)).rgb;w*=1.+3.*pow(L(t),6.);s+=t*w;W+=w;}}o=vec4(s/W,1);}`,
  light: `uniform sampler2D k;uniform vec2 c;uniform vec3 co;uniform float it,am,hi,sp;void main(){vec3 s=texture(u,v).rgb;vec2 e=2.5/vec2(textureSize(k,0));float d=texture(k,v).r;
    float dx=texture(k,v+vec2(e.x,0)).r-texture(k,v-vec2(e.x,0)).r,dy=texture(k,v+vec2(0,e.y)).r-texture(k,v-vec2(0,e.y)).r;vec3 n=normalize(vec3(-dx*9.,-dy*9.,1.));
    vec2 A=sz/max(sz.x,sz.y);vec3 p=vec3(v*A,d*.6),q=vec3(c*A,.15+hi*1.1),l=q-p;float r=length(l);l/=r;float df=max(dot(n,l),0.),at=1./(1.+r*r*mix(14.,1.5,sp));
    float g=pow(max(dot(n,normalize(l+vec3(0,0,1))),0.),24.)*.12;vec3 x=s*(1.-am*.8)+s*co*df*at*it*3.2+co*g*at*it;x=x/(1.+max(x-.8,0.)*.7);o=vec4(clamp(x,0.,1.),1);}`,
  patch: `uniform sampler2D k;uniform vec4 r;void main(){vec3 c=texture(u,v).rgb;vec2 q=(v-r.xy)/r.zw;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){vec4 t=texture(k,q);c=mix(c,t.rgb,t.a);}o=vec4(c,1);}`,
  checker: `uniform sampler2D k;uniform float wh;void main(){vec2 p=floor(v*sz/max(sz.x,sz.y)*44.);float g=mod(p.x+p.y,2.)<.5?.78:.96;g=mix(g,1.,wh);o=vec4(mix(vec3(g),texture(u,v).rgb,texture(k,v).r),1);}`,
};
