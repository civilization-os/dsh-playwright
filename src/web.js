import Schema from '@deepseek-ai/schemastery'
import { validateSettings } from './settings.js'

const settingsSchema = Schema.object({
  browser: Schema.union(['auto', 'chrome', 'msedge']).required(),
  headless: Schema.boolean().required(),
  timeoutMs: Schema.number().required(),
  width: Schema.number().required(),
  height: Schema.number().required(),
  connectionMode: Schema.union(['launch', 'cdp']),
  cdpEndpoint: Schema.string(),
  ignoreHTTPSErrors: Schema.boolean(),
  exposeAuthFields: Schema.boolean(),
  trustedOrigins: Schema.array(Schema.string()),
  visionBaseUrl: Schema.string(),
  visionApiKey: Schema.string(),
  visionModel: Schema.string(),
  visualHighlight: Schema.boolean(),
})

export function createWebHandler(settings, browser, runbooks) {
  const statusValue = async probe => {
    const [status, catalog] = await Promise.all([browser.status(probe), runbooks.catalog()])
    return { ...status, runbooks: catalog }
  }
  return async (endpoint, payload, signal) => {
    try {
      signal?.throwIfAborted()
      if (endpoint === 'status') { const value = await statusValue(false); signal?.throwIfAborted(); return { ok: true, value } }
      if (endpoint === 'probe') { const value = await statusValue(true); signal?.throwIfAborted(); return { ok: true, value } }
      if (endpoint === 'launch-cdp') {
        const port = payload?.port ?? 9222
        const launched = await browser.launchDebugBrowser(port)
        signal?.throwIfAborted()
        const current = await settings.read()
        const updated = validateSettings({ ...current, connectionMode: 'cdp', cdpEndpoint: launched.endpoint })
        const modeOrEndpointChanged = current.connectionMode !== updated.connectionMode || current.cdpEndpoint !== updated.cdpEndpoint
        await settings.write(updated)
        if (modeOrEndpointChanged) await browser.dispose()
        // Keep the fresh verified probe result so cold-starting Chrome isn't immediately flagged failed by a short 5s connectOverCDP probe
        browser.lastProbe = { key: `cdp:${updated.cdpEndpoint}:${updated.timeoutMs}`, launch: 'available', error: undefined }
        return { ok: true, value: { ...(await statusValue(false)), launched } }
      }
      if (endpoint === 'viewport') {
        const value = await browser.viewport(payload)
        signal?.throwIfAborted()
        return { ok: true, value }
      }
      if (endpoint === 'live-pages') {
        const value = await browser.listLivePages()
        signal?.throwIfAborted()
        return { ok: true, value }
      }
      if (endpoint === 'live-frame') {
        const value = await browser.captureLiveFrame(payload?.pageId, payload)
        signal?.throwIfAborted()
        return { ok: true, value }
      }
      if (endpoint === 'live-input') {
        const value = await browser.liveInput(payload)
        signal?.throwIfAborted()
        return { ok: true, value }
      }
      if (endpoint === 'save') {
        const validated = validateSettings(settingsSchema(payload))
        signal?.throwIfAborted()
        const oldSettings = await settings.read()
        await settings.write(validated)
        const requiresRestart = oldSettings.browser !== validated.browser
          || oldSettings.headless !== validated.headless
          || oldSettings.ignoreHTTPSErrors !== validated.ignoreHTTPSErrors
          || oldSettings.connectionMode !== validated.connectionMode
          || oldSettings.cdpEndpoint !== validated.cdpEndpoint
        if (typeof browser.setViewport === 'function' && browser.context && !requiresRestart) {
          if (oldSettings.width !== validated.width || oldSettings.height !== validated.height) {
            await browser.setViewport(validated.width, validated.height)
          }
        } else {
          await browser.dispose()
        }
        return { ok: true, value: await statusValue(false) }
      }
      if (endpoint === 'runbook-enable') {
        await runbooks.setEnabled(payload.id, payload.enabled)
        const [runbookCatalog, selectedRunbook, runbookVersions] = await Promise.all([
          runbooks.catalog(), runbooks.get(payload.id, true), runbooks.versions(payload.id),
        ])
        return { ok: true, value: { runbooks: runbookCatalog, selectedRunbook, runbookVersions } }
      }
      if (endpoint === 'runbook-detail') {
        const [selectedRunbook, runbookVersions] = await Promise.all([runbooks.get(payload.id, true), runbooks.versions(payload.id)])
        return { ok: true, value: { selectedRunbook, runbookVersions } }
      }
      if (endpoint === 'runbook-revise') {
        const selectedRunbook = await runbooks.save({ previousId: payload.id, name: payload.name, task: payload.task, instructions: payload.instructions,
          inputs: payload.inputs, preconditions: payload.preconditions, successCriteria: payload.successCriteria })
        return { ok: true, value: { selectedRunbook, runbookVersions: await runbooks.versions(selectedRunbook.id), runbooks: await runbooks.catalog() } }
      }
      if (endpoint === 'runbook-delete') { await runbooks.delete(payload.id); return { ok: true, value: { runbooks: await runbooks.catalog(), selectedRunbook: undefined, runbookVersions: [] } } }
      throw new Error('Unknown operation.')
    } catch (error) {
      const aborted = signal?.aborted || error?.name === 'AbortError'
      const rawMsg = stripAnsi(error?.message || 'Browser operation failed.').trim().replace(/\s+/g, ' ')
      return { ok: false, error: { code: aborted ? 'playwright/aborted' : 'playwright/rejected', message: aborted ? 'Browser operation was cancelled.' : rawMsg.slice(0, 500), details: {} } }
    }
  }
}

