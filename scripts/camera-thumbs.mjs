// WebP previews use the same EXIF orientation as the displayed Commons dimensions.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  for (const id of process.argv.slice(2)) {
    if (!/^\d+$/.test(id)) throw Error('Invalid Commons ID')
    const bytes = readFileSync('.cache/cameras/' + id + '.jpg')
    const webp = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = 'data:image/jpeg;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 560 / Math.max(img.width, img.height))
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const c = canvas.getContext('2d')
      c.imageSmoothingQuality = 'high'
      c.drawImage(img, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/webp', 0.85).split(',')[1]
    }, bytes.toString('base64'))
    writeFileSync('public/data/street-' + id + '.webp', Buffer.from(webp, 'base64'))
  }
} finally {
  await browser.close()
}
