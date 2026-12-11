// Builds lib/tokens.json and lib/client.js from two snapshots:
//   vendor/dsh-styles/*.css     DeepSeek Harness token stylesheets (dsh-client-ui-theme/src/styles)
//   vendor/niltavi-palette.css  Niltavi UI primitives (src/theme/palette.css)
// Every --dsw-* alias declared on body keeps its expression; colour literals and
// --dsw-static-* references inside it are remapped onto the Niltavi palette,
// per colour scheme. Neutrals follow lightness (paper↔ink in light, throat in
// dark); chromatic colours move to the Niltavi family nearest in hue.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

// ---------- colour maths (sRGB <-> OKLab) ----------
const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function rgbToLab([r, g, b]) {
  const [R, G, B] = [r, g, b].map(v => toLin(v / 255))
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
function labToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const B = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  return [R, G, B].map(v => Math.round(Math.min(1, Math.max(0, toGam(v))) * 255))
}
const hexToRgb = h => {
  h = h.replace('#', '')
  if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('')
  const n = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
  return { rgb: n, a }
}
const lerp = (x, y, t) => x + (y - x) * t
const lerpLab = (p, q, t) => p.map((v, i) => lerp(v, q[i], t))
const chroma = ([, a, b]) => Math.hypot(a, b)
const hue = ([, a, b]) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
const hueDist = (x, y) => Math.min(Math.abs(x - y), 360 - Math.abs(x - y))

