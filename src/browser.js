import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdir, rm, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, basename, resolve, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { discoverBrowsers, defaults } from './settings.js'
import { projectElementFingerprint, projectSnapshot } from './snapshot.js'
import {
  normalizeCoordinates,
  executeVisualAct,
  captureVisualScreenshot,
  VisionGrounder,
  parseVisionCoordinates,
  highlightPoint,
  highlightTarget,
  findVisualElementByDescription,
  pruneOldFiles,
} from './vision.js'

const MAX_REFS = 500
const REF_TTL_MS = 30 * 60 * 1000
const MAX_ARIA_REF_META_PER_PAGE = 1000
const MAX_NETWORK_ENTRIES = 200
const MAX_CONSOLE_ENTRIES = 200
const MAX_DELTA_LINES = 40
const MAX_NETWORK_BODY_BYTES = 128 * 1024
const MAX_NETWORK_BODY_READ_BYTES = 1024 * 1024
const SENSITIVE_HEADER = /(authorization|cookie|token|secret|api[-_]?key|session)/i
const TEXT_CONTENT_TYPE = /^(text\/[^;]+|application\/(?:json|[^;]+\+json|xml|[^;]+\+xml|javascript|graphql|x-www-form-urlencoded))(?:;|$)/i

const MIME_EXT_MAP = {
  'application/json': '.json',
  'application/ld+json': '.json',
  'text/html': '.html',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'text/css': '.css',
  'text/javascript': '.js',
  'application/javascript': '.js',
  'application/xml': '.xml',
  'text/xml': '.xml',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
  'application/gzip': '.gz',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
}

function inferExtension(contentType) {
  if (!contentType) return '.bin'
  const mime = contentType.split(';')[0].trim().toLowerCase()
  if (MIME_EXT_MAP[mime]) return MIME_EXT_MAP[mime]
  const sub = mime.split('/')[1]?.replace(/[^a-z0-9]/gi, '')
  return sub ? `.${sub}` : '.bin'
}

export function resolveDownloadPath(targetPath, fallbackDir, contentType, defaultBaseName) {
  const ext = inferExtension(contentType)
  if (!targetPath) {
    return join(fallbackDir, `${defaultBaseName || randomUUID().slice(0, 8)}${ext}`)
  }
  let abs = resolve(targetPath)
  if (targetPath.endsWith('/') || targetPath.endsWith('\\')) {
    return join(abs, `${defaultBaseName || randomUUID().slice(0, 8)}${ext}`)
  }
  if (!extname(abs)) {
    abs += ext
  }
  return abs
}

function cdpHttpCandidates(endpoint) {
  const raw = String(endpoint || '').trim()
  if (!raw) return []
  let parsed
  try { parsed = new URL(raw) } catch { return [] }
  if (parsed.protocol === 'ws:') parsed.protocol = 'http:'
  else if (parsed.protocol === 'wss:') parsed.protocol = 'https:'
  else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return []
  const origin = parsed.origin
  const candidates = [origin]
  if (parsed.hostname === '127.0.0.1') {
    candidates.push(`${parsed.protocol}//[::1]${parsed.port ? `:${parsed.port}` : ''}`)
  } else if (parsed.hostname === '[::1]' || parsed.hostname === '::1') {
    candidates.push(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`)
  } else if (parsed.hostname === 'localhost') {
    candidates.push(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`)
    candidates.push(`${parsed.protocol}//[::1]${parsed.port ? `:${parsed.port}` : ''}`)
  }
  return [...new Set(candidates)]
}

