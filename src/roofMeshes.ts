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
    g.setIndex(cube.index!.clone())
    for (const name of ['position', 'uv']) g.setAttribute(name, cube.getAttribute(name).clone())
    const data = new T.InstancedInterleavedBuffer(spans, 9)
    for (const [i, name] of ['origin', 'size3', 'axis'].entries())
      g.setAttribute(name, new T.InterleavedBufferAttribute(data, 3, i * 3))
    g.instanceCount = spans.length / 9
    g.boundingSphere = new T.Sphere(new T.Vector3(x, 120, z), 570)
    return { model: new T.Mesh(g, mat), mask: new T.Mesh(g, shadow) }
  }
}

// Tiles are indexed by their centre in metres. A wider retention radius avoids
// regenerating a tile on every small movement along its boundary.
export function rooftopTiles(
  worker: Worker,
  scene: T.Scene,
  shadows: T.Scene,
  make: ReturnType<typeof roofMeshes>,
  invalidate: () => void,
) {
  type Tile = { x: number; z: number; pending: boolean; entry?: ReturnType<typeof make> }
  const tiles = new Map<string, Tile>()
  function index(keys: string[]) {
    for (const key of keys) {
      const [x, z] = key.split(',').map(Number)
      tiles.set(key, { x, z, pending: false })
    }
  }
  function receive(key: string, spans: Float32Array) {
    const tile = tiles.get(key)!
    tile.pending = false
    if (!spans.length) {
      tiles.delete(key)
      invalidate()
      return
    }
    const entry = (tile.entry = make(spans, tile.x, tile.z))
    scene.add(entry.model)
    shadows.add(entry.mask)
    invalidate()
  }
  function update(position: T.Vector3, dist: number, inFlight: boolean, stats: DOMStringMap) {
    let count = 0,
      pending = 0,
      changed = false
    const queue: { key: string; d: number }[] = []
    for (const [key, tile] of tiles) {
      const d = Math.hypot(position.x - tile.x, position.y - 80, position.z - tile.z)
      const near = dist < 2450 && d < 1375
      if (tile.pending) pending++
      else if (tile.entry) {
        const { model, mask } = tile.entry
        if (model.visible !== near) changed = true
        model.visible = mask.visible = near
        if (near) count++
        else if (d > 2000 || dist > 3400) {
          scene.remove(model)
          shadows.remove(mask)
          model.geometry.dispose()
          tile.entry = undefined
        }
      } else if (near && !inFlight) queue.push({ key, d })
    }
    for (const { key } of queue.sort((a, b) => a.d - b.d)) {
      if (pending >= 8) break
      tiles.get(key)!.pending = true
      worker.postMessage({ tile: key })
      pending++
    }
    stats.roofTiles = String(count)
    stats.roofPending = String(pending)
    return changed
  }
  return { index, receive, update }
}
