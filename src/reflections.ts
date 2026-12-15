import * as T from 'three'

// A shared local probe captures the nearby skyline. Reuse the existing buffers
// with a non-reflective material so the cube never samples its own render target.
export function cityProbe(renderer: T.WebGLRenderer, dome: T.Mesh, terrain: T.Material, proxy: T.Material) {
  const target = new T.WebGLCubeRenderTarget(innerWidth > 700 ? 256 : 128, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const camera = new T.CubeCamera(24, 52000, target)
  const scene = new T.Scene()
  const sky = dome.clone()
  const ground = new T.Mesh(new T.PlaneGeometry(28000, 28000), terrain)
  ground.rotation.x = -Math.PI / 2
  const buildings: T.Mesh[] = []
  scene.add(sky, ground)
  let stale = true

  return {
    texture: target.texture,
    add(geometry: T.BufferGeometry) {
      const shell = new T.Mesh(geometry, proxy)
      buildings.push(shell)
      scene.add(shell)
    },
    invalidate() {
      stale = true
    },
    update(focus: T.Vector3, elevation: number) {
      if (!stale && Math.hypot(focus.x - camera.position.x, focus.z - camera.position.z) < 950) return
      camera.position.set(focus.x, elevation + 76, focus.z)
      sky.position.copy(camera.position)
      ground.position.y = elevation
      for (const shell of buildings) {
        const b = shell.geometry.boundingSphere!
        shell.visible = b.center.distanceTo(camera.position) < 1700 + b.radius
      }
      camera.update(renderer, scene)
      stale = false
    },
  }
}
