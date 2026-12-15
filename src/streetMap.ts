import type { StreetCamera } from './streetCameras'
import { Vector3, type PerspectiveCamera } from 'three'
import { clamp } from './data'
import { type Fix } from './location'
import { unpack } from './resources'

type View = { x: number; z: number; d: number; yaw: number }
type Label = [x: number, z: number, name: string, kind: number]
type MapData = {
  roads: [number, string, number[]][]
  green: number[][]
  water: number[][]
  river: number[][][]
  places: Label[]
}
type Box = [number, number, number, number]
type Context = CanvasRenderingContext2D
const rad = Math.PI / 180
const font = ' "Noto Sans KR Variable",sans-serif'
const landmarks: Label[] = [
  [-2183, -4685, '세빛섬', 2],
  [-552, -1025, '예술의전당', 2],
  [-1300, -2470, '대법원', 2],
  [592, -2942, '삼성 서초사옥', 2],
  [526, -3115, 'GT타워', 2],
  [420, -3869, '어반하이브', 2],
  [-1031, -981, '아리랑타워', 2],
]

function prepare(canvas: HTMLCanvasElement, w: number, h: number) {
  const ratio = Math.min(2, devicePixelRatio)
  if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio)
  if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio)
  const c = canvas.getContext('2d')!
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, w, h)
  c.lineCap = c.lineJoin = 'round'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  return c
}

function trace(p: Path2D, a: number[]) {
  p.moveTo(a[0], a[1])
  for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1])
}

// Keep paths in world metres. Never rebuild 26,000 polylines on camera rotation.
function compile(data: MapData, boundary: number[]) {
  const shapes = (rings: number[][]) => {
    const p = new Path2D()
    for (const r of rings) trace(p, r)
    return p
  }
  const sites = [...landmarks, ...data.places]
  const streets = new Map<string, Label[]>()
  const main: Label[] = []
  const groups = Array.from({ length: 4 }, () => new Map<string, Path2D>())
  for (const [level, name, a] of data.roads) {
    let length = 0
    for (let i = 2; i < a.length; i += 2) length += Math.hypot(a[i] - a[i - 2], a[i + 1] - a[i - 1])
    // Assign the whole way to its start tile, with a margin covering its length.
    const tile = length > 600 ? '*' : Math.floor(a[0] / 800) + ',' + Math.floor(a[1] / 800)
    const group = groups[level]
    if (!group.has(tile)) group.set(tile, new Path2D())
    trace(group.get(tile)!, a)
    if (!name || length < 34 || name.length > 13) continue
    for (let i = 2; i < a.length; i += 2) {
      const dx = a[i] - a[i - 2],
        dz = a[i + 1] - a[i - 1],
        steps = Math.ceil(Math.hypot(dx, dz) / 120)
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps
        const x = a[i - 2] + t * dx,
          z = a[i - 1] + t * dz
        const key = Math.floor(x / 1000) + ',' + Math.floor(z / 1000)
        if (!streets.has(key)) streets.set(key, [])
        const label: Label = [x, z, name, level + 3]
        streets.get(key)!.push(label)
        if (level === 3 && length > 150 && i === 2 && j === 0) main.push(label)
      }
    }
  }
  return {
    streets,
    sites,
    main,
    groups,
    district: shapes([boundary.map((n) => n / 4)]),
    green: shapes(data.green),
    water: shapes(data.water),
    river: data.river.map(shapes),
  }
}
type Atlas = ReturnType<typeof compile>

