varying vec2 coord;
varying vec3 info;
void main() {
  vec3 n = normalize(cross(dFdx(world), dFdy(world)));
  float glass = float(info.x == 2. || info.x >= 15.);
  vec3 albedo = mix(vec3(.72,.70,.66), vec3(.29,.43,.56), glass);
  albedo *= .73 + info.y * .48;
  vec3 c = lit(albedo,n,.95);
  if(info.x < 6.5 || info.x >= 15.) {
    float pane = step(.14,fract(coord.x))*step(.2,fract(coord.y));
    c *= 1.-.32*pane;
    c += night*vec3(.75,.54,.30)*pane*step(.73,hash(floor(coord)+info.y));
  }
  gl_FragColor = vec4(air(c),1.);
}
