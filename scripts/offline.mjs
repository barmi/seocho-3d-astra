// Inline the assets produced by Vite. The worker is bundled via ?worker&inline.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const read = (file) => readFileSync(join('dist', file), 'utf8')
const embed = (file, type) =>
  'data:' + type + ';base64,' + readFileSync(join('dist', file)).toString('base64')
const files = {}
for (const name of readdirSync('dist/data')) {
  if (name.endsWith('.gz') || name.endsWith('.webp')) {
    files[name] = embed('data/' + name, name.endsWith('.webp') ? 'image/webp' : 'application/octet-stream')
  }
}
const source = read('index.html')
const script = source.match(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/)
const style = source.match(/<link rel="stylesheet"[^>]+href="([^"]+\.css)"[^>]*>/)
if (!style || !script) throw new Error('Cannot locate Vite output')
const css = read(style[1]).replace(
  /url\((['"]?)(?:\.\/)?([^"')]+\.woff2)\1\)/g,
  (_, q, file) => 'url("' + embed(join('assets', file), 'font/woff2') + '")',
)
const js = read(script[1]).replace(/<\/script/gi, '<\\/script')
const html = source
  .replace(script[0], '')
  .replace(style[0], () => '<style>' + css + '</style>')
  .replaceAll('./mark.svg', embed('mark.svg', 'image/svg+xml'))
  .replace(
    '</body>',
    () =>
      '<script type="application/json" id="local-files">' +
      JSON.stringify(files) +
      '</script>\n' +
      '<script type="module">' +
      js +
      '</script>\n' +
      '<!--\n' +
      read('THIRD_PARTY.txt').replaceAll('--', '- -') +
      '\n-->\n</body>',
  )
mkdirSync('offline', { recursive: true })
writeFileSync('offline/seocho-3d.html', html)
console.log('offline/seocho-3d.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB')
