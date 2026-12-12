// Renders docs/assets/social/preview.html to the 1280x640 GitHub social preview image.
// Run: npm run social-preview
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'docs/assets/social')
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--allow-file-access-from-files'] })
const page = await browser.newPage()
await page.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 })
await page.goto('file://' + path.join(dir, 'preview.html'), { waitUntil: 'networkidle0' })
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: path.join(dir, 'social-preview.png'), clip: { x: 0, y: 0, width: 1280, height: 640 } })
await browser.close()
console.log('wrote docs/assets/social/social-preview.png')
