import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserManager, computeAriaDelta } from '../src/browser.js'
import { createWebHandler, createWebHttpHandler, createLiveStreamHttpHandler } from '../src/web.js'
import { defaults } from '../src/settings.js'
import { launchTestBrowser } from './browser.helper.js'

test('computeAriaDelta captures added and removed lines cleanly', () => {
  const before = '- heading "Login"\n- button "Submit" [ref=e1]\n- text: Idle'
  const after = '- heading "Login"\n- button "Submit" [ref=e1]\n- text: Saved!'
  const delta = computeAriaDelta(before, after)
  assert.deepEqual(delta, { added: ['- text: Saved!'], removed: ['- text: Idle'] })
  assert.equal(computeAriaDelta(before, before), undefined)
  const many = Array.from({ length: 10 }, (_, i) => `- item ${i}`).join('\n')
  const limited = computeAriaDelta('', many, 3)
  assert.equal(limited.added.length, 3)
  assert.equal(limited.truncated, true)
})

test('short ref IDs, aria mode snapshot, and act delta work end-to-end', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-v2-aria-'))
  t.after(async () => {
    await browser.close()
    await rm(dir, { recursive: true, force: true })
  })

  const page = await browser.newPage()
  await page.setContent(`
    <main>
      <h1>Greeting</h1>
      <button id="go" onclick="document.getElementById('status').textContent = 'Hello World!'">Say Hi</button>
      <p id="status">Waiting</p>
    </main>
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  // 1. interactive mode yields short r-prefixed refs (r1, r2...) isolated from aria refs (e1, e2...)
  const interactive = await manager.snapshot({ pageId, mode: 'interactive' })
  assert.ok(interactive.elements.length >= 1)
  assert.match(interactive.elements[0].ref, /^r\d+$/)

  // 2. aria mode yields Playwright native AI snapshot with [ref=...]
  const ariaSnap = await manager.snapshot({ pageId, mode: 'aria' })
  assert.equal(ariaSnap.mode, 'aria')
  assert.match(ariaSnap.aria, /button "Say Hi"/)
  const refMatch = ariaSnap.aria.match(/button "Say Hi" \[ref=([^\]]+)\]/)
  assert.ok(refMatch, `Expected aria ref on Say Hi button in:\n${ariaSnap.aria}`)

  // 3. Cached snapshotId query works for aria mode
  const filtered = await manager.snapshot({ snapshotId: ariaSnap.snapshotId, query: 'Say Hi' })
  assert.match(filtered.aria, /Say Hi/)
  assert.equal(filtered.aria.includes('Greeting'), false)

  // 4. act on aria ref works and returns compact delta
  const acted = await manager.act({ pageId, ref: refMatch[1], action: 'click' })
  assert.equal(acted.ok, true)
  assert.equal(acted.refMode, 'aria')
  assert.ok(acted.delta, 'Expected delta after DOM update')
  assert.ok(acted.delta.added.some(line => line.includes('Hello World!')))
  assert.ok(acted.delta.removed.some(line => line.includes('Waiting')))
})

test('browser_act check, uncheck, upload and browser_act_batch work end-to-end', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-v2-batch-'))
  const sampleFile = join(dir, 'sample.txt')
  await writeFile(sampleFile, 'hello upload')
  t.after(async () => {
    await browser.close()
    await rm(dir, { recursive: true, force: true })
  })

  const page = await browser.newPage()
  await page.setContent(`
    <form onsubmit="event.preventDefault(); document.getElementById('out').textContent = document.getElementById('name').value + ':' + document.getElementById('agree').checked + ':' + (document.getElementById('file').files[0]?.name || '')">
      <label>Name <input id="name" type="text" /></label>
      <label><input id="agree" type="checkbox" /> Agree</label>
      <label>File <input id="file" type="file" /></label>
      <button type="submit">Send</button>
    </form>
    <p id="out">Pending</p>
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  const snap = await manager.snapshot({ pageId, mode: 'interactive' })
  const byName = needle => snap.elements.find(el => (el.name || '').includes(needle))
  const nameRef = byName('Name').ref
  const agreeRef = byName('Agree').ref
  const fileRef = byName('File').ref
  const submitRef = byName('Send').ref

  // Check & uncheck individually
  await manager.act({ pageId, ref: agreeRef, action: 'check' })
  assert.equal(await page.locator('#agree').isChecked(), true)
  await manager.act({ pageId, ref: agreeRef, action: 'uncheck' })
  assert.equal(await page.locator('#agree').isChecked(), false)

  // Batch fill + check + upload + submit in one call
  const batch = await manager.actBatch({
    pageId,
    steps: [
      { ref: nameRef, action: 'fill', value: 'Ada' },
      { ref: agreeRef, action: 'check' },
      { ref: fileRef, action: 'upload', files: [sampleFile] },
      { ref: submitRef, action: 'click' },
    ],
  })
  assert.equal(batch.ok, true)
  assert.equal(batch.completed, 4)
  assert.equal(await page.locator('#out').textContent(), 'Ada:true:sample.txt')
  assert.ok(batch.delta?.added?.some(line => line.includes('Ada:true:sample.txt')))

  // stopOnError halts at invalid ref
  const partial = await manager.actBatch({
    pageId,
    steps: [
      { ref: 'nonexistent-ref', action: 'click' },
      { ref: submitRef, action: 'click' },
    ],
  })
  assert.equal(partial.ok, false)
  assert.equal(partial.stoppedAt, 1)
  assert.equal(partial.completed, 1)
})

