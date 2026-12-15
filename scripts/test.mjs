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

const errors = []
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu'],
})
const server = await preview({ base: '/seocho-3d/', preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0]
const offline = pathToFileURL('offline/seocho-3d.html').href

async function openApp(where, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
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
  assert.equal(await page.locator('#world').evaluate((c) => !c.getContext('webgl2').isContextLost()), true)
  return page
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
    await shot(page, name)
    locations.add(await coords.innerText())
  }
  assert.equal(locations.size, 6)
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

  await context.grantPermissions(['geolocation'], site)
  const first = { latitude: 37.4979, longitude: 127.0276, accuracy: 9 }
  await context.setGeolocation(first)
  await locate.click()
  await dot.waitFor()
  await coords.filter({ hasText: '37.4979° N 127.0276° E' }).waitFor()
  assert.match(await locate.innerText(), /±9m/)
  assert.equal(await page.locator('#gps-mini').getAttribute('visibility'), 'visible')
  const box = await dot.boundingBox()
  assert.ok(Math.abs(box.x + box.width / 2 - 720) < 1 && Math.abs(box.y + box.height / 2 - 450) < 1)

  await context.setGeolocation({ latitude: 37.5021, longitude: 127.0156, accuracy: 16 })
  await coords.filter({ hasText: '37.5021° N 127.0156° E' }).waitFor()
  assert.match(await locate.innerText(), /±16m/)
  await locate.click()
  assert.equal(await dot.isVisible(), false)
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  await context.setGeolocation({ latitude: 35, longitude: 127, accuracy: 7 })
  await locate.click()
  await status.filter({ hasText: '지도 범위 밖' }).waitFor()
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  assert.match(await coords.innerText(), /37.5021/)
  await context.setGeolocation(first)
  await locate.click()
  await dot.waitFor()
  await button('강남역').click()
  assert.equal(await locate.getAttribute('aria-pressed'), 'false')
  assert.equal(await dot.isVisible(), false)
  console.log('PASS: permission denial, simulated movement, accuracy, bounds and stopping location sync')
  await page.close()
  console.log('PASS: WebGL, district data, six viewpoints, three lighting modes and camera input')
  const small = await openApp(offline, true)
  assert.ok(
    await small.locator('nav button').evaluateAll((items) =>
      items.every((b) => {
        const r = b.getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      }),
    ),
  )
  await small.getByRole('button', { name: '야경' }).tap()
  await small.getByRole('button', { name: '청계산' }).tap()
  await shot(small)
  await small.close()
  assert.deepEqual(errors, [])
  console.log('PASS: mobile viewport, touch, single-file offline launch and local requests only')
} finally {
  await browser.close()
  await server.close()
}
