import automatic from './autoFronts.json'
import { roofPhoto } from './roofPhotos'
import { roofMeshes, rooftopTiles } from './roofMeshes'
import * as T from 'three'
import { balconies } from './balconies'
import { landmarkView } from './landmarks'
import { cityProbe } from './reflections'
import proxy from './shaders/probe.glsl?raw'
import CityWorker from './mesh.worker?worker&inline'
import common from './shaders/common.glsl?raw'
import sky from './shaders/sky.glsl?raw'
import surface from './shaders/terrain.glsl?raw'
import city from './shaders/city.glsl?raw'
import river from './shaders/river.glsl?raw'
import { fountain } from './fountain'
import { finishingPass } from './finish'
import { forest } from './trees'
import { elevation, type Batch, random, riverLevel } from './data'
import { resource, unpack } from './resources'

const weather = [
  {
    sun: [-0.89, 0.58, -0.29],
    skyTop: [0.12, 0.425, 0.757],
    haze: [0.81, 0.867, 0.92],
    diffuseLight: [0.9, 0.789, 0.62],
    ambientLight: [0.455, 0.512, 0.62],
    mist: 0.00017,
    night: 0,
  },
  {
    sun: [-0.853, 0.139, 0.44],
    skyTop: [0.22, 0.349, 0.615],
    haze: [1, 0.69, 0.499],
    diffuseLight: [1.08, 0.548, 0.252],
    ambientLight: [0.459, 0.408, 0.487],
    mist: 0.000196,
    night: 0.35,
  },
  {
    sun: [0.38, 0.62, 0.75],
    skyTop: [0.016, 0.032, 0.118],
    haze: [0.15, 0.212, 0.366],
    diffuseLight: [0.117, 0.139, 0.211],
    ambientLight: [0.082, 0.111, 0.217],
    mist: 0.000205,
    night: 1,
  },
]

