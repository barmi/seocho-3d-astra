import type { Road } from './data'
import type { Mesh } from './architecture'

type Point = [number, number]
type Link = { dx: number; dz: number; half: number }
type Node = { links: Link[]; radius: number; filled: boolean }
export type Station = {
  x: number
  z: number
  leftX: number
  leftZ: number
  s: number
  clearance: number
  cap: number
}
const key = (x: number, z: number) => x * 100000 + z

// Use original quarter-metre coordinates for topology. A bridge over the
// street is a separate surface and must never erase the markings below it.
export function roadNetwork(roads: Road[]) {
  const nodes = new Map<number, Node>()
  for (const [, width, layer, , path] of roads) {
    if (layer > 0) continue
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i],
        z = path[i + 1],
        id = key(x, z)
      let node = nodes.get(id)
      if (!node) nodes.set(id, (node = { links: [], radius: 0, filled: false }))
      for (const j of [i - 2, i + 2]) {
        if (j < 0 || j >= path.length) continue
        const dx = path[j] - x,
          dz = path[j + 1] - z,
          len = Math.hypot(dx, dz)
        if (len < 1) continue
        node.links.push({ dx: dx / len, dz: dz / len, half: width / 20 })
        node.radius = Math.max(node.radius, width / 20)
      }
    }
  }
  return nodes
}

// Round bends with tangent quadratic arcs, keeping shared junctions fixed.
// Limit the cutback to stay inside the original road corridor.
export function roadPath(
  path: number[],
  half: number,
  raised: boolean,
  nodes: ReturnType<typeof roadNetwork>,
) {
  type Knot = { p: Point; node?: Node }
  const raw: Knot[] = [],
    points: Knot[] = []
  for (let i = 0; i < path.length; i += 2) {
    const x = path[i],
      z = path[i + 1]
    const last = raw.at(-1)?.p
    if (last && last[0] === x / 4 && last[1] === z / 4) continue
    raw.push({ p: [x / 4, z / 4], node: raised ? undefined : nodes.get(key(x, z)) })
  }
  if (raw.length < 2) return []
  function append(p: Point, node?: Node) {
    const a = points.at(-1)?.p
    if (a) {
      const d = Math.hypot(a[0] - p[0], a[1] - p[1])
      if (d < 0.001) return
      const steps = Math.max(
        Math.ceil(d / (raised ? 22 : 26)),
        !raised && d > 10 && node && node.links.length >= 3 ? 2 : 1,
      )
      for (let j = 1; j < steps; j++)
        points.push({ p: [a[0] + ((p[0] - a[0]) * j) / steps, a[1] + ((p[1] - a[1]) * j) / steps] })
    }
    points.push({ p, node })
  }
  for (const [i, { p, node }] of raw.entries()) {
    if (!i || i === raw.length - 1 || (node && node.links.length > 2)) {
      append(p, node)
      continue
    }
    const a = raw[i - 1].p,
      b = raw[i + 1].p
    const l = Math.hypot(p[0] - a[0], p[1] - a[1]),
      r = Math.hypot(p[0] - b[0], p[1] - b[1])
    const ux = (p[0] - a[0]) / l,
      uz = (p[1] - a[1]) / l,
      vx = (b[0] - p[0]) / r,
      vz = (b[1] - p[1]) / r
    const dot = ux * vx + uz * vz
    if (dot > 0.999 || dot < -0.65) {
      append(p, node)
      continue
    }
    const cut = Math.min(l * 0.43, r * 0.43, Math.max(4, half * 1.8) / Math.sqrt(2 - 2 * dot), 16)
    const steps = Math.max(2, Math.ceil(Math.acos(dot) / 0.21))
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        s = 1 - t
      append([p[0] + cut * (t * t * vx - s * s * ux), p[1] + cut * (t * t * vz - s * s * uz)])
    }
  }
  const stations: Station[] = []
  let s = 0
  for (const [
    i,
    {
      p: [x, z],
      node,
    },
  ] of points.entries()) {
    const a = points[i - 1]?.p,
      b = points[i + 1]?.p
    const before = a ? Math.hypot(x - a[0], z - a[1]) : 0,
      after = b ? Math.hypot(b[0] - x, b[1] - z) : 0
    s += before
    let tx = a ? (x - a[0]) / before : 0,
      tz = a ? (z - a[1]) / before : 0
    let vx = b ? (b[0] - x) / after : 0,
      vz = b ? (b[1] - z) / after : 0
    let width = half
    if (node && node.links.length >= 2 && (!a || !b)) {
      const sign = a ? 1 : -1
      const alignment = (l: Link) => (l.dx * (tx + vx) + l.dz * (tz + vz)) * sign
      const other = node.links
        .filter(
          (l) =>
            alignment(l) > (node.links.length === 2 ? 0.25 : 0.88) &&
            (node.links.length === 2 || (l.half / half > 0.65 && l.half / half < 1.55)),
        )
        .sort((a, b) => alignment(b) - alignment(a))[0]
      if (other) {
        if (a) {
          vx = other.dx
          vz = other.dz
        } else {
          tx = -other.dx
          tz = -other.dz
        }
        width = (half + other.half) / 2
      }
    }
    const dx = tx + vx,
      dz = tz + vz,
      n = Math.hypot(dx, dz)
    const scale = (a && b) || n > 1.001 ? width / Math.max(0.75, n * 0.5) : width
    const ox = n > 0.001 ? dx / n : tx,
      oz = n > 0.001 ? dz / n : tz
    const junction = node && node.links.length > 2
    const cap = junction && !node.filled ? node.radius : 0
    if (junction) node.filled = true
    stations.push({
      x,
      z,
      leftX: -oz * scale,
      leftZ: ox * scale,
      s,
      clearance: junction ? -node.radius : 1000,
      cap,
    })
  }
  for (let i = 1; i < stations.length; i++) {
    const p = stations[i],
      a = stations[i - 1]
    p.clearance = Math.min(p.clearance, a.clearance + p.s - a.s)
  }
  for (let i = stations.length - 2; i >= 0; i--) {
    const p = stations[i],
      b = stations[i + 1]
    p.clearance = Math.min(p.clearance, b.clearance + b.s - p.s)
  }
  return stations
}