const MAX_HTTP_BODY_BYTES = 2 * 1024 * 1024
function stripAnsi(value) { return String(value || '').replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '') }

/** Dedicated HTTP SSE handler mounted outside /playwright-browser so it never collides with DSH connection.rpc routes. */
export function createLiveStreamHttpHandler(browser) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { allow: 'GET, OPTIONS' })
      res.end()
      return
    }
    if (req.method !== 'GET') {
      res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { message: 'Method Not Allowed' } }))
      return
    }
    const parsedUrl = new URL(req.url ?? '/', 'http://dsh.internal')
    const pathname = parsedUrl.pathname
    if (pathname !== '/playwright-live/stream' && pathname !== '/stream') {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { message: 'Not Found' } }))
      return
    }
    return handleLiveStream(req, res, browser, parsedUrl.searchParams.get('pageId') || undefined)
  }
}

/** HTTP server route handler that satisfies DSH WebServer and RPC envelope protocols. */
export function createWebHttpHandler(settings, browser, runbooks) {
  const handler = createWebHandler(settings, browser, runbooks)
  return async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'allow': 'GET, POST, OPTIONS',
      })
      res.end()
      return
    }
    const parsedUrl = new URL(req.url ?? '/', 'http://dsh.internal')
    const pathname = parsedUrl.pathname
    if (req.method === 'GET' && (pathname === '/playwright-live/stream' || pathname === '/playwright-browser/live/stream')) {
      return handleLiveStream(req, res, browser, parsedUrl.searchParams.get('pageId') || undefined)
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { message: 'Method Not Allowed' } }))
      return
    }
    const endpoint = pathname.startsWith('/playwright-browser/') ? pathname.slice('/playwright-browser/'.length)
      : pathname === '/playwright-browser' ? 'status' : undefined
    if (!endpoint) {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { message: 'Not Found' } }))
      return
    }

    const chunks = []
    let totalBytes = 0
    try {
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        totalBytes += buf.length
        if (totalBytes > MAX_HTTP_BODY_BYTES) {
          res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error: { message: 'Request body exceeds 2 MiB limit.' } }))
          return
        }
        chunks.push(buf)
      }
    } catch {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { message: 'Failed to read request body.' } }))
      return
    }
    const raw = Buffer.concat(chunks).toString('utf8')

    let body = {}
    if (raw.trim()) {
      try { body = JSON.parse(raw) }
      catch {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: { message: 'Invalid JSON body.' } }))
        return
      }
    }

    const isRpcEnvelope = body && body.type === 'client-request' && typeof body.rpcId === 'string'
    const actualEndpoint = isRpcEnvelope ? (body.method || endpoint) : endpoint
    const payload = isRpcEnvelope ? (body.payload ?? {}) : body

    const result = await handler(actualEndpoint, payload, req.signal)

    const responseBody = isRpcEnvelope
      ? { type: 'server-response', rpcId: body.rpcId, result }
      : result

    const data = JSON.stringify(responseBody)
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(data),
    })
    res.end(data)
  }
}

async function handleLiveStream(req, res, browser, requestedPageId) {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'connection': 'keep-alive',
    'x-accel-buffering': 'no',
  })
  res.flushHeaders?.()

  let closed = false
  let activeCast = null
  let lastMetaJson = ''

  const sendEvent = (event, payload) => {
    if (closed || res.writableEnded) return
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
    } catch {
      void cleanup()
    }
  }

  const syncStream = async () => {
    if (closed) return
    try {
      const live = await browser.listLivePages()
      const desiredId = (requestedPageId && live.pages.some(p => p.id === requestedPageId))
        ? requestedPageId
        : live.pages[0]?.id
      const currentMeta = {
        active: live.active,
        pageId: desiredId || '',
        pages: live.pages,
      }
      const metaJson = JSON.stringify(currentMeta)
      if (metaJson !== lastMetaJson) {
        lastMetaJson = metaJson
        sendEvent('meta', currentMeta)
      }

      if (!desiredId) {
        if (activeCast) {
          const prev = activeCast
          activeCast = null
          await prev.stop().catch(() => {})
        }
        return
      }

      if (activeCast && activeCast.pageId === desiredId) return
      if (activeCast) {
        const prev = activeCast
        activeCast = null
        await prev.stop().catch(() => {})
      }
      const next = await browser.attachScreencast(desiredId, frame => {
        sendEvent('frame', frame)
      })
      if (closed) {
        await next?.stop?.().catch(() => {})
        return
      }
      activeCast = next
    } catch (err) {
      sendEvent('error', { message: stripAnsi(err?.message || 'Screencast unavailable').trim().slice(0, 300) })
    }
  }

  const pollTimer = setInterval(() => {
    if (!closed) void syncStream()
  }, 1500)
  const heartbeatTimer = setInterval(() => {
    if (!closed && !res.writableEnded) {
      try { res.write(': ping\n\n') } catch { void cleanup() }
    }
  }, 15000)

  const cleanup = async () => {
    if (closed) return
    closed = true
    clearInterval(pollTimer)
    clearInterval(heartbeatTimer)
    if (activeCast) {
      const prev = activeCast
      activeCast = null
      await prev.stop().catch(() => {})
    }
    if (!res.writableEnded) {
      try { res.end() } catch {}
    }
  }

  req.on?.('close', () => { void cleanup() })
  res.on?.('close', () => { void cleanup() })
  await syncStream()
}
