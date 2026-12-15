uniform float reflecting;
uniform sampler2D satellite, occlusion, region, streams;
void main(){
  if(reflecting>.5 && world.y<5.2) discard;
  vec2 uv=world.xz/19200.+.5;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(n.y<0.)n=-n;
  float high=smoothstep(55.,280.,world.y);
  vec3 albedo=mix(vec3(.39,.42,.42),vec3(.18,.26,.195),high);
  vec3 distanceMap=texture2D(region,world.xz/44800.+.5).rgb;
  albedo=mix(distanceMap,albedo,smoothstep(18000.,22400.,max(abs(world.x),abs(world.z))));
  float ao=1.;
  if(max(abs(uv.x-.5),abs(uv.y-.5))<=.5){
    vec3 img=texture2D(satellite,uv).rgb;
    float green=smoothstep(.005,.095,img.g-(img.r+img.b)*.5);
    img=mix(min(img*vec3(.77,.80,.85)+.093,vec3(.69)),vec3(.244,.332,.159)*(.62+img.g*1.55),green*.7);
    albedo=mix(img,albedo,smoothstep(.435,.50,max(abs(uv.x-.5),abs(uv.y-.5))));
    ao=texture2D(occlusion,uv).r;
    float stream=smoothstep(.2,.73,texture2D(streams,uv).r);
    albedo=mix(albedo,vec3(.105,.285,.296)+skyTop*.17,stream);
  }
  float detail=noise(world.xz*.66)*.17+noise(world.xz*.138)*.21+noise(world.xz*.03)*.08;
  vec3 c=lit(albedo*(.765+detail),n,ao);
  gl_FragColor=vec4(air(c),1.);
}
