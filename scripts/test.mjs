import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { preview } from 'vite'

const unpack = (name) => gunzipSync(readFileSync('public/data/' + name + '.gz'))
const city = JSON.parse(unpack('city'))
const manifest = JSON.parse(readFileSync('public/data/sources.json'))
assert.equal(city.buildings.length, manifest.buildings)
assert.equal(city.roads.length, manifest.roads)
assert.ok(
  manifest.register.matched >= manifest.district.registryHeight && manifest.district.registryHeight > 0,
)
// Gangnam underground shopping center must not cover the intersection.
assert.ok(!city.buildings.some((b) => b[4][0][0] === 2456 && b[4][0][1] === -12438))
assert.ok(
  city.buildings.some(([style, height, , floors]) => style === 16 && height === 1993 && floors === 44),
)
assert.ok(city.boundary.length > 400 && city.water.some((w) => w.length > 1))
assert.ok(
  city.buildings.every(
    ([style, h, base, levels, rings]) =>
      h > base && levels > 0 && rings.every((r) => r.length >= 6 && r.length % 2 === 0),
  ),
)
assert.equal(unpack('terrain').length, 769 * 769 * 2)
assert.equal(unpack('horizon').length, 641 * 641 * 2)
assert.equal(unpack('streams').length, 4096 * 4096)
assert.equal(unpack('canopy').length % 4, 0)

const patches = JSON.parse(unpack('roof-index'))
for (const [name, n] of [
  ['roof-court', 2],
  ['roof-bangbae', 9],
]) {
  const keys = patches[name][3]
  assert.equal(new Set(keys).size, n)
  assert.equal(city.buildings.filter((b) => keys.includes(b[4][0].slice(0, 4).join(','))).length, n)
}
const fronts = JSON.parse(readFileSync('src/fronts.json'))
for (const key of Object.keys(fronts)) {
  assert.equal(city.buildings.filter((b) => b[4][0].slice(0, 4).join(',') === key).length, 1)
}
const errors = []
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu'],
})
const server = await preview({ base: '/seocho-3d-astra/', preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0]
const offline = pathToFileURL('offline/seocho-3d.html').href

async function openApp(where, mobile, corruptTower = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  const fallback =
    corruptTower &&
    page.waitForEvent('console', {
      predicate: (m) => m.type() === 'warning' && m.text().startsWith('Using base model for gt-tower'),
      timeout: 12000,
    })
  if (corruptTower) {
    await page.route('**/gt-tower.glb.gz', (route) =>
      route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'invalid GLB' }),
    )
  }
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (corruptTower && m.type() === 'warning' && m.text().startsWith('Using base model for gt-tower')) {
      return
    }
    if (m.type() === 'error' || m.text().includes('Using base model')) errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && (where === offline || !r.url().startsWith(url)))
      errors.push('Unexpected request ' + r.url())
  })
  if (where === offline) await page.context().setOffline(true)
  await page.goto(where)
  await page.waitForFunction(
    () => !document.getElementById('ui').hidden || document.querySelector('progress').hidden,
  )
  assert.deepEqual(errors, [])
  assert.equal(await page.locator('#ui').isVisible(), true)
  assert.equal(await page.locator('nav button').count(), 6)
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.endsWith('/data/seocho-glass.webp')),
    ),
    where !== offline,
  )
  assert.equal(await page.locator('#world').evaluate((c) => !c.getContext('webgl2').isContextLost()), true)
  if (corruptTower) {
    await expectModels(page, towers.slice(1))
    await fallback
  }
  return page
}

async function expectModels(page, names) {
  await page.waitForFunction(
    (expected) => {
      const visible = document.querySelector('#world').dataset.landmarks?.split(' ').filter(Boolean)
      return visible && visible.length === expected.length && expected.every((id) => visible.includes(id))
    },
    names,
    { timeout: 12000 },
  )
}
const islands = ['sevit-a', 'sevit-b', 'sevit-c']
const towers = ['gt-tower', 'samsung-ct', 'samsung-electronics']

