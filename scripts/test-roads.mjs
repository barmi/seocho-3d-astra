import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Mesh } from '../src/architecture.ts'
import { triangleElevation } from '../src/data.ts'
import { asphalt, roadNetwork, roadPath } from '../src/roads.ts'

const east = [2, 80, 0, 1, [-160, 0, 0, 0]]
const bend = [3, 120, 0, 1, [0, 0, 160, 40, 160, 200]]
const bridge = [1, 40, 2, 1, [0, 0, 40, 40]]
const network = roadNetwork([east, bend, bridge])
const a = roadPath(east[4], 4, false, network).at(-1)
const curved = roadPath(bend[4], 6, false, network)
const b = curved[0]
assert.ok(curved.length > 6)
assert.ok(Math.hypot(a.leftX - b.leftX, a.leftZ - b.leftZ) < 1e-6)
assert.ok(a.clearance > 0 && b.clearance > 0)
const junction = roadNetwork([east, bend, [1, 48, 0, 0, [0, 0, 0, 80]]])
assert.ok(roadPath(east[4], 4, false, junction).at(-1).clearance < 0)
const unpack = (name) => gunzipSync(readFileSync('public/data/' + name + '.gz'))
const ground = triangleElevation(new Uint16Array(Uint8Array.from(unpack('terrain')).buffer))
const { roads } = JSON.parse(unpack('city'))
const nodes = roadNetwork(roads)
let total = 0,
  maxError = 0,
  caps = 0,
  vertexCount = 0
for (const [lanes, width, layer, oneway, path] of roads) {
  if (layer > 0 || (width === 25 && Math.hypot(path[0] / 4 + 2180, path[1] / 4 + 4670) < 138)) continue
  const points = roadPath(path, width / 20, false, nodes)
  const mesh = new Mesh()
  for (let i = 1; i < points.length; i++) {
    assert.ok(points[i].s > points[i - 1].s)
    asphalt(mesh, ground, points[i - 1], points[i], oneway ? lanes : -lanes)
  }
  const v = mesh.vertices
  assert.ok(v.every(Number.isFinite))
  vertexCount += v.length / 8
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const p = mesh.indices[i] * 8,
      q = mesh.indices[i + 1] * 8,
      r = mesh.indices[i + 2] * 8
    const x = (v[p] + v[q] + v[r]) / 3,
      y = (v[p + 1] + v[q + 1] + v[r + 1]) / 3,
      z = (v[p + 2] + v[q + 2] + v[r + 2]) / 3
    const error = Math.abs(y - ground(x, z) - 0.18 - Math.abs(v[p + 7]) * 0.005)
    maxError = Math.max(maxError, error)
    if (!v[p + 7]) caps++
    total++
  }
}
console.log(
  'Ground roads:',
  total,
  'triangles,',
  vertexCount,
  'vertices,',
  caps,
  'junction triangles, max clearance error',
  maxError,
)
assert.ok(maxError < 0.0001 && total > 100000 && caps > 5000)