test('browser_console captures logs, warnings, errors, and pageerror', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage()
  const manager = new BrowserManager({ read: async () => defaults }, '')
  const pageId = manager.track(page)
  manager.page = async () => page

  await page.setContent('<p>Console Test</p>')
  await page.evaluate(() => {
    console.log('info-msg')
    console.warn('warn-msg')
    console.error('err-msg')
    setTimeout(() => { throw new Error('boom-pageerror') }, 0)
  })
  await page.waitForTimeout(80)

  const all = await manager.console(pageId, 'list', 'all')
  assert.ok(all.messages.some(m => m.level === 'log' && m.text.includes('info-msg')))
  assert.ok(all.messages.some(m => m.level === 'warning' && m.text.includes('warn-msg')))
  assert.ok(all.messages.some(m => m.level === 'error' && m.text.includes('err-msg')))
  assert.ok(all.messages.some(m => m.level === 'pageerror' && m.text.includes('boom-pageerror')))

  const errors = await manager.console(pageId, 'list', 'error')
  assert.equal(errors.messages.every(m => m.level === 'error' || m.level === 'pageerror'), true)
  assert.ok(errors.messages.length >= 2)

  const cleared = await manager.console(pageId, 'clear')
  assert.ok(cleared.cleared >= 4)
  assert.equal((await manager.console(pageId, 'list')).captured, 0)
})

test('nextRef is globally unique across pages and pruneRefs enforces per-page limits', async () => {
  const manager = new BrowserManager({ read: async () => defaults }, '')
  const r1 = manager.nextRef('p1')
  const r2 = manager.nextRef('p2')
  assert.notEqual(r1, r2)
  assert.match(r1, /^r\d+$/)
  assert.match(r2, /^r\d+$/)

  const now = Date.now()
  let disposed = 0
  for (let i = 0; i < 400; i += 1) {
    manager.refs.set(`p1-${i}`, { pageId: 'p1', createdAt: now, handle: { dispose: async () => { disposed += 1 } } })
    manager.refs.set(`p2-${i}`, { pageId: 'p2', createdAt: now, handle: { dispose: async () => { disposed += 1 } } })
  }
  await manager.pruneRefs()
  assert.equal(manager.refs.size, 800)
  assert.equal(disposed, 0)

  // Adding 101 more to p1 evicts only p1's oldest 1
  for (let i = 400; i < 501; i += 1) {
    manager.refs.set(`p1-${i}`, { pageId: 'p1', createdAt: now, handle: { dispose: async () => { disposed += 1 } } })
  }
  await manager.pruneRefs()
  assert.equal(disposed, 1)
  assert.equal(manager.refs.has('p1-0'), false)
  assert.equal(manager.refs.has('p2-0'), true)
})

