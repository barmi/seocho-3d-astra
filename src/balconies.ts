import * as T from 'three'

// A slab, its front rail and two short returns share one template per tile.
// Unit X runs along the wall. Positive Z projects out from the building.
function template() {
  const points: number[] = []
  function face(a: number[], b: number[], c: number[], d: number[]) {
    points.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  face([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1])
  face([0, -0.18, 1], [1, -0.18, 1], [1, 1, 1], [0, 1, 1])
  for (const x of [0, 1]) face([x, -0.18, 0], [x, -0.18, 1], [x, 1, 1], [x, 1, 0])
  return new T.Float32BufferAttribute(points, 3)
}

export function balconies(common: string, uniforms: Record<string, T.IUniform>) {
  const position = template()
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 origin, span;
      varying vec3 world;
      varying vec2 edge;
      void main(){
        vec2 outward = normalize(vec2(span.y,-span.x));
        vec2 p = origin.xz + position.x * span.xy + outward * position.z * span.z;
        world = vec3(p.x,origin.y+position.y,p.y);
        edge = vec2(position.x*length(span.xy)+position.z*span.z, position.y);
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:
      common +
      `
      varying vec2 edge;
      void main(){
        vec3 n = normalize(cross(dFdx(world),dFdy(world)));
        float width = max(fwidth(edge.x),.03);
        float post = 1.-smoothstep(.02,.02+width,abs(fract(edge.x*.73)-.5));
        vec3 base=vec3(.83,.815,.755);
        if(edge.y>.05 && edge.y<.93) base=mix(vec3(.28,.405,.45),base,post);
        gl_FragColor=vec4(air(lit(base,n,.87)),1.);
      }`,
  })
  return (values: Float32Array, x: number, z: number) => {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', position)
    const arr = new T.InstancedInterleavedBuffer(values, 6)
    g.setAttribute('origin', new T.InterleavedBufferAttribute(arr, 3, 0))
    g.setAttribute('span', new T.InterleavedBufferAttribute(arr, 3, 3))
    g.instanceCount = arr.count
    g.boundingSphere = new T.Sphere(new T.Vector3(x, 100, z), 880)
    return new T.Mesh(g, material)
  }
}
