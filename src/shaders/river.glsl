uniform mat4 mirrorVP;
uniform float useMirror;
uniform sampler2D mirrorTex;
void main(){
  vec2 p=world.xz;
  float t=clock*.22;
  vec2 a=vec2(noise(p*vec2(.17,.56)+t),noise(p*vec2(.67,.26)-t));
  vec2 b=vec2(noise(p*.055-t),noise(p*.082+t));
  vec2 ripple=(a-.5)*.047+(b-.5)*.035;
  vec3 n=normalize(vec3(ripple.x,1.,ripple.y));
  vec4 q=mirrorVP*vec4(world,1.);
  vec2 uv=q.xy/q.w*.5+.5;
  vec3 reflected=texture2D(mirrorTex,clamp(uv+ripple*vec2(.22,.8),.003,.997)).rgb;
  vec3 ray=normalize(world-cameraPosition);
  if(useMirror<.5)reflected=haze;
  float fresnel=pow(1.-sat(-dot(ray,n)),3.);
  vec3 deep=lit(vec3(.068,.231,.248)+.035*noise(p*.018),n,.98);
  vec3 c=mix(deep,reflected,.21+.64*fresnel);
  c+=diffuseLight*pow(max(dot(reflect(ray,n),sun),0.),220.)*1.1;
  c+=(a.x-.5)*.048*ambientLight;
  gl_FragColor=vec4(air(c),1.);
}
