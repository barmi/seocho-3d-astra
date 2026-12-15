import { photoViewer } from './streetCameras'
import { streetMap } from './streetMap'
import { streetSample } from './streetSample'
import * as T from 'three'
import {
  createIcons,
  Sun,
  Sunset,
  MoonStar,
  Maximize,
  Minimize,
  Plus,
  Minus,
  LocateFixed,
  Camera,
  ChevronLeft,
  ChevronRight,
  Layers,
  Expand,
  Shrink,
  Navigation2,
  House,
  Rotate3d,
  Info,
  X,
  Map as MapIcon,
} from 'lucide'
import '@fontsource-variable/noto-sans-kr'
import './style.css'
import { createScene } from './environment'
import { clamp } from './data'
import { angleDelta } from './heading'
import { bounds, coordinates, locationTracking } from './location'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const canvas = $<HTMLCanvasElement>('#world')
const icons = {
  Sun,
  Sunset,
  MoonStar,
  Maximize,
  Minimize,
  Plus,
  Minus,
  LocateFixed,
  Camera,
  ChevronLeft,
  ChevronRight,
  Layers,
  Expand,
  Shrink,
  Navigation2,
  House,
  Rotate3d,
  Info,
  X,
  Map: MapIcon,
}
const pins = [
  ['서초구 전체', 1350, -370, 18400, 0, 86, 0],
  ['반포한강공원', -1900, -4470, 1040, 226, 10, 45],
  ['강남역', 655, -3060, 870, -46, 17, 86],
  ['예술의전당', -580, -1020, 810, 159, 25, 24],
  ['양재시민의숲', 1380, 20, 1280, -24, 23, 18],
  ['청계산', 2030, 4100, 3150, 151, 10, 40],
] as const

function preset(index: number) {
  const [, x, z, d, yaw, pitch, lift] = pins[index]
  return {
    x,
    z,
    d:
      index === 0
        ? d * Math.max(1, (0.82 * innerHeight) / innerWidth)
        : d * (index === 1 && innerWidth / innerHeight < 0.8 ? 1.22 : 1),
    yaw,
    pitch,
    lift,
  }
}
const state = preset(1) as Record<'x' | 'z' | 'd' | 'yaw' | 'pitch' | 'lift', number>
const focusViews = new Map([
  ['junction', { index: 2, pose: { x: 651, z: -3094, d: 185, yaw: 14, pitch: 78, lift: 2 } }],
  ['ramps', { index: 1, pose: { x: -1850, z: -4340, d: 415, yaw: -13, pitch: 58, lift: 3 } }],
  ['hive', { index: 2, pose: { x: 420, z: -3869, d: 139, yaw: -40, pitch: 29, lift: 35 } }],
  ['arirang', { index: 3, pose: { x: -1031, z: -981, d: 105, yaw: 8, pitch: 14, lift: 19 } }],
  ['yangjae-shop', { index: 4, pose: { x: 1144, z: -518, d: 82, yaw: -135, pitch: 45, lift: 10 } }],
  ['bangbae', { index: 0, pose: { x: -3280, z: -460, d: 332, yaw: -7, pitch: 65, lift: 32 } }],
  ['court', { index: 2, pose: { x: -1300, z: -2470, d: 245, yaw: 21, pitch: 54, lift: 16 } }],
  ['roofs', { index: 2, pose: { x: 484, z: -2810, d: 346, yaw: -47, pitch: 60, lift: 31 } }],
  ['gt-tower', { index: 2, pose: { x: 526, z: -3115, d: 260, yaw: 49, pitch: 9, lift: 72 } }],
  ['samsung', { index: 2, pose: { x: 592, z: -2942, d: 392, yaw: 92, pitch: 11, lift: 92 } }],
  ['opera-house', { index: 3, pose: { x: -552, z: -1025, d: 340, yaw: 165, pitch: 23, lift: 28 } }],
  ['sevit', { index: 1, pose: { x: -2183, z: -4685, d: 341, yaw: -61, pitch: 15, lift: 12 } }],
])
let selectedPose: typeof state | undefined
let selected = 1,
  spin = false,
  dirty = true
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let flight: { from: typeof state; to: typeof state; time: number; duration: number } | undefined
const buttons = pins.map(([name], i) => {
  const b = document.createElement('button')
  b.innerHTML = (i === 0 ? '<i data-lucide="map"></i>' : '') + name
  b.onclick = () => flyTo(i)
  $('nav').append(b)
  return b
})
createIcons({ icons })

