import { resource } from './resources'
import cameras from './streetCameras.json'
import automatic from './autoFronts.json'

export type StreetCamera = (typeof cameras)[number]
const source = (id: string) => 'https://commons.wikimedia.org/?curid=' + id
function licenseURL(license: string) {
  if (license === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/'
  const [, type, version] = license.split(' ')
  return 'https://creativecommons.org/licenses/' + type.toLowerCase() + '/' + version + '/'
}

export function photoViewer(visit: (photo: StreetCamera) => void, refresh: () => void) {
  const button = document.querySelector<HTMLButtonElement>('#cameras')!
  const card = document.querySelector<HTMLElement>('#camera-card')!
  const select = card.querySelector('select')!
  const img = card.querySelector('img')!
  const link = card.querySelector<HTMLAnchorElement>('#camera-source')!
  const license = card.querySelector<HTMLAnchorElement>('#camera-license')!
  const mapped = new Set(automatic.faces.map((p) => p.id))
  const views = cameras
    .slice()
    .sort((a, b) => Number(mapped.has('wc' + b.id)) - Number(mapped.has('wc' + a.id)))
  for (const photo of views) {
    select.add(new Option(photo.name, photo.id))
    if (!mapped.has('wc' + photo.id)) continue
    const a = document.createElement('a')
    a.href = source(photo.id)
    a.textContent = photo.name + ' © ' + photo.author
    const terms = document.createElement('a')
    terms.href = licenseURL(photo.license)
    terms.textContent = photo.license
    document.querySelector('#commons-credits')!.append(' ', a, ' · ', terms)
  }
  function show(photo: StreetCamera) {
    select.value = photo.id
    card.hidden = false
    button.setAttribute('aria-expanded', 'true')
    img.src = resource('street-' + photo.id + '.webp')
    img.alt = photo.name + ' 거리 사진'
    link.href = source(photo.id)
    link.textContent = '© ' + photo.author
    license.href = licenseURL(photo.license)
    license.textContent = photo.license
    card.querySelector('time')!.textContent =
      photo.date + (mapped.has('wc' + photo.id) ? ' · 외벽 자동 매핑' : '')
    card.querySelector('strong')!.textContent =
      '방향 ' + photo.heading.toFixed(1) + '° · 추정 화각 ' + photo.hfov.toFixed(1) + '°'
    visit(photo)
  }
  function close() {
    card.hidden = true
    button.setAttribute('aria-expanded', 'false')
    refresh()
  }
  button.onclick = () => (card.hidden ? show(views[select.selectedIndex]) : close())
  select.onchange = () => show(views[select.selectedIndex])
  for (const b of card.querySelectorAll<HTMLButtonElement>('button[data-step]')) {
    b.onclick = () =>
      show(views[(select.selectedIndex + views.length + Number(b.dataset.step)) % views.length])
  }
  card.querySelector<HTMLButtonElement>('#camera-close')!.onclick = close
  return {
    close,
    get current() {
      return card.hidden ? undefined : views[select.selectedIndex]
    },
    start(id: string | null) {
      const photo = views.find((p) => p.id === id)
      if (photo) show(photo)
    },
  }
}