function noise() {
  const rng = random(1567)
  const tex = new T.DataTexture(
    Uint8Array.from({ length: 65536 }, () => rng() * 256),
    256,
    256,
    T.RedFormat,
  )
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

const vertexShader = `
  varying vec3 world;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const cityVertex = `
  attribute vec3 features;
  varying vec3 world, info;
  varying vec2 coord;
  void main(){
    world=position;
    coord=uv;
    info=features;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`

function groundGeometry(samples: Uint16Array, stride: number, far = false) {
  const n = Math.sqrt(samples.length),
    size = (n - 1) * stride
  const geo = new T.PlaneGeometry(size, size, n - 1, n - 1)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position')
  for (let i = 0; i < samples.length; i++) {
    const edge = Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i)))
    pos.setY(i, samples[i] * 0.1 - (far && edge < 9600 ? Math.min(600, (9600 - edge) * 3) : 0))
  }
  if (far) {
    const indices = geo.index!.array
    const visible = []
    for (let i = 0; i < indices.length; i += 3) {
      const j = indices[i]
      if (Math.max(Math.abs(pos.getX(j)), Math.abs(pos.getZ(j))) > 9390)
        visible.push(indices[i], indices[i + 1], indices[i + 2])
    }
    geo.setIndex(visible)
  }
  return geo
}

function batchGeometry(batch: Batch) {
  const g = new T.BufferGeometry()
  const v = new T.InterleavedBuffer(batch.vertices, 8)
  g.setAttribute('position', new T.InterleavedBufferAttribute(v, 3, 0))
  g.setAttribute('uv', new T.InterleavedBufferAttribute(v, 2, 3))
  g.setAttribute('features', new T.InterleavedBufferAttribute(v, 3, 5))
  g.setIndex(new T.BufferAttribute(batch.indices, 1))
  g.computeBoundingSphere()
  return g
}

export async function createScene(
  renderer: T.WebGLRenderer,
  progress: (ratio: number) => void,
  invalidate: () => void,
) {
  const scene = new T.Scene(),
    solids = new T.Group()
  scene.add(solids)
  const loader = new T.TextureLoader()
  async function texture(file: string) {
    const tex = await loader.loadAsync(resource(file + '.webp'))
    tex.flipY = false
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return tex
  }
  const [dem, far, bytes, canopy, satellite, ao, region, streamMask, facade, roofIndex] = await Promise.all([
    unpack('terrain'),
    unpack('horizon'),
    unpack('city'),
    unpack('canopy'),
    texture('seoul'),
    texture('ao'),
    texture('region'),
    unpack('streams'),
    texture('seocho-glass'),
    unpack('roof-index').catch(() => new TextEncoder().encode('{}').buffer),
  ])
  const streams = new T.DataTexture(new Uint8Array(streamMask), 4096, 4096, T.RedFormat)
  streams.generateMipmaps = true
  streams.minFilter = T.LinearMipmapLinearFilter
  streams.magFilter = T.LinearFilter
  streams.needsUpdate = true
  progress(0.32)
  const samples = new Uint16Array(dem)
  const ground = elevation(samples)
  const shadowSize = renderer.capabilities.maxTextureSize >= 4096 && innerWidth > 700 ? 3072 : 1536
  const depth = new T.WebGLRenderTarget(shadowSize, shadowSize)
  depth.depthTexture = new T.DepthTexture(shadowSize, shadowSize)
  const reflection = new T.WebGLRenderTarget(innerWidth > 700 ? 960 : 512, 512)
  const light = new T.OrthographicCamera(-1500, 1500, 1500, -1500, 10, 9000)
  const mirror = new T.PerspectiveCamera()
  const uniforms = {
    cityEnvironment: { value: null as T.CubeTexture | null },
    sun: { value: new T.Vector3() },
    skyTop: { value: new T.Vector3() },
    haze: { value: new T.Vector3() },
    diffuseLight: { value: new T.Vector3() },
    ambientLight: { value: new T.Vector3() },
    mist: { value: 0 },
    night: { value: 0 },
    clock: { value: 0 },
    satellite: { value: satellite },
    facade: { value: facade },
    streetFronts: { value: null as T.Texture | null },
    wallMaterials: { value: null as T.Texture | null },
    neighborhood: { value: null as T.Texture | null },
    surfaceReady: { value: false },
    streetReady: { value: false },
    streetGrid: { value: automatic.grid },
    region: { value: region },
    streams: { value: streams },
    occlusion: { value: ao },
    grain: { value: noise() },
    depthTex: { value: depth.depthTexture },
    shadowVP: { value: new T.Matrix4() },
    mirrorTex: { value: reflection.texture },
    mirrorVP: { value: new T.Matrix4() },
    reflecting: { value: 0 },
    useMirror: { value: 0 },
  }
  let requested = false
  function requestMaterials() {
    if (requested) return
    requested = true
    Promise.all([texture('wall-materials'), texture('neighborhood')])
      .then(([walls, windows]) => {
        uniforms.wallMaterials.value = walls
        uniforms.neighborhood.value = windows
        uniforms.surfaceReady.value = true
        invalidate()
      })
      .catch(() => console.warn('Using procedural facades'))
    texture('street-fronts')
      .then((atlas) => {
        uniforms.streetFronts.value = atlas
        uniforms.streetReady.value = true
        invalidate()
      })
      .catch(() => console.warn('Using base street facades'))
  }
  let needsShadow = true
  let probe: ReturnType<typeof cityProbe> | undefined
  function setWeather(i: number) {
    const m = weather[i]
    for (const k of ['sun', 'skyTop', 'haze', 'diffuseLight', 'ambientLight'] as const)
      uniforms[k].value.fromArray(m[k])
    uniforms.sun.value.normalize()
    uniforms.mist.value = m.mist
    uniforms.night.value = m.night
    needsShadow = true
    probe?.invalidate()
  }
  setWeather(0)
  const finish = finishingPass(renderer, uniforms.night)
  scene.add(fountain(uniforms))
  function material(fragment: string, vertex = vertexShader) {
    return new T.ShaderMaterial({
      vertexShader: vertex,
      uniforms,
      fragmentShader: common + fragment,
      side: T.DoubleSide,
    })
  }
  const skyMaterial = material(sky)
  skyMaterial.depthWrite = false
  skyMaterial.side = T.BackSide
  const dome = new T.Mesh(new T.SphereGeometry(49000, 40, 20), skyMaterial)
  dome.renderOrder = -100
  scene.add(dome)
  const terrainMat = material(surface)
  // Match the two grids at their common 100 m vertices, then interpolate along the seam.
  const horizon = new Uint16Array(far)
  for (let j = 0; j <= 768; j++) {
    for (const [x, z] of [
      [j, 0],
      [0, j],
      [j, 768],
      [768, j],
    ]) {
      const k = (224 + Math.floor(z / 4)) * 641 + 224 + Math.floor(x / 4)
      const i = k + (x % 4 ? 1 : 641)
      samples[z * 769 + x] = Math.round(T.MathUtils.lerp(horizon[k], horizon[i], (j % 4) * 0.25))
    }
  }
  scene.add(
    new T.Mesh(groundGeometry(samples, 25), terrainMat),
    new T.Mesh(groundGeometry(horizon, 100, true), terrainMat),
  )
  probe = cityProbe(renderer, dome, terrainMat, material(proxy, cityVertex))
  const skyProbe = probe
  uniforms.cityEnvironment.value = skyProbe.texture
  const buildingMat = material(city, cityVertex)
  const water = new T.Mesh(new T.BufferGeometry(), material(river))
  const meshes: T.Mesh[] = []
  const photos: ReturnType<typeof roofPhoto>[] = []
  const makeBalconies = balconies(common, uniforms)
  const balconiesByTile: T.Mesh[] = []
  const landmarks: ReturnType<typeof landmarkView>[] = []
  const shadowScene = new T.Scene()
  const mask = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  const worker = new CityWorker()
  const roofs = rooftopTiles(worker, scene, shadowScene, roofMeshes(common, uniforms), () => {
    needsShadow = true
    invalidate()
  })
  const done = new Promise<number[]>((resolve, reject) => {
    worker.onerror = (e) => reject(new Error(e.message))
    worker.onmessage = ({ data }) => {
      if (data.kind === 'end') {
        roofs.index(data.tiles)
        resolve(data.boundary)
        return
      }
      if (data.kind === 'orthophoto') {
        const patch = roofPhoto(data.name, data.coords, common, uniforms, invalidate)
        photos.push(patch)
        scene.add(patch.model)
        return
      }
      if (data.kind === 'roof') {
        roofs.receive(data.key, data.spans)
        return
      }
      if (data.kind === 'balcony') {
        const detail = makeBalconies(data.spans, data.x, data.z)
        scene.add(detail)
        balconiesByTile.push(detail)
        return
      }
      const geometry = batchGeometry(data)
      if (data.kind.startsWith('model/')) {
        const view = landmarkView(data.kind.slice(6), geometry, buildingMat, invalidate)
        landmarks.push(view)
        scene.add(view.lod)
        shadowScene.add(new T.Mesh(geometry, mask))
        skyProbe.add(geometry)
        return
      }
      if (data.kind === 'building') skyProbe.add(geometry)
      if (data.kind === 'water') {
        water.geometry = geometry
        scene.add(water)
      } else {
        const obj = new T.Mesh(geometry, buildingMat)
        obj.userData = { x: data.x, z: data.z }
        meshes.push(obj)
        solids.add(obj)
        if (solids.children.length % 24 === 0) progress(Math.min(0.95, 0.5 + solids.children.length / 1050))
      }
    }
  })
  worker.postMessage({ dem: samples, bytes, roofIndex }, [bytes, roofIndex])
  const trees = forest(new Int16Array(canopy), ground, uniforms, common)
  scene.add(...trees)
  const boundary = await done
  const outline = new T.BufferGeometry()
  const points = []
  for (let i = 0; i < boundary.length; i += 2) {
    const x = boundary[i] * 0.25,
      z = boundary[i + 1] * 0.25
    points.push(new T.Vector3(x, ground(x, z) + 6, z))
  }
  outline.setFromPoints(points)
  const border = new T.LineLoop(
    outline,
    new T.LineBasicMaterial({ color: 0x7ffff5, depthTest: false, transparent: true, opacity: 0.88 }),
  )
  border.renderOrder = 20
  border.visible = false
  scene.add(border)
  const treeMaterial = trees[0].material as T.ShaderMaterial
  const leafMask = new T.ShaderMaterial({
    colorWrite: false,
    uniforms: { crown: treeMaterial.uniforms.crown },
    vertexShader: treeMaterial.vertexShader,
    fragmentShader:
      'uniform sampler2D crown; varying vec2 tc; void main(){ if(texture2D(crown,tc).a<.5) discard; gl_FragColor=vec4(1.); }',
  })
  const shadowTrees = new T.Group()
  shadowScene.add(shadowTrees)
  for (const tree of trees) shadowTrees.add(new T.Mesh(tree.geometry, leafMask))
  const center = new T.Vector3(Infinity, 0, 0)
  const dir = new T.Vector3()
  const cameraFrustum = new T.Frustum()
  const matrix = new T.Matrix4()
  function draw(
    camera: T.PerspectiveCamera,
    focus: T.Vector3,
    seconds: number,
    renew: boolean,
    inFlight = false,
  ) {
    uniforms.clock.value = seconds
    const dist = camera.position.distanceTo(focus)
    camera.updateMatrixWorld()
    if (renew) {
      const visible = landmarks
        .filter((v) => v.update(camera))
        .map((v) => v.lod.name)
        .join(' ')
      if (renderer.domElement.dataset.landmarks !== visible) renderer.domElement.dataset.landmarks = visible
      const radius = Math.min(4300, Math.max(810, dist * 1.07))
      const renderDistance = Math.max(dist * 1.35, 4000)
      for (const m of solids.children) {
        const diff = Math.hypot(m.userData.x - camera.position.x, m.userData.z - camera.position.z)
        m.visible = diff < renderDistance + 3100
      }
      const stats = renderer.domElement.dataset
      if (!inFlight && dist < 2050) requestMaterials()
      stats.materials = String(uniforms.surfaceReady.value && uniforms.streetReady.value)
      let showing = 0
      for (const patch of photos) if (patch.update(camera.position, dist, inFlight)) showing++
      stats.roofPhotos = String(showing)
      if (roofs.update(camera.position, dist, inFlight, stats)) needsShadow = true
      for (const m of balconiesByTile) {
        m.visible = dist < 2200 && camera.position.distanceTo(m.geometry.boundingSphere!.center) < 1550
      }
      for (const m of trees) {
        const d = camera.position.distanceTo(m.geometry.boundingSphere!.center)
        m.visible = d < 4900
        m.geometry.instanceCount = Math.ceil(m.userData.count * Math.min(1, (1950 / d) ** 2))
      }
      if (
        needsShadow ||
        center.distanceTo(focus) > radius * 0.23 ||
        Math.abs(light.right - radius) > radius * 0.16
      ) {
        center.copy(focus)
        light.left = light.bottom = -radius
        light.top = light.right = radius
        light.position.copy(center).addScaledVector(uniforms.sun.value, 4600)
        light.lookAt(center)
        light.updateProjectionMatrix()
        light.updateMatrixWorld()
        uniforms.shadowVP.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)
        renderer.setRenderTarget(depth)
        for (const m of meshes) m.material = mask
        shadowScene.add(solids)
        renderer.render(shadowScene, light)
        scene.add(solids)
        for (const m of meshes) m.material = buildingMat
        renderer.setRenderTarget(null)
        needsShadow = false
      }
      if (!inFlight) skyProbe.update(focus, ground(focus.x, focus.z))
      border.visible = dist > 5800
      cameraFrustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      uniforms.useMirror.value = 0
      if (camera.position.z < -2200 && dist < 5500 && cameraFrustum.intersectsObject(water)) {
        uniforms.useMirror.value = 1
        mirror.copy(camera)
        mirror.position.y = riverLevel * 2 - camera.position.y
        dir.copy(focus)
        dir.y = riverLevel * 2 - dir.y
        mirror.up.set(0, -1, 0)
        mirror.lookAt(dir)
        mirror.updateMatrixWorld()
        uniforms.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
        water.visible = border.visible = false
        uniforms.reflecting.value = 1
        dome.position.copy(mirror.position)
        renderer.setRenderTarget(reflection)
        renderer.render(scene, mirror)
        renderer.setRenderTarget(null)
        uniforms.reflecting.value = 0
        water.visible = true
      }
    }
    dome.position.copy(camera.position)
    finish(scene, camera)
  }
  return { draw, setWeather, ground, boundary }
}