test('aria refs auto-rebind by unique (role, name) after SPA DOM replacement and fail fast when missing', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-rebind-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage()
  await page.setContent('<button id="save" onclick="window.__saved = (window.__saved || 0) + 1">Save Changes</button>')

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  const snap = await manager.snapshot({ pageId, mode: 'aria' })
  const match = snap.aria.match(/button "Save Changes" \[ref=([^\]]+)\]/)
  assert.ok(match)
  const ariaRef = match[1]

  // Simulate React/Vue remount replacing the exact DOM element without navigation
  await page.evaluate(() => {
    const oldBtn = document.getElementById('save')
    const fresh = document.createElement('button')
    fresh.id = 'save-remounted'
    fresh.textContent = 'Save Changes'
    fresh.onclick = () => { window.__saved = (window.__saved || 0) + 1 }
    oldBtn.replaceWith(fresh)
  })

  const acted = await manager.act({ pageId, ref: ariaRef, action: 'click' })
  assert.equal(acted.ok, true)
  assert.equal(acted.rebound, true)
  assert.equal(await page.evaluate(() => window.__saved), 1)

  // Completely remove the button -> should fail fast with actionable message including role/name
  await page.evaluate(() => { document.getElementById('save-remounted')?.remove() })
  await assert.rejects(
    manager.act({ pageId, ref: ariaRef, action: 'click' }),
    /stale aria element reference.*button "Save Changes".*browser_snapshot/i,
  )
})

