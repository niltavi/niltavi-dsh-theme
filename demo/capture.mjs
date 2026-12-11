// Rebuilds the README screenshots from sample data.
//
// Everything runs in a throwaway DSH_HOME: a web profile with this theme
// installed, the trail-journal sample workspace, and a scripted mock model.
// Three sessions are created through the real UI, then each is captured in
// light and dark mode at 2x into docs/assets/screenshots/.
//
//   npm run screenshots
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const demo = dirname(fileURLToPath(import.meta.url))
const root = join(demo, '..')
const out = join(root, 'docs/assets/screenshots')
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const mockPort = Number(process.env.MOCK_PORT ?? 4599)
const sleep = ms => new Promise(r => setTimeout(r, ms))

// Real path: macOS temp dirs sit behind a symlink, and the app stores resolved paths.
const work = realpathSync(mkdtempSync(join(tmpdir(), 'niltavi-dsh-theme-')))
const home = join(work, 'home')
const workspace = join(work, 'trail-journal')
const blank = join(work, 'default-workspace')
const env = { ...process.env, DSH_HOME: home, DEMO_KEY: 'demo' }
const children = []

function cleanup() {
  for (const child of children) child.kill()
  rmSync(work, { recursive: true, force: true })
}
process.on('exit', cleanup)
process.on('SIGINT', () => process.exit(130))

// 1. Sample workspace and a profile with the theme and the mock model.
cpSync(join(demo, 'trail-journal'), workspace, { recursive: true })
mkdirSync(blank)
spawnSync('git', ['init', '-q'], { cwd: workspace })
spawnSync('dsh', ['shot', '--from-default-profile', 'web', '--dump-config'], { env, stdio: 'ignore' })
const added = spawnSync('dsh', ['plugin', '--profile', 'shot', 'add', root], { env, encoding: 'utf8' })
if (added.status !== 0) throw new Error(`dsh plugin add failed:\n${added.stderr}`)
writeFileSync(join(home, 'profiles/shot/cordis.patch.yml'), `
- id: ui-settings-account
  name: "@deepseek-ai/dsh-client-ui-settings-account"
  config: { version: 1, step: done, usage: detailed, developerTools: false, purpose: null, process: standard, completion: api-key }
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      demo:
        displayName: Demo
        apiKeyEnv: DEMO_KEY
        api: openai-completions
        baseURL: http://127.0.0.1:${mockPort}/v1
        models:
          - { id: demo, name: Demo model, contextWindow: 128000, maxTokens: 8000, input: [text] }
- id: agent-default-model
  config: { provider: demo, model: demo }
- id: locale
  name: "@deepseek-ai/dsh-client-locale"
  config: { preference: en }
`)
const now = new Date().toISOString()
mkdirSync(join(home, 'storages'), { recursive: true })
writeFileSync(join(home, 'storages/workspace.json'), JSON.stringify({
  unit: { name: 'workspace', version: 2 },
  global: { initialized: true, workspaceIds: ['ws-default', 'ws-trail'], archivedSessionIds: [], pinnedSessionIds: [], defaultWorkspaceId: 'ws-default' },
  tables: {
    workspaces: {
      'ws-default': { path: blank, title: 'default-workspace', sessionIds: [], createdAt: now, updatedAt: now },
      'ws-trail': { path: workspace, title: 'trail-journal', sessionIds: [], createdAt: now, updatedAt: now },
    },
  },
}, null, 2))

// 2. Mock model and the web server.
children.push(spawn(process.execPath, [join(demo, 'mock-model.mjs')], { env, stdio: 'ignore' }))
const server = spawn('dsh', ['shot', '--no-open', '--port', '0'], { env, cwd: workspace })
children.push(server)
const url = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dsh web did not print its URL')), 60000)
  const read = chunk => {
    const match = String(chunk).match(/http:\/\/\S+token=[\w-]+/)
    if (match) { clearTimeout(timer); resolve(match[0]) }
  }
  server.stdout.on('data', read)
  server.stderr.on('data', read)
})

// 3. Create the sessions, then capture them.
const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
const page = await browser.newPage()
process.on('uncaughtException', async error => {
  console.error(error.message)
  await page.screenshot({ path: join(tmpdir(), 'niltavi-dsh-theme-error.png') }).catch(() => {})
  console.error(`page at failure: ${join(tmpdir(), 'niltavi-dsh-theme-error.png')}`)
  process.exit(1)
})
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 })
await page.goto(url, { waitUntil: 'domcontentloaded' })
await sleep(5000)
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue')?.click())
await sleep(800)

for (const prompt of [
  'The RSS feed link looks wrong, can you check it?',
  "Summarize this fortnight's trail notes",
  'Add a reading time badge to each post',
]) {
  // A fresh home takes a while to settle; retry until the workspace draft opens.
  let box = null
  for (let attempt = 0; attempt < 15 && !box; attempt++) {
    await page.waitForSelector('button[aria-label="New session in trail-journal"]')
    await page.evaluate(() => document.querySelector('button[aria-label="New session in trail-journal"]').click())
    await sleep(1500)
    box = await page.$('[contenteditable="true"], textarea')
  }
  if (!box) throw new Error('the trail-journal draft never opened')
  await box.click()
  await page.keyboard.type(prompt)
  await page.keyboard.press('Enter')
  await sleep(8000)
}

async function open(title) {
  const handle = await page.waitForFunction(t => [...document.querySelectorAll('body *')]
    .find(el => el.childElementCount === 0 && el.textContent.trim() === t), {}, title)
  await handle.asElement().click()
  await sleep(1500)
  await page.evaluate(() => {
    document.activeElement?.blur()
    for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0) el.scrollTop = 0
  })
  await page.mouse.move(1270, 790)
  await sleep(600)
}

mkdirSync(out, { recursive: true })
for (const scheme of ['light', 'dark']) {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }])
  await sleep(800)
  await open('Reading time badge')
  await page.screenshot({ path: join(out, `session-${scheme}.png`) })
}
await browser.close()
console.log(`screenshots written to ${out}`)
process.exit(0)
