import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { bake, commons, osv } from './atlas.mjs'

// OSV-5M stores individual JPEGs without recompression. Read only the verified
// entry ranges at this fixed revision, never the multi-gigabyte archives.
const python = process.env.PYTHON || (existsSync('.venv/bin/python') ? '.venv/bin/python' : 'python3')
execFileSync(python, ['scripts/auto_facades.py', ...process.argv.slice(2)], { stdio: 'inherit' })
const { selected } = JSON.parse(readFileSync('.cache/auto-fronts.json'))
const panels = [
  {
    name: 'urban-hive',
    url: osv + '63.zip',
    range: [29065659, 56663],
    sha: '37417ce76f11f6d0fe6b819e398ebf9e1a6dab6bac8da96cd28ee2a03b23fceb',
    reference: [685, 512],
    points: [
      [150, 41],
      [256, 58],
      [243, 304],
      [123, 302],
    ],
  },
  selected[0].panel,
  {
    name: 'gt-east',
    url: commons + 'b/be/Seocho_Garak_Tower_East.jpg',
    sha: '2cd839769a25247c80ff366a850ad51be9453cc62af380dbeee55b882360a1cf',
    reference: [450, 600],
    points: [
      [174, 62],
      [270, 30],
      [278, 145],
      [173, 161],
    ],
  },
  {
    name: 'arirang',
    url: commons + '0/01/Arirang_Tower_in_Seocho-gu,_Seoul,_South_Korea.jpg',
    sha: '63666edd65520a14e2093dfec2ed5aae84cbf57e63cc6c9e88b80808011dbd45',
    reference: [423, 620],
    points: [
      [101, 151],
      [203, 113],
      [201, 353],
      [93, 379],
    ],
  },
  ...selected.slice(1).map((item) => item.panel),
]
const automatic = selected.map(({ panel, ...entry }, index) => ({
  ...entry,
  slot: index === 0 ? 1 : index + 3,
}))

// Resolve pins on the target buildings, never the location of the photographer.
const { gunzipSync } = await import('node:zlib')
const { buildings } = JSON.parse(gunzipSync(readFileSync('public/data/city.gz')))
const ids = {}
function inside(r, x, z) {
  let hit = false
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length,
      a = r[i + 1],
      b = r[j + 1]
    if (a > z !== b > z && x < r[i] + ((r[j] - r[i]) * (z - a)) / (b - a)) hit = !hit
  }
  return hit
}
for (const [x, z, material] of [
  [420, -3869, 20],
  [-1031, -981, 22],
  [526, -3115, 15],
]) {
  const hits = buildings.filter(
    ([, , , , rings]) =>
      inside(rings[0], 4 * x, 4 * z) && !rings.slice(1).some((r) => inside(r, 4 * x, 4 * z)),
  )
  if (hits.length !== 1) throw Error('Ambiguous facade location ' + [x, z] + ': ' + hits.length)
  const [type, , , , rings] = hits[0]
  if (material === 15) {
    if (type !== 15) throw Error('GT tower changed')
    continue
  }
  ids[rings[0].slice(0, 4).join(',')] = material
}
for (const entry of automatic) {
  const hits = buildings.filter((b) => b[4][0].slice(0, 4).join(',') === entry.building)
  if (hits.length !== 1 || ids[entry.building] !== undefined || entry.edge * 2 >= hits[0][4][0].length)
    throw Error('Ambiguous or reserved facade ' + entry.building)
}
await bake('street-fronts', panels)
writeFileSync(
  'src/autoFronts.json',
  JSON.stringify({ grid: Math.ceil(Math.sqrt(panels.length)), faces: automatic }, null, 2) + '\n',
)
writeFileSync('src/fronts.json', JSON.stringify(ids, null, 2) + '\n')
