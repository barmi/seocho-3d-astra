void main(){
  vec3 d=normalize(world-cameraPosition);
  vec3 c=atmosphere(d);
  if(d.y>.005){
    vec2 p=d.xz/(d.y+.04)*vec2(2.8,5.);
    float n=noise(p)*.51+noise(p*2.2)*.25+noise(p*4.4)*.14+noise(p*9.3)*.073+noise(p*22.)*.03;
    float cloud=smoothstep(.49,.82,n)*smoothstep(.012,.12,d.y);
    c=mix(c,ambientLight*.86+diffuseLight*.6,cloud*.74);
    vec2 star=d.xz/(.4+d.y)*460.;
    c+=smoothstep(.65,1.,night)*smoothstep(.997,1.,hash(floor(star)))*(1.-smoothstep(.04,.27,length(fract(star)-.5)));
  }
  gl_FragColor=vec4(c,1.);
}
