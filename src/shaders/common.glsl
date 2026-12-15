uniform vec3 sun, skyTop, haze, diffuseLight, ambientLight;
uniform float night, clock, mist;
uniform mat4 shadowVP;
uniform sampler2D depthTex, grain;
varying vec3 world;

float sat(float x) { return clamp(x,0.,1.); }
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){ return texture2D(grain,p/256.).r; }
float shadow(vec3 p) {
  vec3 q=(shadowVP*vec4(p,1.)).xyz*.5+.5;
  float fade=smoothstep(.4,.5,max(abs(q.x-.5),abs(q.y-.5)));
  if(fade>=1.)return 1.;
  float visible=0.;
  for(int i=0;i<4;i++) {
    vec2 off=vec2(i%2,i/2)-.5;
    visible+=step(q.z-.00032,texture2D(depthTex,q.xy+off*.00030).r);
  }
  return mix(visible*.25,1.,fade);
}
vec3 lit(vec3 albedo, vec3 n, float occlusion) {
  float direct=max(0.,dot(n,sun));
  vec3 fill=ambientLight*(.81+.19*n.y);
  return albedo*(fill+diffuseLight*direct*shadow(world+n*.92))*occlusion;
}
vec3 air(vec3 c) {
  vec3 d=world-cameraPosition;
  float dist=length(d);
  float a=exp(-mist*dist*mix(1.,.035,smoothstep(1150.,9200.,cameraPosition.y)));
  float back=pow(max(dot(d/dist,sun),0.),5.);
  vec3 veil=haze + diffuseLight*.125*back;
  return mix(veil,c,a);
}
vec3 atmosphere(vec3 d) {
  float horizon=pow(1.-sat(d.y),4.);
  vec3 sky=mix(skyTop,haze,horizon);
  float facing=max(0.,dot(d,sun));
  return sky+diffuseLight*(.18*pow(facing,7.)+.36*pow(facing,65.)+1.6*pow(facing,2200.));
}
