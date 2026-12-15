import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unpack } from './resources'

const loader = new GLTFLoader()

export function landmarkView(
  id: string,
  base: T.BufferGeometry,
  material: T.Material,
  invalidate: () => void,
) {
  const lod = new T.LOD()
  lod.name = id
  // Update only from the user camera. Rendering the river mirror must not switch the LOD.
  lod.autoUpdate = false
  lod.position.copy(base.boundingSphere!.center)
  const far = new T.Mesh(base, material)
  far.position.copy(lod.position).negate()
  lod.addLevel(far, 1100, 0.12)
  lod.updateMatrixWorld()
  let requested = false
  let close: T.Mesh | undefined

  async function load() {
    const asset = await loader.parseAsync(await unpack(id + '.glb'), '')
    const mesh = asset.scene.children[0] as T.Mesh<T.BufferGeometry, T.Material>
    if (!mesh?.isMesh || mesh.name !== id || !mesh.geometry.hasAttribute('_features'))
      throw Error('Invalid landmark ' + id)
    const origin = new T.Vector3().fromArray(mesh.userData.origin)
    if (origin.distanceTo(lod.position) > 15) throw Error('Outdated landmark ' + id)
    const g = mesh.geometry
    g.setAttribute('features', g.getAttribute('_features'))
    g.deleteAttribute('_features')
    g.deleteAttribute('normal')
    g.deleteAttribute('color')
    g.translate(origin.x, origin.y, origin.z)
    mesh.material.dispose()
    mesh.material = material
    mesh.position.copy(far.position)
    mesh.visible = false
    close = mesh
    lod.addLevel(mesh, 0)
    invalidate()
  }

  return {
    lod,
    update(camera: T.Camera) {
      if (!requested && camera.position.distanceTo(lod.position) < 1550) {
        requested = true
        void load().catch((e) => console.warn('Using base model for ' + id, e))
      }
      lod.update(camera)
      return close?.visible === true
    },
  }
}