function base(c: Context, map: Atlas, v: View, w: number, h: number, m: number) {
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(1 / m, 1 / m)
  c.translate(-v.x, -v.z)
  c.fillStyle = '#183e3d'
  c.fill(map.green)
  c.fillStyle = '#165581'
  c.fill(map.water)
  for (const part of map.river) c.fill(part, 'evenodd')
  const dx = (w * m) / 2 + 600,
    dz = (h * m) / 2 + 600
  for (const [level, group] of map.groups.entries()) {
    if ((m > 12 && level === 0) || (m > 30 && level === 1)) continue
    c.strokeStyle = ['#41526a', '#566c81', '#899bac', '#ffd28a'][level]
    c.lineWidth = Math.max([0.8, 1.1, 1.4, 1.75][level] * m, [3, 5, 9, 12][level])
    const global = group.get('*')
    if (global) c.stroke(global)
    for (let x = Math.floor((v.x - dx) / 800); x <= Math.floor((v.x + dx) / 800); x++)
      for (let z = Math.floor((v.z - dz) / 800); z <= Math.floor((v.z + dz) / 800); z++) {
        const path = group.get(x + ',' + z)
        if (path) c.stroke(path)
      }
  }
  c.strokeStyle = '#8ceae6'
  c.lineWidth = 1.1 * m
  c.setLineDash([4 * m, 3 * m])
  c.stroke(map.district)
  c.restore()
}

function caption(c: Context, text: string, x: number, y: number, color: string) {
  c.strokeStyle = '#0a1a2ceb'
  c.lineWidth = 3.5
  c.strokeText(text, x, y)
  c.fillStyle = color
  c.fillText(text, x, y)
}

function labels(
  c: Context,
  names: Label[],
  w: number,
  h: number,
  avoid: Box[],
  limit: number,
  project: (x: number, z: number) => number[] | undefined,
  mini: boolean,
) {
  const drawn = new Set<string>()
  for (const [x, z, name, kind] of names) {
    if (drawn.size >= limit) break
    if (drawn.has(name)) continue
    const point = project(x, z)
    if (!point) continue
    const [a, b] = point
    const road = kind >= 3
    const size = mini ? (road ? 10 : 11) : road ? 12 : 14
    const half = (name.length * size) / 2 + 5
    const y = b - (road ? 0 : mini ? 11 : 17)
    if (
      a - half < 3 ||
      a + half > w - 3 ||
      y < 12 ||
      b > h - 10 ||
      avoid.some(([l, t, r, u]) => a + half > l && a - half < r && b + 10 > t && y - 10 < u)
    )
      continue
    avoid.push([a - half - 7, y - 9, a + half + 7, b + 9])
    const color = road ? '#ffe3ad' : ['#92efbc', '#84ceff', '#fff'][kind]
    c.font = (road ? '600 ' : '750 ') + size + 'px' + font
    if (!road) {
      c.beginPath()
      c.arc(a, b, mini ? 2.7 : 3.9, 0, Math.PI * 2)
      c.fillStyle = kind === 1 ? '#1076e4' : kind === 0 ? '#118960' : '#2467dc'
      c.fill()
      c.strokeStyle = 'white'
      c.lineWidth = 1.6
      c.stroke()
    }
    caption(c, name, a, y, color)
    drawn.add(name)
  }
  return [...drawn]
}

function marker(c: Context, w: number, h: number, m: number, v: View, fix?: Fix) {
  c.save()
  c.translate(w / 2, h / 2)
  if (fix) {
    c.beginPath()
    c.arc((fix.x - v.x) / m, (fix.z - v.z) / m, Math.max(6, fix.accuracy / m), 0, Math.PI * 2)
    c.fillStyle = '#519fff55'
    c.fill()
  }
  c.rotate(-v.yaw * rad)
  const radius = Math.min(h * 0.44, 72)
  const beam = c.createRadialGradient(0, 0, 0, 0, 0, radius)
  beam.addColorStop(0, '#4cbcffdd')
  beam.addColorStop(1, '#2a9bff00')
  c.fillStyle = beam
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, radius, -Math.PI * 0.63, -Math.PI * 0.37)
  c.fill()
  const cursor = new Path2D('M0 -11 L-8 8 L0 5 L8 8 Z')
  c.fillStyle = '#237bff'
  c.fill(cursor)
  c.strokeStyle = 'white'
  c.lineWidth = 2
  c.stroke(cursor)
  c.restore()
  c.font = 'bold 10px sans-serif'
  caption(c, 'N', 17, 23, 'white')
  c.fillStyle = '#ff7776'
  c.fill(new Path2D('M17 7 L13 15 L21 15 Z'))
  const meters = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter((n) => n / m < 55).pop() ?? 10
  c.strokeStyle = 'white'
  c.lineWidth = 1.4
  c.beginPath()
  c.moveTo(13, h - 13)
  c.lineTo(13, h - 10)
  c.lineTo(13 + meters / m, h - 10)
  c.lineTo(13 + meters / m, h - 13)
  c.stroke()
  caption(c, meters >= 1000 ? meters / 1000 + ' km' : meters + ' m', 13 + meters / m / 2, h - 21, 'white')
}