const photos = photoViewer(
  (photo) => {
    tracking.stop()
    const heading = photo.heading * radians
    const to = {
      x: photo.x + 11 * Math.sin(heading),
      z: photo.z - 11 * Math.cos(heading),
      yaw: -photo.heading,
      d: 108,
      lift: 4,
      pitch: 49,
    }
    buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'))
    go(to, 870)
  },
  () => {
    dirty = true
  },
)
const tracking = locationTracking(
  (fix, first) => {
    if (first) {
      photos.close()
      buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'))
      go({ ...state, x: fix.x, z: fix.z, d: 540, pitch: 52, lift: 0 }, 940)
    } else if (flight) {
      flight.to.x = fix.x
      flight.to.z = fix.z
    }
    dirty = true
  },
  () => {
    cancel()
    $('#gps-dot').hidden = true
    $('#gps-mini').setAttribute('visibility', 'hidden')
    $('#gps-direction').setAttribute('visibility', 'hidden')
    $('#spot').setAttribute('visibility', 'visible')
  },
  () => {
    dirty = true
  },
)

function spinning(value: boolean) {
  spin = value
  $('#spin').setAttribute('aria-pressed', String(spin))
}
function cancel() {
  flight = undefined
  spinning(false)
  dirty = true
}
function go(to: typeof state, duration: number) {
  cancel()
  to.yaw = state.yaw + angleDelta(state.yaw, to.yaw)
  flight = { from: { ...state }, to, time: performance.now(), duration: reduced ? 0 : duration }
}
function flyTo(index: number, pose?: typeof state) {
  photos.close()
  tracking.stop()
  selected = index
  selectedPose = pose
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
  buttons[index].scrollIntoView({
    block: 'nearest',
    inline: 'center',
    behavior: reduced ? 'instant' : 'smooth',
  })
  go({ ...(pose ?? preset(index)) }, index === 0 ? 1350 : 1150)
}
function zoom(factor: number) {
  cancel()
  state.d = clamp(state.d * factor, 80, Math.max(19000, preset(0).d))
  // Keep the chosen facade at the center of the orbit while inspecting its windows.
  if (state.x !== selectedPose?.x || state.z !== selectedPose.z)
    state.lift = Math.min(state.lift, state.d * 0.11)
}
const radians = Math.PI / 180
function pan(dx: number, dy: number) {
  photos.close()
  tracking.stop()
  const angle = state.yaw * radians,
    scale = (state.d * 0.72) / innerHeight
  const x = dx * scale,
    z = (dy * scale) / Math.max(0.3, Math.sin(state.pitch * radians))
  state.x = clamp(state.x - x * Math.cos(angle) - z * Math.sin(angle), bounds.west, bounds.east)
  state.z = clamp(state.z + x * Math.sin(angle) - z * Math.cos(angle), bounds.north, bounds.south)
  dirty = true
}
function controls() {
  const fingers = new Map<number, { x: number; y: number }>()
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    cancel()
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  canvas.onlostpointercapture = (e) => fingers.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    if (fingers.size > 1) {
      const other = [...fingers.values()].find((a) => a !== f)!
      const before = Math.hypot(f.x - other.x, f.y - other.y),
        after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      if (before > 5 && after > 5) zoom(before / after)
      if (!tracking.fix) pan(dx * 0.5, dy * 0.5)
    } else if (e.buttons !== 1 || e.shiftKey) pan(dx, dy)
    else {
      if (dx) tracking.heading.pause()
      state.yaw -= dx * 0.24
      state.pitch = clamp(state.pitch + dy * 0.19, 5, 89.8)
    }
    f.x = e.clientX
    f.y = e.clientY
    dirty = true
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.028 : 0.00125), -0.5, 0.5)))
  }
  canvas.ondblclick = (e) => {
    const from = { ...state }
    pan(innerWidth / 2 - e.clientX, innerHeight / 2 - e.clientY)
    const to = { ...state, d: Math.max(80, state.d * 0.55), lift: Math.min(32, state.lift) }
    Object.assign(state, from)
    go(to, 620)
  }
  $('#plus').onclick = () => zoom(0.7)
  $('#minus').onclick = () => zoom(1 / 0.7)
  $('#home').onclick = () => flyTo(selected, selectedPose)
  $('#map').onclick = () => flyTo(0)
  $('#north').onclick = () => {
    tracking.heading.pause()
    go({ ...state, yaw: 0 }, 720)
  }
  $('#spin').onclick = () => {
    tracking.heading.pause()
    flight = undefined
    spinning(!spin)
  }
  const dialog = $<HTMLDialogElement>('dialog')
  $('#more').onclick = () => dialog.showModal()
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-landmark]')) {
    button.onclick = () => {
      const view = focusViews.get(button.dataset.landmark!)
      if (!view) return
      dialog.close()
      flyTo(view.index, view.pose)
    }
  }
  $('#fullscreen').onclick = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen()
  }
  if (!document.fullscreenEnabled) $('#fullscreen').style.display = 'none'
  document.onfullscreenchange = () => {
    const b = $('#fullscreen'),
      active = !!document.fullscreenElement
    b.innerHTML = active ? '<i data-lucide="minimize"></i>' : '<i data-lucide="maximize"></i>'
    b.title = active ? '전체 화면 종료' : '전체 화면'
    b.setAttribute('aria-label', b.title)
    createIcons({ icons })
  }
  window.onkeydown = (e) => {
    if (
      $<HTMLDialogElement>('dialog').open ||
      e.ctrlKey ||
      e.metaKey ||
      e.target instanceof HTMLSelectElement
    )
      return
    const actions: Record<string, () => void> = {
      ArrowUp: () => pan(0, 100),
      ArrowDown: () => pan(0, -100),
      ArrowLeft: () => pan(100, 0),
      ArrowRight: () => pan(-100, 0),
      Home: () => flyTo(selected, selectedPose),
      m: () => $('#layers').click(),
      M: () => $('#layers').click(),
      '+': () => zoom(0.8),
      '=': () => zoom(0.8),
      '-': () => zoom(1.25),
    }
    if (Object.hasOwn(actions, e.key)) {
      e.preventDefault()
      cancel()
      actions[e.key]()
    }
  }
}

