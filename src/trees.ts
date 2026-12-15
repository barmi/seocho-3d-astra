import * as T from 'three'
import { random } from './data'

function foliage() {
  const rng = random(102)
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  for (let variant = 0; variant < 4; variant++) {
    ctx.save()
    ctx.translate(256 * variant, 0)
    ctx.fillStyle = '#503b26'
    ctx.fillRect(125, 146, 6, 109)
    const clusters = []
    for (let i = 0; i < 68; i++) {
      const theta = rng() * Math.PI * 2,
        r = Math.sqrt(rng())
      const x = 128 + Math.sin(theta) * r * (variant === 1 ? 60 : 86)
      const y = 119 + Math.cos(theta) * r * (variant === 2 ? 58 : 85)
      const radius = 12 + rng() * 20
      clusters.push({ x, y, radius })
      ctx.strokeStyle = '#453527'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(128, 206)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    clusters.sort((a, b) => b.y - a.y)
    for (const { x, y, radius } of clusters) {
      const light = 0.25 + (0.88 - y * 0.0024) * (0.43 + rng() * 0.45)
      for (let j = 0; j < 210; j++) {
        const t = rng() * 6.283,
          r = Math.sqrt(rng()) * radius
        const f = light * (0.81 + 0.51 * rng() - (0.31 * Math.sin(t) * r) / radius)
        ctx.fillStyle = 'rgb(' + [135, 168, 92].map((c) => Math.round(c * f)).join(',') + ')'
        ctx.beginPath()
        ctx.arc(x + Math.cos(t) * r, y + Math.sin(t) * r, 1 + rng() * 4.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  return texture
}

export function forest(
  points: Int16Array,
  ground: (x: number, z: number) => number,
  uniforms: Record<string, T.IUniform>,
  common: string,
) {
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, crown: { value: foliage() } },
    vertexShader: `
      attribute vec4 centerSize;
      varying vec2 tc;
      varying vec3 world;
      varying float variation;
      void main() {
        float h=centerSize.w;
        vec3 pivot=centerSize.xyz+vec3(0.,h*.47,0.);
        vec3 right=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
        vec3 up=vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y);
        world=pivot+right*position.x*h*.92+up*position.y*h;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        tc=vec2((uv.x+floor(fract(h*2.66)*4.))*.25,uv.y);
        variation=fract(h*.813);
      }`,
    fragmentShader:
      common +
      `
      uniform sampler2D crown;
      varying vec2 tc;
      varying float variation;
      void main(){
        vec4 leaf=texture2D(crown,tc);
        if(leaf.a<.49) discard;
        leaf.rgb/=max(.625,leaf.a);
        vec3 hue=mix(vec3(.34,.55,.65),vec3(.955,.99,.78),variation);
        vec3 n=normalize(vec3(fract(tc.x*4.)-.5,.65,tc.y-.5));
        vec3 c=lit(leaf.rgb*hue,n,.79+tc.y*.22);
        gl_FragColor=vec4(air(c),1.);
      }`,
  })
  const rng = random(377),
    groups = new Map<number, number[]>()
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i] / 3,
      z = points[i + 1] / 3,
      y = ground(x, z)
    const key = Math.floor(x / 600) + 100 * Math.floor(z / 600)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(x, y - 0.85, z, (5.2 + rng() * 8.1) * (y > 65 ? 1.18 : 1))
  }
  const base = new T.PlaneGeometry()
  const tiles: T.Mesh<T.InstancedBufferGeometry>[] = []
  for (const arr of groups.values()) {
    // Prefixes also need to be spatially uniform at reduced draw distance.
    for (let i = arr.length - 4; i > 0; i -= 4) {
      const j = Math.floor(rng() * (i / 4 + 1)) * 4
      for (let c = 0; c < 4; c++) [arr[i + c], arr[j + c]] = [arr[j + c], arr[i + c]]
    }
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = base.index
    geometry.attributes = { ...base.attributes }
    geometry.setAttribute('centerSize', new T.InstancedBufferAttribute(new Float32Array(arr), 4))
    geometry.instanceCount = arr.length / 4
    geometry.boundingSphere = new T.Sphere(
      new T.Vector3(Math.floor(arr[0] / 600) * 600 + 300, arr[1], Math.floor(arr[2] / 600) * 600 + 300),
      565,
    )
    const mesh = new T.Mesh(geometry, material)
    mesh.userData.count = geometry.instanceCount
    tiles.push(mesh)
  }
  return tiles
}
