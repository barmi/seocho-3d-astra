import { headingTracking } from './heading'

// Same local projection as scripts/source.py. Bounds match the camera's pan range.
const origin = { lat: 37.47, lon: 127.02 }
const east = 88450
const south = -110990

export const bounds = { west: -4750, east: 7450, north: -7100, south: 5500 }

export function coordinates(x: number, z: number) {
  return (origin.lat + z / south).toFixed(4) + '° N  ' + (origin.lon + x / east).toFixed(4) + '° E'
}

export type Fix = { x: number; z: number; accuracy: number }

export function locationTracking(
  onFix: (fix: Fix, first: boolean) => void,
  onFixLost: () => void,
  onHeading: () => void,
) {
  const heading = headingTracking(onHeading)
  const button = document.querySelector<HTMLButtonElement>('#locate')!
  const label = button.querySelector('span')!
  const status = document.querySelector<HTMLElement>('#gps-status')!
  let watch: { id: number } | undefined
  let fix: Fix | undefined
  let timer: number | undefined
  let retryLimit: number | undefined

  function notice(text: string, link?: string) {
    window.clearTimeout(timer)
    status.textContent = text
    if (link) {
      const anchor = document.createElement('a')
      anchor.href = link
      anchor.textContent = 'HTTPS 지도 열기'
      status.append(' ', anchor)
    }
    status.hidden = !text
    if (text)
      timer = window.setTimeout(
        () => {
          status.hidden = true
        },
        link ? 18000 : 6500,
      )
  }

  function stop(reason = '') {
    if (!watch) return
    window.clearTimeout(retryLimit)
    retryLimit = undefined
    const { id } = watch
    watch = undefined
    if (id >= 0) navigator.geolocation.clearWatch(id)
    heading.stop()
    fix = undefined
    button.setAttribute('aria-pressed', 'false')
    button.title = '현재 위치 동기화'
    label.textContent = '현재 위치'
    notice(reason)
    onFixLost()
  }

  function start() {
    if (!window.isSecureContext) {
      const link = import.meta.env.VITE_LOCATION_URL
      notice('현재 위치를 사용하려면 HTTPS로 접속해 주세요.', link?.startsWith('https://') ? link : undefined)
      return
    }
    if (!navigator.geolocation) {
      notice('이 브라우저에서는 위치 정보를 사용할 수 없습니다.')
      return
    }
    notice('')
    button.setAttribute('aria-pressed', 'true')
    button.title = '현재 위치 동기화 중지'
    label.textContent = '위치 확인 중…'
    // Ignore queued callbacks after cancellation, even if a new watch has already started.
    const active = { id: -1, received: false }
    watch = active
    void heading.start()
    try {
      active.id = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (watch !== active) return
          const x = (coords.longitude - origin.lon) * east
          const z = (coords.latitude - origin.lat) * south
          if (!Number.isFinite(x) || !Number.isFinite(z)) {
            stop('위치를 확인할 수 없습니다. 다시 시도해 주세요.')
            return
          }
          if (x < bounds.west || x > bounds.east || z < bounds.north || z > bounds.south) {
            stop('현재 위치가 서초구 지도 범위 밖에 있습니다.')
            return
          }
          const first = !active.received
          active.received = true
          window.clearTimeout(retryLimit)
          retryLimit = undefined
          notice('')
          fix = { x, z, accuracy: coords.accuracy }
          label.textContent = '동기화 중 · ±' + Math.ceil(fix.accuracy).toLocaleString('ko-KR') + 'm'
          onFix(fix, first)
        },
        (error) => {
          if (watch !== active) return
          if (error.code === 1) {
            stop('브라우저의 사이트 설정에서 위치 권한을 허용해 주세요.')
            return
          }
          // A temporary loss of signal can precede the next valid position on the same watch.
          if (retryLimit !== undefined) return
          if (fix) {
            fix = undefined
            onFixLost()
          }
          label.textContent = '위치 재확인 중…'
          notice('기기의 위치 신호를 기다리고 있습니다.')
          retryLimit = window.setTimeout(() => {
            if (watch === active) stop('기기의 위치 서비스를 확인하고 다시 시도해 주세요.')
          }, 30000)
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      )
    } catch {
      stop('기기와 브라우저의 위치 권한을 확인해 주세요.')
    }
  }

  button.onclick = () => (watch ? stop('현재 위치 동기화를 중지했습니다.') : start())
  window.addEventListener('pagehide', () => stop())
  return {
    heading,
    get fix() {
      return fix
    },
    stop,
  }
}
