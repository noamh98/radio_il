// PWA gate: run after `npm run build`. Usage: node scripts/check-pwa.cjs
// 1. The service worker registers exactly one route (navigation). No runtime caching of anything else.
// 2. The manifest is installable: name, start_url, standalone, 192 and 512 icons that exist.
// 3. Offline, a reload still shows the app shell.
// 4. A stream request never goes through the service worker.
// 5. Heebo is local: no request to a font host, a woff2 is precached, the CSP has no "fonts.".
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

const fontFiles = [...new Set(sw.match(/assets\/[^"']+\.woff2/g) || [])]
if (fontFiles.length === 0) fail('no woff2 in the precache list')
let fontBytes = 0
for (const f of fontFiles) {
  const file = path.join(dist, f)
  if (!fs.existsSync(file)) fail(`precached font missing from dist: ${f}`)
  else fontBytes += fs.statSync(file).size
}
console.log(`check-pwa: precached fonts ${fontFiles.length} file(s), ${fontBytes} bytes`)
const builtCsp = (fs.readFileSync(path.join(dist, 'index.html'), 'utf8').match(/Content-Security-Policy"[^>]*content="([^"]*)"/i) || [])[1]
if (!builtCsp) fail('built index.html has no CSP meta tag')
else if (builtCsp.includes('fonts.')) fail(`CSP still mentions a font host: ${builtCsp}`)

const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'))
for (const key of ['name', 'short_name', 'start_url']) if (!manifest[key]) fail(`manifest has no ${key}`)
if (manifest.display !== 'standalone') fail('manifest display is not standalone')
for (const size of ['192x192', '512x512']) {
  const icon = manifest.icons.find((i) => i.sizes === size)
  if (!icon || !fs.existsSync(path.join(dist, icon.src))) fail(`missing ${size} icon`)
}
// 2b. Exactly two shortcuts, each named, each url inside the manifest scope.
const shortcuts = manifest.shortcuts || []
if (shortcuts.length !== 2) fail(`expected 2 manifest shortcuts, found ${shortcuts.length}`)
const scopeUrl = new URL(manifest.scope || './', 'https://example.test/radio_il/manifest.webmanifest')
for (const s of shortcuts) {
  if (!s.name) fail('a shortcut has no name')
  const target = new URL(s.url || '', scopeUrl)
  if (!s.url || !target.href.startsWith(scopeUrl.href)) fail(`shortcut "${s.name}" url ${s.url} is outside the scope`)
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
    const fontHostRequests = []
    context.on('request', (req) => {
      const host = new URL(req.url()).hostname
      if (host === 'localhost') return
      if (host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com') {
        fontHostRequests.push(req.url())
        return
      }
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

    if (fontHostRequests.length > 0) fail(`request to a font host: ${fontHostRequests.join(', ')}`)

    await context.setOffline(true)
    await page.reload()
    const heeboOffline = await page.evaluate(async () => {
      await document.fonts.ready
      return document.fonts.check("16px 'Heebo Variable'", 'א')
    })
    if (!heeboOffline) fail('Heebo is not loaded offline')
    const title = await page.getByRole('heading', { level: 1 }).innerText()
    if (title !== 'רדיו ישראלי') fail(`offline reload shows "${title}"`)
    const offlineNotice = await page.getByText('אין חיבור לאינטרנט').count()
    if (offlineNotice !== 1) fail('offline notice is missing')
    await page.evaluate(() => {
      window.location.hash = '#/tvaudio'
    })
    await page.getByRole('heading', { level: 1, name: 'טלוויזיה כשמע' }).waitFor({ timeout: 5000 }).catch(() => {})
    const audioTitle = await page.getByRole('heading', { level: 1 }).innerText()
    if (audioTitle !== 'טלוויזיה כשמע') fail(`offline #/tvaudio shows "${audioTitle}"`)
    const audioNotice = await page.getByText('אין חיבור לאינטרנט').count()
    if (audioNotice !== 1) fail(`offline notice on #/tvaudio: ${audioNotice}`)
    console.log(`check-pwa: page stream requests ${pageStreamRequests.length}, through service worker ${swStreamRequests.length}`)
  } finally {
    await browser.close()
    try {
      process.kill(-server.pid) // the whole group: npx and the vite process under it
    } catch (error) {
      // The server already exited; do not hide the real error behind ESRCH.
      if (error.code !== 'ESRCH') throw error
    }
  }
  if (!process.exitCode) console.log('check-pwa: PASS')
})()
