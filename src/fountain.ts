import * as T from 'three'

// Two banks of jets follow the double-deck bridge. The arc is evaluated in the vertex shader.
export function fountain(uniforms: Record<string, T.IUniform>) {
  const faces: number[] = [],
    positions: number[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 190; i++) {
      for (let j = 0; j <= 14; j++) {
        const k = positions.length / 3
        for (const edge of [-1, 1]) positions.push(i * 3 - 285, j / 14, side * (1 + edge * 0.5))
        if (j < 14) faces.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(faces)
  geo.boundingSphere = new T.Sphere(new T.Vector3(-2104, 17, -5005), 350)
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      uniform float clock;
      varying vec3 param;
      void main() {
        float t=position.y, s=position.x, side=sign(position.z), edge=(abs(position.z)-1.)*2.;
        vec2 axis=normalize(vec2(.377,1.));
        float wave=sin(s*.046+clock*.89)+.31*sin(s*.125+clock*1.73);
        float range=36.+wave*6.;
        float y=24.3+wave*8.*t*(1.-t)-19.6*t*t;
        vec2 p=vec2(-2104.,-5006.)+axis*(s+edge*(.32+1.73*t));
        p+=side*vec2(-axis.y,axis.x)*(11.8+range*t);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,p.y,1.);
        param=vec3(s,t,edge);
      }`,
    fragmentShader: `
      varying vec3 param;
      uniform float night,clock;
      void main(){
        float t=param.y;
        vec3 light=.56+.52*cos(param.x*.027+vec3(.2,4.4,2.3)-clock*.3);
        float a=(1.-smoothstep(.36,1.,abs(param.z)))*(.58+.2*cos(t*39.-clock*12.+param.x));
        gl_FragColor=vec4(mix(vec3(.915,.969,1.),light*1.02,night),a*(.61+night*.60));
      }`,
  })
  material.forceSinglePass = true
  return new T.Mesh(geo, material)
}
