import automatic from './autoFronts.json'
import photos from './streetSample.json'
import { coordinates } from './location'

export function streetSample(boundary: number[], visit: (x: number, z: number) => void) {
  const svg = document.querySelector<SVGSVGElement>('#photo-map')!
  const select = document.querySelector<HTMLSelectElement>('#photo-list')!
  const source = document.querySelector<HTMLAnchorElement>('#photo-link')!
  const count = document.querySelector<HTMLElement>('#photo-count')!
  const credits = document.querySelector<HTMLElement>('#auto-credits')!
  for (const { id, author } of automatic.faces) {
    if (id.startsWith('wc')) continue
    const a = document.createElement('a')
    a.href = 'https://www.mapillary.com/app/?pKey=' + id
    a.textContent = '© ' + author
    credits.append(' ', a)
  }
  const mapped = new Set(automatic.faces.map((f) => f.id))
  const points: SVGCircleElement[] = []
  const sorted = Object.entries(photos).sort((a, b) => a[1][1] - b[1][1])
  count.textContent = String(sorted.length)
  const outline = []
  for (let i = 0; i < boundary.length; i += 2) outline.push(boundary[i] / 4 + ',' + boundary[i + 1] / 4)
  svg.querySelector('path')!.setAttribute('d', 'M' + outline.join('L') + 'Z')
  function pick(index: number) {
    select.selectedIndex = index
    for (const [i, p] of points.entries()) p.setAttribute('r', i === index ? '300' : '118')
    const node = points[index]
    svg.append(node)
    source.href = 'https://www.mapillary.com/app/?pKey=' + sorted[index][0]
  }
  for (const [id, [x, z]] of sorted) {
    const index = points.length
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    node.setAttribute('cx', String(x))
    node.setAttribute('cy', String(z))
    node.onclick = () => pick(index)
    svg.append(node)
    points.push(node)
    const label = mapped.has(id) ? ' · 외벽 자동 매핑' : ''
    select.add(new Option(String(index + 1).padStart(2, '0') + ' · ' + coordinates(x, z) + label, id))
  }
  select.onchange = () => pick(select.selectedIndex)
  document.querySelector<HTMLButtonElement>('#photo-visit')!.onclick = () => {
    const [, [x, z]] = sorted[select.selectedIndex]
    visit(x, z)
  }
  pick(0)
}