async function expectRoofs(page, photo) {
  await page.waitForFunction(
    (n) => {
      const d = document.querySelector('#world').dataset
      return (
        d.materials === 'true' &&
        Number(d.roofTiles) > 0 &&
        d.roofPending === '0' &&
        Number(d.roofPhotos) === n
      )
    },
    photo,
    { timeout: 12000 },
  )
  assert.ok(Number(await page.locator('#world').getAttribute('data-roof-tiles')) < 45)
}

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready)
  const path = process.env.GALLERY && name ? 'docs/' + name + '.jpg' : undefined
  const buffer = await page.screenshot({ type: 'jpeg', quality: 92, path })
  assert.ok(buffer.length > 36000, 'Unexpectedly small image')
  return buffer
}

try {
  if (process.env.GALLERY) mkdirSync('docs', { recursive: true })
  const page = await openApp(url, false)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await expectModels(page, islands)
  const requested = await page.evaluate(
    () => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.glb.gz')).length,
  )
  assert.equal(requested, 3)
  const courtLoads = () =>
    page.evaluate(
      () =>
        performance.getEntriesByType('resource').filter((r) => r.name.endsWith('/roof-court.webp')).length,
    )
  assert.equal(await courtLoads(), 0)
  const mini = page.locator('#street-map')
  await page.waitForFunction(() => document.querySelector('#map-labels').dataset.names?.includes('세빛섬'))
  assert.equal(await mini.getAttribute('data-bearing'), '134')
  await button('지도 오버레이').click()
  assert.equal(await mini.isVisible(), false)
  assert.equal(await page.locator('#map-labels').isVisible(), false)
  assert.equal(await page.locator('#map').isVisible(), true)
  await page.keyboard.press('m')
  await mini.waitFor()
  const day = await shot(page, 'banpo')
  await button('노을').click()
  const dusk = await shot(page, 'sunset')
  await button('야경').click()
  const night = await shot(page, 'night')
  assert.ok(!day.equals(dusk) && !night.equals(dusk))
  await button('낮').click()
  const coords = page.locator('#coords')
  const locations = new Set([await coords.innerText()])
  for (const [label, name] of [
    ['강남역', 'gangnam'],
    ['예술의전당'],
    ['양재시민의숲'],
    ['청계산'],
    ['서초구 전체', 'district'],
  ]) {
    await page.locator('nav').getByRole('button', { name: label }).click()
    if (label === '강남역') {
      await button('확대').click()
      await expectModels(page, towers)
      await button('축소').click()
    }
    if (label === '예술의전당') await expectModels(page, ['opera-house'])
    if (label === '서초구 전체') await expectModels(page, [])
    await shot(page, name)
    locations.add(await coords.innerText())
  }
  assert.equal(locations.size, 6)
  await page.waitForFunction(() => document.querySelector('#world').dataset.roofTiles === '0')
  await page.locator('#more').click()
  await page.locator('dialog button[data-landmark="court"]').click()
  await expectRoofs(page, 1)
  assert.ok((await courtLoads()) > 0)
  await shot(page, 'making-of/roof-court')
  assert.equal(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.endsWith('/roof-bangbae.webp')),
    ),
    false,
  )
  await page.locator('#more').click()
  await page.locator('dialog button[data-landmark="bangbae"]').click()
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => r.name.endsWith('/roof-bangbae.webp')),
  )
  await expectRoofs(page, 1)
  await shot(page, 'making-of/bangbae')
  await button('서초구 전체').click()
  await page.waitForFunction(() => {
    const d = document.querySelector('#world').dataset
    return d.roofPhotos === '0' && d.roofTiles === '0' && d.roofPending === '0'
  })
  for (const key of ['roofs', 'hive', 'yangjae-shop', 'arirang']) {
    await page.locator('#more').click()
    await page.locator('dialog button[data-landmark="' + key + '"]').click()
    await expectRoofs(page, 0)
    if (process.env.GALLERY) await shot(page, 'making-of/' + key)
  }
  console.log('PASS: near-only roof photo, tile eviction and loading at four other locations')
  await button('반포한강공원').click()
  await button('확대').click()
  const closer = await shot(page)
  assert.ok(!day.equals(closer))
  await button('축소').click()
  await button('북쪽 정렬').click()
  await page.waitForFunction(() => {
    const north = new DOMMatrix(getComputedStyle(document.querySelector('#north svg')).transform)
    return Math.abs(north.a - 1) < 1e-6 && Math.abs(north.b) < 1e-6
  })
  const original = await coords.innerText()
  await page.mouse.move(610, 450)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(792, 312, { steps: 4 })
  await page.mouse.up({ button: 'right' })
  await page.waitForFunction((previous) => document.querySelector('#coords').innerText !== previous, original)
  await button('시점 초기화').click()
  await page.waitForFunction((expected) => document.querySelector('#coords').innerText === expected, original)
  await button('자동 회전').click()
  assert.equal(await button('자동 회전').getAttribute('aria-pressed'), 'true')
  await button('자동 회전').click()
  await button('사용법과 데이터 출처').click()
  assert.ok(await page.locator('dialog').isVisible())
  await page.keyboard.press('Escape')
  const context = page.context()
  const locate = button('현재 위치 동기화')
  const status = page.locator('#gps-status')
  const dot = page.locator('#gps-dot')
  const site = { origin: new URL(url).origin }
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  await context.grantPermissions([], site)
  await locate.click()
  await status.filter({ hasText: '위치 권한' }).waitFor()
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')

  await context.grantPermissions(['geolocation', 'accelerometer', 'gyroscope', 'magnetometer'], site)
  const first = { latitude: 37.4979, longitude: 127.0276, accuracy: 9 }
  await context.setGeolocation(first)
  await locate.click()
  await dot.waitFor()
  await coords.filter({ hasText: '37.4979° N 127.0276° E' }).waitFor()
  assert.match(await locate.innerText(), /±9m/)
  assert.equal(await page.locator('#gps-mini').getAttribute('visibility'), 'visible')
  const box = await dot.boundingBox()
  assert.ok(Math.abs(box.x + box.width / 2 - 720) < 1 && Math.abs(box.y + box.height / 2 - 450) < 1)

  const heading = button('방향 동기화')
  const arrow = page.locator('#gps-direction')
  const orient = (fields, name = 'deviceorientation') =>
    page.evaluate(({ name, fields }) => window.dispatchEvent(Object.assign(new Event(name), fields)), {
      name,
      fields,
    })
  const expectBearing = async (degrees) => {
    await page.waitForFunction((degrees) => {
      const north = new DOMMatrix(getComputedStyle(document.querySelector('#north svg')).transform)
      const angle = (-degrees * Math.PI) / 180
      return Math.abs(north.a - Math.cos(angle)) < 0.001 && Math.abs(north.b - Math.sin(angle)) < 0.001
    }, degrees)
    assert.equal(await mini.getAttribute('data-bearing'), String(degrees))
    assert.equal(await arrow.getAttribute('visibility'), 'visible')
    assert.ok((await arrow.getAttribute('transform')).endsWith('rotate(' + degrees + ')'))
  }
  assert.equal(await heading.locator('svg').count(), 1)
  await orient({ alpha: 170, absolute: false })
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  await orient({ alpha: 270, beta: 0, gamma: 0 }, 'deviceorientationabsolute')
  await expectBearing(90)
  assert.match(await heading.innerText(), /동 90°/)
  await button('확대').click()
  await orient({ alpha: 1, beta: 90, gamma: 0, absolute: true })
  await expectBearing(359)
  await orient({ alpha: 359, beta: 90, gamma: 0, absolute: true })
  await expectBearing(1)
  await page.evaluate(() =>
    Object.defineProperty(screen.orientation, 'angle', { configurable: true, value: 90 }),
  )
  await orient({ alpha: 270, beta: 0, gamma: 0, absolute: true })
  await expectBearing(180)
  await page.evaluate(() => delete screen.orientation.angle)
  await button('북쪽 정렬').click()
  assert.equal(await heading.getAttribute('aria-pressed'), 'false')
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  assert.equal(await locate.getAttribute('aria-pressed'), 'true')

  // Exercise iOS permission requests and the magnetic compass fallback.
  await page.evaluate(() => {
    DeviceOrientationEvent.requestPermission = async () => 'denied'
  })
  await heading.click()
  await heading.filter({ hasText: '방향 권한 필요' }).waitFor()
  assert.equal(await locate.getAttribute('aria-pressed'), 'true')
  await page.evaluate(() => {
    DeviceOrientationEvent.requestPermission = async () =>
      navigator.userActivation.isActive ? 'granted' : 'denied'
  })
  await heading.click()
  await orient({ webkitCompassHeading: 210, webkitCompassAccuracy: -1 })
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  await orient({ webkitCompassHeading: 315, webkitCompassAccuracy: 5 })
  await expectBearing(315)
  await page.mouse.move(620, 460)
  await page.mouse.down()
  await page.mouse.move(688, 460)
  await page.mouse.up()
  assert.equal(await heading.getAttribute('aria-pressed'), 'false')
  await orient({ webkitCompassHeading: 90 })
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  await heading.click()
  await orient({ webkitCompassHeading: 180 })
  await expectBearing(180)
  console.log(
    'PASS: compass, upright and landscape screens, north crossing, manual override and sensor permissions',
  )

  await context.setGeolocation({ latitude: 37.5021, longitude: 127.0156, accuracy: 16 })
  await coords.filter({ hasText: '37.5021° N 127.0156° E' }).waitFor()
  assert.match(await locate.innerText(), /±16m/)
  await locate.click()
  assert.equal(await dot.isVisible(), false)
  await orient({ webkitCompassHeading: 90 })
  assert.equal(await heading.isVisible(), false)
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  await context.setGeolocation({ latitude: 35, longitude: 127, accuracy: 7 })
  await locate.click()
  await status.filter({ hasText: '지도 범위 밖' }).waitFor()
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  assert.match(await coords.innerText(), /37.5021/)
  await context.setGeolocation(first)
  await page.evaluate(() => {
    DeviceOrientationEvent.requestPermission = () =>
      new Promise((resolve) => {
        window.finishPermission = resolve
      })
  })
  await locate.click()
  await dot.waitFor()
  await locate.click()
  await page.evaluate(() => window.finishPermission('granted'))
  await orient({ webkitCompassHeading: 270 })
  assert.equal(await heading.isVisible(), false)
  assert.equal(await arrow.getAttribute('visibility'), 'hidden')
  await page.evaluate(() => {
    window.DeviceOrientationEvent = undefined
  })
  await locate.click()
  await dot.waitFor()
  await heading.filter({ hasText: '센서 미지원' }).waitFor()
  await button('강남역').click()
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  assert.equal(await dot.isVisible(), false)
  console.log('PASS: permission denial, simulated movement, accuracy, bounds and stopping location sync')
  await page.locator('#cameras').click()
  await page.locator('#camera-card img').evaluate((i) => i.decode())
  await page.waitForFunction(() => document.querySelector('#street-map').dataset.bearing === '175')
  await shot(page, 'making-of/photo-jamwon')
  await page.locator('#camera-close').click()
  await page.locator('nav button').nth(2).click()
  await page.locator('#expand-map').click()
  await shot(page, 'making-of/map-expanded')
  await page.close()
  console.log('PASS: WebGL, district data, six viewpoints, three lighting modes and camera input')
  const close = await openApp(url + '?landmark=gt-tower', false)
  await expectModels(close, towers)
  for (let i = 0; i < 3; i++) await close.locator('#plus').click()
  const detail = await shot(close, 'making-of/gt-detail')
  await close.locator('#home').click()
  for (let i = 0; i < 6; i++) await close.locator('#minus').click()
  await expectModels(close, [])
  for (let i = 0; i < 6; i++) await close.locator('#plus').click()
  await expectModels(close, towers)
  assert.equal(
    await close.evaluate(
      () => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.glb.gz')).length,
    ),
    3,
  )
  await close.close()
  console.log('PASS: 7 landmark assets, lazy loading, near/far LOD and cached return')
  const broken = await openApp(url + '?landmark=gt-tower', false, true)
  for (let i = 0; i < 3; i++) await broken.locator('#plus').click()
  const base = await shot(broken, 'making-of/gt-base')
  assert.ok(!detail.equals(base))
  await broken.close()
  console.log('PASS: corrupt GLB fallback with neighboring details intact')
  const small = await openApp(offline, true)
  const inset = small.locator('#street-map')
  await inset.waitFor()
  const start = await small.locator('#coords').innerText()
  const width = (await inset.boundingBox()).width
  await small.locator('#expand-map').tap()
  assert.ok((await inset.boundingBox()).width > width)
  await inset.tap({ position: { x: 70, y: 65 } })
  await small.waitForFunction((start) => document.querySelector('#coords').innerText !== start, start)
  await small.locator('#expand-map').tap()
  await small.locator('#home').tap()
  console.log('PASS: local map, overlay toggle, synchronized bearing and offline touch navigation')
  await small.locator('#plus').tap()
  await expectModels(small, islands)
  assert.ok(
    await small.locator('nav button').evaluateAll((items) =>
      items.every((b) => {
        const r = b.getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      }),
    ),
  )
  await small.locator('#more').tap()
  await small.locator('[data-landmark="hive"]').tap()
  await small.locator('#coords').filter({ hasText: '37.5049' }).waitFor()
  await expectRoofs(small, 0)
  await shot(small)
  await small.locator('#more').tap()
  await small.locator('[data-landmark="court"]').tap()
  await expectRoofs(small, 1)
  await small.locator('#more').tap()
  await small.locator('#photo-sample summary').tap()
  const count = await small.locator('#photo-list option').count()
  const auto = JSON.parse(readFileSync('src/autoFronts.json'))
  for (const { id, author } of auto.faces) {
    if (id.startsWith('wc')) {
      const link = small.locator('#commons-credits a[href$="curid=' + id.slice(2) + '"]')
      assert.ok((await link.innerText()).includes('© ' + author))
      continue
    }
    const link = small.locator('#auto-credits a[href$="' + id + '"]')
    assert.equal(await link.textContent(), '© ' + author)
    const option = small.locator('#photo-list option[value="' + id + '"]')
    if (await option.count()) assert.match(await option.textContent(), /외벽 자동 매핑/)
  }
  assert.ok(count > 0)
  assert.equal(await small.locator('#photo-map circle').count(), count)
  await small.locator('#photo-list').selectOption({ index: 1 })
  assert.match(
    await small.locator('#photo-link').getAttribute('href'),
    /^https:\/\/www\.mapillary\.com\/app\/\?pKey=\d+$/,
  )
  await small.locator('#photo-visit').tap()
  assert.equal(await small.locator('dialog').isVisible(), false)
  await small.locator('#more').tap()
  await small.locator('dialog button[data-landmark="opera-house"]').tap()
  await expectModels(small, ['opera-house'])
  await small.getByRole('button', { name: '야경' }).tap()
  await small.getByRole('button', { name: '청계산' }).tap()
  await shot(small)
  await small.locator('#cameras').tap()
  const card = small.locator('#camera-card')
  const photoSelect = card.locator('select')
  const shots = JSON.parse(readFileSync('src/streetCameras.json'))
  assert.equal(await photoSelect.locator('option').count(), shots.length)
  assert.equal(await photoSelect.inputValue(), '43683414')
  await small.waitForFunction(() => document.querySelector('#street-map').dataset.bearing === '175')
  await card.locator('img').evaluate((i) => i.decode())
  assert.match(await card.innerText(), /175.1° · 추정 화각 60.0°/)
  await shot(small, 'making-of/photo-jamwon-mobile')
  await photoSelect.focus()
  await small.keyboard.press('ArrowDown')
  assert.equal(await card.isVisible(), true)
  await photoSelect.selectOption('43683414')
  await small.getByRole('button', { name: '다음 사진' }).tap()
  assert.notEqual(await photoSelect.inputValue(), '43683414')
  for (const shot of shots) {
    await photoSelect.selectOption(shot.id)
    await card.locator('img').evaluate((i) => i.decode())
    assert.ok((await card.locator('img').getAttribute('src')).startsWith('data:image/webp;'))
    assert.ok((await small.locator('#camera-source').getAttribute('href')).endsWith('curid=' + shot.id))
    assert.equal(await small.locator('#camera-license').innerText(), shot.license)
  }
  await small.locator('#camera-close').tap()
  assert.equal(await card.isVisible(), false)
  console.log('PASS: offline camera gallery, EXIF direction, local WebP previews and attribution')
  await small.close()
  assert.deepEqual(errors, [])
  console.log('PASS: mobile viewport, touch, single-file offline launch and local requests only')
} finally {
  await browser.close()
  await server.close()
}
