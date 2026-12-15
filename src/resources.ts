const embedded = document.getElementById('local-files')
const files: Record<string, string> = JSON.parse(embedded?.textContent || '{}')
embedded?.remove()
export function resource(name: string) {
  return files[name] ?? import.meta.env.BASE_URL + 'data/' + name
}

export async function unpack(name: string) {
  const response = await fetch(resource(name + '.gz'))
  if (!response.ok) throw new Error(name + ' 데이터를 읽을 수 없습니다.')
  const bytes = await response.arrayBuffer()
  const header = new Uint8Array(bytes)
  if (header[0] !== 0x1f || header[1] !== 0x8b) return bytes
  const raw = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(raw).arrayBuffer()
}