// ---------- Niltavi palette ----------
const paletteCss = readFileSync(join(root, 'vendor/niltavi-palette.css'), 'utf8')
const prim = {}
for (const m of paletteCss.matchAll(/--color-([a-z]+)(?:-(\d+))?:[^;]*;\s*\/\*\s*(#[0-9A-Fa-f]{6})/g)) {
  const [, fam, step, hex] = m
  if (step === undefined) prim[fam] = rgbToLab(hexToRgb(hex).rgb)
  else (prim[fam] ??= {})[step] = rgbToLab(hexToRgb(hex).rgb)
}
const ramp = fam => Object.entries(prim[fam]).map(([s, lab]) => ({ s: +s, lab })).sort((x, y) => y.lab[0] - x.lab[0])
const PAPER = prim.paper
const INK = prim.ink
const WHITE = rgbToLab([255, 255, 255])
const SURFACE = lerpLab(PAPER, WHITE, 0.15) // Niltavi light `surface`
const HUE_FAMILIES = ['niltava', 'glossy', 'violet', 'berry', 'rufous', 'gold', 'leaf'].map(f => {
  const r = ramp(f)
  const mid = r.find(x => x.s === 500).lab
  return { f, r, h: hue(mid) }
})

// Pick the colour at lightness L along a ramp sorted light → dark.
function alongRamp(r, L) {
  if (L >= r[0].lab[0]) return [L, r[0].lab[1], r[0].lab[2]]
  const last = r[r.length - 1].lab
  if (L <= last[0]) {
    const k = last[0] > 0 ? L / last[0] : 0
    return [L, last[1] * k, last[2] * k]
  }
  for (let i = 0; i < r.length - 1; i++) {
    const [p, q] = [r[i].lab, r[i + 1].lab]
    if (L <= p[0] && L >= q[0]) return lerpLab(p, q, (p[0] - L) / (p[0] - q[0]))
  }
}

// Light neutrals: paper/ink tint by lightness; DeepSeek's pure-white canvas lands on Niltavi surface.
function neutralLight(L) {
  const top = SURFACE[0]
  // Nothing darker than ink: DeepSeek's near-black text and black alpha layers become ink.
  const Ld = L > 0.85 ? lerp(0.85, top, (L - 0.85) / 0.15) : Math.max(L, INK[0])
  const t = Math.min(1, Math.max(0, (PAPER[0] - Ld) / (PAPER[0] - INK[0])))
  const ab = Ld > PAPER[0] ? [SURFACE[1], SURFACE[2]] : [lerp(PAPER[1], INK[1], t), lerp(PAPER[2], INK[2], t)]
  return [Ld, ...ab]
}
// Dark neutrals: Niltavi throat ramp, the lightest end resolving to paper (Niltavi dark foreground).
const THROAT = ramp('throat')
function neutralDark(L) {
  const t50 = THROAT[0].lab[0]
  if (L > t50) return lerpLab(THROAT[0].lab, PAPER, Math.min(1, (L - t50) / (1 - t50)))
  return alongRamp(THROAT, L)
}

function remapRgb(rgb, mode) {
  const lab = rgbToLab(rgb)
  let out
  if (chroma(lab) < 0.045) out = mode === 'light' ? neutralLight(lab[0]) : neutralDark(lab[0])
  else {
    const h = hue(lab)
    const fam = HUE_FAMILIES.reduce((best, f) => (hueDist(f.h, h) < hueDist(best.h, h) ? f : best))
    out = alongRamp(fam.r, lab[0])
  }
  return labToRgb(out)
}
const fmt = (rgb, a) => (a >= 1 ? `rgb(${rgb.join(' ')})` : `rgb(${rgb.join(' ')} / ${+a.toFixed(3)})`)

// ---------- DeepSeek token stylesheets ----------
const blocks = [] // { selector, decls: Map }
const stylesDir = join(root, 'vendor/dsh-styles')
for (const file of readdirSync(stylesDir).filter(f => f.endsWith('.css')).sort()) {
  const css = readFileSync(join(stylesDir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ')
    const decls = new Map()
    for (const d of m[2].matchAll(/(--dsw-[\w-]+)\s*:\s*([^;]+);/g)) decls.set(d[1], d[2].trim())
    if (decls.size) blocks.push({ file, selector, decls })
  }
}
const SCOPES = {
  light: 'body',
  dark: 'body[data-ds-dark-theme]',
  darwinLight: "html[data-platform='darwin'] body",
  darwinDark: "html[data-platform='darwin'] body[data-ds-dark-theme]",
}
const collect = sel => {
  const out = new Map()
  for (const b of blocks) if (b.selector === sel) for (const [k, v] of b.decls) out.set(k, v)
  return out
}
const decl = Object.fromEntries(Object.entries(SCOPES).map(([k, s]) => [k, collect(s)]))
const statics = { light: new Map(), dark: new Map() }
for (const [k, v] of decl.light) if (k.startsWith('--dsw-static-')) statics.light.set(k, v)
for (const [k, v] of decl.dark) if (k.startsWith('--dsw-static-')) statics.dark.set(k, v)

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/g
function remapLiterals(expr, mode) {
  return expr.replace(COLOR_RE, (m, r, g, b, a) => {
    if (m.startsWith('#')) {
      const { rgb, a: alpha } = hexToRgb(m)
      return fmt(remapRgb(rgb, mode), alpha)
    }
    const alpha = a === undefined ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a)
    return fmt(remapRgb([+r, +g, +b], mode), alpha)
  })
}
function transform(expr, mode) {
  const table = statics[mode].size ? statics[mode] : statics.light
  // Literals first, then splice in remapped statics, so no colour is remapped twice.
  return remapLiterals(expr, mode).replace(/var\((--dsw-static-[\w-]+)\)/g, (m, name) => {
    const v = table.get(name) ?? statics.light.get(name)
    return v === undefined ? m : remapLiterals(v, mode)
  })
}

function layer(lightDecls, darkDecls) {
  const names = new Set([...lightDecls.keys(), ...darkDecls.keys()])
  const out = {}
  for (const name of [...names].sort()) {
    if (name.startsWith('--dsw-static-')) continue
    const lightExpr = lightDecls.get(name) ?? darkDecls.get(name)
    const darkExpr = darkDecls.get(name) ?? lightExpr
    const light = transform(lightExpr, 'light')
    const dark = transform(darkExpr, 'dark')
    if (light === lightExpr && dark === darkExpr) continue // no colour inside: leave to DeepSeek
    out[name] = { light, dark }
  }
  return out
}

const base = layer(decl.light, decl.dark)
// macOS blocks redeclare a few tokens; inline overrides would otherwise flatten them.
const darwinNames = new Set([...decl.darwinLight.keys(), ...decl.darwinDark.keys()])
const darwin = layer(
  new Map([...darwinNames].map(n => [n, decl.darwinLight.get(n) ?? decl.light.get(n)]).filter(([, v]) => v)),
  new Map([...darwinNames].map(n => [n, decl.darwinDark.get(n) ?? decl.dark.get(n) ?? decl.darwinLight.get(n) ?? decl.light.get(n)]).filter(([, v]) => v)),
)

// ---------- Niltavi semantic pins (exact tokens instead of the generic remap) ----------
const hex = lab => `rgb(${labToRgb(lab).join(' ')})`
const N = f => s => hex(prim[f][s])
const niltava = N('niltava')
const pins = {
  '--dsw-focus-ring-color': { light: niltava(500), dark: niltava(400) },
  '--dsw-alias-state-business-primary': { light: niltava(600), dark: niltava(400) },
  '--dsw-alias-bg-base': { light: hex(PAPER), dark: hex(THROAT.find(x => x.s === 975).lab) },
}
Object.assign(base, pins)

// macOS sidebar: solid paper/throat column instead of vibrancy glass. The tint
// becomes the opaque sidebar fill (covering the native blur), the washes go
// clear, and glass controls fall back to the regular floating-button fills.
const both = v => ({ light: v, dark: v })
Object.assign(darwin, {
  '--dsw-specific-sidebar-tint': both('var(--dsw-specific-sidebar-fill)'),
  '--dsw-specific-sidebar-wash-top': both('transparent'),
  '--dsw-specific-sidebar-wash-top-clear': both('transparent'),
  '--dsw-specific-sidebar-wash-bottom': both('transparent'),
  '--dsw-specific-sidebar-wash-bottom-clear': both('transparent'),
  '--dsw-specific-sidebar-glass-fill': both('var(--dsw-alias-button-floating-fill)'),
  '--dsw-specific-sidebar-glass-hover': both('var(--dsw-alias-button-floating-hover)'),
  '--dsw-specific-sidebar-glass-collapsed-fill': both('transparent'),
  '--dsw-specific-sidebar-glass-collapsed-hover': both('var(--dsw-alias-interactive-bg-hover)'),
})

const tokens = { base, darwin }
mkdirSync(join(root, 'lib'), { recursive: true })
writeFileSync(join(root, 'lib/tokens.json'), JSON.stringify(tokens, null, 2) + '\n')

const client = `/* Generated by scripts/generate.mjs. Edit the script, not this file. */
window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:require=>{var module={exports:{}};var exports=module.exports;Object.defineProperty(exports,Symbol.toStringTag,{value:\`Module\`});
const TOKENS=${JSON.stringify(tokens)};
const inject=[\`theme\`];
function apply(ctx){const darwin=document.documentElement.dataset.platform===\`darwin\`;const layer=darwin?Object.assign({},TOKENS.base,TOKENS.darwin):TOKENS.base;ctx.effect(()=>ctx.theme.overrideTokens(\`niltavi\`,layer),\`niltavi-dsh-theme: token layer\`)}
exports.name=${JSON.stringify(pkg.name)};exports.inject=inject;exports.apply=apply;return module.exports}});
`
writeFileSync(join(root, 'lib/client.js'), client)
console.log(`base ${Object.keys(base).length} tokens, darwin ${Object.keys(darwin).length} tokens → lib/client.js`)