export async function probeCdpHttp(endpoint, timeoutMs = 1500) {
  const candidates = cdpHttpCandidates(endpoint)
  if (candidates.length === 0) return { ok: false, error: `Invalid CDP endpoint URL: ${endpoint}` }
  let lastError = 'No response'
  for (const base of candidates) {
    try {
      const res = await fetch(`${base}/json/version`, { signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${base}/json/version`
        continue
      }
      const info = await res.json()
      return { ok: true, endpoint: base, info }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
    }
  }
  return { ok: false, error: lastError }
}

async function readDevToolsActivePort(profileDir) {
  try {
    const raw = await readFile(join(profileDir, 'DevToolsActivePort'), 'utf8')
    const [portLine, pathLine] = raw.trim().split(/\r?\n/)
    const port = Number(portLine)
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return null
    return { port, wsPath: pathLine?.trim() || '' }
  } catch {
    return null
  }
}

export class BrowserManager {
  constructor(settings, home) {
    this.settings = settings; this.home = home; this.pages = new Map(); this.refs = new Map(); this.trajectories = new Map()
    this.frames = new Map(); this.frameIds = new WeakMap(); this.dialogs = []; this.downloads = []; this.lifecycleEpoch = 0; this.discover = discoverBrowsers
    this.networkEntries = new Map(); this.networkRequests = new WeakMap(); this.routes = new Map()
    this.consoleEntries = new Map(); this.globalRefSeq = 0; this.latestSnapshotMode = new Map()
    this.ariaRefMeta = new Map()
    this.snapshots = new Map(); this.currentViewport = undefined
    this.cdpBrowser = undefined; this.isAttached = false
    this.vision = new VisionGrounder(this.settings, this.home)
  }
  async status(probe = false) {
    const configured = await this.settings.read()
    const browsers = await this.discover()
    const connectionMode = configured.connectionMode || 'launch'
    if (connectionMode === 'cdp') {
      const endpoint = String(configured.cdpEndpoint || '').trim()
      const probeKey = endpoint ? `cdp:${endpoint}:${configured.timeoutMs}` : ''
      let launch = endpoint
        ? (this.lastProbe?.key === probeKey ? this.lastProbe.launch : (this.isAttached && this.cdpBrowser ? 'available' : 'unchecked'))
        : 'missing'
      let probeError = this.lastProbe?.key === probeKey ? this.lastProbe.error : undefined
      if (probe && endpoint) {
        const httpCheck = await probeCdpHttp(endpoint, 2500)
        if (httpCheck.ok) {
          const connectTarget = httpCheck.info?.webSocketDebuggerUrl || httpCheck.endpoint || endpoint
          const connectTimeout = Math.min(Math.max(configured.timeoutMs || 15000, 10000), 15000)
          let probeBrowser
          try {
            probeBrowser = await chromium.connectOverCDP(connectTarget, { timeout: connectTimeout })
            launch = 'available'
            probeError = undefined
          } catch (err) {
            launch = 'failed'
            probeError = cleanText(err instanceof Error ? err.message : String(err), 300)
          } finally {
            await probeBrowser?.close().catch(() => {})
          }
        } else {
          // For pure ws:// endpoints without /json/version, fall back directly to connectOverCDP
          if (/^wss?:/i.test(endpoint)) {
            const connectTimeout = Math.min(Math.max(configured.timeoutMs || 15000, 10000), 15000)
            let probeBrowser
            try {
              probeBrowser = await chromium.connectOverCDP(endpoint, { timeout: connectTimeout })
              launch = 'available'
              probeError = undefined
            } catch (err) {
              launch = 'failed'
              probeError = cleanText(err instanceof Error ? err.message : String(err), 300)
            } finally {
              await probeBrowser?.close().catch(() => {})
            }
          } else {
            launch = 'failed'
            probeError = cleanText(httpCheck.error, 300)
          }
        }
        this.lastProbe = { key: probeKey, launch, error: probeError }
      }
      return compactJson({
        configured,
        browsers,
        selected: endpoint ? 'cdp' : '',
        launch,
        probeError,
        activePages: this.pages.size,
        connectionMode: 'cdp',
        cdpConnected: Boolean(this.isAttached && this.cdpBrowser),
      })
    }
    const selected = selectBrowser(configured.browser, browsers)
    const probeKey = selected ? `${JSON.stringify(configured)}:${selected.path}` : ''
    let launch = selected ? this.lastProbe?.key === probeKey ? this.lastProbe.launch : 'unchecked' : 'missing'
    if (probe && selected) {
      const probeDir = join(this.home, `probe-${randomUUID()}`)
      try { const context = await this.launchContext(configured, selected, probeDir); await context.close(); launch = 'available' }
      catch { launch = 'failed' }
      finally { await rm(probeDir, { recursive: true, force: true }).catch(() => {}) }
      this.lastProbe = { key: probeKey, launch }
    }
    return {
      configured,
      browsers,
      selected: selected?.id ?? '',
      launch,
      activePages: this.pages.size,
      connectionMode: 'launch',
      cdpConnected: false,
    }
  }
  async launchContext(configured, selected, userDataDir = join(this.home, 'profile')) {
    await mkdir(userDataDir, { recursive: true })
    const context = await chromium.launchPersistentContext(userDataDir, { executablePath: selected.path, headless: configured.headless, viewport: { width: configured.width, height: configured.height }, timeout: configured.timeoutMs, ignoreHTTPSErrors: Boolean(configured.ignoreHTTPSErrors) })
    context.setDefaultTimeout(configured.timeoutMs); context.setDefaultNavigationTimeout(configured.timeoutMs)
    return context
  }
  async launchDebugBrowser(port = 9222) {
    const parsedPort = Number(port) || 9222
    if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
      throw new Error('CDP port must be an integer between 1024 and 65535.')
    }
    const endpoint = `http://127.0.0.1:${parsedPort}`
    const configured = await this.settings.read()
    const existing = await probeCdpHttp(endpoint, 1500)
    if (existing.ok) {
      const resolved = existing.endpoint || endpoint
      this.lastProbe = { key: `cdp:${resolved}:${configured.timeoutMs}`, launch: 'available', error: undefined }
      return {
        endpoint: resolved,
        port: parsedPort,
        alreadyRunning: true,
        browser: existing.info?.Browser || 'Chrome',
        wsEndpoint: existing.info?.webSocketDebuggerUrl,
      }
    }
    const browsers = await this.discover()
    const selected = selectBrowser(configured.browser, browsers)
    if (!selected) throw new Error('No local Chrome or Edge installation was found.')
    const baseHome = this.home || join(tmpdir(), 'dsh-playwright')
    const profileDir = join(baseHome, 'cdp-profile')
    await mkdir(profileDir, { recursive: true })
    let spawnError = null
    let exitedInfo = null
    const proc = spawn(selected.path, [
      `--remote-debugging-port=${parsedPort}`,
      '--remote-debugging-address=127.0.0.1',
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ], { detached: true, stdio: 'ignore' })
    proc.once('error', err => { spawnError = err })
    proc.once('exit', (code, signal) => { exitedInfo = { code, signal } })
    proc.unref()

    const deadline = Date.now() + 20_000
    let lastError = existing.error || 'no response'
    while (Date.now() < deadline) {
      if (spawnError) {
        throw new Error(`Failed to spawn debug browser (${selected.path}): ${spawnError.message}`)
      }
      const checked = await probeCdpHttp(endpoint, 1500)
      if (checked.ok) {
        const resolved = checked.endpoint || endpoint
        this.lastProbe = { key: `cdp:${resolved}:${configured.timeoutMs}`, launch: 'available', error: undefined }
        return {
          endpoint: resolved,
          port: parsedPort,
          alreadyRunning: false,
          browser: checked.info?.Browser || selected.id,
          wsEndpoint: checked.info?.webSocketDebuggerUrl,
        }
      }
      if (checked.error) lastError = checked.error
      const activePort = await readDevToolsActivePort(profileDir)
      if (activePort && activePort.port !== parsedPort) {
        const altEndpoint = `http://127.0.0.1:${activePort.port}`
        const altChecked = await probeCdpHttp(altEndpoint, 1200)
        if (altChecked.ok) {
          this.lastProbe = { key: `cdp:${altEndpoint}:${configured.timeoutMs}`, launch: 'available', error: undefined }
          return {
            endpoint: altEndpoint,
            port: activePort.port,
            alreadyRunning: false,
            browser: altChecked.info?.Browser || selected.id,
            wsEndpoint: altChecked.info?.webSocketDebuggerUrl,
          }
        }
      }
      if (exitedInfo) {
        // Give a brief grace check in case the launcher process handed off to a new debug instance
        await new Promise(resolve => setTimeout(resolve, 400))
        const graceCheck = await probeCdpHttp(endpoint, 1500)
        if (graceCheck.ok) {
          const resolved = graceCheck.endpoint || endpoint
          this.lastProbe = { key: `cdp:${resolved}:${configured.timeoutMs}`, launch: 'available', error: undefined }
          return {
            endpoint: resolved,
            port: parsedPort,
            alreadyRunning: false,
            browser: graceCheck.info?.Browser || selected.id,
            wsEndpoint: graceCheck.info?.webSocketDebuggerUrl,
          }
        }
        throw new Error(`Debug browser exited early (code=${exitedInfo.code}, signal=${exitedInfo.signal || 'none'}) without opening ${endpoint}. Close any existing window using ${profileDir} or try another port.`)
      }
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw new Error(`Timed out waiting for debug browser at ${endpoint} after 20s. Last probe error: ${lastError}.`)
  }
  async ensureContext() {
    if (this.context) return this.context
    if (this.contextPromise) return this.contextPromise
    const epoch = this.lifecycleEpoch
    const creating = (async () => {
      const configured = await this.settings.read()
      if (configured.connectionMode === 'cdp') {
        const endpoint = String(configured.cdpEndpoint || '').trim()
        if (!endpoint) throw new Error('CDP endpoint URL is required when connectionMode is "cdp".')
        let connectTarget = endpoint
        if (/^https?:/i.test(endpoint)) {
          const httpCheck = await probeCdpHttp(endpoint, Math.min(configured.timeoutMs || 10000, 3000))
          if (httpCheck.ok) {
            connectTarget = httpCheck.info?.webSocketDebuggerUrl || httpCheck.endpoint || endpoint
          }
        }
        const cdpBrowser = await chromium.connectOverCDP(connectTarget, { timeout: configured.timeoutMs })
        if (epoch !== this.lifecycleEpoch) {
          await cdpBrowser.close().catch(() => {})
          throw new Error('Browser attach was cancelled by shutdown.')
        }
        const context = cdpBrowser.contexts()[0] || await cdpBrowser.newContext({
          ignoreHTTPSErrors: Boolean(configured.ignoreHTTPSErrors),
        })
        context.setDefaultTimeout?.(configured.timeoutMs)
        context.setDefaultNavigationTimeout?.(configured.timeoutMs)
        this.cdpBrowser = cdpBrowser
        this.isAttached = true
        this.context = context
        cdpBrowser.on('disconnected', () => {
          if (this.cdpBrowser === cdpBrowser) void this.resetContext(context)
        })
        context.on('page', page => this.track(page))
        for (const page of context.pages()) this.track(page)
        return context
      }
      const selected = selectBrowser(configured.browser, await this.discover())
      if (!selected) throw new Error('No configured Chrome or Edge installation was found.')
      const context = await this.launchContext(configured, selected)
      if (epoch !== this.lifecycleEpoch) { await context.close().catch(() => {}); throw new Error('Browser startup was cancelled by shutdown.') }
      this.cdpBrowser = undefined
      this.isAttached = false
      this.context = context
      context.on('page', page => this.track(page)); context.on('close', () => { if (this.context === context) void this.resetContext(context) })
      for (const page of context.pages()) this.track(page)
      return context
    })()
    this.contextPromise = creating
    try { return await creating } finally { if (this.contextPromise === creating) this.contextPromise = undefined }
  }
  track(page) {
    for (const [id, value] of this.pages) if (value === page) return id
    const id = `page-${randomUUID().slice(0, 8)}`; this.pages.set(id, page)
    if (this.currentViewport) void page.setViewportSize(this.currentViewport).catch(() => {})
    this.networkEntries.set(id, [])
    this.consoleEntries.set(id, [])
    for (const frame of page.frames()) this.trackFrame(id, frame)
    page.on('frameattached', frame => this.trackFrame(id, frame)); page.on('framenavigated', frame => this.bumpFrame(id, frame)); page.on('framedetached', frame => this.dropFrame(frame))
    page.on('dialog', dialog => { this.dialogs.push({ pageId: id, type: dialog.type(), message: cleanText(dialog.message(), 500), defaultValuePresent: Boolean(dialog.defaultValue()) }); if (this.dialogs.length > 50) this.dialogs.shift(); void dialog.dismiss().catch(() => {}) })
    page.on('download', download => {
      const suggestedFilename = cleanText(download.suggestedFilename(), 240)
      const entry = { pageId: id, suggestedFilename, state: 'saving' }
      this.downloads.push(entry)
      if (this.downloads.length > 50) this.downloads.shift()
      if (typeof download.saveAs === 'function') {
        const downloadsDir = join(this.home || join(tmpdir(), 'dsh-playwright'), 'downloads')
        const safeName = (suggestedFilename || 'download.bin').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
        const savePath = join(downloadsDir, `${Date.now()}-${randomUUID().slice(0, 6)}-${safeName}`)
        entry._savePromise = (async () => {
          try {
            await mkdir(downloadsDir, { recursive: true })
            await download.saveAs(savePath)
            entry.path = savePath
            entry.state = 'saved'
            void pruneOldFiles(downloadsDir, 80)
          } catch (err) {
            entry.state = 'failed'
            entry.error = cleanText(err?.message, 200)
          }
        })()
      } else {
        entry.state = 'captured'
      }
    })
    page.on('console', msg => this.trackConsole(id, msg))
    page.on('pageerror', error => this.trackPageError(id, error))
    page.on('request', request => this.trackRequest(id, request))
    page.on('response', response => this.trackResponse(id, response))
    page.on('requestfinished', request => { void this.finishRequest(id, request) })
    page.on('requestfailed', request => this.failRequest(id, request))
    page.on('close', () => { void this.dropPage(id) })
    return id
  }
  async page(pageId) {
    const context = await this.ensureContext()
    if (!pageId) {
      if (this.pages.size === 0) return context.newPage()
      if (this.pages.size > 1) throw new Error('pageId is required when more than one page is open.')
      return this.pages.values().next().value
    }
    const page = this.pages.get(pageId); if (!page) throw new Error('Unknown page id.'); return page
  }
  async tabs(action, pageId) {
    const context = await this.ensureContext()
    if (action === 'new') this.track(await context.newPage())
    if (action === 'close') { if (!pageId) throw new Error('pageId is required when closing a page.'); await (await this.page(pageId)).close() }
    if (action === 'reload') { await (await this.page(pageId)).reload({ waitUntil: 'domcontentloaded' }) }
    return { pages: await Promise.all([...this.pages].map(async ([id, page]) => ({ id, url: safeUrl(page.url()), title: cleanText(await page.title(), 300) }))) }
  }
  async open(pageId, url) {
    const page = await this.page(pageId); await page.goto(url, { waitUntil: 'domcontentloaded' }); const id = this.track(page); const current = new URL(page.url())
    this.trajectories.set(id, { origin: current.origin, path: current.pathname, steps: [{ type: 'open', url: safeUrl(page.url()) }] })
    return { pageId: id, url: safeUrl(page.url()), title: cleanText(await page.title(), 300) }
  }
  async snapshot(pageIdOrOptions, limitArg = 80, requestedFrameId, scopeCssArg, includeCandidatesArg = false, modeArg = 'interactive', extraOptions = {}) {
    let pageId, limit, frameId, scopeCss, includeCandidates, mode, query, role, offset, savePath, snapshotId, summaryOnly, depth, includeBoxes
    if (typeof pageIdOrOptions === 'object' && pageIdOrOptions !== null) {
      pageId = pageIdOrOptions.pageId
      limit = pageIdOrOptions.limit ?? 80
      frameId = pageIdOrOptions.frameId
      scopeCss = pageIdOrOptions.scopeCss
      includeCandidates = Boolean(pageIdOrOptions.includeCandidates)
      mode = pageIdOrOptions.mode ?? 'interactive'
      query = pageIdOrOptions.query
      role = pageIdOrOptions.role
      offset = Number(pageIdOrOptions.offset) || 0
      savePath = pageIdOrOptions.savePath
      snapshotId = pageIdOrOptions.snapshotId
      summaryOnly = Boolean(pageIdOrOptions.summaryOnly)
      depth = pageIdOrOptions.depth
      includeBoxes = Boolean(pageIdOrOptions.includeBoxes)
    } else {
      pageId = pageIdOrOptions
      limit = limitArg ?? 80
      frameId = requestedFrameId
      scopeCss = scopeCssArg
      includeCandidates = Boolean(includeCandidatesArg)
      mode = modeArg ?? 'interactive'
      query = extraOptions.query
      role = extraOptions.role
      offset = Number(extraOptions.offset) || 0
      savePath = extraOptions.savePath
      snapshotId = extraOptions.snapshotId
      summaryOnly = Boolean(extraOptions.summaryOnly)
      depth = extraOptions.depth
      includeBoxes = Boolean(extraOptions.includeBoxes)
    }

    const boundedLimit = Math.min(Math.max(Number(limit) || 80, 1), 200)
    const baseDir = this.home || join(tmpdir(), 'dsh-playwright')
    const snapshotDir = join(baseDir, 'snapshots')

    if (snapshotId) {
      if (!/^s-[a-z0-9-]+$/i.test(String(snapshotId))) {
        throw new Error(`Invalid snapshot id: ${snapshotId}`)
      }
      let cached = this.snapshots.get(snapshotId)
      if (!cached) {
        try {
          const filePath = join(snapshotDir, `${snapshotId}.json`)
          cached = JSON.parse(await readFile(filePath, 'utf8'))
        } catch {
          throw new Error(`Unknown or expired snapshot id: ${snapshotId}`)
        }
      }
      return this.filterSnapshotResult(cached, { query, role, offset, limit: boundedLimit, summaryOnly })
    }

    const page = await this.page(pageId)
    const id = this.track(page)
    const target = this.resolveFrame(id, page, frameId)
    if (!['interactive', 'form', 'aria'].includes(mode)) throw new Error('Snapshot mode must be interactive, form, or aria.')

    const generatedSnapshotId = `s-${randomUUID().slice(0, 8)}`
    const currentUrl = safeUrl(page.url())
    const title = cleanText(await page.title(), 300)

    if (mode === 'aria') {
      const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : { timeoutMs: 10000 }
      const ariaOptions = compactJson({
        mode: 'ai',
        boxes: includeBoxes || undefined,
        depth: Number.isFinite(Number(depth)) && Number(depth) > 0 ? Math.floor(Number(depth)) : undefined,
        timeout: configured.timeoutMs,
      })
      const ariaTarget = scopeCss
        ? await this.resolveScope(target.frame, scopeCss)
        : (typeof target.frame.ariaSnapshot === 'function' ? target.frame : page)
      if (typeof ariaTarget?.ariaSnapshot !== 'function') {
        throw new Error('Current Playwright runtime does not support ariaSnapshot().')
      }
      const rawAria = await ariaTarget.ariaSnapshot(ariaOptions)
      this.latestSnapshotMode.set(id, 'aria')
      this.recordAriaRefMeta(id, rawAria, target.id)
      const frames = await Promise.all(target.frame.childFrames().slice(0, 20).map(frame => this.frameSummary(id, frame)))
      await mkdir(snapshotDir, { recursive: true })
      const defaultDiskPath = join(snapshotDir, `${generatedSnapshotId}.json`)
      const fullAriaRecord = {
        snapshotId: generatedSnapshotId,
        pageId: id,
        frameId: target.id,
        frameUrl: safeUrl(target.frame.url()),
        url: currentUrl,
        title,
        mode: 'aria',
        scopeCss,
        aria: rawAria,
        elements: [],
        frames,
        truncated: target.frame.childFrames().length > 20,
        createdAt: Date.now(),
      }
      await writeFile(defaultDiskPath, JSON.stringify(fullAriaRecord, null, 2), 'utf8')
      void pruneOldFiles(snapshotDir, 80)
      let actualSavePath = defaultDiskPath
      if (savePath) {
        actualSavePath = resolveDownloadPath(savePath, snapshotDir, 'application/json', generatedSnapshotId)
        await mkdir(dirname(actualSavePath), { recursive: true })
        await writeFile(actualSavePath, JSON.stringify(fullAriaRecord, null, 2), 'utf8')
      }
      fullAriaRecord.snapshotPath = actualSavePath
      this.snapshots.set(generatedSnapshotId, fullAriaRecord)
      while (this.snapshots.size > 50) this.snapshots.delete(this.snapshots.keys().next().value)
      return this.filterSnapshotResult(fullAriaRecord, { query, role, offset, limit: boundedLimit, summaryOnly })
    }

    const scope = scopeCss ? await this.resolveScope(target.frame, scopeCss) : target.frame.locator('body')
    const options = { max: 200, includeCandidates: includeCandidates || Boolean(scopeCss), scoped: Boolean(scopeCss), mode }
    const { raw, handles } = await evaluateSnapshot(scope, options)
    const elements = []
    this.latestSnapshotMode.set(id, mode)

    for (let index = 0; index < raw.elements.length; index += 1) {
      const item = raw.elements[index]
      const handle = handles[index]
      if (!handle) continue
      const ref = this.nextRef(id)
      this.refs.set(ref, {
        pageId: id,
        frameId: target.id,
        frameRevision: target.revision,
        createdAt: Date.now(),
        handle,
        url: currentUrl,
        ...item,
      })
      elements.push(compactJson({
        ref,
        role: item.role,
        name: item.name,
        nameSource: item.nameSource,
        disabled: item.disabled,
        candidate: item.candidate || undefined,
        scopeTarget: item.scopeTarget || undefined,
        valueState: item.valueState,
        fieldContext: item.fieldContext,
      }))
    }
    await this.pruneRefs()
    const frames = await Promise.all(target.frame.childFrames().slice(0, 20).map(frame => this.frameSummary(id, frame)))

    await mkdir(snapshotDir, { recursive: true })
    const defaultDiskPath = join(snapshotDir, `${generatedSnapshotId}.json`)
    const fullSnapshotRecord = {
      snapshotId: generatedSnapshotId,
      pageId: id,
      frameId: target.id,
      frameUrl: safeUrl(target.frame.url()),
      url: currentUrl,
      title,
      mode,
      scopeCss,
      headings: raw.headings,
      forms: raw.forms,
      elements,
      totalInteractive: raw.totalInteractive,
      candidateCount: raw.candidateCount,
      frames,
      truncated: raw.truncated || target.frame.childFrames().length > 20,
      createdAt: Date.now(),
    }

    await writeFile(defaultDiskPath, JSON.stringify(fullSnapshotRecord, null, 2), 'utf8')
    void pruneOldFiles(snapshotDir, 80)
    let actualSavePath = defaultDiskPath

    if (savePath) {
      actualSavePath = resolveDownloadPath(savePath, snapshotDir, 'application/json', generatedSnapshotId)
      await mkdir(dirname(actualSavePath), { recursive: true })
      await writeFile(actualSavePath, JSON.stringify(fullSnapshotRecord, null, 2), 'utf8')
    }

    fullSnapshotRecord.snapshotPath = actualSavePath
    this.snapshots.set(generatedSnapshotId, fullSnapshotRecord)
    while (this.snapshots.size > 50) this.snapshots.delete(this.snapshots.keys().next().value)

    return this.filterSnapshotResult(fullSnapshotRecord, { query, role, offset, limit: boundedLimit, summaryOnly })
  }
  filterSnapshotResult(record, { query, role, offset = 0, limit = 80, summaryOnly = false }) {
    if (record.mode === 'aria') {
      const allLines = String(record.aria || '').split(/\r?\n/).filter(line => line.trim().length > 0)
      let matched = allLines
      if (query) {
        const needle = String(query).toLowerCase().trim()
        matched = matched.filter(line => line.toLowerCase().includes(needle))
      }
      if (role) {
        const targetRole = String(role).toLowerCase().trim()
        matched = matched.filter(line => line.toLowerCase().includes(`- ${targetRole}`))
      }
      const totalLines = allLines.length
      const totalMatched = matched.length
      const maxAriaLines = Math.max(limit, 120)
      const paged = summaryOnly ? [] : matched.slice(offset, offset + maxAriaLines)
      const isTruncated = totalMatched > offset + paged.length
      const notice = summaryOnly
        ? `ARIA 快照概览（共 ${totalLines} 行）。可通过 snapshotId: "${record.snapshotId}" 配合 query/role/offset/limit 检索。`
        : isTruncated
          ? `当前返回 ${paged.length} / ${totalMatched} 行（总计 ${totalLines} 行）。可传入 offset: ${offset + paged.length} 或 query/role 过滤。`
          : undefined
      return compactJson({
        snapshotId: record.snapshotId,
        pageId: record.pageId,
        frameId: record.frameId,
        frameUrl: record.frameUrl,
        url: record.url,
        title: record.title,
        mode: 'aria',
        scopeCss: record.scopeCss,
        aria: summaryOnly ? undefined : paged.join('\n'),
        totalLines,
        totalMatched,
        offset,
        limit: maxAriaLines,
        returned: paged.length,
        frames: record.frames,
        snapshotPath: record.snapshotPath,
        notice,
        truncated: isTruncated || record.truncated,
      })
    }
    let matchedElements = record.elements || []

    if (query) {
      const needle = String(query).toLowerCase().trim()
      matchedElements = matchedElements.filter(el => {
        const nameMatch = (el.name || '').toLowerCase().includes(needle)
        const labelMatch = (el.fieldContext?.inferredLabel || '').toLowerCase().includes(needle)
        const placeholderMatch = (el.fieldContext?.labelHint || '').toLowerCase().includes(needle)
        const helpMatch = (el.fieldContext?.helpText || '').toLowerCase().includes(needle)
        const fieldNameMatch = (el.fieldContext?.fieldName || '').toLowerCase().includes(needle)
        const roleMatch = (el.role || '').toLowerCase().includes(needle)
        return nameMatch || labelMatch || placeholderMatch || helpMatch || fieldNameMatch || roleMatch
      })
    }

    if (role) {
      const targetRole = String(role).toLowerCase().trim()
      matchedElements = matchedElements.filter(el => (el.role || '').toLowerCase() === targetRole)
    }

    const totalMatched = matchedElements.length
    const pagedElements = summaryOnly ? [] : matchedElements.slice(offset, offset + limit)
    const returned = pagedElements.length
    const isTruncated = totalMatched > offset + returned

    let notice
    if (summaryOnly) {
      notice = `已返回页面结构概览（共 ${record.totalInteractive} 个交互元素）。全量快照已落盘至: ${record.snapshotPath}。可通过指定 query/role 检索具体元素，或使用 snapshotId: "${record.snapshotId}" 查询。`
    } else if (isTruncated || record.totalInteractive > returned) {
      notice = `当前返回 ${returned} 项（匹配共 ${totalMatched} 项，页面交互元素总计 ${record.totalInteractive} 项）。全量快照已完整落盘至: ${record.snapshotPath}。可使用 offset: ${offset + returned} 分页，或传入 query/role 参数过滤，或使用 snapshotId: "${record.snapshotId}" 进行二次精确查询。`
    }

    return compactJson({
      snapshotId: record.snapshotId,
      pageId: record.pageId,
      frameId: record.frameId,
      frameUrl: record.frameUrl,
      url: record.url,
      title: record.title,
      mode: record.mode,
      scopeCss: record.scopeCss,
      headings: record.headings,
      forms: record.forms,
      elements: pagedElements,
      totalInteractive: record.totalInteractive,
      candidateCount: record.candidateCount,
      totalMatched,
      offset,
      limit,
      returned,
      frames: record.frames,
      snapshotPath: record.snapshotPath,
      notice,
      truncated: isTruncated || record.truncated,
    })
  }
  nextRef(_pageId) {
    this.globalRefSeq = (this.globalRefSeq ?? 0) + 1
    return `r${this.globalRefSeq}`
  }
  recordAriaRefMeta(pageId, ariaText, frameId) {
    if (!pageId || typeof ariaText !== 'string' || !ariaText) return
    let map = this.ariaRefMeta.get(pageId)
    if (!map) {
      map = new Map()
      this.ariaRefMeta.set(pageId, map)
    }
    const lineRe = /^\s*-\s+([a-z][a-z0-9_-]*)(?:\s+"((?:[^"\\]|\\.)*)")?(?:[^\n]*?)\[ref=([a-z0-9]+)\]/i
    for (const line of ariaText.split(/\r?\n/)) {
      const m = lineRe.exec(line)
      if (!m) continue
      const role = m[1].toLowerCase()
      const name = m[2] !== undefined ? m[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\') : ''
      const ref = m[3]
      map.delete(ref)
      map.set(ref, { role, name, frameId })
    }
    while (map.size > MAX_ARIA_REF_META_PER_PAGE) {
      map.delete(map.keys().next().value)
    }
  }
  async resolveAriaLocator(page, pageId, ref) {
    const rawRef = String(ref)
    const meta = this.ariaRefMeta.get(pageId)?.get(rawRef)
    const frameEntry = meta?.frameId ? this.frames.get(meta.frameId) : undefined
    const scope = (frameEntry && frameEntry.pageId === pageId && !frameEntry.frame.isDetached())
      ? frameEntry.frame
      : page
    const direct = page.getByRef(rawRef)
    const directCount = await direct.count().catch(() => 0)
    if (directCount >= 1) {
      return { locator: direct, rebound: false, meta, scope }
    }
    if (meta && meta.role && meta.name && typeof scope.getByRole === 'function') {
      try {
        const candidate = scope.getByRole(meta.role, { name: meta.name, exact: true })
        const count = await candidate.count().catch(() => 0)
        if (count === 1) {
          return { locator: candidate, rebound: true, meta, scope }
        }
      } catch {}
    }
    const hint = meta ? ` (${meta.role}${meta.name ? ` "${meta.name}"` : ''})` : ''
    throw new Error(`Unknown or stale aria element reference "${rawRef}"${hint}. Run browser_snapshot(mode: "aria") to refresh refs.`)
  }
  async captureAriaSnapshotText(target, pageId, frameId) {
    if (typeof target?.ariaSnapshot !== 'function') return undefined
    try {
      const text = await target.ariaSnapshot({ mode: 'ai', timeout: 2000 })
      if (pageId && text) this.recordAriaRefMeta(pageId, text, frameId)
      return text
    } catch {
      return undefined
    }
  }
  async act(pageIdOrOptions, refArg, actionArg, valueArg, expectedTextArg, expectedUrlArg, optionsArg = {}) {
    let pageId, ref, action, value, expectedText, expectedUrl, files, includeDelta
    if (typeof pageIdOrOptions === 'object' && pageIdOrOptions !== null) {
      pageId = pageIdOrOptions.pageId
      ref = pageIdOrOptions.ref
      action = pageIdOrOptions.action
      value = pageIdOrOptions.value
      expectedText = pageIdOrOptions.expectedText
      expectedUrl = pageIdOrOptions.expectedUrl
      files = pageIdOrOptions.files
      includeDelta = pageIdOrOptions.includeDelta !== false
    } else {
      pageId = pageIdOrOptions
      ref = refArg
      action = actionArg
      value = valueArg
      expectedText = expectedTextArg
      expectedUrl = expectedUrlArg
      files = optionsArg?.files
      includeDelta = optionsArg?.includeDelta !== false
    }

    const page = await this.page(pageId)
    const id = pageId || this.track(page)
    pageId = id
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : defaults
    const isAriaRefPattern = /^(?:f\d+)?e\d+$/i.test(String(ref || ''))
    const storedTarget = this.refs.get(ref)
    const preferAria = isAriaRefPattern && typeof page.getByRef === 'function' && (!storedTarget || this.latestSnapshotMode.get(pageId) === 'aria')

    // Route 1: Native Playwright ariaSnapshot [ref=...] locator (with unique semantic fallback)
    if ((preferAria || !storedTarget) && isAriaRefPattern && typeof page.getByRef === 'function') {
      if (!['click', 'fill', 'select', 'press', 'check', 'uncheck', 'upload'].includes(action)) {
        throw new Error('Unsupported browser action.')
      }
      if (['fill', 'select', 'press'].includes(action) && typeof value !== 'string') {
        throw new Error(`browser_act ${action} requires value.`)
      }
      const uploadFiles = normalizeUploadFiles(action, files, value)
      const { locator, rebound, meta, scope } = await this.resolveAriaLocator(page, pageId, ref)
      const expectedScope = scope || page
      const ariaScope = (scope && typeof scope.ariaSnapshot === 'function') ? scope : page
      const ariaFrameId = meta?.frameId
      const expectedLocator = expectedText ? expectedScope.getByText(expectedText).first() : undefined
      if (expectedLocator && await expectedLocator.isVisible().catch(() => false)) {
        throw new Error('expectedText was already visible before the action.')
      }
      const before = { pageIds: new Set(this.pages.keys()), dialogs: this.dialogs.length, downloads: this.downloads.length, url: safeUrl(page.url()) }
      const beforeAria = includeDelta ? await this.captureAriaSnapshotText(ariaScope, pageId, ariaFrameId) : undefined
      if (configured.visualHighlight !== false) {
        await highlightTarget(page, locator, action)
      }

      if (action === 'click') await locator.click({ timeout: configured.timeoutMs })
      else if (action === 'fill') await locator.fill(value, { timeout: configured.timeoutMs })
      else if (action === 'select') await locator.selectOption(value, { timeout: configured.timeoutMs })
      else if (action === 'press') await locator.press(value, { timeout: configured.timeoutMs })
      else if (action === 'check') await locator.check({ timeout: configured.timeoutMs })
      else if (action === 'uncheck') await locator.uncheck({ timeout: configured.timeoutMs })
      else if (action === 'upload') await locator.setInputFiles(uploadFiles, { timeout: configured.timeoutMs })

      if (expectedLocator) await expectedLocator.waitFor({ state: 'visible', timeout: configured.timeoutMs })
      if (expectedUrl) await page.waitForURL(expectedUrl, { timeout: configured.timeoutMs })
      if (includeDelta && beforeAria !== undefined) await waitBrieflyForDomSettle(page, before.url, action)
      const afterAria = includeDelta && beforeAria !== undefined ? await this.captureAriaSnapshotText(ariaScope, pageId, ariaFrameId) : undefined
      const delta = computeAriaDelta(beforeAria, afterAria)
      const popupPageIds = [...this.pages.keys()].filter(id => !before.pageIds.has(id))
      const dialogs = this.dialogs.slice(before.dialogs).filter(item => item.pageId === pageId)
      const downloads = await this.collectDownloads(before.downloads, pageId)
      const frameUrl = safeUrl(typeof scope?.url === 'function' ? scope.url() : page.url())
      this.record(pageId, compactJson({ type: 'act', action, role: meta?.role || undefined, name: meta?.name || undefined, frameUrl, requiresValue: ['fill', 'select', 'press'].includes(action), expectsText: Boolean(expectedText) || undefined, expectsUrl: Boolean(expectedUrl) || undefined }))
      return compactJson({ ok: true, pageId, frameId: ariaFrameId || undefined, ref: String(ref), refMode: 'aria', rebound: rebound || undefined, url: safeUrl(page.url()), urlChanged: before.url !== safeUrl(page.url()) || undefined, expectedText, expectedUrlMatched: Boolean(expectedUrl) || undefined, dialogs, downloads, popupPageIds, delta })
    }

    // Route 2: Tracked element handle ref (interactive / form snapshots)
    const target = storedTarget
    if (!target || target.pageId !== pageId || Date.now() - target.createdAt > REF_TTL_MS) {
      throw new Error(`Unknown or stale element reference "${String(ref)}". Run browser_snapshot to refresh refs.`)
    }
    const frame = this.frames.get(target.frameId)
    if (!frame || frame.pageId !== pageId || frame.frame.isDetached()) throw new Error('Target frame is stale or detached.')
    assertAction(action, value, target, files)
    const uploadFiles = normalizeUploadFiles(action, files, value)

    let isActionable = false
    const frameNavigated = frame.revision !== target.frameRevision
    if (!frameNavigated) {
      isActionable = await waitForActionable(target.handle, 1500)
    }

    if (!isActionable && frameNavigated) {
      const reacquired = await this.rebindRef(frame.frame, target)
      if (reacquired) {
        await target.handle?.dispose?.().catch(() => {})
        target.handle = reacquired
        target.frameRevision = frame.revision
        isActionable = await waitForActionable(target.handle, 1500)
      }
    }

    if (!isActionable) {
      const connected = typeof target.handle?.evaluate === 'function'
        ? await target.handle.evaluate(el => el.isConnected).catch(() => false)
        : false
      const label = `${target.role}${target.name ? ` "${target.name}"` : ''}`
      throw new Error(connected
        ? `Target is stale or hidden (${label}). Scroll or reveal it, then retry.`
        : `Target is stale or detached (${label}). DOM was replaced without navigation; run browser_snapshot to refresh.`)
    }
    target.createdAt = Date.now()
    const fingerprint = await target.handle.evaluate(projectElementFingerprint)
    if (fingerprint.role !== target.role || fingerprint.name !== target.name) throw new Error('Target semantics changed.')
    const expectedLocator = expectedText ? frame.frame.getByText(expectedText).first() : undefined
    if (expectedLocator && await expectedLocator.isVisible().catch(() => false)) throw new Error('expectedText was already visible before the action.')
    const before = { pageIds: new Set(this.pages.keys()), dialogs: this.dialogs.length, downloads: this.downloads.length, url: safeUrl(page.url()) }
    const beforeAria = includeDelta ? await this.captureAriaSnapshotText(page, pageId) : undefined

    // 安全居中对齐滚动，避开页面吸顶(Sticky Header)和底部固定遮挡
    await target.handle.evaluate(el => {
      try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }) } catch {}
    }).catch(() => {})
    if (configured.visualHighlight !== false) {
      await highlightTarget(page, target.handle, action)
    }

    if (action === 'click') {
      await target.handle.click({ timeout: configured.timeoutMs })
    } else if (action === 'fill') {
      let filled = false
      if (!target.isContentEditable) {
        try {
          await target.handle.fill(value, { timeout: Math.min(configured.timeoutMs, 3000) })
          filled = true
        } catch { /* 回退到自适应输入 */ }
      }
      if (!filled) {
        await target.handle.focus()
        await page.keyboard.press('ControlOrMeta+A').catch(() => {})
        await page.keyboard.press('Backspace').catch(() => {})
        await page.keyboard.insertText(value)
      }
    } else if (action === 'select') {
      await target.handle.selectOption(value, { timeout: configured.timeoutMs })
    } else if (action === 'press') {
      await target.handle.press(value, { timeout: configured.timeoutMs })
    } else if (action === 'check') {
      if (typeof target.handle.check === 'function') await target.handle.check({ timeout: configured.timeoutMs })
      else await target.handle.setChecked(true, { timeout: configured.timeoutMs })
    } else if (action === 'uncheck') {
      if (typeof target.handle.uncheck === 'function') await target.handle.uncheck({ timeout: configured.timeoutMs })
      else await target.handle.setChecked(false, { timeout: configured.timeoutMs })
    } else if (action === 'upload') {
      await target.handle.setInputFiles(uploadFiles, { timeout: configured.timeoutMs })
    }
    if (expectedLocator) await expectedLocator.waitFor({ state: 'visible', timeout: configured.timeoutMs })
    if (expectedUrl) await page.waitForURL(expectedUrl, { timeout: configured.timeoutMs })
    if (includeDelta && beforeAria !== undefined) await waitBrieflyForDomSettle(page, before.url, action)
    const afterAria = includeDelta && beforeAria !== undefined ? await this.captureAriaSnapshotText(page, pageId) : undefined
    const delta = computeAriaDelta(beforeAria, afterAria)
    const popupPageIds = [...this.pages.keys()].filter(id => !before.pageIds.has(id)); const dialogs = this.dialogs.slice(before.dialogs).filter(item => item.pageId === pageId); const downloads = await this.collectDownloads(before.downloads, pageId)
    this.record(pageId, compactJson({ type: 'act', action, role: target.role, name: target.name, frameUrl: safeUrl(frame.frame.url()), requiresValue: ['fill', 'select', 'press'].includes(action), expectsText: Boolean(expectedText) || undefined, expectsUrl: Boolean(expectedUrl) || undefined }))
    return compactJson({ ok: true, pageId, frameId: target.frameId, frameUrl: safeUrl(frame.frame.url()), url: safeUrl(page.url()), urlChanged: before.url !== safeUrl(page.url()) || undefined, expectedText, expectedUrlMatched: Boolean(expectedUrl) || undefined, dialogs, downloads, popupPageIds, delta })
  }
  async actBatch({ pageId, steps, stopOnError = true, includeDelta = true } = {}) {
    if (!Array.isArray(steps) || steps.length === 0) throw new Error('steps must be a non-empty array.')
    if (steps.length > 30) throw new Error('At most 30 steps are allowed per batch.')
    const page = await this.page(pageId)
    const id = pageId || this.track(page)
    const beforeAria = includeDelta ? await this.captureAriaSnapshotText(page, id) : undefined
    const beforeUrl = safeUrl(page.url())
    const results = []
    let stoppedAt
    for (let index = 0; index < steps.length; index += 1) {
      const step = steps[index] || {}
      try {
        const res = await this.act({
          pageId: id,
          ref: step.ref,
          action: step.action,
          value: step.value,
          files: step.files,
          expectedText: step.expectedText,
          expectedUrl: step.expectedUrl,
          includeDelta: false,
        })
        results.push(compactJson({ step: index + 1, ref: step.ref, action: step.action, ok: true, urlChanged: res.urlChanged, dialogs: res.dialogs?.length ? res.dialogs : undefined }))
        if (stopOnError && (res.dialogs?.length > 0 || res.urlChanged)) {
          if (index < steps.length - 1) stoppedAt = index + 1
          break
        }
      } catch (err) {
        results.push({ step: index + 1, ref: step.ref, action: step.action, ok: false, error: cleanText(err?.message, 300) })
        if (stopOnError) {
          stoppedAt = index + 1
          break
        }
      }
    }
    if (includeDelta && beforeAria !== undefined) await waitBrieflyForDomSettle(page, beforeUrl, 'batch')
    const afterAria = includeDelta && beforeAria !== undefined ? await this.captureAriaSnapshotText(page, id) : undefined
    const delta = computeAriaDelta(beforeAria, afterAria)
    return compactJson({
      ok: results.every(r => r.ok),
      pageId: id,
      completed: results.length,
      total: steps.length,
      stoppedAt,
      url: safeUrl(page.url()),
      urlChanged: beforeUrl !== safeUrl(page.url()) || undefined,
      results,
      delta,
    })
  }
  trackConsole(pageId, msg) {
    const entries = this.consoleEntries.get(pageId)
    if (!entries) return
    const loc = msg.location?.() || {}
    entries.push(compactJson({
      level: String(msg.type?.() || 'log'),
      text: cleanText(msg.text?.(), 1000),
      url: loc.url ? safeUrl(loc.url) : undefined,
      lineNumber: Number.isFinite(loc.lineNumber) ? loc.lineNumber : undefined,
      timestamp: Date.now(),
    }))
    while (entries.length > MAX_CONSOLE_ENTRIES) entries.shift()
  }
  trackPageError(pageId, error) {
    const entries = this.consoleEntries.get(pageId)
    if (!entries) return
    entries.push(compactJson({
      level: 'pageerror',
      text: cleanText(error?.stack || error?.message || String(error), 1500),
      timestamp: Date.now(),
    }))
    while (entries.length > MAX_CONSOLE_ENTRIES) entries.shift()
  }
  async console(pageId, action = 'list', level = 'all', limit = 50, textContains) {
    const page = await this.page(pageId)
    const id = pageId || this.track(page)
    const entries = this.consoleEntries.get(id)
    if (!entries) throw new Error('Unknown page id.')
    if (action === 'clear') {
      const cleared = entries.length
      entries.length = 0
      return { pageId: id, cleared }
    }
    if (action !== 'list') throw new Error('Unsupported console action: must be list or clear.')
    const normalizedLevel = String(level || 'all').toLowerCase()
    const needle = String(textContains || '').toLowerCase()
    const matched = entries.filter(item => {
      if (normalizedLevel === 'error') return item.level === 'error' || item.level === 'pageerror'
      if (normalizedLevel !== 'all' && item.level !== normalizedLevel) return false
      if (needle && !String(item.text || '').toLowerCase().includes(needle)) return false
      return true
    })
    const bounded = Math.min(Math.max(Number(limit) || 50, 1), MAX_CONSOLE_ENTRIES)
    const selected = matched.slice(-bounded)
    return { pageId: id, captured: entries.length, matched: matched.length, messages: selected, truncated: matched.length > selected.length }
  }
  async wait(pageId, text, url, requestedFrameId, networkIdle, networkUrl) {
    if (!text && !url && !networkIdle && !networkUrl) throw new Error('Provide text, url, networkIdle, or networkUrl to wait for.')
    const page = await this.page(pageId); const id = pageId || this.track(page); const target = this.resolveFrame(id, page, requestedFrameId); const configured = await this.settings.read()
    if (text) await target.frame.getByText(text).first().waitFor({ state: 'visible', timeout: configured.timeoutMs })
    if (url) await target.frame.waitForURL(url, { timeout: configured.timeoutMs })
    let networkIdleWaited
    let networkIdleTimedOut
    if (networkIdle) {
      try {
        await page.waitForLoadState('networkidle', { timeout: configured.timeoutMs })
        networkIdleWaited = true
      } catch {
        networkIdleTimedOut = true
      }
    }
    let matchedResponseUrl
    if (networkUrl) {
      const resp = await page.waitForResponse(response => response.url().toLowerCase().includes(String(networkUrl).toLowerCase()), { timeout: configured.timeoutMs })
      matchedResponseUrl = safeUrl(resp.url())
    }
    this.record(id, compactJson({
      type: 'wait', frameUrl: safeUrl(target.frame.url()), expectsText: Boolean(text) || undefined, expectsUrl: Boolean(url) || undefined,
      networkIdle: Boolean(networkIdle) || undefined, networkUrl: networkUrl ? safeUrl(networkUrl) : undefined,
    }))
    return compactJson({
      pageId: id, frameId: target.id, frameUrl: safeUrl(target.frame.url()), url: safeUrl(page.url()), title: cleanText(await page.title(), 300),
      networkIdleWaited, networkIdleTimedOut, matchedResponseUrl: matchedResponseUrl || undefined,
    })
  }
  async query(pageId, requestedFrameId, scopeCss, read, attribute) {
    const page = await this.page(pageId); const id = pageId || this.track(page); const target = this.resolveFrame(id, page, requestedFrameId); const locator = target.frame.locator(assertCss(scopeCss)); let value
    if (read === 'count') value = await locator.evaluateAll(elements => elements.filter(element => { const box = element.getBoundingClientRect(); const style = getComputedStyle(element); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' }).length)
    else {
      if (await locator.count() !== 1 || !(await locator.isVisible())) throw new Error('DOM query requires one visible target.')
      if (read === 'text') value = cleanText(await locator.innerText(), 4000)
      else if (read === 'checked') value = await locator.isChecked()
      else if (read === 'value') {
        if ((await locator.getAttribute('type'))?.toLocaleLowerCase() === 'password') throw new Error('Password values cannot be read.')
        let val = ''
        if (typeof locator.evaluate === 'function') {
          val = await locator.evaluate(el => el.value !== undefined ? String(el.value) : (el.innerText || '')).catch(() => '')
        }
        if (!val && typeof locator.inputValue === 'function') {
          val = await locator.inputValue().catch(() => '')
        }
        value = (val || '').slice(0, 1000)
      }
      else if (read === 'attribute') { if (!/^(aria-[a-z-]+|alt|class|id|name|role|title|type)$/.test(attribute || '')) throw new Error('Unsupported attribute name.'); value = await locator.getAttribute(attribute) }
      else throw new Error('Unsupported DOM read.')
    }
    return compactJson({ pageId: id, frameId: target.id, frameUrl: safeUrl(target.frame.url()), read, value })
  }
  async currentUrl(pageId) { return safeUrl((await this.page(pageId)).url()) }
  trackRequest(pageId, request) {
    const entries = this.networkEntries.get(pageId); if (!entries) return
    const target = networkUrl(request.url())
    const entry = {
      id: `req-${randomUUID().slice(0, 8)}`, pageId, method: request.method(), resourceType: request.resourceType(),
      url: target.url, queryKeys: target.queryKeys, startedAt: Date.now(), state: 'pending', request,
    }
    entries.push(entry); this.networkRequests.set(request, entry)
    while (entries.length > MAX_NETWORK_ENTRIES) entries.shift()
  }
  trackResponse(pageId, response) {
    const entry = this.networkRequests.get(response.request()); if (!entry || entry.pageId !== pageId) return
    entry.response = response; entry.status = response.status(); entry.statusText = cleanText(response.statusText(), 120)
    entry.contentType = cleanText(response.headers()['content-type'], 160); entry.state = 'response'
  }
  async finishRequest(pageId, request) {
    const entry = this.networkRequests.get(request); if (!entry || entry.pageId !== pageId) return
    entry.state = 'finished'; entry.durationMs = Math.max(0, Date.now() - entry.startedAt)
    const sizes = await request.sizes().catch(() => undefined)
    if (sizes) entry.transferBytes = Math.max(0, sizes.responseBodySize + sizes.responseHeadersSize)
  }
  failRequest(pageId, request) {
    const entry = this.networkRequests.get(request); if (!entry || entry.pageId !== pageId) return
    entry.state = 'failed'; entry.durationMs = Math.max(0, Date.now() - entry.startedAt); entry.failure = cleanText(request.failure()?.errorText, 300)
  }
  async network(pageId, action, requestId, limit = 50, resourceType, status, urlContains, maxBodyBytes = 64 * 1024, downloadPath) {
    const page = await this.page(pageId)
    const id = pageId || this.track(page)
    pageId = id
    const entries = this.networkEntries.get(pageId); if (!entries) throw new Error('Unknown page id.')
    if (action === 'clear') { const cleared = entries.length; entries.length = 0; return { pageId, cleared } }
    if (action === 'list') {
      const bounded = Math.min(Math.max(Number(limit) || 50, 1), 200)
      const needle = String(urlContains || '').toLowerCase()
      const matches = entries.filter(entry => (!resourceType || entry.resourceType === resourceType)
        && (status === undefined || entry.status === status) && (!needle || entry.url.toLowerCase().includes(needle)))
      const selected = matches.slice(-bounded).reverse()
      return { pageId, captured: entries.length, matched: matches.length, requests: selected.map(projectNetworkEntry), truncated: matches.length > selected.length }
    }
    const entry = entries.find(item => item.id === requestId)
    if (!entry) throw new Error('Unknown or expired network request id.')
    if (action === 'detail') {
      const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : {}
      const allowAuth = isAuthExposedForUrl(entry.url, configured)
      const requestHeaders = await entry.request.allHeaders().catch(() => entry.request.headers())
      const responseHeaders = entry.response ? await entry.response.allHeaders().catch(() => entry.response.headers()) : {}
      const rawPostData = entry.request.postData()
      const hasPostData = Boolean(rawPostData)
      let postData
      let postDataTruncated = false
      let postDataBytes = 0
      if (hasPostData) {
        const rawBuffer = Buffer.from(rawPostData, 'utf8')
        postDataBytes = rawBuffer.length
        const limit = Math.min(Math.max(Number(maxBodyBytes) || 64 * 1024, 1), MAX_NETWORK_BODY_BYTES)
        if (postDataBytes > limit) {
          postData = rawBuffer.subarray(0, limit).toString('utf8')
          postDataTruncated = true
        } else {
          postData = rawPostData
        }
      }
      const res = {
        ...projectNetworkEntry(entry),
        requestHeaders: redactHeaders(requestHeaders, allowAuth),
        responseHeaders: redactHeaders(responseHeaders, allowAuth),
        hasPostData,
      }
      if (hasPostData) {
        res.postData = postData
        res.postDataBytes = postDataBytes
        if (postDataTruncated) {
          res.postDataTruncated = true
          res.notice = `请求体已截断显示前 ${postData.length} 字符（总计 ${postDataBytes} 字节）。可在参数中指定更大的 maxBodyBytes 查看。`
        }
      }
      return res
    }
    if (action === 'body') {
      if (!entry.response) {
        return {
          ...projectNetworkEntry(entry),
          bodyAvailable: false,
          notice: `该网络请求当前状态为 [${entry.state}]，未产生或尚未收到响应体。`,
        }
      }
      const contentType = entry.contentType || ''
      const isText = TEXT_CONTENT_TYPE.test(contentType)

      if (downloadPath) {
        let buffer
        try {
          buffer = await entry.response.body()
        } catch (err) {
          return {
            ...projectNetworkEntry(entry),
            bodyAvailable: false,
            error: 'body_read_failed',
            failure: err.message,
            notice: '无法读取网络响应体，可能已被消费或连接已关闭。可尝试使用 browser_request 重发请求并指定 downloadPath 下载。',
          }
        }
        const savePath = resolveDownloadPath(downloadPath, join(this.home, 'downloads'), contentType, entry.id)
        await mkdir(dirname(savePath), { recursive: true })
        await writeFile(savePath, buffer)
        return {
          ...projectNetworkEntry(entry),
          bodyAvailable: false,
          downloaded: {
            path: savePath,
            bytes: buffer.length,
            contentType,
          },
        }
      }

      if (!isText) {
        const declared = Number(entry.response.headers?.()['content-length'] || entry.response.headers?.()?.['Content-Length'])
        return {
          ...projectNetworkEntry(entry),
          bodyAvailable: false,
          isBinary: true,
          bytes: Number.isFinite(declared) ? declared : undefined,
          notice: `该响应为非文本二进制数据 (${contentType || 'binary'})。如需获取该文件，可在参数中提供 downloadPath 将其完整保存到本地文件。`,
        }
      }

      const outputLimit = Math.min(Math.max(Number(maxBodyBytes) || 64 * 1024, 1), MAX_NETWORK_BODY_BYTES)
      let buffer
      try {
        buffer = await entry.response.body()
      } catch (err) {
        return {
          ...projectNetworkEntry(entry),
          bodyAvailable: false,
          error: 'body_read_failed',
          failure: err.message,
          notice: '无法读取网络响应体，可能已被消费或连接已关闭。可尝试使用 browser_request 重发请求并指定 downloadPath 下载。',
        }
      }

      const totalBytes = buffer.length
      const isTruncated = totalBytes > outputLimit
      const bodyText = buffer.subarray(0, outputLimit).toString('utf8')
      const result = {
        ...projectNetworkEntry(entry),
        bodyAvailable: true,
        body: bodyText,
        bytes: totalBytes,
        truncated: isTruncated,
      }
      if (isTruncated) {
        result.bodyTooLarge = totalBytes > MAX_NETWORK_BODY_READ_BYTES
        result.notice = `响应内容已截断（当前显示前 ${outputLimit} 字节，总计 ${totalBytes} 字节）。如需完整响应，可在参数中提供 downloadPath 将其完整保存到本地文件，或使用 browser_request 配合 downloadPath 下载。`
      }
      return result
    }
    throw new Error('Unsupported network action.')
  }
  async requestApi(pageId, requestId, url, method, headers, query, body, bodyPatch, maxBodyBytes = 64 * 1024, files, downloadPath, timeoutMs, maxRedirects) {
    let context
    let baseUrl = 'http://localhost'
    if (pageId) {
      const page = await this.page(pageId)
      context = page.context()
      baseUrl = page.url()
    } else {
      context = await this.ensureContext()
      const firstPage = this.pages.values().next().value
      if (firstPage) baseUrl = firstPage.url()
    }
    let template
    if (requestId) {
      if (pageId) {
        const entries = this.networkEntries.get(pageId)
        if (!entries) throw new Error('Unknown page id.')
        template = entries.find(item => item.id === requestId)
      } else {
        for (const entries of this.networkEntries.values()) {
          template = entries.find(item => item.id === requestId)
          if (template) break
        }
      }
      if (!template) throw new Error('Unknown or expired network request id.')
    }
    if (!url && !template) throw new Error('Provide url or a captured requestId.')
    const target = new URL(url || template.request.url(), baseUrl)
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) throw new Error('Use an HTTP(S) URL without embedded credentials.')
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : {}
    const allowAuth = isAuthExposedForUrl(target.href, configured)
    applyQueryParams(target, query)
    const inherited = template ? await template.request.allHeaders().catch(() => template.request.headers()) : {}
    const requestHeaders = mergeRequestHeaders(inherited, assertStringRecord(headers, 'headers', allowAuth))
    const requestMethod = String(method || template?.method || 'GET').toUpperCase()

    let data
    let multipart
    if (files && isPlainObject(files)) {
      multipart = {}
      for (const [fieldName, fileSpec] of Object.entries(files)) {
        if (typeof fileSpec === 'string') {
          multipart[fieldName] = { name: basename(fileSpec), buffer: await readFile(fileSpec) }
        } else if (isPlainObject(fileSpec) && fileSpec.path) {
          multipart[fieldName] = {
            name: fileSpec.name || basename(fileSpec.path),
            mimeType: fileSpec.mimeType,
            buffer: await readFile(fileSpec.path),
          }
        }
      }
      if (body !== undefined) {
        const formValues = isPlainObject(body) ? body : (typeof body === 'string' ? parseJsonSafe(body || '{}', 'body') : {})
        for (const [k, v] of Object.entries(formValues)) {
          if (!multipart[k]) multipart[k] = String(v)
        }
      }
    } else if (body !== undefined) {
      if (isPlainObject(body) || Array.isArray(body)) {
        data = JSON.stringify(body)
        if (!Object.keys(requestHeaders).some(k => k.toLowerCase() === 'content-type')) {
          requestHeaders['content-type'] = 'application/json'
        }
      } else {
        const strBody = String(body)
        data = strBody
        if (!Object.keys(requestHeaders).some(k => k.toLowerCase() === 'content-type')) {
          const trimmed = strBody.trim()
          if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
            try {
              JSON.parse(trimmed)
              requestHeaders['content-type'] = 'application/json'
            } catch { /* not valid JSON, leave as is */ }
          }
        }
      }
    } else if (bodyPatch !== undefined) {
      if (!template) throw new Error('bodyPatch requires a captured requestId.')
      const patch = typeof bodyPatch === 'string' ? parseJsonSafe(bodyPatch, 'bodyPatch') : bodyPatch
      if (!isPlainObject(patch)) throw new Error('bodyPatch must be a JSON object.')

      const rawPostData = template.request.postData() || ''
      const existingContentType = Object.entries(requestHeaders).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || ''

      if (existingContentType.includes('application/x-www-form-urlencoded')) {
        const formParams = new URLSearchParams(rawPostData)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === undefined) {
            formParams.delete(k)
          } else {
            formParams.set(k, String(v))
          }
        }
        data = formParams.toString()
      } else {
        const original = rawPostData ? parseJsonSafe(rawPostData, 'captured request body') : {}
        if (!isPlainObject(original)) throw new Error('Captured body is not a valid JSON object; cannot apply bodyPatch.')
        data = JSON.stringify(mergeJson(original, patch))
        if (!Object.keys(requestHeaders).some(k => k.toLowerCase() === 'content-type')) {
          requestHeaders['content-type'] = 'application/json'
        }
      }
    } else if (template && !['GET', 'HEAD'].includes(requestMethod)) {
      data = template.request.postDataBuffer() ?? undefined
    }

    const startedAt = Date.now()
    const fetchOptions = {
      method: requestMethod,
      headers: requestHeaders,
      failOnStatusCode: false,
      timeout: Number(timeoutMs) > 0 ? Number(timeoutMs) : configured.timeoutMs,
      ignoreHTTPSErrors: Boolean(configured.ignoreHTTPSErrors),
    }
    if (maxRedirects !== undefined) fetchOptions.maxRedirects = Math.max(0, Number(maxRedirects))
    if (multipart) fetchOptions.multipart = multipart
    else if (data !== undefined) fetchOptions.data = data

    let response
    try {
      response = await context.request.fetch(target.href, fetchOptions)
    } catch (err) {
      const durationMs = Math.max(0, Date.now() - startedAt)
      if (pageId && this.networkEntries.has(pageId)) {
        const generatedReqId = `req-api-${randomUUID().slice(0, 8)}`
        const netTarget = networkUrl(target.href)
        const failedEntry = {
          id: generatedReqId,
          pageId,
          method: requestMethod,
          resourceType: 'fetch',
          url: netTarget.url,
          queryKeys: netTarget.queryKeys,
          startedAt,
          durationMs,
          state: 'failed',
          status: 0,
          failure: cleanText(err.message, 300),
          request: {
            url: () => target.href,
            method: () => requestMethod,
            headers: () => requestHeaders,
            allHeaders: async () => requestHeaders,
            postData: () => (typeof data === 'string' ? data : Buffer.isBuffer(data) ? data.toString('utf8') : ''),
            postDataBuffer: () => (Buffer.isBuffer(data) ? data : typeof data === 'string' ? Buffer.from(data) : null),
          },
        }
        const pageEntries = this.networkEntries.get(pageId)
        pageEntries.push(failedEntry)
        while (pageEntries.length > MAX_NETWORK_ENTRIES) pageEntries.shift()
      }
      return compactJson({
        pageId: pageId || undefined, requestId: requestId || undefined, method: requestMethod,
        url: safeUrl(target.href), queryKeys: networkUrl(target.href).queryKeys,
        status: 0, ok: false, durationMs, error: 'network_error', failure: cleanText(err.message, 300),
      })
    }
    const responseHeaders = response.headers()
    const contentType = cleanText(responseHeaders['content-type'], 160)
    const durationMs = Math.max(0, Date.now() - startedAt)
    const result = {
      pageId: pageId || undefined, requestId: requestId || undefined, method: requestMethod, url: safeUrl(response.url()), queryKeys: networkUrl(response.url()).queryKeys,
      status: response.status(), statusText: cleanText(response.statusText(), 120), ok: response.ok(), durationMs,
      contentType, responseHeaders: redactHeaders(responseHeaders, allowAuth),
    }

    const isText = TEXT_CONTENT_TYPE.test(contentType)
    let responseBodyBuffer
    let parsedJson
    let bodyText
    if (!downloadPath && isText && response.status() !== 204) {
      const outputLimit = Math.min(Math.max(Number(maxBodyBytes) || 64 * 1024, 1), MAX_NETWORK_BODY_BYTES)
      const declared = Number(responseHeaders['content-length'])
      if (!Number.isFinite(declared) || declared <= MAX_NETWORK_BODY_READ_BYTES) {
        responseBodyBuffer = await response.body().catch(() => undefined)
        if (responseBodyBuffer && responseBodyBuffer.length <= MAX_NETWORK_BODY_READ_BYTES) {
          bodyText = responseBodyBuffer.subarray(0, outputLimit).toString('utf8')
          if (contentType.includes('json')) {
            try { parsedJson = JSON.parse(bodyText) } catch { /* ignore non-standard json */ }
          }
        }
      }
    }

    // 将重发请求闭环记录进当前 page 的 networkEntries，便于后续审查或二次重发
    if (pageId && this.networkEntries.has(pageId)) {
      const generatedReqId = `req-api-${randomUUID().slice(0, 8)}`
      const netTarget = networkUrl(response.url())
      const synthEntry = {
        id: generatedReqId,
        pageId,
        method: requestMethod,
        resourceType: 'fetch',
        url: netTarget.url,
        queryKeys: netTarget.queryKeys,
        startedAt,
        durationMs,
        state: 'finished',
        status: response.status(),
        statusText: cleanText(response.statusText(), 120),
        contentType,
        request: {
          url: () => target.href,
          method: () => requestMethod,
          headers: () => requestHeaders,
          allHeaders: async () => requestHeaders,
          postData: () => (typeof data === 'string' ? data : Buffer.isBuffer(data) ? data.toString('utf8') : ''),
          postDataBuffer: () => (Buffer.isBuffer(data) ? data : typeof data === 'string' ? Buffer.from(data) : null),
        },
        response: {
          url: () => response.url(),
          status: () => response.status(),
          statusText: () => response.statusText(),
          headers: () => responseHeaders,
          allHeaders: async () => responseHeaders,
          body: async () => responseBodyBuffer || response.body(),
        },
      }
      const pageEntries = this.networkEntries.get(pageId)
      pageEntries.push(synthEntry)
      while (pageEntries.length > MAX_NETWORK_ENTRIES) pageEntries.shift()
      result.recordedRequestId = generatedReqId
    }

    const finish = value => {
      if (pageId) {
        this.record(pageId, compactJson({ type: 'request', method: requestMethod, origin: target.origin, path: target.pathname,
          queryKeys: [...new Set(target.searchParams.keys())].slice(0, 30), bodyKeys: jsonKeys(data), usedTemplate: Boolean(template), status: response.status() }))
      }
      return compactJson(value)
    }

    if (downloadPath || (!isText && response.status() !== 204)) {
      const buffer = responseBodyBuffer || await response.body()
      const downloadsDir = join(this.home, 'downloads')
      const defaultId = `req-api-${randomUUID().slice(0, 8)}`
      const savePath = resolveDownloadPath(downloadPath, downloadsDir, contentType, defaultId)
      await mkdir(dirname(savePath), { recursive: true })
      await writeFile(savePath, buffer)
      return finish({
        ...result,
        bodyAvailable: false,
        downloaded: {
          path: savePath,
          bytes: buffer.length,
          contentType,
        },
      })
    }

    if (!isText) return finish({
      ...result,
      bodyAvailable: false,
      isBinary: true,
      notice: `该响应为非文本二进制数据 (${contentType || 'binary'})。如需获取该文件，可在参数中提供 downloadPath 将其完整保存到本地文件。`,
    })
    const outputLimit = Math.min(Math.max(Number(maxBodyBytes) || 64 * 1024, 1), MAX_NETWORK_BODY_BYTES)
    const declared = Number(responseHeaders['content-length'])
    const isOverReadLimit = (Number.isFinite(declared) && declared > MAX_NETWORK_BODY_READ_BYTES) || (responseBodyBuffer && responseBodyBuffer.length > MAX_NETWORK_BODY_READ_BYTES)

    let finalBody
    if (bodyText !== undefined) {
      finalBody = bodyText.slice(0, outputLimit)
    } else if (responseBodyBuffer) {
      finalBody = responseBodyBuffer.subarray(0, outputLimit).toString('utf8')
    } else {
      const buf = await response.body().catch(() => null)
      finalBody = buf ? buf.subarray(0, outputLimit).toString('utf8') : ''
    }
    const totalBytes = responseBodyBuffer ? responseBodyBuffer.length : (Number.isFinite(declared) ? declared : finalBody.length)
    const isTruncated = totalBytes > outputLimit || isOverReadLimit

    const responsePayload = {
      ...result,
      bodyAvailable: true,
      body: finalBody,
      json: parsedJson,
      bytes: totalBytes,
      truncated: isTruncated,
    }
    if (isOverReadLimit) {
      responsePayload.bodyTooLarge = true
    }
    if (isTruncated) {
      responsePayload.notice = `响应内容已截断（当前显示前 ${outputLimit} 字节，总计 ${totalBytes} 字节）。如需完整响应内容，可传入 downloadPath 参数将其完整保存为本地文件。`
    }

    return finish(responsePayload)
  }
  async resolveScope(frame, scopeCss) {
    const locator = frame.locator(assertCss(scopeCss)); const configured = await this.settings.read(); await locator.first().waitFor({ state: 'visible', timeout: configured.timeoutMs })
    if (await locator.count() !== 1 || !(await locator.isVisible())) throw new Error('scopeCss must identify one visible element or container.'); return locator
  }
  trackFrame(pageId, frame) {
    const known = this.frameIds.get(frame); if (known && this.frames.has(known)) return this.frames.get(known)
    const id = `frame-${randomUUID().slice(0, 8)}`; const item = { id, pageId, frame, revision: 0 }; this.frameIds.set(frame, id); this.frames.set(id, item); return item
  }
  bumpFrame(pageId, frame) { const item = this.trackFrame(pageId, frame); item.revision += 1 }
  dropFrame(frame) { const id = this.frameIds.get(frame); if (!id) return; this.frames.delete(id); this.frameIds.delete(frame); void this.dropRefs(target => target.frameId === id) }
  resolveFrame(pageId, page, requestedFrameId) { const item = requestedFrameId ? this.frames.get(requestedFrameId) : this.trackFrame(pageId, page.mainFrame()); if (!item || item.pageId !== pageId || item.frame.isDetached()) throw new Error('Unknown or detached frame id.'); return item }
  async frameSummary(pageId, frame) {
    const item = this.trackFrame(pageId, frame); let counts = { interactiveCount: 0, candidateCount: 0 }
    try { counts = await frame.locator('body').evaluate(body => { const visible = element => { const box = element.getBoundingClientRect(); const style = getComputedStyle(element); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' }; const named = element => (element.getAttribute('aria-label') || element.innerText || element.getAttribute('title') || '').trim(); const primary = new Set([...body.querySelectorAll('a[href],button,input,textarea,select,[role],[contenteditable="true"],summary,label[for],[tabindex]')].filter(visible)); const candidateCount = [...body.querySelectorAll('[onclick],li,div,span')].filter(element => visible(element) && !primary.has(element) && named(element) && (element.hasAttribute('onclick') || getComputedStyle(element).cursor === 'pointer' && (!element.parentElement || getComputedStyle(element.parentElement).cursor !== 'pointer'))).length; return { interactiveCount: primary.size, candidateCount } }) } catch { /* frame is still loading */ }
    return { frameId: item.id, name: cleanText(frame.name(), 160), url: safeUrl(frame.url()), interactiveCount: Math.min(counts.interactiveCount, 999), candidateCount: Math.min(counts.candidateCount, 999), childFrameCount: frame.childFrames().length }
  }
  trajectory(pageId) { const value = this.trajectories.get(pageId); if (!value) throw new Error('The current page has no browser trajectory.'); return structuredClone(value) }
  record(pageId, step) { const value = this.trajectories.get(pageId); if (!value) return; value.steps.push(step); if (value.steps.length > 100) value.steps.splice(1, value.steps.length - 100) }
  async screenshot(pageId) { const page = await this.page(pageId); const id = pageId || this.track(page); const directory = join(this.home, 'screenshots'); await mkdir(directory, { recursive: true }); const path = join(directory, `${Date.now()}.png`); await page.screenshot({ path, fullPage: false }); void pruneOldFiles(directory, 80); return { pageId: id, path, url: safeUrl(page.url()) } }
  async visualAct(options = {}) {
    const page = await this.page(options.pageId)
    const id = this.track(page)
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : defaults
    const highlight = options.highlight !== undefined ? options.highlight : (configured.visualHighlight ?? true)
    const result = await executeVisualAct(page, { ...options, highlight, timeoutMs: options.timeoutMs ?? configured.timeoutMs })
    this.record(id, { type: 'visual_act', action: result.action, x: result.coordinates.x, y: result.coordinates.y })
    return { pageId: id, ...result }
  }
  async visualScreenshot(options = {}) {
    const page = await this.page(options.pageId)
    const id = this.track(page)
    const result = await captureVisualScreenshot(page, this.home, { ...options, pageId: id })
    if (result.marks) {
      this.vision.saveMarks(id, result.marks, Boolean(options.fullPage), page.url())
    }
    return { pageId: id, ...result }
  }
  async visualClick(options = {}) {
    const page = await this.page(options.pageId)
    const id = this.track(page)
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : defaults
    const highlight = options.highlight !== undefined ? options.highlight : (configured.visualHighlight ?? true)
    const result = await this.vision.groundAndClick(page, { ...options, highlight, pageId: id })
    if (result?.coordinates) {
      this.record(id, { type: 'visual_click', action: result.action, x: result.coordinates.x, y: result.coordinates.y })
    }
    return { pageId: id, ...result }
  }
  async pruneRefs() {
    const now = Date.now()
    await this.dropRefs(target => now - target.createdAt > REF_TTL_MS)
    // Enforce MAX_REFS per pageId so scanning one tab never evicts another tab's live refs
    const byPage = new Map()
    for (const [ref, target] of this.refs) {
      const bucketKey = target?.pageId ?? '__global__'
      let bucket = byPage.get(bucketKey)
      if (!bucket) {
        bucket = []
        byPage.set(bucketKey, bucket)
      }
      bucket.push([ref, target])
    }
    const disposing = []
    for (const bucket of byPage.values()) {
      const excess = bucket.length - MAX_REFS
      for (let i = 0; i < excess; i += 1) {
        const [ref, target] = bucket[i]
        this.refs.delete(ref)
        disposing.push(target.handle.dispose().catch(() => {}))
      }
    }
    if (disposing.length > 0) await Promise.all(disposing)
  }
  async dropRefs(predicate) { const disposing = []; for (const [ref, target] of this.refs) if (predicate(target)) { this.refs.delete(ref); disposing.push(target.handle.dispose().catch(() => {})) }; await Promise.all(disposing) }
  async dropPage(id) {
    this.pages.delete(id)
    await this.dropRefs(item => item.pageId === id)
    for (const [frameId, item] of this.frames) if (item.pageId === id) this.frames.delete(frameId)
    this.trajectories.delete(id)
    this.networkEntries.delete(id)
    this.consoleEntries.delete(id)
    this.latestSnapshotMode.delete(id)
    this.ariaRefMeta.delete(id)
  }
  async resetContext(context) {
    if (this.context === context) {
      this.context = undefined
      this.cdpBrowser = undefined
      this.isAttached = false
    }
    await this.dropRefs(() => true)
    this.pages.clear()
    this.trajectories.clear()
    this.frames.clear()
    this.frameIds = new WeakMap()
    this.networkEntries.clear()
    this.networkRequests = new WeakMap()
    this.consoleEntries.clear()
    this.latestSnapshotMode.clear()
    this.ariaRefMeta.clear()
    this.routes.clear()
    this.snapshots.clear()
  }
  async dispose() {
    this.lifecycleEpoch += 1
    const creating = this.contextPromise
    const context = this.context
    const cdpBrowser = this.cdpBrowser
    const attached = this.isAttached
    this.context = undefined
    this.cdpBrowser = undefined
    this.isAttached = false
    if (creating) await creating.catch(() => {})
    await this.resetContext(context)
    // In CDP attach mode, only disconnect the CDP session — never close the user's running browser.
    if (attached && cdpBrowser) {
      await cdpBrowser.close().catch(() => {})
    } else if (context) {
      await context.close().catch(() => {})
    }
  }
  async rebindRef(frame, target) {
    try {
      const handle = await frame.evaluateHandle(({ targetPath, expectedRole, expectedName }) => {
        function resolvePath(pathStr) {
          if (!pathStr || !pathStr.startsWith('body')) return null
          const sub = pathStr.replace(/^body>?/, '')
          if (!sub) return document.body
          const segments = sub.split('>')
          let current = document.body
          for (const segment of segments) {
            if (!segment || !current) return null
            const match = segment.match(/^([a-z0-9_-]+)(?:#(.+))?:nth-of-type\((\d+)\)$/i)
            if (!match) {
              try {
                const container = current.shadowRoot || current
                current = container.querySelector(`:scope > ${segment}`) || container.querySelector(segment)
              } catch {
                return null
              }
              continue
            }
            const tagName = match[1].toUpperCase()
            const index = parseInt(match[3], 10) - 1
            const container = current.shadowRoot || current
            const children = Array.from(container.children).filter(el => el.tagName === tagName)
            if (index >= 0 && index < children.length) {
              current = children[index]
            } else {
              return null
            }
          }
          return current
        }

        const clean = value => String(value || '').trim().replace(/\s+/g, ' ').slice(0, 160)
        const checkFp = element => {
          if (!element || !element.isConnected) return false
          const scope = element.getRootNode?.() || document
          const labelled = clean(String(element.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => {
            const node = scope.getElementById?.(id) || document.getElementById(id)
            return node?.innerText || node?.textContent || ''
          }).filter(Boolean).join(' '))
          const inputValue = element.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes((element.type || '').toLowerCase()) ? clean(element.value) : ''
          const ownText = ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) ? '' : clean(element.innerText)
          const name = clean(element.getAttribute('aria-label')) || labelled || clean([...element.labels || []].map(label => label.innerText || label.textContent).join(' ')) || clean(element.getAttribute('placeholder')) || inputValue || ownText || clean(element.getAttribute('title'))
          const role = element.getAttribute('role') || (element.tagName === 'INPUT'
            ? ({ checkbox: 'checkbox', radio: 'radio', range: 'slider', number: 'spinbutton', button: 'button', submit: 'button', reset: 'button', file: 'button' })[(element.type || 'text').toLowerCase()] || 'textbox'
            : ({ A: 'link', BUTTON: 'button', TEXTAREA: 'textbox', SELECT: 'combobox', LI: 'listitem', SUMMARY: 'button', LABEL: 'label' }[element.tagName] || element.tagName.toLowerCase()))
          return role === expectedRole && name === expectedName
        }

        const elByPath = resolvePath(targetPath)
        if (elByPath && checkFp(elByPath)) return elByPath

        const lastSegment = targetPath ? targetPath.split('>').pop() : ''
        const idMatch = lastSegment ? lastSegment.match(/#(.+?):nth-of-type\(\d+\)$/) || lastSegment.match(/#([^:>]+)/) : null
        if (idMatch) {
          const elById = document.getElementById(idMatch[1])
          if (elById && checkFp(elById)) return elById
        }

        const selector = 'a[href],button,input,textarea,select,[role],[contenteditable="true"],summary,label[for],[tabindex]'
        const roots = [document.body]
        for (let i = 0; i < roots.length; i += 1) {
          const scope = roots[i]
          if (!scope) continue
          for (const el of scope.querySelectorAll('*')) {
            if (el.shadowRoot) roots.push(el.shadowRoot)
          }
        }
        const candidates = roots.flatMap(scope => scope ? Array.from(scope.querySelectorAll(selector)) : [])
        const matched = candidates.filter(checkFp)
        if (matched.length === 1) return matched[0]

        return null
      }, { targetPath: target.path, expectedRole: target.role, expectedName: target.name })

      const el = handle.asElement()
      if (!el) {
        await handle.dispose().catch(() => {})
        return null
      }
      return el
    } catch {
      return null
    }
  }
  async collectDownloads(sinceIndex, pageId) {
    const entries = this.downloads.slice(sinceIndex).filter(item => item.pageId === pageId)
    await Promise.all(entries.map(entry => entry._savePromise
      ? Promise.race([entry._savePromise, new Promise(resolve => setTimeout(resolve, 3000))])
      : Promise.resolve()))
    return entries.map(({ pageId: pid, suggestedFilename, state, path, error }) => compactJson({
      pageId: pid,
      suggestedFilename,
      state,
      path,
      error,
    }))
  }
  async listLivePages() {
    if (!this.context || this.pages.size === 0) {
      return { active: Boolean(this.context), pages: [] }
    }
    const pages = await Promise.all([...this.pages].map(async ([id, page]) => ({
      id,
      url: safeUrl(page.url()),
      rawUrl: (() => { try { const u = new URL(page.url()); return ['http:', 'https:'].includes(u.protocol) ? u.href : page.url() } catch { return page.url() } })(),
      title: cleanText(await page.title().catch(() => ''), 200),
      viewport: page.viewportSize() || undefined,
    })))
    return { active: true, pages }
  }
  async captureLiveFrame(requestedPageId, options = {}) {
    const live = await this.listLivePages()
    const pageId = (requestedPageId && live.pages.some(p => p.id === requestedPageId))
      ? requestedPageId
      : live.pages[0]?.id || ''
    if (!pageId) return { active: live.active, pageId: '', pages: live.pages, frame: null }
    const page = this.pages.get(pageId)
    if (!page || page.isClosed?.()) return { active: live.active, pageId: '', pages: live.pages, frame: null }
    const quality = Math.min(Math.max(Number(options.quality) || 65, 25), 90)
    const vp = page.viewportSize() || {}
    let data = ''
    try {
      const buf = await page.screenshot({ type: 'jpeg', quality, fullPage: false, timeout: 3000 })
      if (buf?.length) data = buf.toString('base64')
    } catch {}
    return {
      active: live.active,
      pageId,
      pages: live.pages,
      frame: data ? {
        pageId,
        data,
        width: vp.width || 1280,
        height: vp.height || 800,
        url: safeUrl(page.url()),
        timestamp: Date.now(),
      } : null,
    }
  }
  async attachScreencast(requestedPageId, onFrame, options = {}) {
    if (!this.context || this.pages.size === 0) return null
    let pageId = requestedPageId && this.pages.has(requestedPageId)
      ? requestedPageId
      : this.pages.keys().next().value
    const page = this.pages.get(pageId)
    if (!page || page.isClosed?.()) return null
    const context = page.context?.()
    if (!context || typeof context.newCDPSession !== 'function') return null

    let cdp = await context.newCDPSession(page)
    let stopped = false
    let restarting = false
    const quality = Math.min(Math.max(Number(options.quality) || 65, 25), 90)
    const maxWidth = Math.min(Math.max(Number(options.maxWidth) || 1280, 320), 1920)
    const maxHeight = Math.min(Math.max(Number(options.maxHeight) || 800, 240), 1200)

    const emitFrame = (data, meta = {}) => {
      if (stopped || !data) return
      const vp = page.viewportSize() || {}
      onFrame({
        pageId,
        data,
        width: meta.deviceWidth || vp.width || maxWidth,
        height: meta.deviceHeight || vp.height || maxHeight,
        url: safeUrl(page.url()),
        timestamp: Date.now(),
      })
    }

    const onScreencastFrame = async payload => {
      if (stopped) return
      if (payload?.sessionId !== undefined) {
        cdp?.send('Page.screencastFrameAck', { sessionId: payload.sessionId }).catch(() => {})
      }
      if (payload?.data) emitFrame(payload.data, payload.metadata)
    }

    const captureImmediateFrame = async () => {
      if (stopped || page.isClosed?.()) return
      try {
        const snap = await cdp?.send('Page.captureScreenshot', { format: 'jpeg', quality })
        if (snap?.data) {
          emitFrame(snap.data)
          return
        }
      } catch {}
      try {
        const buf = await page.screenshot({ type: 'jpeg', quality, fullPage: false })
        if (buf?.length) emitFrame(buf.toString('base64'))
      } catch {}
    }

    const startOnCurrentSession = async () => {
      await cdp.send('Page.startScreencast', {
        format: 'jpeg',
        quality,
        maxWidth,
        maxHeight,
        everyNthFrame: 1,
      })
    }

    const restartAfterNavigation = async () => {
      if (stopped || restarting || page.isClosed?.()) return
      restarting = true
      try {
        await new Promise(resolve => setTimeout(resolve, 120))
        if (stopped || page.isClosed?.()) return
        try {
          await cdp.send('Page.stopScreencast').catch(() => {})
          await startOnCurrentSession()
        } catch {
          // Cross-site navigation may swap targets; recreate CDP session cleanly
          const oldCdp = cdp
          oldCdp?.off?.('Page.screencastFrame', onScreencastFrame)
          await oldCdp?.detach?.().catch(() => {})
          if (stopped || page.isClosed?.()) return
          cdp = await context.newCDPSession(page)
          cdp.on('Page.screencastFrame', onScreencastFrame)
          await startOnCurrentSession().catch(() => {})
        }
        await captureImmediateFrame()
      } finally {
        restarting = false
      }
    }

    cdp.on('Page.screencastFrame', onScreencastFrame)
    const onFrameNavigated = frame => {
      if (!stopped && frame === page.mainFrame()) void restartAfterNavigation()
    }
    const onPageLoaded = () => {
      if (!stopped) void captureImmediateFrame()
    }
    const onClose = () => { void stop() }
    page.on?.('framenavigated', onFrameNavigated)
    page.on?.('domcontentloaded', onPageLoaded)
    page.on?.('load', onPageLoaded)
    page.once('close', onClose)

    const stop = async () => {
      if (stopped) return
      stopped = true
      page.off?.('framenavigated', onFrameNavigated)
      page.off?.('domcontentloaded', onPageLoaded)
      page.off?.('load', onPageLoaded)
      page.off?.('close', onClose)
      cdp?.off?.('Page.screencastFrame', onScreencastFrame)
      await cdp?.send('Page.stopScreencast').catch(() => {})
      await cdp?.detach?.().catch(() => {})
    }

    try {
      await startOnCurrentSession()
      // Emit one immediate frame so static pages render right away without waiting for next repaint
      await captureImmediateFrame()
    } catch (err) {
      await stop()
      throw err
    }
    return { pageId, stop }
  }
  async ensureLocalCdpReady() {
    if (this.context) return
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : defaults
    if (configured.connectionMode !== 'cdp') return
    const endpoint = String(configured.cdpEndpoint || '').trim()
    let port = 9222
    if (endpoint) {
      let parsed
      try { parsed = new URL(endpoint) } catch { return }
      if (!['http:', 'https:'].includes(parsed.protocol)) return
      const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase()
      if (!['127.0.0.1', 'localhost', '::1'].includes(host)) return
      if (parsed.port) {
        const candidate = Number(parsed.port)
        if (!Number.isInteger(candidate) || candidate < 1024 || candidate > 65535) return
        port = candidate
      }
      const existing = await probeCdpHttp(endpoint, 1500)
      if (existing.ok) return
    }
    const launched = await this.launchDebugBrowser(port)
    if (launched?.endpoint && launched.endpoint !== endpoint && typeof this.settings?.write === 'function') {
      await this.settings.write({ ...configured, connectionMode: 'cdp', cdpEndpoint: launched.endpoint })
    }
  }
  async liveInput(payload = {}) {
    const action = String(payload.action || '')
    if (action === 'open-blank' || action === 'new-tab') {
      await this.ensureLocalCdpReady()
      const context = await this.ensureContext()
      const page = (action === 'open-blank' && this.pages.size > 0)
        ? this.pages.values().next().value
        : await context.newPage()
      const pageId = this.track(page)
      const live = await this.listLivePages()
      return { ok: true, pageId, ...live }
    }
    if (action === 'close-tab') {
      const targetId = payload.pageId
      if (!targetId || !this.pages.has(targetId)) throw new Error('Unknown page id.')
      await this.pages.get(targetId).close()
      const live = await this.listLivePages()
      return { ok: true, ...live }
    }
    const targetId = payload.pageId && this.pages.has(payload.pageId)
      ? payload.pageId
      : this.pages.keys().next().value
    if (!targetId) throw new Error('No active browser page.')
    const page = this.pages.get(targetId)
    if (!page || page.isClosed?.()) throw new Error('Active page is closed.')

    if (action === 'navigate') {
      let rawUrl = String(payload.url || '').trim()
      if (!rawUrl) throw new Error('URL is required.')
      if (!/^[a-z][a-z0-9+.-]*:/i.test(rawUrl)) rawUrl = `https://${rawUrl}`
      const parsed = new URL(rawUrl)
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error('Use an HTTP(S) URL without embedded credentials.')
      }
      await page.goto(parsed.href, { waitUntil: 'domcontentloaded' })
      return { ok: true, pageId: targetId, ...(await this.listLivePages()) }
    }
    if (action === 'back') {
      await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => null)
      return { ok: true, pageId: targetId, ...(await this.listLivePages()) }
    }
    if (action === 'forward') {
      await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => null)
      return { ok: true, pageId: targetId, ...(await this.listLivePages()) }
    }
    if (action === 'reload') {
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => null)
      return { ok: true, pageId: targetId, ...(await this.listLivePages()) }
    }

    const resolveLivePoint = async () => {
      const vp = page.viewportSize() || await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight })).catch(() => ({ width: 1280, height: 800 }))
      const w = Math.max(vp.width || 1280, 1)
      const h = Math.max(vp.height || 800, 1)
      const nx = Math.max(0, Math.min(1, Number(payload.nx) || 0))
      const ny = Math.max(0, Math.min(1, Number(payload.ny) || 0))
      return { x: Math.round(nx * (w - 1)), y: Math.round(ny * (h - 1)) }
    }

    if (action === 'mouse') {
      const { x, y } = await resolveLivePoint()
      const button = ['left', 'right', 'middle'].includes(payload.button) ? payload.button : 'left'
      const eventType = String(payload.eventType || 'click')
      if (eventType === 'move') await page.mouse.move(x, y)
      else if (eventType === 'down') { await page.mouse.move(x, y); await page.mouse.down({ button }) }
      else if (eventType === 'up') { await page.mouse.move(x, y); await page.mouse.up({ button }) }
      else if (eventType === 'dblclick') await page.mouse.dblclick(x, y, { button })
      else await page.mouse.click(x, y, { button })
      return { ok: true, pageId: targetId, x, y }
    }
    if (action === 'wheel') {
      const { x, y } = await resolveLivePoint()
      const dx = Number.isFinite(Number(payload.deltaX)) ? Number(payload.deltaX) : 0
      const dy = Number.isFinite(Number(payload.deltaY)) ? Number(payload.deltaY) : 0
      await page.mouse.move(x, y)
      await page.mouse.wheel(dx, dy)
      return { ok: true, pageId: targetId }
    }
    if (action === 'key') {
      if (typeof payload.text === 'string' && payload.text.length > 0) {
        await page.keyboard.insertText(payload.text)
      } else if (typeof payload.key === 'string' && payload.key.length > 0) {
        await page.keyboard.press(payload.key)
      } else {
        throw new Error('key or text is required.')
      }
      return { ok: true, pageId: targetId }
    }
    throw new Error(`Unsupported live input action: ${action}`)
  }
  async viewport(options = {}) {
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : defaults
    const action = options.action || (options.width !== undefined && options.height !== undefined ? 'set' : 'get')
    if (action === 'get') {
      const page = await this.page(options.pageId)
      const size = page.viewportSize() || { width: configured.width, height: configured.height }
      return compactJson({
        action: 'get',
        pageId: options.pageId || this.track(page),
        width: size.width,
        height: size.height,
      })
    }
    if (action === 'set') {
      const width = Number(options.width)
      const height = Number(options.height)
      if (!Number.isInteger(width) || width < 100 || width > 10000) {
        throw new Error('Invalid width: must be an integer between 100 and 10000.')
      }
      if (!Number.isInteger(height) || height < 100 || height > 10000) {
        throw new Error('Invalid height: must be an integer between 100 and 10000.')
      }
      this.currentViewport = { width, height }
      if (options.pageId) {
        const page = await this.page(options.pageId)
        await page.setViewportSize({ width, height })
        this.record(options.pageId, compactJson({ type: 'viewport', width, height }))
        return compactJson({
          action: 'set',
          pageId: options.pageId,
          width,
          height,
        })
      }
      await this.ensureContext()
      const resizedPages = []
      for (const [id, page] of this.pages) {
        try {
          await page.setViewportSize({ width, height })
          resizedPages.push(id)
          this.record(id, compactJson({ type: 'viewport', width, height }))
        } catch { /* page might be closing */ }
      }
      return compactJson({
        action: 'set',
        width,
        height,
        resizedPages,
        pageCount: resizedPages.length,
      })
    }
    throw new Error('Unsupported viewport action: must be get or set.')
  }
  async setViewport(width, height, pageId) {
    return this.viewport({ action: 'set', width, height, pageId })
  }
  async route(action, options = {}) {
    const context = await this.ensureContext()
    if (action === 'list') {
      return { routes: [...this.routes.values()].map(({ id, type, pattern, resourceTypes }) => ({ id, type, pattern, resourceTypes })) }
    }
    if (action === 'clear') {
      if (options.routeId) {
        const item = this.routes.get(options.routeId)
        if (item) {
          await context.unroute(item.pattern, item.handler).catch(() => {})
          this.routes.delete(options.routeId)
          return { cleared: 1 }
        }
        return { cleared: 0 }
      }
      const count = this.routes.size
      for (const item of this.routes.values()) {
        await context.unroute(item.pattern, item.handler).catch(() => {})
      }
      this.routes.clear()
      return { cleared: count }
    }
    if (action === 'mock') {
      if (!options.urlPattern) throw new Error('urlPattern is required for mock route.')
      const id = `route-${randomUUID().slice(0, 8)}`
      const handler = async route => {
        const bodyContent = typeof options.body === 'object' ? JSON.stringify(options.body) : String(options.body ?? '')
        await route.fulfill({
          status: Number(options.status) || 200,
          headers: options.headers || {},
          contentType: options.contentType || 'application/json',
          body: bodyContent,
        })
      }
      await context.route(options.urlPattern, handler)
      this.routes.set(id, { id, type: 'mock', pattern: options.urlPattern, handler })
      return { id, type: 'mock', pattern: options.urlPattern, status: 'active' }
    }
    if (action === 'block') {
      const hasPattern = Boolean(options.urlPattern)
      const pattern = options.urlPattern || '**/*'
      const hasResourceTypes = Array.isArray(options.resourceTypes) && options.resourceTypes.length > 0
      const resourceTypes = hasResourceTypes ? options.resourceTypes : (hasPattern ? [] : ['image', 'media', 'font'])
      const id = `route-${randomUUID().slice(0, 8)}`
      const handler = async route => {
        const type = route.request().resourceType()
        if (resourceTypes.length === 0 || resourceTypes.includes(type)) {
          await route.abort()
        } else {
          await route.continue()
        }
      }
      await context.route(pattern, handler)
      this.routes.set(id, { id, type: 'block', pattern, resourceTypes, handler })
      return { id, type: 'block', pattern, resourceTypes, status: 'active' }
    }
    throw new Error('Unsupported route action: must be mock, block, list, or clear.')
  }
  async cookies(action, options = {}) {
    const context = await this.ensureContext()
    const configured = typeof this.settings?.read === 'function' ? await this.settings.read() : {}
    if (action === 'list') {
      const urls = options.urls ? (Array.isArray(options.urls) ? options.urls : [options.urls]) : undefined
      const allCookies = await context.cookies(urls)
      const sanitized = allCookies.map(cookie => {
        const allowAuth = cookie.domain ? isAuthExposedForUrl(`https://${cookie.domain.replace(/^\./, '')}`, configured) : false
        return {
          name: cookie.name,
          value: allowAuth ? cookie.value : '[redacted]',
          domain: cookie.domain,
          path: cookie.path,
          expires: cookie.expires,
          httpOnly: cookie.httpOnly,
          secure: cookie.secure,
          sameSite: cookie.sameSite,
        }
      })
      return { count: sanitized.length, cookies: sanitized }
    }
    if (action === 'set') {
      if (!Array.isArray(options.cookies) || options.cookies.length === 0) throw new Error('cookies array is required for set action.')
      await context.addCookies(options.cookies)
      return { success: true, count: options.cookies.length }
    }
    if (action === 'clear') {
      await context.clearCookies({ name: options.name, domain: options.domain, path: options.path })
      return { success: true }
    }
    throw new Error('Unsupported cookies action: must be list, set, or clear.')
  }
}

