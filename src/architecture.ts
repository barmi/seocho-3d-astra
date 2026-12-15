import earcut from 'earcut'
import type { Building, Batch } from './data'
type Vertex = [number, number, number]

export class Mesh {
  balconies: number[] = []
  vertices: number[] = []
  indices: number[] = []
  vertex(x: number, y: number, z: number, u: number, v: number, kind: number, seed: number, aux: number) {
    this.vertices.push(x, y, z, u, v, kind, seed, aux)
  }
  quad(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    kind: number,
    seed: number,
    aux: number,
    u = 1,
    v = 1,
    v0 = 0,
  ) {
    const i = this.vertices.length / 8
    this.vertex(...a, 0, v0, kind, seed, aux)
    this.vertex(...b, u, v0, kind, seed, aux)
    this.vertex(...c, u, v, kind, seed, aux)
    this.vertex(...d, 0, v, kind, seed, aux)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  cap(rings: number[][], y: number, kind: number, seed: number, aux: number) {
    const flat = rings.flat()
    const holes: number[] = []
    for (let j = 1, k = 0; j < rings.length; j++) holes.push((k += rings[j - 1].length / 2))
    const base = this.vertices.length / 8
    for (let j = 0; j < flat.length; j += 2) {
      const x = flat[j] / 4,
        z = flat[j + 1] / 4
      this.vertex(x, y, z, x, z, kind, seed, aux)
    }
    for (const k of earcut(flat, holes)) this.indices.push(base + k)
  }
  // Oriented boxes for equipment, cars, guardrails and piers.
  box(
    x: number,
    z: number,
    y: number,
    w: number,
    d: number,
    h: number,
    dx: number,
    dz: number,
    kind: number,
    seed: number,
  ) {
    const p = (s: number, t: number, v: number): Vertex => [
      x + s * dx * w * 0.5 - t * dz * d * 0.5,
      y + v,
      z + s * dz * w * 0.5 + t * dx * d * 0.5,
    ]
    const corners = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]
    const a = corners.map(([s, t]) => p(s, t, 0)),
      b = corners.map(([s, t]) => p(s, t, h))
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(a[i], a[j], b[j], b[i], kind, seed, 0)
    }
    this.quad(b[0], b[1], b[2], b[3], kind, seed, 1)
  }
  send(kind: string, x: number, z: number) {
    if (!this.vertices.length) return
    const batch: Batch = {
      kind,
      x,
      z,
      vertices: new Float32Array(this.vertices),
      indices: new Uint32Array(this.indices),
    }
    postMessage(batch, { transfer: [batch.vertices.buffer, batch.indices.buffer] })
    if (this.balconies.length) {
      const spans = new Float32Array(this.balconies)
      postMessage({ kind: 'balcony', x, z, spans }, { transfer: [spans.buffer] })
    }
  }
}

// Distinct local IDs keep the seven landmark meshes separate from the tile batches.
export function landmark([kind, , , levels, rings]: Building) {
  if (kind !== 15 && kind !== 16 && kind !== 4 && Math.abs(rings[0][0] / 4 + 2180) > 200) return
  const ring = rings[0]
  let x = 0,
    z = 0
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i]
    z += ring[i + 1]
  }
  x /= 2 * ring.length
  z /= 2 * ring.length
  if (kind === 15) return { id: 'gt-tower', seed: 0.59 }
  if (kind === 16)
    return levels > 40 ? { id: 'samsung-electronics', seed: 0.67 } : { id: 'samsung-ct', seed: 0.43 }
  if (kind === 4) return { id: 'opera-house', seed: 0.53 }
  if (Math.hypot(x + 2216, z + 4629) < 16) return { id: 'sevit-a', seed: 0.68 }
  if (Math.hypot(x + 2125, z + 4712) < 12) return { id: 'sevit-b', seed: 0.04 }
  if (Math.hypot(x + 2225, z + 4721) < 14) return { id: 'sevit-c', seed: 0.32 }
}

