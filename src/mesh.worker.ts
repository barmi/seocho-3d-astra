import automatic from './autoFronts.json'
import { roadNetwork, roadPath, asphalt } from './roads'
import assigned from './fronts.json'
import { roofLayout, type RoofSpec } from './roofLayout'
// Build independent spatial batches off the main thread. Units in the upload are metres.
import { Mesh, structure, landmark } from './architecture'
import { type Building, type Road, type City, elevation, triangleElevation, random, riverLevel } from './data'

const rand = random(890)
let ground: ReturnType<typeof elevation>
let roadNodes: ReturnType<typeof roadNetwork>
let surface: ReturnType<typeof triangleElevation>
type Vertex = [number, number, number]
const tile = 850

function street(mesh: Mesh, [lanes, width, bridge, oneway, pts]: Road) {
  const walkway = width === 25 && Math.hypot(pts[0] / 4 + 2180, pts[1] / 4 + 4670) < 138
  if (walkway) width = 46
  const seed = rand(),
    half = width / 20,
    raised = bridge > 0 || walkway
  const points = roadPath(pts, half, raised, roadNodes)
  if (points.length < 2) return
  const length = points.at(-1)!.s
  const start = surface(points[0].x, points[0].z),
    end = surface(points.at(-1)!.x, points.at(-1)!.z)
  const at = (i: number, d: number, y: number): Vertex => {
    const { x, z, leftX, leftZ } = points[i]
    return [x + (leftX * d) / half, y, z + (leftZ * d) / half]
  }
  let dist = 0,
    last = 0,
    pier = 0,
    car = rand() * 34
  function elevationAt(i: number) {
    if (walkway) return 7.55
    if (bridge === 5) return 25.6
    if (bridge === 4) return 9.6 + 3 * Math.max(0, 1 - Math.abs(dist / length - 0.54) * 9)
    const y = surface(points[i].x, points[i].z)
    if (raised) {
      const t = dist / length
      const m = Math.min(1, dist / 62, (length - dist) / 62)
      return Math.max(
        y + 0.35,
        start * (1 - t) + end * t + m * (length > 380 ? 10 : Math.min(7, bridge * 3.5)),
      )
    }
    return y + 0.18 + lanes * 0.005
  }
  last = elevationAt(0)
  for (let i = 1; i < points.length; i++) {
    const { x, z } = points[i - 1],
      { x: xx, z: zz } = points[i]
    const len = Math.hypot(xx - x, zz - z),
      dx = (xx - x) / len,
      dz = (zz - z) / len
    const prev = dist
    dist += len
    const y = elevationAt(i)
    if (!raised) asphalt(mesh, surface, points[i - 1], points[i], oneway ? lanes : -lanes)
    else
      mesh.quad(
        at(i - 1, -half, last),
        at(i - 1, half, last),
        at(i, half, y),
        at(i, -half, y),
        9,
        1000,
        oneway ? lanes : -lanes,
        lanes,
        dist * 0.1,
        prev * 0.1,
      )
    if (raised && width >= 40) {
      for (const side of [-half, half]) {
        mesh.quad(
          at(i - 1, side, last - 1.85),
          at(i, side, y - 1.85),
          at(i, side, y + 0.74),
          at(i - 1, side, last + 0.74),
          10,
          seed,
          0,
        )
      }
      if (bridge === 5) {
        const [lx, , lz] = at(i - 1, -half, last)
        mesh.box(lx, lz, last, 0.18, 0.18, 7, dx, dz, 8, 0.4)
        mesh.box(lx - dz * 1.4, lz + dx * 1.4, last + 6.9, 0.23, 3, 0.16, dx, dz, 8, 0.68)
      }
      if (prev >= pier && bridge !== 4 && last - ground(x, z) > 3) {
        mesh.box(x, z, 0, 2.8, half * 1.2, last - 1.25, dx, dz, 11, seed)
        pier = prev + 32
      }
    }
    if (width >= 64 && bridge !== 4) {
      while (car < dist) {
        const t = (car - prev) / len,
          offset = half * (((Math.floor(rand() * lanes) + 0.5) * 2) / lanes - 1)
        const cx = x + t * len * dx - dz * offset,
          cz = z + t * len * dz + dx * offset
        const cy = raised ? last * (1 - t) + y * t : surface(cx, cz) + 0.18 + lanes * 0.005
        mesh.box(cx, cz, cy, 4.35, 1.83, 1.46, dx, dz, 12, rand())
        car += 11 + (rand() * 68) / lanes
      }
    }
    last = y
  }
}

