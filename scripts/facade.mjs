// Bake two facade texture panels with a projective UV transform. See DATA.md for license.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const name = '.cache/samsung-headquarters.jpg'
const url = 'https://upload.wikimedia.org/wikipedia/commons/e/e2/Samsung_headquarters.jpg'
mkdirSync('.cache', { recursive: true })
if (!existsSync(name)) {
  const res = await fetch(url)
  if (!res.ok) throw Error('Photo HTTP ' + res.status)
  writeFileSync(name, Buffer.from(await res.arrayBuffer()))
}
const original = readFileSync(name)
if (
  createHash('sha256').update(original).digest('hex') !==
  'bc8e8ef48b6ac61b684103d71e5d49256ffbbc6e8096b108dbd262175007ce13'
)
  throw Error('Check the license and panel coordinates for the new source photograph')
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  const encoded = await page.evaluate(
    async (data) => {
      const image = new Image()
      image.src = data
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const raw = ctx.getImageData(0, 0, image.width, image.height).data
      canvas.width = 1024
      canvas.height = 512
      const atlas = ctx.createImageData(1024, 512)
      // Solve the homography from a unit square to each of the two visible curtain walls.
      function panel(offset, [ax, ay], [bx, by], [cx, cy], [dx, dy]) {
        const ex = ax - bx + cx - dx,
          ey = ay - by + cy - dy
        const det = (bx - cx) * (dy - cy) - (dx - cx) * (by - cy)
        const g = (ex * (dy - cy) - ey * (dx - cx)) / det,
          h = ((bx - cx) * ey - (by - cy) * ex) / det
        for (let y = 0; y < 512; y++)
          for (let x = 0; x < 512; x++) {
            const u = (x + 0.5) / 512,
              v = (y + 0.5) / 512,
              w = g * u + h * v + 1
            const s = (ax + ((1 + g) * bx - ax) * u + ((1 + h) * dx - ax) * v) / w
            const t = (ay + ((1 + g) * by - ay) * u + ((1 + h) * dy - ay) * v) / w
            const i = Math.floor(s),
              j = Math.floor(t),
              a = s - i,
              b = t - j
            const src = (i + j * image.width) * 4,
              stride = image.width * 4
            const dst = (x + offset + y * 1024) * 4
            for (let k = 0; k < 3; k++) {
              const p = src + k
              atlas.data[dst + k] =
                (1 - b) * ((1 - a) * raw[p] + a * raw[p + 4]) +
                b * ((1 - a) * raw[p + stride] + a * raw[p + stride + 4])
            }
            atlas.data[dst + 3] = 255
          }
      }
      panel(0, [1008, 686], [1367, 251], [1362, 670], [1002, 1031])
      panel(512, [2312, 1461], [2590, 1334], [2583, 1720], [2311, 1813])
      ctx.putImageData(atlas, 0, 0)
      return canvas.toDataURL('image/webp', 0.94).split(',')[1]
    },
    'data:image/jpeg;base64,' + original.toString('base64'),
  )
  writeFileSync('public/data/seocho-glass.webp', Buffer.from(encoded, 'base64'))
} finally {
  await browser.close()
}