async function evaluateSnapshot(scope, options) {
  if (typeof scope.evaluateHandle !== 'function') { const raw = await scope.evaluate(projectSnapshot, options); return { raw, handles: raw.elements.map(item => item.handle) } }
  const projection = await scope.evaluateHandle(projectSnapshot, options)
  try {
    const raw = await projection.evaluate(value => ({ ...value, elements: value.elements.map(({ node: _node, ...item }) => item) })); const array = await projection.getProperty('elements')
    try { const properties = await array.getProperties(); const handles = []; for (let index = 0; index < raw.elements.length; index += 1) { const item = properties.get(String(index)); if (!item) { handles.push(undefined); continue }; const node = await item.getProperty('node'); handles.push(node.asElement() || undefined); await item.dispose() }; return { raw, handles } }
    finally { await array.dispose() }
  } finally { await projection.dispose() }
}

async function waitForActionable(handle, maxWaitMs = 1500) {
  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    const isConnected = await handle.evaluate(el => el.isConnected).catch(() => false)
    const isVisible = await handle.isVisible().catch(() => false)
    if (isConnected && isVisible) return true
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  const finalConnected = await handle.evaluate(el => el.isConnected).catch(() => false)
  const finalVisible = await handle.isVisible().catch(() => false)
  return finalConnected && finalVisible
}