function batchByTile<T>(
  items: T[],
  first: (item: T) => number[],
  emit: (mesh: Mesh, item: T) => void,
  kind: string,
) {
  const groups = new Map<number, T[]>()
  for (const item of items) {
    const [x, z] = first(item),
      key = Math.floor(x / 4 / tile) + 50 + 100 * (Math.floor(z / 4 / tile) + 50)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  }
  for (const [key, group] of groups) {
    const mesh = new Mesh()
    for (const item of group) emit(mesh, item)
    mesh.send(kind, ((key % 100) - 49.5) * tile, (Math.floor(key / 100) - 49.5) * tile)
  }
}

// Keep compact footprint references here. Build the heavy instance attributes
// only when the camera enters a tile, without changing the city random stream.
const roofJobs = new Map<string, RoofSpec[]>()
function scheduleRoof(...job: RoofSpec) {
  const [x, z] = job[0][0]
  const size = tile / 2
  const key = [x, z].map((v) => (Math.floor(v / 4 / size) + 0.5) * size).join(',')
  if (!roofJobs.has(key)) roofJobs.set(key, [])
  roofJobs.get(key)!.push(job)
}
type Command = { dem: Uint16Array; bytes: ArrayBuffer; roofIndex: ArrayBuffer } | { tile: string }
self.onmessage = ({ data }: { data: Command }) => {
  if ('tile' in data) {
    const parts: number[] = []
    for (const job of roofJobs.get(data.tile) ?? []) roofLayout(parts, ...job)
    const spans = new Float32Array(parts)
    postMessage({ kind: 'roof', key: data.tile, spans }, { transfer: [spans.buffer] })
    return
  }
  ground = elevation(data.dem)
  const city: City = JSON.parse(new TextDecoder().decode(data.bytes))
  type Tile = { name: string; x: number; z: number; span: number; vertices: number[] }
  const photos = new Map<string, Tile[]>()
  const tiles: Tile[] = []
  const index: Record<string, [number, number, number, string[]]> = JSON.parse(
    new TextDecoder().decode(data.roofIndex),
  )
  for (const [name, [x, z, span, keys]] of Object.entries(index)) {
    const tile: Tile = { name, x, z, span, vertices: [] }
    tiles.push(tile)
    for (const key of keys) photos.set(key, [...(photos.get(key) ?? []), tile])
  }
  const fronts: Record<string, number> = assigned
  const wallPhotos = new Map<string, typeof automatic.faces>()
  for (const photo of automatic.faces) {
    if (!wallPhotos.has(photo.building)) wallPhotos.set(photo.building, [])
    wallPhotos.get(photo.building)!.push(photo)
  }
  const water = new Mesh()
  for (const rings of city.water) water.cap(rings, riverLevel, 0, 0, 0)
  water.send('water', 0, 0)
  batchByTile(
    city.buildings,
    (b) => b[4][0],
    (mesh, b: Building) => {
      const seed = rand()
      const special = landmark(b)
      if (!special) {
        const key = b[4][0].slice(0, 4).join(',')
        const stamps = photos.get(key)
        const first = mesh.indices.length
        // The 2 m satellite bands resolve roof colour, but not small equipment.
        const detail = !stamps || stamps.some((t) => t.name === 'roof-bangbae')
        structure(mesh, b, ground, seed, detail ? scheduleRoof : undefined, fronts[key], wallPhotos.get(key))
        if (stamps) {
          for (let i = first; i < mesh.indices.length; i++) {
            const start = mesh.indices[i] * 8
            if (mesh.vertices[start + 5] !== 7) continue
            const [x, y, z] = mesh.vertices.slice(start, start + 3)
            for (const tile of stamps)
              tile.vertices.push(x, y, z, (x - tile.x) / tile.span, (z - tile.z) / tile.span)
          }
        }
        return
      }
      const separate = new Mesh()
      structure(separate, b, ground, special.seed)
      separate.send('model/' + special.id, 0, 0)
    },
    'building',
  )
  for (const tile of tiles) {
    if (!tile.vertices.length) continue
    const coords = new Float32Array(tile.vertices)
    postMessage({ kind: 'orthophoto', name: tile.name, coords }, { transfer: [coords.buffer] })
  }
  surface = triangleElevation(data.dem)
  roadNodes = roadNetwork(city.roads)
  batchByTile(city.roads, (r) => r[4], street, 'road')
  roadNodes.clear()
  postMessage({ kind: 'end', boundary: city.boundary, tiles: [...roofJobs.keys()] })
}
