// Builds the app icon master and every favicon file from the traced symbol.
// Follows the Niltavi UI favicon spec (skills/niltavi-ui/references/favicon.md).
// The symbol was traced from docs/assets/icon/source/print.png. Run: npm run icons
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'docs/assets/icon')
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const CANVAS = 1024
const GLYPH_BOX = 576 // largest square inside the 40% safe circle
const SMALL_GLYPH_BOX = { 16: 12, 32: 22, 48: 32 }
const RADIUS = 0.225
const CORNER_SPAN = 1.528

const PAPER = '#F5F1E6' // --color-paper
const INK = '#283E38' // --color-ink
const NIGHT = '#0B1224' // --color-throat-975
const GOLD = '#E6BD41' // --color-gold-300
const NILTAVA = '#3A5CF4' // --color-niltava-600

// Bird outline traced with potrace from the print (1254 px, disc centre 624,627, radius 340.5),
// mapped onto a unit disc: radius 1, centre 0.
const BIRD_D = 'M7020 8305 c-261 -68 -496 -245 -658 -498 -32 -48 -85 -132 -120 -185 -35 -53 -84 -133 -110 -176 -69 -116 -128 -172 -272 -256 -379 -222 -677 -461 -933 -748 -134 -151 -277 -323 -338 -408 -165 -229 -254 -335 -464 -553 -183 -189 -225 -244 -225 -294 0 -102 141 -117 618 -65 91 10 105 10 119 -5 30 -30 40 -17 -386 -475 -261 -281 -312 -348 -318 -419 -5 -44 -2 -52 25 -79 40 -41 81 -51 273 -69 368 -34 419 -18 611 183 257 269 556 558 612 591 73 44 135 49 289 28 504 -72 850 -29 1212 152 509 255 855 710 1005 1324 39 159 52 283 55 532 2 195 4 216 29 298 64 212 164 306 469 438 256 112 178 187 -253 244 -154 21 -141 14 -265 135 -109 105 -212 183 -310 232 -187 95 -462 125 -665 73z'
const BIRD_T = (() => {
  const [cx, cy, r, h] = [624, 627, 340.5, 1254]
  const n = (v) => +v.toFixed(6)
  return `matrix(${n(0.1 / r)} 0 0 ${n(-0.1 / r)} ${n(-cx / r)} ${n((h - cy) / r)})`
})()
const bird = (fill) => `<path transform="${BIRD_T}" fill="${fill}" d="${BIRD_D}"/>`

const DISC = 'M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0Z'
const DISC_LEFT = 'M0 -1A1 1 0 0 0 0 1Z'

// A disc split into a gold day half and a niltava night half, with a bird
// that is ink over the day half and paper over the night half.
const symbol = (id) => [
  `<defs><clipPath id="${id}-day"><rect x="-2" y="-2" width="2" height="4"/></clipPath></defs>`,
  `<g id="${id}-disc"><path fill="${NILTAVA}" d="${DISC}"/><path fill="${GOLD}" d="${DISC_LEFT}"/></g>`,
  `<g id="${id}-bird">${bird(PAPER)}<g clip-path="url(#${id}-day)">${bird(INK)}</g></g>`,
].join('')

const place = (size, box) => `translate(${size / 2} ${size / 2}) scale(${box / 2})`

function tileOutline(side, steps = 24) {
  const r = RADIUS * side
  const span = CORNER_SPAN * r
  const depth = (Math.SQRT2 - 1) * r / Math.SQRT2
  const n = Math.log(0.5) / Math.log(1 - depth / span)
  const lo = span
  const hi = side - span
  const points = []
  ;[[hi, lo], [hi, hi], [lo, hi], [lo, lo]].forEach(([cx, cy], i) => {
    for (let step = 0; step <= steps; step++) {
      const a = Math.PI / 2 * (i - 1 + step / steps)
      const c = Math.cos(a)
      const s = Math.sin(a)
      points.push([cx + span * Math.sign(c) * Math.abs(c) ** (2 / n), cy + span * Math.sign(s) * Math.abs(s) ** (2 / n)])
    }
  })
  return 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + 'Z'
}