function assertAction(action, value, target, files) {
  if (!['click', 'fill', 'select', 'press', 'check', 'uncheck', 'upload'].includes(action)) throw new Error('Unsupported browser action.')
  if (['fill', 'select', 'press'].includes(action) && typeof value !== 'string') throw new Error(`browser_act ${action} requires value.`)
  if (action === 'upload') normalizeUploadFiles(action, files, value)
  if ((action === 'fill' || action === 'select') && target.fieldContext?.confidence === 'ambiguous') throw new Error('Ambiguous form fields cannot be changed until the target is clarified.')
  if (action === 'fill' && !['textbox', 'searchbox', 'spinbutton'].includes(target.role) && !target.isContentEditable) {
    throw new Error('fill requires a text-editable target.')
  }
  if (action === 'select' && target.role !== 'combobox') throw new Error('select requires a combobox target.')
  if (action === 'click' && target.disabled) throw new Error('Disabled targets cannot be clicked.')
}

function normalizeUploadFiles(action, files, value) {
  if (action !== 'upload') return undefined
  const list = Array.isArray(files) ? files.filter(Boolean).map(String)
    : typeof files === 'string' && files.trim() ? [files.trim()]
      : typeof value === 'string' && value.trim() ? [value.trim()]
        : []
  if (list.length === 0) throw new Error('browser_act upload requires files (array of local paths) or value.')
  return list
}

