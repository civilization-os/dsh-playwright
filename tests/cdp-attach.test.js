import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { validateSettings, defaults, discoverBrowsers } from '../src/settings.js'
import { BrowserManager, probeCdpHttp } from '../src/browser.js'
import { createWebHandler } from '../src/web.js'

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(err => (err ? reject(err) : resolve(port)))
    })
    server.on('error', reject)
  })
}

async function waitForCdp(endpoint, timeoutMs = 8000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${endpoint}/json/version`)
      if (res.ok) return await res.json()
    } catch {}
    await new Promise(r => setTimeout(r, 150))
  }
  throw new Error(`Timed out waiting for CDP endpoint ${endpoint}`)
}

test('validateSettings validates connectionMode and cdpEndpoint safely', () => {
  const ok = validateSettings({ ...defaults, connectionMode: 'cdp', cdpEndpoint: 'http://127.0.0.1:9222' })
  assert.equal(ok.connectionMode, 'cdp')
  assert.equal(ok.cdpEndpoint, 'http://127.0.0.1:9222')

  const okWs = validateSettings({ ...defaults, connectionMode: 'cdp', cdpEndpoint: 'ws://127.0.0.1:9222/devtools/browser/abc' })
  assert.equal(okWs.cdpEndpoint, 'ws://127.0.0.1:9222/devtools/browser/abc')

  assert.throws(() => validateSettings({ ...defaults, connectionMode: 'ssh' }), /connectionMode/)
  assert.throws(() => validateSettings({ ...defaults, connectionMode: 'cdp', cdpEndpoint: 'http://user:pass@127.0.0.1:9222' }), /credentials/)
  assert.throws(() => validateSettings({ ...defaults, connectionMode: 'cdp', cdpEndpoint: 'file:///etc/passwd' }), /http\(s\) or ws\(s\)/)
})

test('CDP attach connects to a running browser and dispose never kills it', { timeout: 25000 }, async t => {
  const browsers = await discoverBrowsers()
  const target = browsers.find(b => b.id === 'chrome') ?? browsers[0]
  if (!target) return t.skip('no local Chrome or Edge installed')

  const port = await findFreePort()
  const userDataDir = await mkdtemp(join(tmpdir(), 'dsh-cdp-ext-'))
  const proc = spawn(target.path, [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: 'ignore' })

  t.after(async () => {
    try { proc.kill() } catch {}
    await new Promise(r => setTimeout(r, 200))
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {})
  })

  const endpoint = `http://127.0.0.1:${port}`
  await waitForCdp(endpoint)

  const settings = {
    read: async () => ({
      ...defaults,
      connectionMode: 'cdp',
      cdpEndpoint: endpoint,
      timeoutMs: 10000,
    }),
  }

  const manager = new BrowserManager(settings, userDataDir)
  // 1. status probe checks real CDP endpoint
  const probed = await manager.status(true)
  assert.equal(probed.connectionMode, 'cdp')
  assert.equal(probed.selected, 'cdp')
  assert.equal(probed.launch, 'available')

  // 2. Attach and operate on page
  const page = await manager.page()
  const pageId = manager.track(page)
  await page.setContent('<button onclick="this.textContent=\'Attached OK\'">Click</button>')
  const snap = await manager.snapshot({ pageId, mode: 'aria' })
  const ref = snap.aria.match(/button "Click" \[ref=([^\]]+)\]/)?.[1]
  assert.ok(ref, `Expected button ref in aria snapshot:\n${snap.aria}`)
  const acted = await manager.act({ pageId, ref, action: 'click' })
  assert.equal(acted.ok, true)
  assert.ok(acted.delta?.added?.some(l => l.includes('Attached OK')))

  // 3. status reports live attachment
  const liveStatus = await manager.status(false)
  assert.equal(liveStatus.cdpConnected, true)

  // 4. launchDebugBrowser detects already-running CDP port and rejects invalid port
  const reused = await manager.launchDebugBrowser(port)
  assert.equal(reused.alreadyRunning, true)
  assert.equal(reused.endpoint, endpoint)
  await assert.rejects(() => manager.launchDebugBrowser(80), /between 1024 and 65535/)

  // 5. dispose disconnects CDP WITHOUT closing external browser process
  await manager.dispose()
  assert.equal(proc.exitCode, null, 'External browser process must stay alive after dispose()')
  const stillAlive = await fetch(`${endpoint}/json/version`)
  assert.equal(stillAlive.ok, true, 'External browser CDP endpoint must still respond after dispose()')
})

test('status(true) surfaces probeError on unreachable CDP endpoint and launch-cdp preserves available status', async () => {
  const closedPort = await findFreePort()
  const badEndpoint = `http://127.0.0.1:${closedPort}`

  const direct = await probeCdpHttp(badEndpoint, 500)
  assert.equal(direct.ok, false)
  assert.ok(direct.error, 'probeCdpHttp should return diagnostic error text')

  const settingsData = { ...defaults, connectionMode: 'cdp', cdpEndpoint: badEndpoint, timeoutMs: 3000 }
  const settings = {
    read: async () => settingsData,
    write: async next => { Object.assign(settingsData, next) },
  }
  const manager = new BrowserManager(settings, '')
  const failedStatus = await manager.status(true)
  assert.equal(failedStatus.launch, 'failed')
  assert.ok(failedStatus.probeError, 'status(true) should surface probeError instead of swallowing it')

  // Verify launch-cdp RPC does not re-probe with a flaky short connectOverCDP after launch succeeds
  let probeCalled = false
  const fakeBrowser = {
    lastProbe: undefined,
    launchDebugBrowser: async port => ({ endpoint: `http://127.0.0.1:${port}`, port, alreadyRunning: false, browser: 'Chrome' }),
    dispose: async () => {},
    status: async probe => {
      if (probe) probeCalled = true
      return {
        configured: settingsData,
        browsers: [],
        selected: 'cdp',
        launch: fakeBrowser.lastProbe?.launch || 'unchecked',
        activePages: 0,
        connectionMode: 'cdp',
        cdpConnected: false,
      }
    },
  }
  const handler = createWebHandler(settings, fakeBrowser, { catalog: async () => [] })
  const res = await handler('launch-cdp', { port: 9333 })
  assert.equal(res.ok, true)
  assert.equal(probeCalled, false, 'launch-cdp must not run a redundant short connectOverCDP probe')
  assert.equal(res.value.launch, 'available')
  assert.equal(settingsData.connectionMode, 'cdp')
  assert.equal(settingsData.cdpEndpoint, 'http://127.0.0.1:9333')
})
