// Bundle Vite's single-module output for opening directly from file://.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const assets = join(dist, 'assets')
const output = join(root, 'offline', '호른 운지법 배우기.html')
const text = file => readFileSync(file, 'utf8')

// Use the original notice on each run so re-packaging doesn't duplicate licenses.
const packages = join(root, 'node_modules')
const threeLicense = text(join(packages, 'three/LICENSE'))
const decoder = text(join(packages, 'three/examples/jsm/libs/meshopt_decoder.module.js'))
const meshoptCopyright = decoder.match(/^\/\/ (Copyright [^\r\n]+)/m)?.[1]
if (!meshoptCopyright) throw new Error('Missing meshoptimizer copyright notice')
const notices = [
  text(join(root, 'public/assets/LICENSES.txt')),
  'three.js\n' + threeLicense,
  'meshoptimizer · MIT License\n' + meshoptCopyright + '\n\n' +
    threeLicense.slice(threeLicense.indexOf('Permission is hereby granted')),
  'Lucide\n' + text(join(packages, 'lucide/LICENSE')),
  'Pretendard\n' + text(join(packages, 'pretendard/dist/LICENSE.txt')),
].map(s => s.trim()).join('\n\n----------------------------------------\n\n')
writeFileSync(join(assets, 'LICENSES.txt'), notices + '\n')

const types = {
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.webp': 'image/webp',
  '.txt': 'text/plain;charset=utf-8', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png',
}
function dataUrl(file) {
  const type = types[extname(file).toLowerCase()]
  if (!type) throw new Error('Unsupported offline asset: ' + file)
  return 'data:' + type + ';base64,' + readFileSync(file, 'base64')
}

const files = {}
for (const key of ['horn.glb', 'LICENSES.txt']) files[key] = dataUrl(join(assets, key))
for (const [dir, ext] of [['notes', '.wav'], ['poses', '.webp'], ['thumb', '.webp']]) {
  if (dir === 'thumb' && !readdirSync(assets).includes(dir)) continue
  const entries = readdirSync(join(assets, dir)).filter(name => name.endsWith(ext)).sort()
  if (!entries.length) throw new Error('No offline assets found in ' + dir)
  for (const name of entries) files[dir + '/' + name] = dataUrl(join(assets, dir, name))
}

// Stylesheet URLs resolve relative to the stylesheet, not index.html.
function localPath(base, url) {
  const path = decodeURIComponent(url.split(/[?#]/)[0])
  const file = resolve(path.startsWith('/') ? dist : base, path.replace(/^\//, ''))
  if (!file.startsWith(dist + sep)) throw new Error('Unexpected asset URL: ' + url)
  return file
}
function inlineCss(file) {
  return text(file).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, _, raw) => {
    const url = raw.trim()
    if (url.startsWith('data:') || url.startsWith('#')) return match
    return 'url("' + dataUrl(localPath(dirname(file), url)) + '")'
  })
}

let modules = 0
let styles = 0
const html = text(join(dist, 'index.html'))
  .replace(/<link\b[^>]*>/gi, tag => {
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]
    if (rel === 'modulepreload' || rel === 'preload') return ''
    if (rel !== 'stylesheet') return tag
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]
    styles++
    return '<style>\n' + inlineCss(localPath(dist, href)) + '\n</style>'
  })
  .replace(/<script\b([^>]*?)>\s*<\/script>/gi, (tag, attrs) => {
    const src = attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1]
    if (!src || !/\btype=["']module["']/i.test(attrs)) return tag
    modules++
    const js = text(localPath(dist, src)).replace(/<\/script/gi, '<\\/script')
    return '<script>window.__HORN_FILES__=' + JSON.stringify(files) + ';</script>\n' +
      '<script type="module">\n' + js + '\n</script>'
  })
if (modules !== 1 || styles === 0) {
  throw new Error('Expected one Vite module and at least one stylesheet in dist/index.html')
}
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, html)
console.log('Offline HTML:', output, '(' + (Buffer.byteLength(html) / 1e6).toFixed(2) + ' MB)')