export function computeAriaDelta(beforeText, afterText, maxLines = MAX_DELTA_LINES) {
  if (typeof beforeText !== 'string' || typeof afterText !== 'string') return undefined
  if (beforeText === afterText) return undefined
  const normalizeLine = line => line.trim()
  const beforeCounts = new Map()
  for (const raw of beforeText.split(/\r?\n/)) {
    const line = normalizeLine(raw)
    if (!line) continue
    beforeCounts.set(line, (beforeCounts.get(line) ?? 0) + 1)
  }
  const afterCounts = new Map()
  for (const raw of afterText.split(/\r?\n/)) {
    const line = normalizeLine(raw)
    if (!line) continue
    afterCounts.set(line, (afterCounts.get(line) ?? 0) + 1)
  }
  const added = []
  const removed = []
  for (const [line, count] of afterCounts) {
    const diff = count - (beforeCounts.get(line) ?? 0)
    for (let i = 0; i < diff; i += 1) added.push(line)
  }
  for (const [line, count] of beforeCounts) {
    const diff = count - (afterCounts.get(line) ?? 0)
    for (let i = 0; i < diff; i += 1) removed.push(line)
  }
  if (added.length === 0 && removed.length === 0) return undefined
  return compactJson({
    added: added.slice(0, maxLines),
    removed: removed.slice(0, maxLines),
    truncated: added.length > maxLines || removed.length > maxLines || undefined,
  })
}

