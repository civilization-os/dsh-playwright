import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { validateSettings, defaults, discoverBrowsers } from '../src/settings.js'
import { BrowserManager, probeCdpHttp } from '../src/browser.js'
import { createWebHandler, createWebHttpHandler } from '../src/web.js'
import { BrowserController } from '../src/client/controller.js'
import { Readable } from 'node:stream'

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

test('createWebHttpHandler omits wildcard CORS and rejects bodies over 2 MiB with 413', async () => {
  const httpHandler = createWebHttpHandler(
    { read: async () => defaults, write: async () => {} },
    { status: async () => ({ launch: 'unchecked' }), dispose: async () => {} },
    { catalog: async () => [] },
  )

  // 1. OPTIONS must not return wildcard CORS
  let optStatus, optHeaders
  await httpHandler(
    { method: 'OPTIONS', url: '/playwright-browser/status' },
    { writeHead(s, h) { optStatus = s; optHeaders = h }, end() {} },
  )
  assert.equal(optStatus, 204)
  assert.equal(optHeaders?.['access-control-allow-origin'], undefined)

  // 2. Oversized payload (> 2 MiB) returns 413
  const big = Buffer.alloc(2 * 1024 * 1024 + 128, 'a')
  const req = Readable.from([big])
  req.method = 'POST'
  req.url = '/playwright-browser/save'
  let postStatus, postBody = ''
  await httpHandler(req, {
    writeHead(s) { postStatus = s },
    end(chunk) { postBody += chunk || '' },
  })
  assert.equal(postStatus, 413)
  assert.match(postBody, /2 MiB/)
})

test('BrowserController preserves backend error messages and clears stale probeError', async () => {
  const responses = [
    { ok: false, error: { message: 'Debug browser exited early (code=1)' } },
    { ok: true, value: { launch: 'failed', probeError: 'connect ECONNREFUSED 127.0.0.1:9222' } },
    { ok: true, value: { launch: 'available' } },
  ]
  const controller = new BrowserController(async () => responses.shift())

  assert.equal(await controller.request('launch-cdp', { port: 9222 }), false)
  assert.equal(controller.state.error, 'Debug browser exited early (code=1)')

  assert.equal(await controller.request('probe'), true)
  assert.equal(controller.state.probeError, 'connect ECONNREFUSED 127.0.0.1:9222')

  assert.equal(await controller.request('probe'), true)
  assert.equal(controller.state.launch, 'available')
  assert.equal(controller.state.probeError, '')
  controller.dispose()
})

test('createWebHandler strips ANSI escape sequences from rejected error messages', async () => {
  const handler = createWebHandler(
    { read: async () => defaults, write: async () => {} },
    {
      liveInput: async () => { throw new Error('\u001b[2mCall log:\u001b[22m ECONNREFUSED 127.0.0.1:9222') },
      status: async () => ({ launch: 'unchecked' }),
    },
    { catalog: async () => [] },
  )
  const res = await handler('live-input', { action: 'open-blank' })
  assert.equal(res.ok, false)
  assert.equal(res.error.message.includes('\u001b'), false)
  assert.equal(res.error.message.includes('[2m'), false)
  assert.match(res.error.message, /ECONNREFUSED/)
})

test('liveInput open-blank auto-launches local loopback CDP browser but skips remote hosts', async () => {
  const closedPort = await findFreePort()
  const settingsData = { ...defaults, connectionMode: 'cdp', cdpEndpoint: `http://127.0.0.1:${closedPort}` }
  const settings = {
    read: async () => settingsData,
    write: async next => { Object.assign(settingsData, next) },
  }
  const manager = new BrowserManager(settings, '')
  const launchedPorts = []
  manager.launchDebugBrowser = async port => {
    launchedPorts.push(port)
    return { endpoint: `http://127.0.0.1:${port + 1}`, port: port + 1, alreadyRunning: false, browser: 'Chrome' }
  }
  const fakePage = {
    url: () => 'about:blank',
    title: async () => '',
    viewportSize: () => ({ width: 1280, height: 800 }),
    frames: () => [],
    on: () => {},
  }
  manager.ensureContext = async () => {
    manager.context = { newPage: async () => fakePage }
    return manager.context
  }

  const res = await manager.liveInput({ action: 'open-blank' })
  assert.equal(res.ok, true)
  assert.deepEqual(launchedPorts, [closedPort])
  assert.equal(settingsData.cdpEndpoint, `http://127.0.0.1:${closedPort + 1}`)

  // Remote host must never trigger local launchDebugBrowser
  const remoteManager = new BrowserManager({
    read: async () => ({ ...defaults, connectionMode: 'cdp', cdpEndpoint: 'http://192.0.2.10:9222' }),
  }, '')
  let remoteLaunched = false
  remoteManager.launchDebugBrowser = async () => { remoteLaunched = true; return {} }
  await remoteManager.ensureLocalCdpReady()
  assert.equal(remoteLaunched, false)
})

test('plugin apply registers /playwright-browser via connection.rpc and /playwright-live via webServer without duplicate routes', async () => {
  const { apply } = await import('../src/index.js')
  const registeredPrefixes = new Set()
  const rpcChannels = []
  const disposers = []
  const scope = {
    connection: {
      rpc: {
        handle(channel) {
          if (registeredPrefixes.has(channel)) throw new Error(`duplicate prefix route "${channel}"`)
          registeredPrefixes.add(channel)
          rpcChannels.push(channel)
          return () => { registeredPrefixes.delete(channel) }
        },
      },
    },
    webServer: {
      register(route) {
        if (registeredPrefixes.has(route.path)) throw new Error(`duplicate prefix route "${route.path}"`)
        registeredPrefixes.add(route.path)
        return () => { registeredPrefixes.delete(route.path) }
      },
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
  }
  const ctx = {
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    inject(deps, cb) {
      if (deps.includes('connection') && deps.includes('webServer')) cb(scope)
    },
    skills: { register: () => () => {} },
    tools: { register: () => () => {} },
  }
  await apply(ctx, { dataDir: '' })
  assert.deepEqual(rpcChannels, ['/playwright-browser'])
  assert.equal(registeredPrefixes.has('/playwright-browser'), true)
  assert.equal(registeredPrefixes.has('/playwright-live'), true)
  for (const dispose of disposers) await dispose()
})

