// One record per instance: centre, dimensions, horizontal axis and material.
export type RoofSpec = [
  rings: number[][],
  y: number,
  kind: number,
  levels: number,
  ux: number,
  uz: number,
  seed: number,
]
export function roofLayout(boxes: number[], ...[rings, y, kind, levels, ux, uz, seed]: RoofSpec) {
  let state = Math.round(seed * 0xffffffff)
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const put = (
    x: number,
    z: number,
    rise: number,
    w: number,
    d: number,
    h: number,
    id: number,
    dx = ux,
    dz = uz,
  ) => boxes.push(x, y + rise + h / 2, z, w, h, d, dx, dz, id)
  let lo = Infinity,
    hi = -Infinity,
    left = Infinity,
    right = -Infinity
  const edges: number[][] = []
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length
      const x = ring[i] / 4,
        z = ring[i + 1] / 4,
        a = ring[j] / 4 - x,
        b = ring[j + 1] / 4 - z
      const len = Math.hypot(a, b)
      if (len < 0.01) continue
      const u = x * ux + z * uz,
        v = z * ux - x * uz
      lo = Math.min(lo, u)
      hi = Math.max(hi, u)
      left = Math.min(left, v)
      right = Math.max(right, v)
      edges.push([x, z, a, b, len * len])
      if (len > 1 && levels > 1)
        put(x + a / 2, z + b / 2, 0, len + 0.05, 0.2, levels >= 6 ? 0.65 : 0.42, 0, a / len, b / len)
    }
  }
  const width = hi - lo,
    depth = right - left,
    area = width * depth
  if (levels < 2 || area < 42 || width < 4 || depth < 4) return
  // A circle containing the entire object must clear all edges, including courtyards.
  const used: number[][] = []
  function place(w: number, d: number, add: (x: number, z: number) => void) {
    const r = Math.hypot(w, d) / 2 + 0.36
    if (2 * r > Math.min(width, depth)) return
    search: for (let i = 0; i < 10; i++) {
      const u = lo + r + rand() * (width - r * 2),
        v = left + r + rand() * (depth - r * 2)
      const x = u * ux - v * uz,
        z = u * uz + v * ux
      for (const [a, b, s] of used) if ((x - a) ** 2 + (z - b) ** 2 < (s + r) ** 2) continue search
      let inside = false
      for (const [a, b, dx, dz, l2] of edges) {
        const px = x - a,
          pz = z - b
        if (b > z !== b + dz > z && px < (dx * pz) / dz) inside = !inside
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / l2))
        if ((px - dx * t) ** 2 + (pz - dz * t) ** 2 < r * r) continue search
      }
      if (!inside) continue
      used.push([x, z, r])
      add(x, z)
      break
    }
  }
  const high = levels > 6
  const cores = kind === 1 && area > 960 ? 2 : 1
  for (let i = 0; i < cores; i++) {
    const w = Math.min(width * 0.42, (high ? 4.6 : 2.7) + rand() * 2.6)
    const d = Math.min(depth * 0.46, (high ? 3.2 : 2.2) + rand() * 1.6)
    const h = high ? 3.45 : 2.45
    place(w + 0.42, d + 0.42, (x, z) => {
      put(x, z, 0, w, d, h, 1)
      put(x, z, h, w + 0.35, d + 0.35, 0.19, 0)
      put(x + (uz * d) / 2, z - (ux * d) / 2, 0, 1.04, 0.14, 2, 3)
      if (w > 4.6 && rand() < 0.65) put(x, z, h + 0.2, w * 0.58, d * 0.6, 0.52, 2)
    })
  }
  if (rand() < 0.18) {
    const w = 3 + Math.floor(rand() * 4) * 1.8,
      d = 3 + Math.floor(rand() * 3) * 1.5
    place(w, d, (x, z) => put(x, z, 0.05, w, d, 0.42, 5))
  } else if (rand() < 0.14) {
    const w = 3 + rand() * 4,
      d = 2 + rand() * 2
    place(w, d, (x, z) => {
      put(x, z, 0, w, d, 0.35, 0)
      put(x, z, 0.35, w - 0.42, d - 0.42, 0.45, 6)
    })
  }
  const groups = Math.min(5, Math.floor(area / 400) + (kind === 2 ? 1 : 0) + (rand() < 0.78 ? 1 : 0))
  for (let i = 0; i < groups; i++) {
    const n = 1 + Math.floor(rand() * (kind === 2 ? 5 : 3)),
      m = high && rand() < 0.54 ? 2 : 1
    place(n * 1.76, m * 1.76, (x, z) => {
      put(x, z, 0, n * 1.76, m * 1.76, 0.22, 3)
      for (let j = 0; j < n; j++)
        for (let k = 0; k < m; k++) {
          const u = (j - (n - 1) * 0.5) * 1.76,
            v = (k - (m - 1) * 0.5) * 1.76
          put(x + u * ux - v * uz, z + u * uz + v * ux, 0.22, 1.49, 1.46, 0.91, 4)
        }
    })
  }
  for (let i = 0; i < Math.min(5, area / 380); i++) {
    const w = 1.6 + rand() * 3.5
    place(w, 0.68, (x, z) => {
      put(x, z, 0.06, w, 0.57, 0.38, 2)
      for (const s of [-1, 1])
        put(x + (s * ux * (w - 0.5)) / 2, z + (s * uz * (w - 0.5)) / 2, 0.04, 0.5, 0.56, 0.76, 3)
    })
  }
}