function island(mesh: Mesh, x: number, z: number, rx: number, rz: number, h: number, seed: number) {
  const ring = (scale: number, y: number): Vertex[] =>
    Array.from({ length: 40 }, (_, i) => {
      const a = (Math.PI * i) / 20
      return [x + rx * scale * Math.cos(a), y, z + rz * scale * Math.sin(a)]
    })
  let low = ring(1.22, 3)
  for (const [scale, y, kind] of [
    [1.22, 7, 8],
    [0.83, 7.3, 8],
    [1, 7 + h * 0.76, 6],
    [1.02, 8 + h * 0.76, 8],
    [0.88, 7 + h, 6],
    [0.9, 8 + h, 8],
  ]) {
    const high = ring(scale, y)
    for (let i = 0; i < 40; i++) {
      const j = (i + 1) % 40
      mesh.quad(low[i], low[j], high[j], high[i], kind, seed, 0, 2, 2)
    }
    low = high
  }
  const rim = ring(0.72, 8 + h + 1.25)
  for (let i = 0; i < 40; i++) {
    const j = (i + 1) % 40
    mesh.quad(low[i], low[j], rim[j], rim[i], 8, 0.78, 1)
    const foot = ring(0.88, 7.3)[i],
      head = ring(1.014, 7 + h * 0.76)[i]
    const shift = (v: Vertex): Vertex => [v[0] + 0.24, v[1], v[2] + 0.24]
    mesh.quad(foot, shift(foot), shift(head), head, 8, 0.85, 0)
  }
  low = rim
  mesh.cap([low.flatMap(([x, , z]) => [x * 4, z * 4])], 9.25 + h, 7, 0.35, 3)
}

function glassTower(
  mesh: Mesh,
  ring: number[],
  kind: number,
  h: number,
  levels: number,
  groundY: number,
  seed: number,
) {
  const cx = ring.filter((_, i) => i % 2 === 0).reduce((s, v) => s + v, 0) / (2 * ring.length)
  const cz = ring.filter((_, i) => i % 2 === 1).reduce((s, v) => s + v, 0) / (2 * ring.length)
  // Offset the curtain wall by floor. Preserve the source footprint at the entrance.
  const band = (f: number): Vertex[] => {
    const y = groundY + (f === 0 ? -2 : (h * f) / levels)
    const result: Vertex[] = []
    if (kind === 15) {
      const wave = Math.sin((f / levels) * Math.PI * 3.4)
      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI) / 24
        const curve = (s: number) => Math.sign(s) * Math.pow(Math.abs(s), 0.39)
        const x = curve(Math.cos(a)) * (15.8 + wave * 1.7) + wave * 1.55
        const z = curve(Math.sin(a)) * (20.5 - wave * 1.5)
        result.push([cx + x * 0.938 + z * 0.347, y, cz - x * 0.347 + z * 0.938])
      }
    } else {
      const step = Math.floor(f / 11.99)
      const scale = step % 2 === 0 ? 1 : 0.963
      for (let i = 0; i < ring.length; i += 2)
        result.push([cx + (ring[i] * 0.25 - cx) * scale, y, cz + (ring[i + 1] * 0.25 - cz) * scale])
    }
    return result
  }
  let lower = band(0)
  const bays = lower.map(([x, , z], i) => {
    const [x1, , z1] = lower[(i + 1) % lower.length]
    return Math.max(1, Math.round(Math.hypot(x - x1, z - z1) / 1.6))
  })
  for (let f = 1; f <= levels; f++) {
    const upper = band(f)
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length
      mesh.quad(lower[i], lower[j], upper[j], upper[i], kind, seed, levels, bays[i], f, f - 1)
    }
    lower = upper
  }
  mesh.cap([lower.flatMap(([x, , z]) => [4 * x, 4 * z])], groundY + h, 7, 0.48, 3)
  mesh.box(cx, cz, groundY + h, 17, 10, 3, 0.939, -0.344, 8, 0.8)
}