async function waitBrieflyForDomSettle(page, beforeUrl = '', action = '') {
  if (typeof page?.waitForTimeout !== 'function') return
  const mayNavigate = action === 'click' || action === 'press' || action === 'batch'
  if (!mayNavigate) {
    await page.waitForTimeout(100).catch(() => {})
    return
  }
  const deadline = Date.now() + 900
  const startedAt = Date.now()
  let urlChanged = false
  // Wait briefly for SPA/Turbo navigation or async DOM updates to start and settle.
  while (Date.now() < deadline) {
    const currentUrl = safeUrl(page.url?.() || '')
    if (beforeUrl && currentUrl && currentUrl !== beforeUrl) {
      urlChanged = true
      await page.waitForLoadState?.('domcontentloaded', { timeout: 600 }).catch(() => {})
      await page.waitForTimeout(180).catch(() => {})
      return
    }
    if (Date.now() - startedAt >= 180) {
      if (typeof page.evaluate === 'function') {
        const settled = await page.evaluate(() => new Promise(resolve => {
          let timer = setTimeout(() => { observer.disconnect(); resolve(true) }, 140)
          const cap = setTimeout(() => { observer.disconnect(); clearTimeout(timer); resolve(false) }, 450)
          const observer = new MutationObserver(() => {
            clearTimeout(timer)
            timer = setTimeout(() => { observer.disconnect(); clearTimeout(cap); resolve(true) }, 140)
          })
          if (document.body) observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
          else { clearTimeout(timer); clearTimeout(cap); resolve(true) }
        })).catch(() => true)
        const afterCheckUrl = safeUrl(page.url?.() || '')
        if (beforeUrl && afterCheckUrl && afterCheckUrl !== beforeUrl && !urlChanged) {
          await page.waitForLoadState?.('domcontentloaded', { timeout: 500 }).catch(() => {})
          await page.waitForTimeout(150).catch(() => {})
          return
        }
        if (settled) return
      } else {
        return
      }
    }
    await page.waitForTimeout(60).catch(() => {})
  }
}