// Split asphalt at the same X, Z and diagonal boundaries as PlaneGeometry.
// Each resulting polygon is coplanar with one DEM triangle, including its edges.
type Sample = [number, number, number, number, number] & { index?: number } // x, z, lane, distance, junction clearance
export function drape(mesh: Mesh, ground: (x: number, z: number) => number, poly: Sample[], lanes: number) {
  function cut(vertices: Sample[], axis: number) {
    for (; axis < 3; axis++) {
      const coord = (p: Sample) => (axis === 2 ? p[0] + p[1] : p[axis])
      let lo = Infinity,
        hi = -Infinity
      for (const v of vertices) {
        const h = coord(v)
        lo = Math.min(lo, h)
        hi = Math.max(hi, h)
      }
      const line = (Math.floor((lo + 0.00001) / 25) + 1) * 25
      if (line >= hi - 0.00001) continue
      const under: Sample[] = [],
        over: Sample[] = []
      let a = vertices.at(-1)!,
        v = coord(a) - line
      for (const b of vertices) {
        const u = coord(b) - line
        if (u * v < 0) {
          const t = v / (v - u)
          const q = a.map((x, i) => x + (b[i] - x) * t) as Sample
          under.push(q)
          over.push(q)
        }
        if (u <= 0) under.push(b)
        if (u >= 0) over.push(b)
        a = b
        v = u
      }
      cut(under, axis + 1)
      cut(over, axis)
      return
    }
    for (const vtx of vertices) {
      if (vtx.index !== undefined) continue
      const [x, z, u, v, mark] = vtx
      vtx.index = mesh.vertices.length / 8
      mesh.vertex(x, ground(x, z) + 0.18 + Math.abs(lanes) * 0.005, z, u, v * 0.1, 9, mark, lanes)
    }
    for (let i = 2; i < vertices.length; i++)
      mesh.indices.push(vertices[0].index!, vertices[i - 1].index!, vertices[i].index!)
  }
  cut(poly, 0)
}

export function asphalt(
  mesh: Mesh,
  ground: (x: number, z: number) => number,
  a: Station,
  b: Station,
  lanes: number,
) {
  const point = (p: Station, k: number): Sample => [
    p.x + k * p.leftX,
    p.z + k * p.leftZ,
    k < 0 ? 0 : Math.abs(lanes),
    p.s,
    p.clearance,
  ]
  drape(mesh, ground, [point(a, -1), point(a, 1), point(b, 1), point(b, -1)], lanes)
  for (const p of [a, b]) {
    if (!p.cap) continue
    const ring: Sample[] = []
    for (let i = 0; i < 16; i++) {
      const t = (Math.PI * i) / 8
      ring.push([p.x + Math.cos(t) * p.cap, p.z + Math.sin(t) * p.cap, 0, 0, -10])
    }
    drape(mesh, ground, ring, 0)
    p.cap = 0
  }
}
