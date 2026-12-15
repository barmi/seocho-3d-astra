// Angles are clockwise from north. The camera orbits in the opposite direction.
const radians = Math.PI / 180
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360
export const angleDelta = (from: number, to: number) => wrap(to - from + 180) - 180

type CompassEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number
  webkitCompassAccuracy?: number
}

function compassBearing(event: CompassEvent): number | null {
  const rotation = screen.orientation?.angle ?? window.orientation ?? 0
  const { webkitCompassHeading: compass, webkitCompassAccuracy: accuracy } = event
  if (compass != null && Number.isFinite(compass)) {
    if (compass < 0 || (accuracy != null && accuracy < 0)) return null
    return wrap(compass + rotation)
  }

  // Relative alpha has an arbitrary zero, even if the phone is stationary.
  if (event.type !== 'deviceorientationabsolute' && !event.absolute) return null
  const { alpha, beta, gamma } = event
  if (alpha == null || !Number.isFinite(alpha)) return null
  const b = (beta ?? 0) * radians,
    g = (gamma ?? 0) * radians,
    r = rotation * radians
  // Project the top of the rotated screen onto the ground. When upright, the top
  // points at the sky, so use the direction of the rear camera instead.
  let x = Math.sin(r) * Math.cos(g)
  let y = Math.sin(r) * Math.sin(b) * Math.sin(g) + Math.cos(r) * Math.cos(b)
  const up = Math.cos(r) * Math.sin(b) - Math.sin(r) * Math.cos(b) * Math.sin(g)
  if (up > 0.8 || (up > 0 && Math.cos(b) * Math.cos(g) < 0)) {
    x = -Math.sin(g)
    y = Math.sin(b) * Math.cos(g)
  }
  if (!Number.isFinite(x + y) || Math.hypot(x, y) < 0.01) return null
  return wrap(Math.atan2(x, y) / radians - alpha)
}

export function headingTracking(onChange: () => void) {
  const button = document.querySelector<HTMLButtonElement>('#heading')!
  const label = button.querySelector('span')!
  const dot = document.querySelector<HTMLElement>('#gps-dot')!
  const mini = document.querySelector('#gps-direction')!
  const names = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']
  let session: AbortController | undefined
  let bearing: number | null = null

  function pause(reason = '방향 맞춤') {
    if (!session) return
    session.abort()
    session = undefined
    bearing = null
    dot.classList.remove('oriented')
    mini.setAttribute('visibility', 'hidden')
    label.textContent = reason
    button.title = '방향 동기화 시작'
    button.setAttribute('aria-pressed', 'false')
    onChange()
  }

  async function start() {
    if (session) return
    button.hidden = false
    button.title = '방향 동기화 중지'
    button.setAttribute('aria-pressed', 'true')
    label.textContent = '방향 확인 중'
    session = new AbortController()
    const { signal } = session
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: (absolute?: boolean) => Promise<PermissionState>
    }
    if (!sensor) return pause('센서 미지원')
    if (typeof sensor.requestPermission === 'function') {
      // Safari requires this call in the original button gesture, before GPS resolves.
      try {
        const access = await sensor.requestPermission(true)
        if (signal.aborted) return
        if (access !== 'granted') return pause('방향 권한 필요')
      } catch {
        if (!signal.aborted) pause('방향 권한 필요')
        return
      }
    }

    const timeout = window.setTimeout(() => pause('방향 재시도'), 8000)
    signal.addEventListener('abort', () => window.clearTimeout(timeout), { once: true })
    function receive(event: DeviceOrientationEvent) {
      const next = compassBearing(event)
      if (next === null || signal.aborted) return
      if (bearing !== null && Math.abs(angleDelta(bearing, next)) < 1) return
      window.clearTimeout(timeout)
      bearing = next
      label.textContent = names[Math.round(next / 45) % 8] + ' ' + (Math.round(next) % 360) + '°'
      onChange()
    }
    window.addEventListener('deviceorientationabsolute', receive, { signal })
    window.addEventListener('deviceorientation', receive, { signal })
  }

  button.onclick = () => {
    if (session) pause()
    else void start()
  }
  return {
    start,
    pause,
    get bearing() {
      return bearing
    },
    stop() {
      pause()
      button.hidden = true
    },
    draw(yaw: number, x: number, z: number) {
      if (bearing === null) return
      dot.classList.add('oriented')
      dot.style.setProperty('--direction', bearing + yaw + 'deg')
      mini.setAttribute('transform', 'translate(' + x + ' ' + z + ') rotate(' + bearing + ')')
      mini.setAttribute('visibility', 'visible')
    },
  }
}
