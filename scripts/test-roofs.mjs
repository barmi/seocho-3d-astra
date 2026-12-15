import assert from 'node:assert/strict'
import { roofLayout } from '../src/roofLayout.ts'

const courtyard = [
  [0, 0, 160, 0, 160, 120, 0, 120],
  [48, 32, 112, 32, 112, 88, 48, 88],
]
const sample = (seed) => {
  const parts = []
  roofLayout(parts, courtyard, 70, 2, 15, 1, 0, seed)
  return parts
}
assert.deepEqual(sample(0.42), sample(0.42))
assert.notDeepEqual(sample(0.42), sample(0.43))
for (let n = 0; n < 100; n++) {
  const parts = sample(n / 100)
  assert.ok(parts.length > 9 * 8 && parts.length % 9 === 0 && parts.every(Number.isFinite))
  for (let j = 0; j < parts.length; j += 9) {
    const [x, y, z, w, h, d, , , id] = parts.slice(j, j + 9)
    assert.ok(y >= 70 && w > 0 && h > 0 && d > 0)
    if (id === 0 && h === 0.65) continue
    assert.ok(x - w / 2 >= 0 && x + w / 2 <= 40 && z - d / 2 >= 0 && z + d / 2 <= 30)
    assert.ok(x + w / 2 <= 12 || x - w / 2 >= 28 || z + d / 2 <= 8 || z - d / 2 >= 22)
  }
}
console.log('PASS: repeatable equipment placement, outer boundary and courtyard clearance')

const { Mesh, structure } = await import('../src/architecture.ts')
for (const type of [2, 3]) {
  const m = new Mesh()
  structure(
    m,
    [0, 132, 0, 4, courtyard, type],
    () => 8,
    0.37,
    () => assert.fail('Equipment on sloped roof'),
  )
  assert.ok(m.vertices.every(Number.isFinite))
  const heights = m.vertices.filter((_, i) => i % 8 === 1)
  assert.ok(Math.abs(Math.max(...heights) - 21.2) < 0.001)
  let area = 0
  for (let j = 0; j < m.indices.length; j += 3) {
    const [a, b, c] = m.indices.slice(j, j + 3).map((i) => i * 8)
    const v = m.vertices
    if (v[a + 5] === 18)
      area += Math.abs((v[b] - v[a]) * (v[c + 2] - v[a + 2]) - (v[b + 2] - v[a + 2]) * (v[c] - v[a])) / 2
  }
  assert.ok(Math.abs(area - (40 * 30 - 16 * 14)) < 0.001)
}
console.log('PASS: roof ridge height, footprint area and courtyard preservation')
