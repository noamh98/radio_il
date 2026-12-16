// PWA gate: run after `npm run build`. Usage: node scripts/check-pwa.cjs
// 1. The service worker registers exactly one route (navigation). No runtime caching of anything else.
// 2. The manifest is installable: name, start_url, standalone, 192 and 512 icons that exist.
// 3. Offline, a reload still shows the app shell.
// 4. A stream request never goes through the service worker.
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const { chromium } = require('playwright')

const dist = path.join(__dirname, '..', 'dist')
const fail = (msg) => {
  console.error('check-pwa: FAIL —', msg)
  process.exitCode = 1
}

const sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8')
const routes = (sw.match(/registerRoute\(/g) || []).length
if (routes !== 1 || !sw.includes('NavigationRoute')) fail(`expected one NavigationRoute, found ${routes} routes`)

const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'))
for (const key of ['name', 'short_name', 'start_url']) if (!manifest[key]) fail(`manifest has no ${key}`)
if (manifest.display !== 'standalone') fail('manifest display is not standalone')
for (const size of ['192x192', '512x512']) {
  const icon = manifest.icons.find((i) => i.sizes === size)
  if (!icon || !fs.existsSync(path.join(dist, icon.src))) fail(`missing ${size} icon`)
}

;(async () => {
  const port = 4174
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: path.join(__dirname, '..'), detached: true })
  await new Promise((r) => setTimeout(r, 2500))
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ serviceWorkers: 'allow' })
    const swStreamRequests = []
    const pageStreamRequests = []
    context.on('request', (req) => {
      const host = new URL(req.url()).hostname
      if (host === 'localhost') return
      if (req.serviceWorker()) swStreamRequests.push(req.url())
      else pageStreamRequests.push(req.url())
    })
    await context.route((u) => u.hostname !== 'localhost', (r) => r.abort().catch(() => {}))
    const page = await context.newPage()
    const base = `http://localhost:${port}/`
    await page.goto(base)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload() // now the service worker controls the page
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller)
    if (!controlled) fail('service worker does not control the page')

    await page.getByRole('button', { name: "כאן ב' תאגיד השידור", exact: true }).click()
    await page.waitForTimeout(3000)
    if (pageStreamRequests.length === 0) fail('no stream request seen at all: the check proves nothing')
    if (swStreamRequests.length > 0) fail(`service worker handled stream requests: ${swStreamRequests.join(', ')}`)

    await context.setOffline(true)
    await page.reload()
    const title = await page.getByRole('heading', { level: 1 }).innerText()
    if (title !== 'רדיו ישראלי') fail(`offline reload shows "${title}"`)
    const offlineNotice = await page.getByText('אין חיבור לאינטרנט').count()
    if (offlineNotice !== 1) fail('offline notice is missing')
    console.log(`check-pwa: page stream requests ${pageStreamRequests.length}, through service worker ${swStreamRequests.length}`)
  } finally {
    await browser.close()
    process.kill(-server.pid) // the whole group: npx and the vite process under it
  }
  if (!process.exitCode) console.log('check-pwa: PASS')
})()
