// Per-photo control points are in reference pixels, clockwise from the upper left.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

export const commons = 'https://upload.wikimedia.org/wikipedia/commons/'
export const osv =
  'https://huggingface.co/datasets/osv5m/osv5m/resolve/cff33609b56b54d8743b7ee7a416eb8433e9a681/images/train/'

async function original({ name, url, sha, range }) {
  const path = '.cache/' + name + '.jpg'
  if (!existsSync(path)) {
    const headers = { 'User-Agent': 'Seocho3D/1.0 (https://github.com/barmi/seocho-3d-astra)' }
    if (range) headers.Range = 'bytes=' + range[0] + '-' + (range[0] + range[1] - 1)
    const res = await fetch(url, { headers })
    if (res.status !== (range ? 206 : 200)) {
      await res.body?.cancel()
      throw Error('Download failed: ' + name + ' HTTP ' + res.status)
    }
    const bytes = Buffer.from(await res.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== sha) throw Error('Source changed: ' + name)
    writeFileSync(path, bytes)
  }
  const data = readFileSync(path)
  if (createHash('sha256').update(data).digest('hex') !== sha) throw Error('Invalid photo cache: ' + path)
  return 'data:image/jpeg;base64,' + data.toString('base64')
}

export async function bake(name, panels) {
  mkdirSync('.cache', { recursive: true })
  const grid = Math.ceil(Math.sqrt(panels.length))
  if (grid < 1 || grid > 8) throw Error('Expected between 1 and 64 panels')
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  try {
    const page = await browser.newPage()
    await page.evaluate((grid) => {
      const out = document.createElement('canvas')
      out.width = out.height = 512 * grid
      document.body.append(out)
    }, grid)
    for (const [index, panel] of panels.entries()) {
      const image = await original(panel)
      await page.evaluate(
        async ({ image, index, points, reference, grid, gain }) => {
          const source = new Image()
          source.src = image
          await source.decode()
          const canvas = document.createElement('canvas')
          canvas.width = source.width
          canvas.height = source.height
          const ctx = canvas.getContext('2d')
          ctx.drawImage(source, 0, 0)
          const raw = ctx.getImageData(0, 0, source.width, source.height).data
          const out = document.querySelector('canvas').getContext('2d')
          const atlas = out.createImageData(512, 512)
          const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = points.map(([x, y]) => [
            (x * source.width) / reference[0],
            (y * source.height) / reference[1],
          ])
          const ex = ax - bx + cx - dx,
            ey = ay - by + cy - dy
          const det = (bx - cx) * (dy - cy) - (dx - cx) * (by - cy)
          if (Math.abs(det) < 1) throw Error('Degenerate control points')
          const g = (ex * (dy - cy) - ey * (dx - cx)) / det,
            h = ((bx - cx) * ey - (by - cy) * ex) / det
          for (let y = 0; y < 512; y++)
            for (let x = 0; x < 512; x++) {
              const u = (x + 0.5) / 512,
                v = (y + 0.5) / 512,
                w = g * u + h * v + 1
              const s = (ax + ((1 + g) * bx - ax) * u + ((1 + h) * dx - ax) * v) / w
              const t = (ay + ((1 + g) * by - ay) * u + ((1 + h) * dy - ay) * v) / w
              if (!(s >= 0 && s < source.width - 1 && t >= 0 && t < source.height - 1))
                throw Error('Panel out of bounds')
              const i = Math.floor(s),
                j = Math.floor(t),
                a = s - i,
                b = t - j
              const stride = source.width * 4,
                dst = (x + y * 512) * 4
              for (let k = 0; k < 3; k++) {
                const p = i * 4 + j * stride + k
                atlas.data[dst + k] =
                  (1 - b) * ((1 - a) * raw[p] + a * raw[p + 4]) +
                  b * ((1 - a) * raw[p + stride] + a * raw[p + stride + 4])
              }
              atlas.data[dst + 3] = 255
            }
          if (gain !== 1)
            for (let p = 0; p < atlas.data.length; p += 4) {
              for (let c = 0; c < 3; c++) atlas.data[p + c] *= gain
            }
          out.putImageData(atlas, (index % grid) * 512, Math.floor(index / grid) * 512)
        },
        { image, index, points: panel.points, reference: panel.reference, grid, gain: panel.gain ?? 1 },
      )
    }
    const encoded = await page.evaluate(
      () => document.querySelector('canvas').toDataURL('image/webp', 0.91).split(',')[1],
    )
    writeFileSync('public/data/' + name + '.webp', Buffer.from(encoded, 'base64'))
  } finally {
    await browser.close()
  }
}
