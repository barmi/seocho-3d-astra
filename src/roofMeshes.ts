import * as T from 'three'
import fragment from './shaders/roofs.glsl?raw'

export function roofMeshes(common: string, uniforms: Record<string, T.IUniform>) {
  const cube = new T.BoxGeometry(1, 1, 1)
  const vertexShader = `
    attribute vec3 origin, size3, axis;
    varying vec3 world;
    varying vec2 tex;
    varying float item;
    void main(){
      vec3 q=position*size3;
      world=origin+vec3(q.x*axis.x-q.z*axis.y,q.y,q.x*axis.y+q.z*axis.x);
      tex=uv;
      item=axis.z;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`
  const mat = new T.ShaderMaterial({ vertexShader, fragmentShader: common + fragment, uniforms })
  const shadow = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    colorWrite: false,
  })
  return (spans: Float32Array, x: number, z: number) => {
    const g = new T.InstancedBufferGeometry()
    g.setIndex(cube.index)
    for (const name of ['position', 'uv']) g.setAttribute(name, cube.getAttribute(name))
    const data = new T.InstancedInterleavedBuffer(spans, 9)
    for (const [i, name] of ['origin', 'size3', 'axis'].entries())
      g.setAttribute(name, new T.InterleavedBufferAttribute(data, 3, i * 3))
    g.instanceCount = spans.length / 9
    g.boundingSphere = new T.Sphere(new T.Vector3(x, 120, z), 860)
    return { model: new T.Mesh(g, mat), mask: new T.Mesh(g, shadow) }
  }
}
