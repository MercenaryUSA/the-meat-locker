import * as THREE from 'three';
import { PAINT_GLSL, paintUniforms } from './paint.js';

export const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.7)*.15+vn(p*8.3+1.3)*.08;}
vec3 bumpN(vec3 sp,vec3 sn,float h,float fd){vec3 sx=dFdx(sp),sy=dFdy(sp);vec3 r1=cross(sy,sn),r2=cross(sn,sx);float det=dot(sx,r1)*fd;
 float hx=dFdx(h),hy=dFdy(h);vec3 g=sign(det)*(hx*r1+hy*r2);return normalize(abs(det)*sn-g);}
`;

export function fleshMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .16, sheen: .15, sheenColor: new THREE.Color(.5, .12, .07), sheenRoughness: .5, specularIntensity: .6 });
  m.userData.u = { uT: { value: 0 }, uPallor: { value: 0 }, uShock: { value: 0 }, uMature: { value: 0 }, uFemale: { value: 0 }, ...paintUniforms() };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aData; attribute vec4 aPaint; attribute vec3 aInner; attribute vec2 aOrg; varying float vOrg,vRot; varying vec2 vData; varying vec4 vPaint; varying vec3 vInner,vRest,vRN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vData=aData; vPaint=aPaint; vInner=aInner; vRest=position; vOrg=aOrg.x; vRot=aOrg.y; vRN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vOrg,vRot; varying vec2 vData; varying vec4 vPaint; varying vec3 vInner,vRest,vRN; uniform float uT,uPallor,uShock,uMature,uFemale; ${NOISE}${PAINT_GLSL}
float gH,gWet,gRough,gEmb,gHair=0.,gHairM=0.; vec3 gSSS;
float capD(vec3 p,vec3 a,vec3 b){vec3 v=b-a,w=p-a;return length(w-v*clamp(dot(v,w)/dot(v,v),0.,1.));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
 vec3 p=vRest; vec3 mp=vec3(abs(p.x),p.yz);
 float n=fbm(p*42.), n2=fbm(p*150.+5.), big=fbm(p*11.+2.);
 float depth=vData.x+(n-.5)*.0022;
 // ---- skin
 vec3 skin=mix(vec3(.63,.42,.325),vec3(.70,.50,.40),big);
 skin=mix(skin,vec3(.62,.27,.21),smoothstep(.45,.75,n)*.32);
 float vein=1.-smoothstep(.0,.05,abs(fbm(p*20.+9.)-.5)); skin=mix(skin,vec3(.36,.34,.42),vein*.12);
 float pore=vn(p*900.); skin*=.93+.1*pore;
 float nip=1.-smoothstep(.009,.013,length(mp.xy-vec2(.098,1.352))+ (p.z<0.?1.:0.)); skin=mix(skin,vec3(.42,.2,.16),nip*.75*(1.-uFemale));
 // face
 skin*=vec3(.52,.5,.49);
 float isHead=step(1.56,p.y)*step(mp.x,.14);
 if(isHead>.5){
  float lip=1.-smoothstep(.007,.011,min(capD(p,vec3(-.02,1.623,.082),vec3(.02,1.623,.082)),capD(p,vec3(-.016,1.607,.083),vec3(.016,1.607,.083))));
  skin=mix(skin,mix(vec3(.25,.085,.075),vec3(.27,.06,.065),uFemale),lip*mix(.7,.85,uFemale)*(1.-uPallor*.7));
  float eye=1.-smoothstep(.013,.03,length((mp-vec3(.033,1.672,.08))*vec3(.8,1.1,.6))); skin=mix(skin,vec3(.14,.06,.06),eye*mix(.6,.22,uFemale));
  float lash=1.-smoothstep(.0025,.0055,abs(length((mp-vec3(.033,1.6735,.08))*vec3(.78,1.05,.3))-.0165)+max(0.,1.672-p.y)*.6); skin=mix(skin,vec3(.02,.014,.012),lash*step(.045,p.z)*.85*uFemale);
  float cheek=1.-smoothstep(.01,.045,length(mp-vec3(.045,1.645,.075))); skin=mix(skin,vec3(.36,.14,.10),cheek*.35);
  float nose=1.-smoothstep(.005,.025,length(p-vec3(0,1.65,.112))); skin=mix(skin,vec3(.36,.13,.10),nose*.4);
  float strand=vn(vec3(p.x*700.,p.y*320.,p.z*700.));
  float brow=1.-smoothstep(mix(.004,.0015,uFemale),mix(.0085,.0052,uFemale),capD(mp,vec3(.014,1.698,.094),vec3(.049,1.704,.073))+strand*.003); skin=mix(skin,vec3(.07,.045,.035),brow*.9);
  float scalp=smoothstep(0.,.012,(p.y-1.735)+( .035-p.z)*.42+(n-.5)*.012)*step(p.z,.085);
  scalp*=1.-smoothstep(.062,.07,mp.x)*step(p.y,1.705)*step(-.04,p.z);
  scalp*=step(1.60,p.y+ .25*max(0.,-p.z));
  if(uFemale>.5){ // hair pulled back into a ponytail
   vec3 hp=p-vec3(0.,1.712,-.022); float line=p.y-1.742+smoothstep(.02,-.01,p.z-.045)*.11+max(0.,-p.z)*.5-(n-.5)*.006; scalp=smoothstep(-.002,.004,line+(1.-smoothstep(.0,.05,abs(p.z-.06)))*.0)*step(1.612+max(0.,p.z)*.6,p.y); scalp*=1.-(1.-smoothstep(.0,.004,abs(mp.x-.078)-.006))*step(abs(p.y-1.662),.026)*step(abs(p.z+.012),.016);
   vec3 fl=normalize(vec3(p.x,p.y-1.715,p.z+.115)+1e-4); float ha=atan(p.x,p.y-1.7)*58.; float st=vn(vec3(ha,fl.z*5.,2.)); strand=st*.65+vn(vec3(ha*3.1,fl.z*9.,7.))*.35; skin=mix(skin,mix(vec3(.022,.011,.008),vec3(.085,.038,.02),strand),scalp); gHair=scalp*strand; gHairM=scalp;
  } else skin=mix(skin,vec3(.075,.055,.048),scalp*(.55+.4*strand));
  float beard=(1.-smoothstep(1.612,1.640,p.y+(n-.5)*.02))*smoothstep(-.03,.02,p.z)*smoothstep(1.545,1.57,p.y);
  skin=mix(skin,vec3(.10,.07,.06),beard*(.28+.35*strand)*(1.-lip)*(1.-uFemale));
 }
 if(uMature>.5&&uFemale>.5){
  float nd=length(mp-vec3(.0855,1.318,.146)); float tor=step(p.y,1.45)*step(1.2,p.y)*step(.09,p.z);
  skin=mix(skin,vec3(.30,.115,.10),(1.-smoothstep(.014,.0185,nd+(n-.5)*.003))*.75*tor); skin=mix(skin,vec3(.25,.08,.075),(1.-smoothstep(.007,.0105,nd))*.6*tor);
  float gz=(1.-smoothstep(.024,.034,mp.x))*(1.-smoothstep(.888,.9,p.y))*step(.82,p.y)*smoothstep(.0,.02,p.z); skin=mix(skin,skin*vec3(.82,.66,.64),gz*.7); skin=mix(skin,vec3(.25,.06,.06),(1.-smoothstep(.0008,.0034,mp.x))*gz*.65);
  float hair=smoothstep(.052,.068,p.z)*(1.-smoothstep(.02,.034,mp.x+max(0.,.925-p.y)*.2))*smoothstep(.884,.896,p.y)*(1.-smoothstep(.922,.94,p.y+(n-.5)*.02));
  skin=mix(skin,vec3(.05,.028,.02),hair*(.2+.5*vn(vec3(p.x*620.,p.y*260.,p.z*620.))));
 } else if(uMature>.5){
  float gen=smoothstep(.066,.078,p.z)*(1.-smoothstep(.885,.905,p.y))*(1.-smoothstep(.034,.044,mp.x))*step(.78,p.y);
  skin=mix(skin,skin*vec3(.74,.62,.6),gen*.75);
  float wr=.5+.5*sin(p.y*620.+n*9.); skin*=1.-.22*wr*gen*step(p.z,.104);
  skin=mix(skin,vec3(.34,.13,.11),(1.-smoothstep(.812,.822,p.y))*smoothstep(.095,.104,p.z)*gen*.7);
  float hair=smoothstep(.052,.07,p.z)*(1.-smoothstep(.03,.055,mp.x+max(0.,.925-p.y)*.35))*smoothstep(.868,.885,p.y)*(1.-smoothstep(.93,.955,p.y+(n-.5)*.02))*(1.-gen*.8);
  skin=mix(skin,vec3(.06,.045,.038),hair*(.3+.55*vn(vec3(p.x*620.,p.y*260.,p.z*620.))));
 }
 float nail=0.;
 skin=mix(skin,vec3(dot(skin,vec3(.38)))*vec3(.98,1.02,1.08),uPallor*.72);
 // ---- trousers: torn canvas
 float hem=.64+.035*fbm(vec3(p.x*30.,1.,p.z*30.))+.04*step(0.,p.x);
 float arms=step(.25,mp.x); float cloth=step(hem,p.y)*step(p.y,1.035+.006*sin(p.x*9.))*(1.-arms);
 float weave=.5+.5*sin(p.x*900.+p.z*700.)*sin(p.y*900.);
 float tear=smoothstep(.70,.72,fbm(p*26.+20.)); 
 if(uFemale>.5){ float top=step(1.262+.012*n,p.y)*step(p.y,1.386+.02*(1.-smoothstep(.0,.03,abs(mp.x-.09))))*step(mp.x,.172); float strap=step(abs(mp.x-.098),.013)*step(1.38,p.y)*step(p.y,1.5); cloth=max(cloth,max(top,strap)); cloth*=step(p.y,1.52); }
 cloth*=1.-tear; cloth*=1.-uMature;
 vec3 clothC=mix(vec3(.085,.08,.07),vec3(.17,.15,.12),big)*(.75+.25*weave)*(.6+.6*n);
 float belt=step(1.012,p.y)*step(p.y,1.06)*cloth; clothC=mix(clothC,vec3(.045,.028,.018),belt);
 // ---- wound layers
 float inS=smoothstep(.0022,.0034,depth);
 vec3 fat=mix(vec3(.42,.2,.09),vec3(.36,.1,.07),n);
 float fib=vn(vec3(p.x*260.,p.y*70.,p.z*260.))*.6+vn(vec3(p.x*600.,p.y*160.,p.z*600.))*.4;
 vec3 musc=vInner*mix(.45,1.25,fib)*(.75+.5*n2);
 float inM=smoothstep(.005,.0085,depth);
 vec3 inner=mix(fat,musc,inM);
 float bone=1.-smoothstep(-.0004,.0011,vData.y+(n2-.5)*.0012);
 vec3 boneC=mix(vec3(.5,.41,.27),vec3(.36,.24,.14),n)*(.8+.3*n2); boneC=mix(boneC,vec3(.5,.06,.04),smoothstep(.45,.75,big*.6+n*.5)*.55);
 inner=mix(inner,boneC,bone);
 vec3 surf=mix(skin,clothC,cloth);
 // bruise
 float br=vPaint.z*(.65+.7*n)*(1.-cloth); surf=mix(surf,mix(vec3(.42,.2,.23),vec3(.14,.05,.13),smoothstep(.25,.9,br)),smoothstep(.04,.6,br)*.85);
 vec3 col=mix(surf,inner,inS);
 float edge=smoothstep(.0012,.0024,depth)*(1.-smoothstep(.0028,.0046,depth)); col=mix(col,vec3(.34,.03,.025),edge*.8);
 // ---- organs
 float isO=step(1.5,vOrg), orgH=0.; int oid=int(vOrg+.5);
 if(isO>.5){
  float cut=smoothstep(.0026,.0042,vData.x+(n-.5)*.0012); vec3 s=vInner, c2=vInner*.8; float ves=1.-smoothstep(.0,.045,abs(fbm(p*34.+4.)-.5));
  if(oid==2){ float cell=vn(p*150.); s=mix(vec3(.62,.28,.27),vec3(.44,.17,.19),smoothstep(.35,.7,n)); s=mix(s,vec3(.2,.1,.12),smoothstep(.55,.8,n2)*.45); float lob=1.-smoothstep(.0,.03,abs(fbm(p*16.+11.)-.5)); s*=1.-.35*lob; c2=mix(vec3(.5,.14,.14),vec3(.25,.03,.04),step(.6,vn(p*420.))); orgH=cell*.0009-lob*.0012; }
  else if(oid==3){ s=mix(vec3(.36,.035,.035),vec3(.24,.015,.02),n); float fatty=smoothstep(.56,.66,fbm(p*30.+2.)); s=mix(s,vec3(.58,.4,.18),fatty*.8); s=mix(s,vec3(.13,.02,.06),ves*.75*(1.-fatty)); c2=mix(vec3(.34,.02,.02),vec3(.12,.0,.01),fib); orgH=fatty*.0016+ves*.001+fib*.0008; }
  else if(oid==4){ s=mix(vec3(.25,.05,.032),vec3(.17,.028,.02),big); c2=mix(vec3(.3,.06,.035),vec3(.14,.015,.012),n2); orgH=n2*.0003; }
  else if(oid==5||oid==12){ float ring=.5+.5*sin(p.x*520.+n*9.); s=mix(vec3(.6,.3,.25),vec3(.46,.17,.15),n); if(oid==12) s=mix(vec3(.46,.27,.2),vec3(.34,.15,.12),n); s=mix(s,vec3(.38,.05,.06),ves*.7); c2=mix(vec3(.42,.16,.1),vec3(.2,.09,.03),n2); orgH=ring*(oid==12?.0011:.0006)+ves*.0006; }
  else if(oid==6){ vec3 w=p*62.+3.*vec3(fbm(p*38.),fbm(p*38.+9.),fbm(p*38.+21.)); float g=abs(fbm(w)-.5); float gro=1.-smoothstep(.0,.07,g); float mid=1.-smoothstep(.0,.004,abs(p.x)); gro=max(gro,mid*step(1.66,p.y)); s=mix(vec3(.6,.38,.35),vec3(.3,.1,.1),gro*.85); s=mix(s,vec3(.42,.05,.06),ves*.45); c2=mix(vec3(.6,.46,.4),vec3(.4,.25,.23),smoothstep(.4,.6,n)); orgH=-gro*.0042; }
  else if(oid==7){ float rug=1.-smoothstep(.0,.06,abs(fbm(vec3(p.x*26.,p.y*60.,p.z*26.))-.5)); s=mix(vec3(.56,.29,.21),vec3(.42,.17,.13),n); s=mix(s,vec3(.36,.05,.06),ves*.6); c2=vec3(.4,.22,.07)*(.6+.6*n2); orgH=rug*.0012; }
  else if(oid==8){ s=mix(vec3(.3,.06,.045),vec3(.2,.03,.03),n); c2=mix(vec3(.36,.12,.08),vec3(.22,.03,.03),smoothstep(.45,.6,vn(p*170.))); orgH=n2*.0004; }
  else if(oid==9){ s=mix(vec3(.23,.035,.075),vec3(.14,.015,.05),n); c2=vec3(.16,.01,.03)*(.6+.8*n2); orgH=n*.0012; }
  else if(oid==10){ float lob=vn(p*230.); s=mix(vec3(.6,.42,.22),vec3(.48,.28,.15),lob); orgH=lob*.0022; c2=s*.8; }
  else if(oid==11){ s=mix(vec3(.16,.26,.05),vec3(.09,.16,.03),n); c2=vec3(.12,.2,.02); }
  else if(oid==13){ s=mix(vec3(.58,.37,.28),vec3(.46,.24,.18),n); s=mix(s,vec3(.4,.06,.06),ves*.5); c2=vec3(.5,.34,.1); orgH=n2*.0005; }
  else { float r=smoothstep(.3,.5,abs(fract(p.y*95.)-.5)); s=mix(vec3(.64,.5,.44),vec3(.5,.2,.18),r); orgH=-r*.0016; c2=vec3(.5,.2,.18); }
  col=mix(s,c2,cut); orgH+=cut*n2*.0016; inS=1.; cloth=0.; bone=0.;
  col=mix(vec3(dot(col,vec3(.36)))*vec3(1.,.96,.94),col,1.-uPallor*.35);
 }
 // body paint; on swollen skin it is looked up where the skin used to be
 vec4 pnt=paintAt(p+(isO>.5?vec3(0.):normalize(vRN)*min(0.,vData.x+.001))); float pm=smoothstep(.12,.8,pnt.a); vec3 pc=pow(pnt.rgb,vec3(2.2))*.4; col=mix(col,pc*(.94+.06*n2)*(.97+.03*pore),pm*.97);
 // blood film
 float b=vPaint.x+(n-.5)*.35+(n2-.5)*.18; float bm=smoothstep(.2,.36,b)*step(.01,vPaint.x);
 vec3 bc=mix(vec3(.30,.012,.010),vec3(.085,.0,.002),smoothstep(.35,.95,b));
 col=mix(col,bc,bm*mix(.9,.62,inS)*mix(1.,.72,bone*inS)*mix(1.,.85,cloth));
 // char
 float bu=vPaint.y+(n-.5)*.4; float cm=smoothstep(.16,.62,bu)*step(.01,vPaint.y);
 float crack=1.-smoothstep(.0,.07,abs(fbm(p*38.)-.5));
 col=mix(col,mix(vec3(.16,.05,.03),vec3(.012,.01,.009),smoothstep(.3,.7,bu)),cm*.96); col=mix(col,vec3(.28,.04,.02),cm*crack*.5*(1.-smoothstep(.75,1.,bu)));
 gEmb=crack*smoothstep(.85,1.05,vPaint.y+(n-.5)*.15)*(.5+.5*sin(uT*3.+n*20.));
 float rm=smoothstep(.08,.5,vRot+(n-.5)*.32)*step(.01,vRot)*(1.-cloth)*(1.-bone*.6); vec3 rc=mix(vec3(.17,.155,.05),vec3(.028,.03,.014),smoothstep(.3,.85,vRot+(n2-.5)*.3)); rc=mix(rc,vec3(.36,.31,.1),smoothstep(.62,.72,vn(p*190.))*.6); float rv2=1.-smoothstep(.0,.06,abs(fbm(p*30.+15.)-.5)); rc=mix(rc,vec3(.09,.02,.07),rv2*.6); col=mix(col,rc,rm*.92); col=mix(col,vec3(.3,.17,.1),smoothstep(.02,.1,vRot)*(1.-rm)*.35*(1.-cloth));
 float fm=smoothstep(.12,.6,vPaint.w+(n-.5)*.3)*step(.01,vPaint.w); col=mix(col,mix(vec3(.07,.15,.24),vec3(.2,.32,.42),smoothstep(.4,.62,n+n2*.3)),fm*.82);
 gWet=max(bm*(1.-.4*cloth),inS*.85)*(1.-cm*.75);
 float hm=gHairM*(1.-inS); gRough=mix(mix(mix(.56-.1*pore,.42,hm),.92,cloth),.34,inS); gRough=mix(gRough,.24,bm*(1.-.5*cloth)); gRough=mix(gRough,.9,cm); gRough=mix(gRough,.22+.4*n2,fm); gRough=mix(gRough,.4+.4*n2,rm); gWet=mix(gWet,.5*n,rm); gWet=max(gWet,fm*.8);
 gRough=mix(gRough,.5,pm*(1.-bm)*(1.-cm)*(1.-fm)); gWet=mix(gWet,.12,pm*(1.-bm)*(1.-fm));
 gH=hm*gHair*.0007+pore*.00022*(1.-inS)+n2*.00022*(1.-inS)+(cloth*weave*.0005+cloth*.004*big)*(1.-inS)+inS*(fib*.0028*inM*(1.-bone)+n2*.0018+n*.003)+bm*.0012+rm*(n2*.0022+n*.003)+fm*n*.003+cm*(n*.004-crack*.002)-(vein*-.00008)*(1.-inS);
 if(isO>.5){ gH=orgH+bm*.0008+fm*n*.003+cm*n*.004; gRough=mix(gRough,.27,(1.-cm)*(1.-bm)); gWet=max(gWet,.95*(1.-cm)); }
 gSSS=(1.-pm*.85)*(1.-hm*.85)*mix(vec3(.5,.10,.05),vec3(.45,.02,.015),inS)*(1.-cloth*(1.-inS))*(1.-cm)*(1.-bone*inS*.8)*(1.-bm*.5);
 diffuseColor.rgb=col;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal=bumpN(-vViewPosition,normal,gH,faceDirection);`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.55));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.clearcoat=gWet*.95; material.sheenColor*=(1.-gWet);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_SPOT_LIGHTS > 0
 { vec3 ld=normalize(spotLights[0].position-geometryPosition); float w=dot(geometryNormal,ld); float wrap=smoothstep(-.55,.15,w)*(1.-smoothstep(.0,.45,w)); reflectedLight.directDiffuse+=gSSS*wrap*.16; }
#endif
 reflectedLight.indirectDiffuse+=gSSS*pow(1.-saturate(dot(normal,geometryViewDir)),3.)*.06;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance+=vec3(1.6,.32,.03)*gEmb+vec3(.15,.35,1.)*uShock*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);`);
  };
  return m;
}
