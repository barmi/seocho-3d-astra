import * as T from 'three'
import { resource } from './resources'

const vertexShader = `
varying vec2 tileUV;
varying vec3 world;
void main(){
  world=position;
  tileUV=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`

export function roofPhoto(
  name: string,
  coordinates: Float32Array,
  common: string,
  uniforms: Record<string, T.IUniform>,
  invalidate: () => void,
) {
  const g = new T.BufferGeometry()
  const data = new T.InterleavedBuffer(coordinates, 5)
  g.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
  g.setAttribute('uv', new T.InterleavedBufferAttribute(data, 2, 3))
  g.computeBoundingSphere()
  const photo = { value: null as T.Texture | null }
  const mat = new T.ShaderMaterial({
    defines: name === 'roof-bangbae' ? { SATELLITE_ROOF: 1 } : {},
    vertexShader,
    uniforms: { ...uniforms, roofImage: photo },
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    side: T.DoubleSide,
    fragmentShader:
      common +
      `
    uniform sampler2D roofImage;
    varying vec2 tileUV;
    void main(){
      if(any(lessThan(tileUV,vec2(0.)))||any(greaterThan(tileUV,vec2(1.))))discard;
      vec4 tex=texture2D(roofImage,tileUV);
      if(tex.a<.5)discard;
      #ifdef SATELLITE_ROOF
        // Keep the observed low-frequency colour and modulate it with wear.
        tex.rgb*=.86+.13*noise(world.xz*.55)+.15*noise(world.xz*2.8);
      #endif
      gl_FragColor=vec4(air(lit(tex.rgb,vec3(0,1,0),.92)),1.);
    }`,
  })
  const model = new T.Mesh(g, mat)
  model.visible = false
  model.renderOrder = 1
  let loading = false,
    failed = false
  function update(position: T.Vector3, dist: number, inFlight: boolean) {
    const sphere = g.boundingSphere!
    const d = position.distanceTo(sphere.center) - sphere.radius
    const near = dist < 2300 && d < 1450
    if (near && !inFlight && !failed && !loading && !photo.value) {
      loading = true
      new T.TextureLoader().load(
        resource(name + '.webp'),
        (t) => {
          t.flipY = false
          photo.value = t
          loading = false
          invalidate()
        },
        undefined,
        () => {
          failed = true
          loading = false
          console.warn('Roof texture unavailable', name)
        },
      )
    }
    model.visible = near && !!photo.value
    if (photo.value && (dist > 3400 || d > 2100)) {
      photo.value.dispose()
      photo.value = null
    }
    return model.visible
  }
  return { model, update }
}
