varying vec2 tex;
varying float item;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  bool top=n.y>.8;
  float k=floor(item+.5);
  vec3 r=top?vec3(.78,.77,.735):vec3(.51,.50,.48);
  if(k==1.) r=vec3(.69,.661,.623);
  if(k==2.) r=top?vec3(.73,.76,.76):vec3(.57,.605,.65);
  if(k==3.) r=vec3(.24,.28,.29);
  if(k==4.){
    r=vec3(.77,.78,.75);
    if(top){
      float a=length(tex-.5);
      r*=.26+.74*smoothstep(.31,.388,a);
      r+=.18*step(a,.084);
    }else r*=.8;
  }
  if(k==5.){
    r=vec3(.135,.206,.288);
    vec2 cell=abs(fract(tex*vec2(6.,3.))-.5);
    r+=vec3(.34,.36,.37)*smoothstep(.432,.5,max(cell.x,cell.y));
  }
  if(k==6.) r=mix(vec3(.21,.32,.14),vec3(.51,.585,.31),noise(world.xz*1.8))*.75;
  gl_FragColor=vec4(air(lit(r,n,1.)),1.);
}