// Project the recorded azimuth and horizontal field of view, independent of orbit yaw.
// Radius is illustrative, not a measurement of the distance to the facade.
function sector(
  c: Context,
  photo: StreetCamera,
  radius: number,
  project: (x: number, z: number) => number[] | undefined,
) {
  const start = project(photo.x, photo.z)
  if (!start) return
  const arc = new Path2D()
  arc.moveTo(start[0], start[1])
  for (let i = 0; i <= 32; i++) {
    const angle = (photo.heading + photo.hfov * (i / 32 - 0.5)) * rad
    const p = project(photo.x + radius * Math.sin(angle), photo.z - radius * Math.cos(angle))
    if (!p) return
    arc.lineTo(p[0], p[1])
  }
  arc.closePath()
  c.save()
  c.fillStyle = '#ffb12a23'
  c.strokeStyle = '#ffdc85'
  c.lineWidth = 2
  c.shadowColor = '#31230b99'
  c.shadowBlur = 3
  c.fill(arc)
  c.stroke(arc)
  c.beginPath()
  c.arc(start[0], start[1], 5, 0, Math.PI * 2)
  c.fillStyle = '#ffb12a'
  c.strokeStyle = 'white'
  c.fill()
  c.stroke()
  c.restore()
}

export function streetMap(
  boundary: number[],
  ground: (x: number, z: number) => number,
  refresh: () => void,
  move: (x: number, z: number) => void,
) {
  const toggle = document.querySelector<HTMLButtonElement>('#layers')!
  const expand = document.querySelector<HTMLButtonElement>('#expand-map')!
  const inset = document.querySelector<HTMLElement>('#inset')!
  const plain = document.querySelector<HTMLElement>('#map')!
  const mini = document.querySelector<HTMLCanvasElement>('#street-map')!
  const overlay = document.querySelector<HTMLCanvasElement>('#map-labels')!
  const controls = document.querySelectorAll<HTMLElement>(
    'header, .gps, aside, .location, nav, footer, #camera-card',
  )
  const point = new Vector3()
  let map: Atlas | undefined
  let centerX = 0,
    centerZ = 0,
    m = 1
  function show(on: boolean) {
    toggle.setAttribute('aria-pressed', String(on))
    plain.hidden = on
    inset.hidden = overlay.hidden = !on
    refresh()
  }
  void unpack('map')
    .then((raw) => {
      map = compile(JSON.parse(new TextDecoder().decode(raw)), boundary)
      toggle.disabled = false
      show(new URLSearchParams(location.search).get('map') !== '0')
    })
    .catch(() => {
      toggle.title = '지도 데이터를 읽을 수 없습니다.'
    })
  void document.fonts.ready.then(refresh)
  toggle.onclick = () => show(!!inset.hidden)
  expand.onclick = () => {
    const large = inset.classList.toggle('large')
    expand.setAttribute('aria-expanded', String(large))
    expand.title = large ? '미니맵 축소' : '미니맵 확대'
    expand.setAttribute('aria-label', expand.title)
    refresh()
  }
  document.querySelector<HTMLButtonElement>('#pan-map')!.onclick = (e) => {
    const r = mini.getBoundingClientRect()
    if (!e.detail) {
      expand.click()
      return
    }
    move(centerX + (e.clientX - r.left - r.width / 2) * m, centerZ + (e.clientY - r.top - r.height / 2) * m)
  }
  return (camera: PerspectiveCamera, v: View, fix?: Fix, photo?: StreetCamera) => {
    if (!map || inset.hidden) return
    const w = mini.clientWidth,
      h = mini.clientHeight
    if (!w || !h) return
    centerX = v.x
    centerZ = v.z
    m = clamp(v.d / 144, photo ? 0.85 : 2.5, 86)
    const c = prepare(mini, w, h)
    base(c, map, v, w, h, m)
    const range = Math.max(w * m, h * m, 1.75 * v.d)
    const nearby: Label[] = [...map.sites]
    if (v.d > 2700) nearby.push(...map.main)
    else {
      const minKind = v.d < 500 ? 3 : v.d < 1300 ? 4 : 5
      for (let x = Math.floor((v.x - range) / 1000); x <= Math.floor((v.x + range) / 1000); x++)
        for (let z = Math.floor((v.z - range) / 1000); z <= Math.floor((v.z + range) / 1000); z++) {
          for (const p of map.streets.get(x + ',' + z) ?? []) if (p[3] >= minKind) nearby.push(p)
        }
    }
    const score = ([x, z, , k]: Label) => ((x - v.x) ** 2 + (z - v.z) ** 2) * (k < 3 ? 0.35 : k === 6 ? 1 : 3)
    nearby.sort((a, b) => score(a) - score(b))
    const marked = labels(
      c,
      nearby,
      w,
      h,
      [
        [0, 0, 32, 32],
        [w - 40, 0, w, 39],
        [0, h - 33, 73, h],
        [w / 2 - 12, h / 2 - 12, w / 2 + 12, h / 2 + 12],
      ],
      w > 250 ? 18 : 5,
      (x, z) => [w / 2 + (x - v.x) / m, h / 2 + (z - v.z) / m],
      true,
    )
    if (photo) sector(c, photo, 40, (x, z) => [w / 2 + (x - v.x) / m, h / 2 + (z - v.z) / m])
    marker(c, w, h, m, v, fix)
    const avoid = Array.from(controls, (el) => {
      const r = el.getBoundingClientRect()
      return [r.left - 12, r.top - 10, r.right + 12, r.bottom + 10] as Box
    })
    if (fix)
      avoid.push([innerWidth / 2 - 25, innerHeight / 2 - 25, innerWidth / 2 + 25, innerHeight / 2 + 25])
    const canvas = prepare(overlay, innerWidth, innerHeight)
    if (photo) {
      const y = Math.max(5, ground(photo.x, photo.z)) + 2
      sector(canvas, photo, 38, (x, z) => {
        point.set(x, y, z).project(camera)
        if (Math.abs(point.z) > 1) return
        return [((1 + point.x) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2]
      })
    }
    const names = labels(
      canvas,
      nearby,
      innerWidth,
      innerHeight,
      avoid,
      innerWidth < 680 ? 4 : 9,
      (x, z) => {
        if (Math.hypot(x - v.x, z - v.z) > v.d * 1.2) return
        point.set(x, Math.max(5, ground(x, z)) + 3, z).project(camera)
        if (Math.abs(point.z) > 1) return
        return [((1 + point.x) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2]
      },
      false,
    )
    const bearing = Math.round(((-v.yaw % 360) + 360) % 360) % 360
    mini.dataset.bearing = String(bearing)
    mini.setAttribute('aria-label', '북쪽이 위인 지도, 시선 ' + bearing + '°, ' + marked.join(', '))
    overlay.dataset.names = names.join(' ')
  }
}