export function structure(
  mesh: Mesh,
  [kind, height, base, levels, rings]: Building,
  ground: (x: number, z: number) => number,
  seed: number,
) {
  const outer = rings[0]
  let cx = 0,
    cz = 0,
    maxLen = 0,
    dx = 1,
    dz = 0
  for (let i = 0; i < outer.length; i += 2) {
    cx += outer[i]
    cz += outer[i + 1]
    const j = (i + 2) % outer.length,
      a = outer[j] - outer[i],
      b = outer[j + 1] - outer[i + 1]
    const len = Math.hypot(a, b)
    if (len > maxLen) {
      maxLen = len
      dx = a / len
      dz = b / len
    }
  }
  cx /= outer.length * 2
  cz /= outer.length * 2
  if (Math.hypot(cx + 2216, cz + 4629) < 16) return island(mesh, -2216, -4629, 34, 28, 22, 0.68)
  if (Math.hypot(cx + 2125, cz + 4712) < 12) return island(mesh, -2125, -4712, 27, 18, 14, 0.04)
  if (Math.hypot(cx + 2225, cz + 4721) < 14) return island(mesh, -2225, -4721, 18, 13, 11, 0.32)
  const floorY = ground(cx, cz),
    top = floorY + height * 0.1
  if (floorY < 4 && base === 0) return
  if (kind >= 15) return glassTower(mesh, outer, kind, height * 0.1, levels, floorY, seed)
  const floorHeight = ((height - base) * 0.1) / levels
  // A smaller penthouse on simple office footprints keeps the source roof height.
  const setback =
    kind === 2 && !base && levels >= 9 && rings.length === 1 && outer.length === 8 && maxLen > 68
  const split = setback ? Math.min(4, Math.floor(levels / 6)) : 0
  const shoulder = top - split * floorHeight
  const scale = 0.81 + seed * 0.09
  const crown = setback
    ? outer.map((v, i) => {
        const center = (i % 2 ? cz : cx) * 4
        return center + (v - center) * scale
      })
    : outer
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      const x = ring[i] / 4,
        z = ring[i + 1] / 4,
        x1 = ring[j] / 4,
        z1 = ring[j + 1] / 4
      const len = Math.hypot(x1 - x, z1 - z)
      if (len < 0.2) continue
      const bottom = base ? floorY + base * 0.1 : Math.min(ground(x, z), ground(x1, z1), floorY) - 2
      const bays = Math.max(1, Math.round(len / [3.35, 3.08, 1.65, 5.2, 2, 2.4][kind]))
      mesh.quad(
        [x, bottom, z],
        [x1, bottom, z1],
        [x1, shoulder, z1],
        [x, shoulder, z],
        kind,
        seed,
        levels,
        bays,
        levels - split,
        levels - (top - bottom) / floorHeight,
      )
      if (setback) {
        const a = crown[i] / 4,
          b = crown[i + 1] / 4,
          c = crown[j] / 4,
          d = crown[j + 1] / 4
        mesh.quad(
          [a, shoulder, b],
          [c, shoulder, d],
          [c, top, d],
          [a, top, b],
          kind,
          seed,
          levels,
          Math.max(1, Math.round(bays * scale)),
          levels,
          levels - split,
        )
      }
      if (ring === outer && kind === 1 && !base && len >= 13 && levels >= 4 && floorHeight > 2.1) {
        const u = (x1 - x) / len,
          v = (z1 - z) / len
        const blocks = Math.max(1, Math.round(len / 11))
        for (let section = 0; section < blocks; section++) {
          const width = len / blocks
          const offset = width * section + width * 0.09
          for (let floor = 1; floor < levels; floor++) {
            mesh.balconies.push(
              x + u * offset,
              floorY + floor * floorHeight,
              z + v * offset,
              u * width * 0.82,
              v * width * 0.82,
              0.54 + seed * 0.46,
            )
          }
        }
      }
    }
  }
  if (setback) mesh.cap(rings, shoulder, 7, seed, kind)
  mesh.cap(setback ? [crown] : rings, top, 7, seed, kind)
  if (kind === 4) {
    // The broad brim and raised crown of the opera house.
    const levels = [
      [29, 30],
      [55, 34],
      [50, 36],
      [30, 37],
      [26, 49],
      [22, 51],
      [1, 51],
    ]
    for (let i = 1; i < levels.length; i++) {
      const p = (s: number, j: number): Vertex => [
        cx + levels[s][0] * Math.sin(j * 0.09817477),
        floorY + levels[s][1],
        cz + levels[s][0] * Math.cos(j * 0.09817477),
      ]
      for (let j = 0; j < 64; j++) mesh.quad(p(i - 1, j), p(i - 1, j + 1), p(i, j + 1), p(i, j), 14, 0.5, i)
    }
  } else if (maxLen > 53 && height > 95 && !base && rings.length === 1 && seed < 0.76) {
    // Keep rooftop equipment inside the polygon, even on concave roofs.
    let clearance = 12
    let inside = false
    for (let i = 0; i < crown.length; i += 2) {
      const j = (i + 2) % crown.length
      const x = crown[i] / 4 - cx,
        z = crown[i + 1] / 4 - cz
      const a = crown[j] / 4 - cx,
        b = crown[j + 1] / 4 - cz
      if (z > 0 !== b > 0 && x - (z * (a - x)) / (b - z) > 0) inside = !inside
      const l = Math.hypot(a - x, b - z)
      if (l > 0) clearance = Math.min(clearance, Math.abs(x * b - a * z) / l)
    }
    if (!inside || clearance < 2.1) return
    const w = Math.min(clearance, maxLen * 0.09)
    const lift = kind === 1 ? 3 : 2
    mesh.box(cx, cz, top, w, w * 0.72, lift, dx, dz, 8, seed)
    if (height > 320) {
      mesh.box(cx, cz, top + lift, w * 0.51, w * 0.42, 1.4, dx, dz, 8, 0.3)
      for (const side of [-1, 1])
        mesh.box(
          cx + side * dz * w * 0.62,
          cz - side * dx * w * 0.62,
          top,
          w * 0.65,
          w * 0.26,
          1,
          dx,
          dz,
          8,
          0.77,
        )
    }
  }
}
