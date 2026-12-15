export type Building = [
  style: number,
  height: number,
  base: number,
  floors: number,
  rings: number[][],
  roof?: 1 | 2 | 3 | 4,
]
export type Road = [lanes: number, width: number, bridge: number, oneway: number, line: number[]]
export type City = { buildings: Building[]; roads: Road[]; boundary: number[]; water: number[][][] }

export const riverLevel = 5
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function elevation(dem: Uint16Array) {
  return (x: number, z: number) => {
    const u = clamp(x / 25 + 384, 0, 767.9999),
      v = clamp(z / 25 + 384, 0, 767.9999)
    const i = Math.floor(u),
      j = Math.floor(v),
      k = j * 769 + i,
      a = u - i,
      b = v - j
    return (
      0.1 * ((1 - b) * ((1 - a) * dem[k] + a * dem[k + 1]) + b * ((1 - a) * dem[k + 769] + a * dem[k + 770]))
    )
  }
}

export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export interface Batch {
  vertices: Float32Array
  indices: Uint32Array
  x: number
  z: number
  kind: string
}

// Piecewise planar height used by the rendered DEM (diagonal from SW to NE).
export function triangleElevation(dem: Uint16Array) {
  return (x: number, z: number) => {
    const u = clamp(x / 25 + 384, 0, 768),
      v = clamp(z / 25 + 384, 0, 768)
    const i = Math.min(767, Math.floor(u)),
      j = Math.min(767, Math.floor(v)),
      a = u - i,
      b = v - j,
      k = j * 769 + i
    return (
      0.1 *
      (a + b <= 1
        ? dem[k] * (1 - a - b) + dem[k + 1] * a + dem[k + 769] * b
        : dem[k + 770] * (a + b - 1) + dem[k + 1] * (1 - b) + dem[k + 769] * (1 - a))
    )
  }
}