export function losslessJson(value) {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') return undefined
  if (typeof value === 'number' && !Number.isFinite(value)) return null
  if (Array.isArray(value)) return value.map(item => losslessJson(item) ?? null)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) => { const normalized = losslessJson(item); return normalized === undefined ? [] : [[key, normalized]] }))
}

function compactJson(value) { return losslessJson(value) }
function cleanText(value, max) { return String(value || '').replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '').trim().replace(/\s+/g, ' ').slice(0, max) }
function safeUrl(value) { try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? `${url.origin}${url.pathname}` : url.protocol } catch { return '' } }
function networkUrl(value) { try { const url = new URL(value); return { url: safeUrl(value), queryKeys: [...new Set(url.searchParams.keys())].slice(0, 30) } } catch { return { url: safeUrl(value), queryKeys: [] } } }
function projectNetworkEntry(entry) { return compactJson({ id: entry.id, pageId: entry.pageId, method: entry.method, resourceType: entry.resourceType, url: entry.url, queryKeys: entry.queryKeys, status: entry.status, statusText: entry.statusText, contentType: entry.contentType, state: entry.state, durationMs: entry.durationMs, transferBytes: entry.transferBytes, failure: entry.failure }) }
export function isAuthExposedForUrl(url, configured) {
  if (!configured?.exposeAuthFields) return false
  const origins = Array.isArray(configured.trustedOrigins) ? configured.trustedOrigins : []
  if (origins.length === 0) return true
  try {
    const origin = new URL(url).origin.toLowerCase()
    return origins.includes(origin)
  } catch {
    return false
  }
}

