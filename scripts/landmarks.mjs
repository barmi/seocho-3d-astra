// Build detailed, local-coordinate GLBs from the same footprints as the distant meshes.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { Mesh, structure, landmark } from '../src/architecture.ts'
import { elevation } from '../src/data.ts'

// GLTFExporter uses the browser's FileReader even for a binary, texture-free export.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const unpack = (name) => gunzipSync(readFileSync('public/data/' + name + '.gz'))
const ground = elevation(new Uint16Array(Uint8Array.from(unpack('terrain')).buffer))
const city = JSON.parse(unpack('city'))
const exporter = new GLTFExporter()

function trim(m, id) {
  const v = m.vertices,
    ix = m.indices,
    count = ix.length
  const at = (i) => new T.Vector3().fromArray(v, i * 8)
  const center = new T.Box3()
  for (let j = 0; j < v.length; j += 8) center.expandByPoint(at(j / 8))
  const origin = center.getCenter(new T.Vector3())
  const up = new T.Vector3(0, 1, 0)
  const gt = id === 'gt-tower',
    opera = id === 'opera-house',
    floating = id.startsWith('sevit-')
  function strip(a, b, side, normal, width, depth, seed) {
    const p = (u, v, k) =>
      u
        .clone()
        .addScaledVector(side, v * width)
        .addScaledVector(normal, k)
        .toArray()
    const l = p(a, -0.5, depth),
      r = p(b, -0.5, depth),
      t = p(b, 0.5, depth),
      s = p(a, 0.5, depth)
    m.quad(l, r, t, s, 17, seed, 0)
    m.quad(s, t, p(b, 0.5, -0.015), p(a, 0.5, -0.015), 17, seed, 0)
    m.quad(l, p(a, -0.5, -0.015), p(b, -0.5, -0.015), r, 17, seed, 0)
  }
  for (let j = 0; j + 5 < count; j += 3) {
    const i = ix[j]
    const kind = v[i * 8 + 5]
    if (![4, 6, 14, 15, 16].includes(kind) || ix[j + 3] !== i || ix[j + 5] !== i + 3) continue
    const a = at(i),
      b = at(i + 1),
      c = at(i + 2),
      d = at(i + 3)
    j += 3
    const axis = b.clone().sub(a).normalize()
    const n = axis.clone().cross(up).normalize()
    if (n.dot(a.clone().sub(origin)) < 0) n.negate()
    if (kind === 14) {
      // Two raised circular rims and radial ribs on the opera roof.
      if ([2, 4, 5].includes(v[i * 8 + 7])) strip(d, c, up, n, 0.23, 0.26, 0.62)
      if (d.y - a.y > 3) strip(a, d, axis, n, 0.18, 0.15, 0.51)
      continue
    }
    const floors = opera ? 6 : floating ? Math.max(1, Math.round((d.y - a.y) / 4)) : 1
    for (let f = 1; f <= floors; f++) {
      const p = a.clone().lerp(d, f / floors),
        q = b.clone().lerp(c, f / floors)
      const belt = kind === 16 && Math.round(v[(i + 2) * 8 + 4]) % 12 === 0
      strip(
        p,
        q,
        up,
        n,
        belt ? 0.58 : opera ? 0.32 : gt ? 0.115 : 0.14,
        belt ? 0.42 : opera ? 0.6 : 0.15,
        gt ? 0.27 : 0.53,
      )
    }
    const bays = Math.max(1, Math.round(a.distanceTo(b) / (gt ? 1.5 : opera ? 3.6 : 2.95)))
    for (let k = 0; k < bays; k++) {
      const f = k / bays
      strip(
        a.clone().lerp(b, f),
        d.clone().lerp(c, f),
        axis,
        n,
        opera ? 0.49 : gt ? 0.056 : 0.082,
        opera ? 0.72 : 0.105,
        0.58,
      )
    }
  }
  if (!floating && !opera) {
    const { x, z } = origin,
      y = center.max.y
    // Louvred plant enclosure and a perimeter coping around its roof.
    for (let i = 0; i < 6; i++) m.box(x, z, y - 2.7 + i * 0.45, 17.32, 10.32, 0.09, 0.939, -0.344, 17, 0.38)
    for (const k of [-1, 1]) {
      m.box(x + 4.4 * k, z - 1.61 * k, y, 4.2, 2.9, 0.73, 0.939, -0.344, 17, 0.71)
      m.box(x + 0.344 * k * 4.92, z + 0.939 * k * 4.92, y, 17.05, 0.13, 0.53, 0.939, -0.344, 17, 0.47)
    }
  }
  return origin
}

const ids = new Set()
for (const b of city.buildings) {
  const spec = landmark(b)
  if (!spec) continue
  const { id, seed } = spec
  if (ids.has(id)) throw Error('Duplicate landmark ' + id)
  ids.add(id)
  const m = new Mesh()
  structure(m, b, ground, seed)
  const origin = trim(m, id)
  const g = new T.BufferGeometry(),
    positions = [],
    uv = [],
    features = [],
    colors = []
  for (let i = 0; i < m.vertices.length; i += 8) {
    const [x, y, z, u, v, k, s, f] = m.vertices.slice(i, i + 8)
    positions.push(x - origin.x, y - origin.y, z - origin.z)
    uv.push(u, v)
    features.push(k, s, f)
    colors.push(
      ...(k === 17
        ? [0.46, 0.49, 0.55]
        : k === 4 || k === 14
          ? [0.49, 0.35, 0.25]
          : k === 7 || k === 8
            ? [0.31, 0.36, 0.4]
            : [0.09, 0.23, 0.39]),
    )
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('_features', new T.Float32BufferAttribute(features, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(m.indices)
  g.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.32,
    metalness: 0.36,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = id
  mesh.userData.origin = origin.toArray()
  const binary = await exporter.parseAsync(mesh, { binary: true })
  const compressed = gzipSync(Buffer.from(binary), { level: 9 })
  writeFileSync('public/data/' + id + '.glb.gz', compressed)
  console.log(id, m.indices.length / 3, 'triangles,', compressed.length, 'bytes')
}
if (ids.size !== 7) throw Error('Expected 7 landmarks')