async function main() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const camera = new T.PerspectiveCamera(43, 1, 2, 55000)
  const target = new T.Vector3()
  const marker = new T.Vector3()
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(3700000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    dirty = true
  }
  window.addEventListener('resize', resize)
  resize()
  const env = await createScene(
    renderer,
    (r) => {
      $<HTMLProgressElement>('progress').value = r
    },
    () => {
      dirty = true
    },
  )
  const drawMap = streetMap(
    env.boundary,
    env.ground,
    () => {
      dirty = true
    },
    (x, z) => {
      photos.close()
      tracking.stop()
      buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'))
      go(
        {
          ...state,
          x: clamp(x, bounds.west, bounds.east),
          z: clamp(z, bounds.north, bounds.south),
          d: Math.min(state.d, 1100),
          lift: 0,
        },
        640,
      )
    },
  )
  streetSample(env.boundary, (x, z) => {
    $<HTMLDialogElement>('dialog').close()
    flyTo(0, { x, z, d: 305, yaw: 0, pitch: 54, lift: 12 })
    buttons[0].setAttribute('aria-pressed', 'false')
  })
  const mapX = (x: number) => 46 + x / 100,
    mapZ = (z: number) => 73 + z / 100
  const outline = []
  for (let i = 0; i < env.boundary.length; i += 2)
    outline.push(mapX(env.boundary[i] / 4) + ',' + mapZ(env.boundary[i + 1] / 4))
  $('#bounds').setAttribute('d', 'M' + outline.join('L') + 'Z')
  document.querySelectorAll<HTMLButtonElement>('.times button').forEach((b, i, all) => {
    b.onclick = () => {
      all.forEach((t) => t.setAttribute('aria-pressed', String(t === b)))
      env.setWeather(i)
      dirty = true
    }
  })
  controls()
  const view = focusViews.get(new URLSearchParams(location.search).get('landmark') ?? '')
  flyTo(view?.index ?? 1, view?.pose)
  flight = undefined
  Object.assign(state, view?.pose ?? preset(1))
  photos.start(new URLSearchParams(location.search).get('photo'))
  let last = performance.now(),
    refresh = 0
  function frame(now: number) {
    requestAnimationFrame(frame)
    const fix = tracking.fix
    const bearing = fix ? tracking.heading.bearing : null
    if (flight) {
      const { duration, from, to, time } = flight
      const t = duration ? clamp((now - time) / duration, 0, 1) : 1
      const k = t * t * (3 - 2 * t)
      for (const key of Object.keys(state) as (keyof typeof state)[]) {
        if (key === 'yaw' && (bearing !== null || (fix && from.yaw === to.yaw))) continue
        state[key] = T.MathUtils.lerp(from[key], to[key], k)
      }
      state.d += Math.sin(k * Math.PI) * Math.hypot(to.x - from.x, to.z - from.z) * 0.39
      if (t >= 1) flight = undefined
      dirty = true
    }
    if (bearing !== null) {
      if (spin) spinning(false)
      const turn = angleDelta(state.yaw, -bearing)
      if (Math.abs(turn) > 0.001) {
        const ratio = reduced || Math.abs(turn) < 0.2 ? 1 : 1 - Math.exp(-Math.max(1, now - last) / 105)
        state.yaw += turn * ratio
        dirty = true
      }
    }
    if (fix && !flight && (fix.x !== state.x || fix.z !== state.z)) {
      const gap = Math.hypot(fix.x - state.x, fix.z - state.z)
      const mix = reduced || gap < 0.1 ? 1 : 1 - Math.exp(-Math.max(1, now - last) / 115)
      state.x = T.MathUtils.lerp(state.x, fix.x, mix)
      state.z = T.MathUtils.lerp(state.z, fix.z, mix)
      dirty = true
    }
    if (spin) {
      state.yaw += Math.min(now - last, 66) * 0.006
      dirty = true
    }
    last = now
    if (!dirty && (reduced || state.z > -2350 || now - refresh < 84)) return
    const { x, z, d, yaw, pitch, lift } = state
    const planar = Math.cos(pitch * radians) * d
    target.set(x, Math.max(5, env.ground(x, z)) + lift, z)
    const cx = x + planar * Math.sin(yaw * radians),
      cz = z + planar * Math.cos(yaw * radians)
    camera.position.set(cx, Math.max(env.ground(cx, cz) + 24, target.y + d * Math.sin(pitch * radians)), cz)
    camera.lookAt(target)
    camera.near = Math.max(1, d * 0.00088)
    camera.updateProjectionMatrix()
    env.draw(camera, target, now / 1000, dirty, !!flight)
    if (dirty) {
      drawMap(camera, state, fix, photos.current)
      $('#north svg').style.transform = 'rotate(' + yaw + 'deg)'
      $('#north text').setAttribute('transform', 'rotate(' + -yaw + ' 24 7)')
      $('#spot').setAttribute('cx', String(mapX(x)))
      $('#spot').setAttribute('cy', String(mapZ(z)))
      $('#coords').textContent = coordinates(x, z)
      if (fix) {
        // Project the actual fix independently of the interpolated camera, including during a flight.
        marker.set(fix.x, Math.max(5, env.ground(fix.x, fix.z)), fix.z).project(camera)
        const dot = $('#gps-dot')
        dot.hidden = Math.abs(marker.z) > 1 || Math.abs(marker.x) > 1 || Math.abs(marker.y) > 1
        const left = ((marker.x + 1) * innerWidth) / 2
        const top = ((1 - marker.y) * innerHeight) / 2
        dot.style.transform = `translate(${left}px, ${top}px)`
        $('#spot').setAttribute('visibility', 'hidden')
        $('#gps-mini').setAttribute('cx', String(mapX(fix.x)))
        $('#gps-mini').setAttribute('cy', String(mapZ(fix.z)))
        $('#gps-mini').setAttribute('visibility', 'visible')
        tracking.heading.draw(yaw, mapX(fix.x), mapZ(fix.z))
      }
    }
    dirty = false
    refresh = now
  }
  frame(performance.now())
  $('#loading').hidden = true
  $('#ui').hidden = false
}
main().catch((e) => {
  console.error(e)
  $('#loading span').textContent =
    '3D 지도를 불러오지 못했습니다. WebGL 2 지원과 데이터 파일을 확인해 주세요.'
  $('progress').hidden = true
})