export function redactHeaders(headers, allowAuth = false) {
  return Object.fromEntries(Object.entries(headers || {}).map(([name, value]) => [
    name,
    !allowAuth && SENSITIVE_HEADER.test(name) ? '[redacted]' : cleanText(value, 2000),
  ]))
}

export function assertStringRecord(value, label, allowAuth = false) {
  if (value === undefined) return {}
  if (!isPlainObject(value) || Object.values(value).some(item => typeof item !== 'string')) throw new Error(`${label} must contain string values.`)
  if (label === 'headers' && !allowAuth && Object.keys(value).some(name => SENSITIVE_HEADER.test(name))) {
    throw new Error('Authentication and session headers are inherited internally and cannot be supplied as model arguments.')
  }
  return value
}
function mergeRequestHeaders(inherited, overrides) {
  const blocked = /^(cookie|host|content-length|connection|transfer-encoding|accept-encoding)$/i
  const result = Object.fromEntries(Object.entries(inherited || {}).filter(([name]) => !blocked.test(name)))
  for (const [name, value] of Object.entries(overrides)) {
    for (const existing of Object.keys(result)) if (existing.toLowerCase() === name.toLowerCase()) delete result[existing]
    if (!blocked.test(name)) result[name] = value
  }
  return result
}
export function applyQueryParams(target, query) {
  if (!query) return
  if (!isPlainObject(query)) throw new Error('query must be an object.')
  for (const [name, value] of Object.entries(query)) {
    if (value === null || value === undefined) {
      target.searchParams.delete(name)
    } else if (Array.isArray(value)) {
      target.searchParams.delete(name)
      for (const item of value) {
        if (item !== null && item !== undefined) target.searchParams.append(name, String(item))
      }
    } else {
      target.searchParams.set(name, String(value))
    }
  }
}
function parseJsonSafe(value, label) {
  try {
    return JSON.parse(value)
  } catch (err) {
    throw new Error(`Invalid JSON in ${label}: ${err.message}`)
  }
}
function isPlainObject(value) { return Boolean(value) && typeof value === 'object' && !Array.isArray(value) }
function mergeJson(base, patch) { return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(patch)])].map(key => [key, isPlainObject(base[key]) && isPlainObject(patch[key]) ? mergeJson(base[key], patch[key]) : Object.hasOwn(patch, key) ? patch[key] : base[key]])) }
function jsonKeys(value) { try { const parsed = JSON.parse(Buffer.isBuffer(value) ? value.toString('utf8') : String(value)); return isPlainObject(parsed) ? Object.keys(parsed).slice(0, 30) : [] } catch { return [] } }
function assertCss(value) { const selector = String(value || '').trim(); if (!selector || selector.length > 300 || selector.includes('\0')) throw new Error('Invalid CSS scope.'); return selector }
export function selectBrowser(preference, browsers) { return preference === 'auto' ? browsers.find(item => item.id === 'chrome') ?? browsers[0] : browsers.find(item => item.id === preference) }

export {
  normalizeCoordinates,
  executeVisualAct,
  captureVisualScreenshot,
  VisionGrounder,
  parseVisionCoordinates,
  highlightPoint,
  findVisualElementByDescription,
}