test('aria act inside iframe verifies expectedText in frame scope and records semantic trajectory without transient ref', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-aria-iframe-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage()
  await page.setContent(`
    <p>Outer page</p>
    <iframe srcdoc="<button onclick=&quot;document.getElementById('res').textContent='Iframe Done'&quot;>Inner Go</button><span id='res'>Idle</span>"></iframe>
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page
  manager.trajectories.set(pageId, { origin: 'https://example.com', path: '/', steps: [] })

  const top = await manager.snapshot({ pageId, mode: 'aria' })
  assert.equal(top.frames.length, 1)
  const frameSnap = await manager.snapshot({ pageId, frameId: top.frames[0].frameId, mode: 'aria' })
  const match = frameSnap.aria.match(/button "Inner Go" \[ref=([^\]]+)\]/)
  assert.ok(match, `Expected inner button ref in:\n${frameSnap.aria}`)

  const acted = await manager.act({
    pageId,
    ref: match[1],
    action: 'click',
    expectedText: 'Iframe Done',
  })
  assert.equal(acted.ok, true)
  assert.equal(acted.expectedText, 'Iframe Done')
  assert.ok(acted.delta?.added?.some(line => line.includes('Iframe Done')))

  const step = manager.trajectory(pageId).steps.at(-1)
  assert.equal(step.type, 'act')
  assert.equal(step.role, 'button')
  assert.equal(step.name, 'Inner Go')
  assert.equal(Object.hasOwn(step, 'ref'), false, 'Runbook trajectory must not store transient ref IDs')
})

test('live screencast streams JPEG frames, SSE endpoint delivers meta/frame, and liveInput forwards mouse/key', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-live-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage()
  await page.setViewportSize({ width: 800, height: 600 })
  await page.setContent(`
    <style>body{margin:0;padding:0}</style>
    <button id="live-btn" style="position:fixed;left:40px;top:40px;width:160px;height:60px;" onclick="this.textContent='Clicked Live'">Press</button>
    <input id="live-input" style="position:fixed;left:40px;top:140px;width:240px;height:40px;" />
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  manager.context = page.context()
  const pageId = manager.track(page)

  // 1. Direct attachScreencast emits real base64 JPEG frames
  const frames = []
  const cast = await manager.attachScreencast(pageId, frame => frames.push(frame))
  assert.ok(cast)
  assert.equal(cast.pageId, pageId)
  assert.ok(frames.length >= 1, 'Expected immediate initial JPEG frame from attachScreencast')
  assert.ok(frames[0].data.length > 100)
  await cast.stop()

  // 2. liveInput forwards mouse click and keyboard typing accurately
  // Button center is (120, 70) in 800x600 => nx=120/799, ny=70/599
  await manager.liveInput({ action: 'mouse', eventType: 'down', pageId, nx: 120 / 799, ny: 70 / 599, button: 'left' })
  await manager.liveInput({ action: 'mouse', eventType: 'up', pageId, nx: 120 / 799, ny: 70 / 599, button: 'left' })
  assert.equal(await page.locator('#live-btn').textContent(), 'Clicked Live')

  // Focus input at (120, 160) and type text
  await manager.liveInput({ action: 'mouse', eventType: 'click', pageId, nx: 120 / 799, ny: 160 / 599, button: 'left' })
  await manager.liveInput({ action: 'key', pageId, text: 'hello' })
  assert.equal(await page.locator('#live-input').inputValue(), 'hello')

  // 3. SSE endpoint GET /playwright-browser/live/stream streams meta + frame and cleans up on close
  const httpHandler = createWebHttpHandler({ read: async () => defaults }, manager, { catalog: async () => [] })
  const req = new EventEmitter()
  req.method = 'GET'
  req.url = `/playwright-browser/live/stream?pageId=${pageId}`
  const res = new EventEmitter()
  const written = []
  res.writableEnded = false
  res.writeHead = () => {}
  res.write = chunk => { written.push(String(chunk)) }
  res.end = () => { res.writableEnded = true }

  await httpHandler(req, res)
  await new Promise(resolve => setTimeout(resolve, 150))
  req.emit('close')
  await new Promise(resolve => setTimeout(resolve, 50))

  const joined = written.join('')
  assert.match(joined, /event: meta/)
  assert.match(joined, /event: frame/)

  // 4. Dedicated non-colliding SSE handler accepts /playwright-live/stream and prefix-stripped /stream
  const liveHandler = createLiveStreamHttpHandler(manager)
  for (const streamUrl of [`/playwright-live/stream?pageId=${pageId}`, `/stream?pageId=${pageId}`]) {
    const lReq = new EventEmitter()
    lReq.method = 'GET'
    lReq.url = streamUrl
    const lRes = new EventEmitter()
    const lWritten = []
    lRes.writableEnded = false
    lRes.writeHead = () => {}
    lRes.write = chunk => { lWritten.push(String(chunk)) }
    lRes.end = () => { lRes.writableEnded = true }
    await liveHandler(lReq, lRes)
    await new Promise(resolve => setTimeout(resolve, 120))
    lReq.emit('close')
    await new Promise(resolve => setTimeout(resolve, 40))
    const out = lWritten.join('')
    assert.match(out, /event: meta/)
    assert.match(out, /event: frame/)
  }

  let badMethodStatus
  await liveHandler(
    { method: 'POST', url: '/playwright-live/stream' },
    { writeHead(s) { badMethodStatus = s }, end() {} },
  )
  assert.equal(badMethodStatus, 405)

  // 5. RPC live-frame fallback returns pages + JPEG frame without SSE
  const rpcHandler = createWebHandler({ read: async () => defaults }, manager, { catalog: async () => [] })
  const frameRes = await rpcHandler('live-frame', { pageId })
  assert.equal(frameRes.ok, true)
  assert.equal(frameRes.value.pageId, pageId)
  assert.equal(frameRes.value.pages.length, 1)
  assert.ok(frameRes.value.frame?.data?.length > 100)
})

test('browser_act saves triggered downloads to disk and renders action highlight overlay', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-dl-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage({ acceptDownloads: true })
  await page.setContent(`
    <a id="dl" download="report.txt" href="data:text/plain;charset=utf-8,hello-download">Download Report</a>
  `)

  const manager = new BrowserManager({ read: async () => ({ ...defaults, visualHighlight: true }) }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  const snap = await manager.snapshot({ pageId, mode: 'aria' })
  const ref = snap.aria.match(/link "Download Report" \[ref=([^\]]+)\]/)?.[1]
  assert.ok(ref)

  const acted = await manager.act({ pageId, ref, action: 'click' })
  assert.equal(acted.ok, true)
  assert.equal(acted.downloads.length, 1)
  assert.equal(acted.downloads[0].suggestedFilename, 'report.txt')
  assert.equal(acted.downloads[0].state, 'saved')
  assert.ok(acted.downloads[0].path)
  assert.equal(await readFile(acted.downloads[0].path, 'utf8'), 'hello-download')

  const hasHighlightStyle = await page.evaluate(() => Boolean(document.getElementById('dsh-action-highlight-style')))
  assert.equal(hasHighlightStyle, true, 'Expected action highlight stylesheet to be injected when visualHighlight is enabled')
})