const svg = (size, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">\n  <title>${title}</title>\n${body}\n</svg>\n`

// tile: rounded square, transparent corners. full: opaque square. mono: symbol only, one colour.
function render(kind, size, { dark = false } = {}) {
  const box = SMALL_GLYPH_BOX[size] ?? GLYPH_BOX * size / CANVAS
  const at = place(size, box)
  if (kind === 'mono') {
    return svg(size, [
      `  <defs><mask id="knockout"><path fill="#fff" transform="${at}" d="${DISC}"/><g transform="${at}">${bird('#000')}</g></mask></defs>`,
      `  <rect width="${size}" height="${size}" fill="#000" mask="url(#knockout)"/>`,
    ].join('\n'), 'niltavi-dsh-theme')
  }
  const bg = dark ? NIGHT : PAPER
  const back = kind === 'tile'
    ? `  <path fill="${bg}" transform="scale(${size / CANVAS})" d="${tileOutline(CANVAS)}"/>`
    : `  <rect width="${size}" height="${size}" fill="${bg}"/>`
  return svg(size, `${back}\n  <g transform="${at}">${symbol('s')}</g>`, 'niltavi-dsh-theme')
}

fs.mkdirSync(out, { recursive: true })
const write = (name, data) => fs.writeFileSync(path.join(out, name), data)

// Master layers.
write('background.svg', svg(CANVAS, `  <rect width="${CANVAS}" height="${CANVAS}" fill="${PAPER}"/>`, 'niltavi-dsh-theme icon background'))
write('foreground.svg', svg(CANVAS, `  <g transform="${place(CANVAS, GLYPH_BOX)}">${symbol('fg')}</g>`, 'niltavi-dsh-theme icon foreground'))

// Plugin Manager icon: 36 x 36, symbol only on a transparent canvas, no <style>.
// DSH draws the tile behind it.
fs.writeFileSync(path.join(root, 'icon.svg'), svg(36, `  <g transform="${place(36, 24)}">${symbol('niltavi-dsh-theme')}</g>`, 'niltavi-dsh-theme'))

// favicon.svg: light tile, dark tile through a media query.
write('favicon.svg', svg(CANVAS, [
  `  <style>.bg { fill: ${PAPER}; } @media (prefers-color-scheme: dark) { .bg { fill: ${NIGHT}; } }</style>`,
  `  <path class="bg" d="${tileOutline(CANVAS)}"/>`,
  `  <g transform="${place(CANVAS, GLYPH_BOX)}">${symbol('fav')}</g>`,
].join('\n'), 'niltavi-dsh-theme'))

write('site.webmanifest', JSON.stringify({
  name: 'niltavi-dsh-theme',
  short_name: 'niltavi-dsh',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: 'icon-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
  ],
  theme_color: PAPER,
  background_color: PAPER,
  display: 'standalone',
}, null, 2) + '\n')

// Rasters, rendered from the same SVG in Chrome. icon-1024 and icon-dark-1024 are
// opaque full-bleed squares for avatars and project pages.
const rasters = [
  ['apple-touch-icon.png', render('full', 180), 180, true],
  ['icon-192.png', render('tile', 192), 192],
  ['icon-512.png', render('tile', 512), 512],
  ['icon-maskable-512.png', render('full', 512), 512, true],
  ['icon-monochrome-512.png', render('mono', 512), 512],
  ['icon-1024.png', render('full', 1024), 1024, true],
  ['icon-dark-1024.png', render('full', 1024, { dark: true }), 1024, true],
]
const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
const page = await browser.newPage()
async function shoot(markup, size, opaque) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 })
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`)
  return page.screenshot({ omitBackground: !opaque, clip: { x: 0, y: 0, width: size, height: size } })
}
for (const [name, markup, size, opaque] of rasters) write(name, await shoot(markup, size, opaque))
const entries = []
for (const size of [16, 32, 48]) entries.push([size, await shoot(render('tile', size), size, false)])
await browser.close()

// favicon.ico with PNG-encoded 16, 32 and 48 px entries.
const header = Buffer.alloc(6 + 16 * entries.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(entries.length, 4)
let offset = header.length
entries.forEach(([size, png], i) => {
  const at = 6 + 16 * i
  header.writeUInt8(size, at)
  header.writeUInt8(size, at + 1)
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(png.length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += png.length
})
write('favicon.ico', Buffer.concat([header, ...entries.map(([, png]) => png)]))
console.log('icons written to', path.relative(root, out))
